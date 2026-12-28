/* Astral Forge Proxy — TESTING MODE
 * 1 Gemini key + Pixabay only. No failover, no hidden fallbacks.
 * Prove the chain works, then scale up later.
 */
const express = require("express");
const cors = require("cors");
const fetch = require("node-fetch");

const app = express();
app.use(cors());
app.use(express.json({ limit: "2mb" }));
app.use(express.static("."));

// ---------- 1 Gemini text key (for testing) ----------
const GEMINI = {
  url: "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
  key: process.env.AI_KEY_1,
};

// ---------- Pixabay image key (for testing) ----------
const PIXABAY = {
  url: "https://pixabay.com/api/",
  key: process.env.IMG_KEY_PIXABAY,
};

async function fetchT(url, opts = {}, ms = 25000) {
  const ctrl = new AbortController();
  const id = setTimeout(() => ctrl.abort(), ms);
  try { return await fetch(url, { ...opts, signal: ctrl.signal }); }
  finally { clearTimeout(id); }
}

// ---------- HEALTH ----------
app.get("/health", (_req, res) => {
  res.json({
    ok: true,
    mode: "TESTING",
    geminiConfigured: !!GEMINI.key,
    pixabayConfigured: !!PIXABAY.key,
  });
});

// ---------- TEXT: /api/ai ----------
async function askGemini(prompt, system) {
  if (!GEMINI.key) throw new Error("AI_KEY_1 missing");
  const url = `${GEMINI.url}?key=${GEMINI.key}`;
  const body = {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: { temperature: 0.4 },
  };
  const r = await fetchT(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }, 30000);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error?.message || j.message || `HTTP ${r.status}`);
  const parts = j.candidates?.[0]?.content?.parts || [];
  const text = parts.map(x => x?.text || "").filter(t => t.trim()).join("").trim();
  if (!text) throw new Error(`Empty response (finishReason: ${j.candidates?.[0]?.finishReason || "unknown"})`);
  return { text, usage: j.usageMetadata || null };
}

app.post("/api/ai", async (req, res) => {
  const { prompt, message, system } = req.body || {};
  const userText = prompt || message || "";
  const sysPrompt = system || "You are Astral Exam Hub AI Tutor. Use valid LaTeX ($...$ and $$...$$) for math.";
  if (!userText) return res.status(400).json({ ok: false, error: "Empty prompt" });
  try {
    const { text, usage } = await askGemini(userText, sysPrompt);
    res.json({ ok: true, provider: "gemini_1", text, usage });
  } catch (e) {
    res.status(502).json({ ok: false, error: e.message });
  }
});

// ---------- STREAMING: /api/chat ----------
app.post("/api/chat", async (req, res) => {
  const { message, history = [], thinking = true } = req.body || {};
  if (!message) return res.status(400).json({ ok: false, error: "Empty message" });

  res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();

  const send = obj => { try { res.write(JSON.stringify(obj) + "\n"); } catch {} };

  const historyStr = Array.isArray(history) && history.length
    ? history.map(h => `${h.role === "user" ? "Student" : "Tutor"}: ${h.text}`).join("\n") : "";
  const sysPrompt = "You are Astral Exam Hub AI Tutor. Use valid LaTeX ($...$ and $$...$$) for math. Be clear and helpful.";
  const fullPrompt = `${historyStr ? historyStr + "\n" : ""}Student: ${message}`;

  if (thinking) send({ type: "thinking", text: "Thinking…" });

  try {
    const { text, usage } = await askGemini(fullPrompt, sysPrompt);
    const words = text.split(/(\s+)/);
    for (const w of words) { send({ type: "answer", text: w }); await new Promise(r => setTimeout(r, 5)); }
    send({ type: "done", usage, provider: "gemini_1" });
  } catch (e) {
    send({ type: "error", text: e.message });
  }
  res.end();
});

// ---------- IMAGE: Pixabay only (for testing) ----------
async function runPixabay(prompt) {
  if (!PIXABAY.key) throw new Error("IMG_KEY_PIXABAY missing");
  const cleaned = String(prompt)
    .replace(/^(please\s+)?(generate|create|make|draw|show|find|get)?\s*(an?|the)?\s*(image|photo|picture|pic|illustration|drawing)?\s*(of|for|showing)?\s*/i, "")
    .trim() || prompt;
  const url = `${PIXABAY.url}?key=${PIXABAY.key}&q=${encodeURIComponent(cleaned)}&image_type=photo&per_page=6&safesearch=true`;
  const r = await fetchT(url, { method: "GET" }, 15000);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
  const hits = (j.hits || []).map(h => h.largeImageURL).filter(Boolean);
  if (!hits.length) throw new Error(`No Pixabay hits for "${cleaned}"`);
  return { url: hits[0], candidates: hits.slice(1).map(u => ({ url: u })), query: cleaned };
}

app.post("/api/image", async (req, res) => {
  const { prompt } = req.body || {};
  if (!prompt) return res.status(400).json({ ok: false, error: "Prompt required" });
  try {
    const r = await runPixabay(prompt);
    res.json({ ok: true, source: "pixabay", provider: "pixabay", url: r.url, candidates: r.candidates, query: r.query });
  } catch (e) {
    res.status(502).json({ ok: false, error: e.message });
  }
});

app.post("/api/image/smart", async (req, res) => {
  const { prompt } = req.body || {};
  if (!prompt) return res.status(400).json({ ok: false, error: "Prompt required" });
  try {
    const r = await runPixabay(prompt);
    res.json({ ok: true, source: "pixabay", provider: "pixabay", url: r.url, candidates: r.candidates, query: r.query, pageURL: null });
  } catch (e) {
    res.status(502).json({ ok: false, error: e.message });
  }
});

// ---------- Past papers proxy routes (unchanged) ----------
app.get("/api/papers/chuka", async (req, res) => {
  const q = req.query.q || "calculus";
  try {
    const r = await fetchT(`https://repository.chuka.ac.ke/server/api/discover/search/objects?query=${encodeURIComponent(q)}&size=10`);
    res.json(await r.json());
  } catch (e) { res.status(502).json({ error: e.message }); }
});
app.get("/api/papers/oai", async (_req, res) => {
  try {
    const r = await fetchT(`https://repository.karatina.ac.ke/oai/request?verb=ListRecords&metadataPrefix=oai_dc&set=collections`);
    res.json(await r.json());
  } catch (e) { res.status(502).json({ error: e.message }); }
});
app.get("/api/papers/strathmore", async (req, res) => {
  const target = req.query.url || "https://su-plus.strathmore.edu/";
  try { const r = await fetchT(target); res.json({ status: r.status, url: target }); }
  catch (e) { res.status(502).json({ error: e.message }); }
});

const PORT = process.env.PORT || 10000;
app.listen(PORT, () => console.log(`Astral Forge Proxy TESTING MODE live on port ${PORT}`));
