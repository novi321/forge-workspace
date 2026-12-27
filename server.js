/* Astral Forge Proxy — 7 Gemini 3.8-flash (parallel + failover) + Pixabay-first image chain
 * Zero hardcoded secrets: all API keys live in Render Environment Variables.
 */
const express = require("express");
const cors = require("cors");
const fetch = require("node-fetch");

const app = express();
app.use(cors());
app.use(express.json({ limit: "2mb" }));
app.use(express.static("."));

// ---------- 7 TEXT AI PROVIDERS (all Gemini 3.8-flash) ----------
const TEXT_PROVIDERS = [
  { name: "gemini_1", url: "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent", key: process.env.AI_KEY_1, model: "gemini-3.8-flash", openaiFormat: false },
  { name: "gemini_2", url: "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent", key: process.env.AI_KEY_2, model: "gemini-3.8-flash", openaiFormat: false },
  { name: "gemini_3", url: "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent", key: process.env.AI_KEY_3, model: "gemini-3.8-flash", openaiFormat: false },
  { name: "gemini_4", url: "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent", key: process.env.AI_KEY_4, model: "gemini-3.8-flash", openaiFormat: false },
  { name: "gemini_5", url: "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent", key: process.env.AI_KEY_5, model: "gemini-3.8-flash", openaiFormat: false },
  { name: "gemini_6", url: "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent", key: process.env.AI_KEY_6, model: "gemini-3.8-flash", openaiFormat: false },
  { name: "gemini_7", url: "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent", key: process.env.AI_KEY_7, model: "gemini-3.8-flash", openaiFormat: false },
];

// ---------- IMAGE PROVIDERS (Pixabay first → AI chain → Pollinations hidden) ----------
const IMAGE_PROVIDERS = [
  { name: "pixabay",      type: "pixabay",      url: "https://pixabay.com/api/",                                                                     key: process.env.IMG_KEY_PIXABAY, stock: true },
  { name: "edenai",       type: "eden",         url: "https://api.edenai.run/v3/images/generations",                                                  key: process.env.IMG_KEY_EDEN },
  { name: "deepai",       type: "deepai",       url: "https://api.deepai.org/api/text2img",                                                           key: process.env.IMG_KEY_DEEPAI },
  { name: "renderful",    type: "openai_img",   url: "https://api.renderful.ai/v1/images/generations",                                               key: process.env.IMG_KEY_RENDERFUL, model: "flux-schnell" },
  { name: "freeai",       type: "openai_img",   url: "https://api.free.ai/v1/images/generations",                                                   key: process.env.IMG_KEY_FREEAI,    model: "flux" },
  { name: "cloudflare",   type: "cloudflare",   url: "https://api.cloudflare.com/client/v4/accounts/me/ai/run/@cf/black-forest-labs/flux-1-schnell",key: process.env.IMG_KEY_CF },
  { name: "pollinations", type: "pollinations", url: "https://image.pollinations.ai/prompt/",                                                         key: "public", hidden: true },
];

async function fetchT(url, opts = {}, ms = 25000) {
  const ctrl = new AbortController();
  const id = setTimeout(() => ctrl.abort(), ms);
  try { return await fetch(url, { ...opts, signal: ctrl.signal }); }
  finally { clearTimeout(id); }
}

app.get("/health", (_req, res) => {
  res.json({
    ok: true,
    textProviders:  TEXT_PROVIDERS.map(p => ({ name: p.name, configured: !!p.key })),
    imageProviders: IMAGE_PROVIDERS.map(p => ({ name: p.name, configured: !!p.key, stock: !!p.stock, hidden: !!p.hidden })),
  });
});

// ---------- TEXT AI core (single key call) ----------
async function runTextProvider(p, userText, sysPrompt, timeoutMs) {
  const url = `${p.url}?key=${p.key}`;
  const body = {
    systemInstruction: { parts: [{ text: sysPrompt }] },
    contents: [{ role: "user", parts: [{ text: userText }] }],
    generationConfig: { temperature: 0.4 }
  };
  const r = await fetchT(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }, timeoutMs);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error?.message || j.message || `HTTP ${r.status}`);
  const text = j.candidates?.[0]?.content?.parts?.map(x => x.text).join("") || "";
  if (!text.trim()) throw new Error("Empty response");
  return { text, usage: j.usage || null };
}

