/* Astral Forge Proxy — 7 Gemini Text Slots + Image Chain (Pixabay → AI failover)
 * Zero hardcoded secrets: all API keys live in Render Environment Variables.
 */
const express = require("express");
const cors = require("cors");
const fetch = require("node-fetch");

const app = express();
app.use(cors());
app.use(express.json({ limit: "2mb" }));
app.use(express.static("."));

// ---------- 7 TEXT AI PROVIDERS (all Gemini) ----------
const TEXT_PROVIDERS = [
  { name: "gemini_1", url: "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent", key: process.env.AI_KEY_1, model: "gemini-2.0-flash", openaiFormat: false },
  { name: "gemini_2", url: "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent", key: process.env.AI_KEY_2, model: "gemini-2.0-flash", openaiFormat: false },
  { name: "gemini_3", url: "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent", key: process.env.AI_KEY_3, model: "gemini-2.0-flash", openaiFormat: false },
  { name: "gemini_4", url: "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent", key: process.env.AI_KEY_4, model: "gemini-2.0-flash", openaiFormat: false },
  { name: "gemini_5", url: "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent", key: process.env.AI_KEY_5, model: "gemini-2.0-flash", openaiFormat: false },
  { name: "gemini_6", url: "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent", key: process.env.AI_KEY_6, model: "gemini-2.0-flash", openaiFormat: false },
  { name: "gemini_7", url: "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent", key: process.env.AI_KEY_7, model: "gemini-2.0-flash", openaiFormat: false },
];

// ---------- IMAGE AI PROVIDERS ----------
// Pixabay = stock search (FIRST, no AI spend). Then AI gen chain.
// Pollinations marked hidden:true → never returned to user as a real result.
const IMAGE_PROVIDERS = [
  { name: "pixabay",    type: "pixabay",    url: "https://pixabay.com/api/",                                                                     key: process.env.IMG_KEY_PIXABAY, stock: true },
  { name: "edenai",     type: "eden",       url: "https://api.edenai.run/v3/images/generations",                                                  key: process.env.IMG_KEY_EDEN },
  { name: "deepai",     type: "deepai",     url: "https://api.deepai.org/api/text2img",                                                           key: process.env.IMG_KEY_DEEPAI },
  { name: "renderful",  type: "openai_img", url: "https://api.renderful.ai/v1/images/generations",                                               key: process.env.IMG_KEY_RENDERFUL, model: "flux-schnell" },
  { name: "freeai",     type: "openai_img", url: "https://api.free.ai/v1/images/generations",                                                   key: process.env.IMG_KEY_FREEAI,    model: "flux" },
  { name: "cloudflare", type: "cloudflare", url: "https://api.cloudflare.com/client/v4/accounts/me/ai/run/@cf/black-forest-labs/flux-1-schnell",key: process.env.IMG_KEY_CF },
  { name: "pollinations", type: "pollinations", url: "https://image.pollinations.ai/prompt/", key: "public", hidden: true },
];

// ---------- HELPERS ----------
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
    textProviders:  TEXT_PROVIDERS.map(p => ({ name: p.name, configured: !!p.key })),
    imageProviders: IMAGE_PROVIDERS.map(p => ({ name: p.name, configured: !!p.key, stock: !!p.stock, hidden: !!p.hidden })),
  });
});

// ---------- Mode-aware provider selection ----------
// Fast      → first configured key, 1 attempt, 10s
// Standard  → first 4 configured keys, 20s
// Enhanced  → all 7 configured keys, 32s, 1 retry per key
function selectProviders(mode) {
  const configured = TEXT_PROVIDERS.filter(p => p.key);
  if (mode === "Fast")     return { list: configured.slice(0, 1), timeoutMs: 10000, retries: 0 };
  if (mode === "Enhanced") return { list: configured,             timeoutMs: 32000, retries: 1 };
  return                          { list: configured.slice(0, 4), timeoutMs: 20000, retries: 0 }; // Standard
}

async function runTextProvider(p, userText, sysPrompt, timeoutMs) {
  let url = p.url, headers = { "Content-Type": "application/json" }, body;
  if (p.openaiFormat) {
    headers.Authorization = `Bearer ${p.key}`;
    body = { model: p.model, messages: [{ role: "system", content: sysPrompt }, { role: "user", content: userText }], temperature: 0.4 };
  } else {
    url = `${p.url}?key=${p.key}`;
    body = {
      systemInstruction: { parts: [{ text: sysPrompt }] },
      contents: [{ role: "user", parts: [{ text: userText }] }],
      generationConfig: { temperature: 0.4 }
    };
  }
  const r = await fetchT(url, { method: "POST", headers, body: JSON.stringify(body) }, timeoutMs);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error?.message || j.message || `HTTP ${r.status}`);
  let text = "";
  if (p.openaiFormat) text = j.choices?.[0]?.message?.content || "";
  else text = j.candidates?.[0]?.content?.parts?.map(x => x.text).join("") || "";
  if (!text.trim()) throw new Error("Empty response");
  return { text, usage: j.usage || null };
}