// ---------- TEXT AI (parallel + failover) ----------
// Fast      → 1 key, 10s
// Standard  → 4 keys tried IN PARALLEL (first to answer wins), 20s
// Enhanced  → all 7 keys tried IN PARALLEL (first to answer wins), 32s
// This dodges per-key rate limits because at least one key has capacity.
function selectProviders(mode) {
  const configured = TEXT_PROVIDERS.filter(p => p.key);
  if (mode === "Fast")     return { list: configured.slice(0, 1), timeoutMs: 10000 };
  if (mode === "Enhanced") return { list: configured,             timeoutMs: 32000 };
  return                          { list: configured.slice(0, 4), timeoutMs: 20000 };
}

async function askRace(list, userText, sysPrompt, timeoutMs) {
  const errors = [];
  // Race in parallel — first success returns, others discarded
  const runners = list.map(p => runTextProvider(p, userText, sysPrompt, timeoutMs)
    .then(res => ({ ok: true, provider: p.name, text: res.text, usage: res.usage }))
    .catch(e => ({ ok: false, provider: p.name, error: e.message }))
  );
  const results = await Promise.all(runners);
  const winner = results.find(r => r.ok);
  if (winner) return winner;
  results.forEach(r => errors.push({ provider: r.provider, error: r.error }));
  throw { message: "All text AI providers failed", errors };
}

app.post("/api/ai", async (req, res) => {
  const { message, prompt, system, messages, mode = "Standard" } = req.body || {};
  const userText = message || prompt || (Array.isArray(messages) ? messages.find(m => m.role === "user")?.content : "") || "";
  const sysPrompt = system || "You are Astral Exam Hub AI Tutor. Use valid LaTeX ($...$ and $$...$$) for math.";
  if (!userText) return res.status(400).json({ ok: false, error: "Empty prompt" });

  const { list, timeoutMs } = selectProviders(mode);
  if (!list.length) return res.status(502).json({ ok: false, error: "No text AI providers configured", errors: [] });

  try {
    const winner = await askRace(list, userText, sysPrompt, timeoutMs);
    return res.json({ ok: true, provider: winner.provider, mode, text: winner.text, usage: winner.usage });
  } catch (err) {
    return res.status(502).json({ ok: false, error: err.message || "All text AI providers failed", mode, errors: err.errors || [] });
  }
});

app.post("/api/chat", async (req, res) => {
  const { message, history = [], mode = "Standard", thinking = true, enableSearch = false } = req.body || {};
  if (!message) return res.status(400).json({ ok: false, error: "Empty message" });

  res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();

  const send = obj => { try { res.write(JSON.stringify(obj) + "\n"); } catch {} };
  const historyStr = Array.isArray(history) && history.length
    ? history.map(h => `${h.role === "user" ? "Student" : "Tutor"}: ${h.text}`).join("\n") : "";
  const sysPrompt = "You are Astral Exam Hub AI Tutor. Use valid LaTeX ($...$ and $$...$$) for math. Be clear, accurate and helpful.";
  const fullPrompt = `${historyStr ? historyStr + "\n" : ""}Student: ${message}`;

  if (thinking) send({ type: "thinking", text: "Analyzing your request and choosing the best explanation…" });
  if (enableSearch) send({ type: "search", queries: [message], sources: [] });

  const { list, timeoutMs } = selectProviders(mode);
  if (!list.length) { send({ type: "error", text: "No text AI providers configured." }); return res.end(); }

  try {
    const winner = await askRace(list, fullPrompt, sysPrompt, timeoutMs);
    const words = winner.text.split(/(\s+)/);
    for (const w of words) {
      send({ type: "answer", text: w });
      await new Promise(r => setTimeout(r, 6));
    }
    send({ type: "done", usage: winner.usage, provider: winner.provider, mode });
  } catch (err) {
    send({ type: "error", text: err.message || "All text AI providers failed", errors: err.errors || [] });
  }
  res.end();
});