// ---------- /api/ai ----------
app.post("/api/ai", async (req, res) => {
  const { message, prompt, system, messages, mode = "Standard" } = req.body || {};
  const userText = message || prompt || (Array.isArray(messages) ? messages.find(m => m.role === "user")?.content : "") || "";
  const sysPrompt = system || "You are Astral Exam Hub AI Tutor. Use valid LaTeX ($...$ and $$...$$) for math.";
  if (!userText) return res.status(400).json({ ok: false, error: "Empty prompt" });

  const { list, timeoutMs, retries } = selectProviders(mode);
  if (!list.length) return res.status(502).json({ ok: false, error: "No text AI providers configured", errors: [] });

  const errors = [];
  for (const p of list) {
    let attempt = 0, lastErr;
    while (attempt <= retries) {
      try {
        const { text, usage } = await runTextProvider(p, userText, sysPrompt, timeoutMs);
        return res.json({ ok: true, provider: p.name, mode, text, usage });
      } catch (e) { lastErr = e; attempt++; }
    }
    errors.push({ provider: p.name, error: lastErr?.message || "unknown" });
  }
  res.status(502).json({ ok: false, error: "All configured text AI providers failed", mode, errors });
});

// ---------- /api/chat (NDJSON streaming, mode-aware) ----------
app.post("/api/chat", async (req, res) => {
  const { message, history = [], mode = "Standard", thinking = true, enableSearch = false } = req.body || {};
  if (!message) return res.status(400).json({ ok: false, error: "Empty message" });

  res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();

  const send = obj => { try { res.write(JSON.stringify(obj) + "\n"); } catch {} };

  const historyStr = Array.isArray(history) && history.length
    ? history.map(h => `${h.role === "user" ? "Student" : "Tutor"}: ${h.text}`).join("\n")
    : "";
  const sysPrompt = "You are Astral Exam Hub AI Tutor. Use valid LaTeX ($...$ and $$...$$) for math. Be clear, accurate and helpful.";
  const fullPrompt = `${historyStr ? historyStr + "\n" : ""}Student: ${message}`;

  if (thinking) send({ type: "thinking", text: "Analyzing your request and choosing the best explanation…" });
  if (enableSearch) send({ type: "search", queries: [message], sources: [] });

  const { list, timeoutMs, retries } = selectProviders(mode);
  if (!list.length) { send({ type: "error", text: "No text AI providers configured." }); return res.end(); }

  let anySuccess = false;
  for (const p of list) {
    let attempt = 0, lastErr;
    let success = false;
    while (attempt <= retries && !success) {
      try {
        const { text, usage } = await runTextProvider(p, fullPrompt, sysPrompt, timeoutMs);
        const words = text.split(/(\s+)/);
        for (const w of words) {
          send({ type: "answer", text: w });
          await new Promise(r => setTimeout(r, 6));
        }
        send({ type: "done", usage, provider: p.name, mode });
        anySuccess = true;
        success = true;
      } catch (e) {
        lastErr = e;
        attempt++;
        if (attempt <= retries) {
          send({ type: "thinking", text: `\n[${p.name} attempt ${attempt} failed — retrying…]` });
        }
      }
    }
    if (success) break;
    send({ type: "thinking", text: `\n[${p.name} failed: ${lastErr?.message || "unknown"} — trying next key…]` });
  }
  if (!anySuccess) send({ type: "error", text: "All text AI providers failed." });
  res.end();
});

// ---------- IMAGE PROVIDERS ----------
async function runPixabay(p, prompt) {
  const url = `${p.url}?key=${p.key}&q=${encodeURIComponent(prompt)}&image_type=illustration&per_page=6&safesearch=true`;
  const r = await fetchT(url, { method: "GET" }, 12000);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
  const hits = (j.hits || []).map(h => h.largeImageURL).filter(Boolean);
  if (!hits.length) throw new Error("No Pixabay hits for this prompt");
  return { url: hits[0], candidates: hits.slice(1).map(u => ({ url: u })) };
}