// ---------- IMAGE AI ----------
async function runPixabay(p, prompt) {
  // Clean the query: strip AI-style prefixes so Pixabay gets clean terms
  const cleaned = String(prompt)
    .replace(/^(please\s+)?(generate|create|make|draw|show|find|get)?\s*(an?|the)?\s*(image|photo|picture|pic|illustration|drawing)?\s*(of|for|showing)?\s*/i, "")
    .trim() || prompt;
  const url = `${p.url}?key=${p.key}&q=${encodeURIComponent(cleaned)}&image_type=photo&per_page=6&safesearch=true`;
  const r = await fetchT(url, { method: "GET" }, 12000);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
  const hits = (j.hits || []).map(h => h.largeImageURL).filter(Boolean);
  if (!hits.length) throw new Error(`No Pixabay hits for "${cleaned}"`);
  return { url: hits[0], candidates: hits.slice(1).map(u => ({ url: u })), query: cleaned };
}

async function runImageProvider(p, prompt) {
  if (p.type === "pixabay") return runPixabay(p, prompt);
  if (p.type === "pollinations") {
    return { url: `${p.url}${encodeURIComponent(prompt)}?width=768&height=768&nologo=true`, candidates: [] };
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
  if (p.type === "eden")         { imageUrl = j.data?.[0]?.url || j.images?.[0]; extras = (j.data || []).map(x => x?.url).filter(Boolean); }
  else if (p.type === "deepai")  imageUrl = j.output_url;
  else if (p.type === "openai_img") { imageUrl = j.data?.[0]?.url; extras = (j.data || []).map(x => x?.url).filter(Boolean); }
  else if (p.type === "cloudflare") imageUrl = j.result?.image ? `data:image/png;base64,${j.result.image}` : null;

  if (!imageUrl) throw new Error("No image URL returned");
  return { url: imageUrl, candidates: extras.map(u => ({ url: u })).filter(x => x.url !== imageUrl) };
}

// Image chain: Pixabay → AI providers in PARALLEL (first to succeed wins) → Pollinations hidden
async function imageUnified(prompt) {
  const errors = [];
  const stockProviders = IMAGE_PROVIDERS.filter(p => p.stock && p.key);
  const aiProviders = IMAGE_PROVIDERS.filter(p => !p.stock && !p.hidden && p.key);
  const hiddenProviders = IMAGE_PROVIDERS.filter(p => p.hidden);

  // 1. Pixabay first (stock — free, no AI spend)
  for (const p of stockProviders) {
    try {
      const r = await runImageProvider(p, prompt);
      return { ok: true, provider: p.name, source: "pixabay", url: r.url, candidates: r.candidates, query: r.query || prompt };
    } catch (e) { errors.push({ provider: p.name, error: e.message }); }
  }

  // 2. AI providers raced in parallel — first to succeed wins
  if (aiProviders.length) {
    const runners = aiProviders.map(p => runImageProvider(p, prompt)
      .then(r => ({ ok: true, provider: p.name, url: r.url, candidates: r.candidates }))
      .catch(e => ({ ok: false, provider: p.name, error: e.message }))
    );
    const results = await Promise.all(runners);
    const winner = results.find(r => r.ok);
    if (winner) return { ok: true, provider: winner.provider, source: "ai", url: winner.url, candidates: winner.candidates, query: prompt };
    results.forEach(r => errors.push({ provider: r.provider, error: r.error }));
  }

  // 3. Hidden fallback — try Pollinations but DO NOT return its image to user
  for (const p of hiddenProviders) {
    try { await runImageProvider(p, prompt); errors.push({ provider: p.name, error: "hidden fallback tried but discarded" }); }
    catch (e) { errors.push({ provider: p.name, error: e.message }); }
  }

  return { ok: false, error: "No AI image provider succeeded", errors };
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