async function runImageProvider(p, prompt) {
  if (p.type === "pixabay") return runPixabay(p, prompt);
  if (p.type === "pollinations") {
    const url = `${p.url}${encodeURIComponent(prompt)}?width=768&height=768&nologo=true`;
    return { url, candidates: [] };
  }

  let url = p.url, headers = {}, body, method = "POST";
  if (p.type === "eden") {
    headers = { "Content-Type": "application/json", Authorization: `Bearer ${p.key}` };
    body = { prompt, providers: "openai", num_images: 1 };
  } else if (p.type === "deepai") {
    headers = { "api-key": p.key, "Content-Type": "application/x-www-form-urlencoded" };
    body = new URLSearchParams({ text: prompt }).toString();
  } else if (p.type === "openai_img") {
    headers = { "Content-Type": "application/json", Authorization: `Bearer ${p.key}` };
    body = { prompt, model: p.model, n: 1, size: "1024x1024" };
  } else if (p.type === "cloudflare") {
    headers = { "Content-Type": "application/json", Authorization: `Bearer ${p.key}` };
    body = { prompt };
  }

  const r = await fetchT(url, { method, headers, body: body ? (typeof body === "string" ? body : JSON.stringify(body)) : undefined }, 35000);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error?.message || j.detail || `HTTP ${r.status}`);

  let imageUrl = null, extras = [];
  if (p.type === "eden") {
    imageUrl = j.data?.[0]?.url || j.images?.[0];
    extras = (j.data || []).map(x => x?.url).filter(Boolean);
  } else if (p.type === "deepai") imageUrl = j.output_url;
  else if (p.type === "openai_img") { imageUrl = j.data?.[0]?.url; extras = (j.data || []).map(x => x?.url).filter(Boolean); }
  else if (p.type === "cloudflare") imageUrl = j.result?.image ? `data:image/png;base64,${j.result.image}` : null;

  if (!imageUrl) throw new Error("No image URL returned");
  return { url: imageUrl, candidates: extras.map(u => ({ url: u })).filter(x => x.url !== imageUrl) };
}

// Unified image endpoint: Pixabay → AI chain → hidden fallback logic
async function imageUnified(prompt) {
  const errors = [];
  let onlyHiddenHit = null;

  for (const p of IMAGE_PROVIDERS) {
    if (!p.key) { errors.push({ provider: p.name, error: "missing key" }); continue; }
    try {
      const { url, candidates } = await runImageProvider(p, prompt);
      const source = p.stock ? "pixabay" : "ai";
      if (p.hidden) {
        // Don't return yet — remember this is only a hidden fallback
        onlyHiddenHit = { provider: p.name, url, candidates, source };
        // continue looking for a real provider after pixabay & before pollinations
        continue;
      }
      return { ok: true, provider: p.name, source, url, candidates, query: prompt };
    } catch (e) {
      errors.push({ provider: p.name, error: e.message });
    }
  }

  // If we got here, no real (non-hidden) provider succeeded.
  // If pollinations hit — we DO NOT return its image (no 🐝 for the user).
  if (onlyHiddenHit) {
    return { ok: false, error: "No AI image provider succeeded", hidden_attempted: onlyHiddenHit.provider, errors };
  }
  return { ok: false, error: "All image providers failed", errors };
}

app.post("/api/image", async (req, res) => {
  const { prompt } = req.body || {};
  if (!prompt) return res.status(400).json({ ok: false, error: "Prompt required" });
  const result = await imageUnified(prompt);
  if (!result.ok) return res.status(502).json(result);
  res.json(result);
});

app.post("/api/image/smart", async (req, res) => {
  const { prompt } = req.body || {};
  if (!prompt) return res.status(400).json({ ok: false, error: "Prompt required" });
  const result = await imageUnified(prompt);
  if (!result.ok) return res.status(502).json(result);
  res.json({
    ok: true,
    provider: result.provider,
    source: result.source,
    url: result.url,
    candidates: result.candidates,
    query: result.query,
    pageURL: null,
  });
});

// ---------- Past papers proxy routes ----------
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
  try {
    const r = await fetchT(target);
    res.json({ status: r.status, url: target });
  } catch (e) { res.status(502).json({ error: e.message }); }
});

app.get("/api/fetch-url", async (req, res) => {
  const target = req.query.url;
  if (!/^https?:\/\//i.test(target || "")) return res.status(400).json({ error: "Invalid URL" });
  try {
    const r = await fetchT(target);
    const body = await r.text();
    res.json({ status: r.status, bytes: body.length, body: body.slice(0, 8000) });
  } catch (e) { res.status(502).json({ error: e.message }); }
});

const PORT = process.env.PORT || 10000;
app.listen(PORT, () => console.log(`Astral Forge Proxy live on port ${PORT}`));