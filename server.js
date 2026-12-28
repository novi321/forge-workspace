/* Astral Forge Proxy — 6-key Gemini pool + modes + Pixabay vision verification + DuckDuckGo search */
const express = require("express");
const cors = require("cors");

const app = express();
app.use(cors());
app.use(express.json({ limit: "15mb" }));

const GEMINI = {
  url: "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
  streamUrl: "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:streamGenerateContent?alt=sse",
  keys: [
    process.env.AI_KEY_1 || "",
    process.env.AI_KEY_2 || "",
    process.env.AI_KEY_3 || "",
    process.env.AI_KEY_4 || "",
    process.env.AI_KEY_5 || "",
    process.env.AI_KEY_6 || "",
  ].filter(Boolean),
  index: 0,
};

function nextKey() {
  if (!GEMINI.keys.length) return "";
  const k = GEMINI.keys[GEMINI.index];
  GEMINI.index = (GEMINI.index + 1) % GEMINI.keys.length;
  return k;
}

const PIXABAY = {
  url: "https://pixabay.com/api/",
  key: process.env.IMG_KEY_PIXABAY || "",
};

function getMode(mode) {
  const m = String(mode || "standard").toLowerCase();
  if (m === "fast") {
    return {
      name: "fast",
      maxOutputTokens: 1200,
      timeoutMs: 15000,
      system: "Be brief and direct. Use valid LaTeX ($...$ and $$...$$). Include markdown links [Source](https://...) when citing facts.",
    };
  }
  if (m === "enhanced" || m === "research") {
    return {
      name: "enhanced",
      maxOutputTokens: 8192,
      timeoutMs: 60000,
      system: "You are Forge AI in Enhanced mode. Provide a thorough, well-structured answer with LaTeX ($...$ and $$...$$) for math and inline markdown links [Source](https://...) for citations.",
    };
  }
  return {
    name: "standard",
    maxOutputTokens: 4096,
    timeoutMs: 45000,
    system: "You are Forge AI. Use valid LaTeX ($...$ and $$...$$) for math. Be clear and complete. Use inline markdown links [Source](https://...) when citing facts or web sources.",
  };
}

async function fetchT(url, opts, ms) {
  const options = opts || {};
  const timeout = ms || 25000;
  const ctrl = new AbortController();
  const id = setTimeout(() => ctrl.abort(), timeout);
  try {
    return await fetch(url, Object.assign({}, options, { signal: ctrl.signal }));
  } finally {
    clearTimeout(id);
  }
}

function historyToText(history) {
  if (!Array.isArray(history) || !history.length) return "";
  return history
    .slice(-8)
    .map(function (h) {
      const role = h && h.role === "user" ? "User" : "Assistant";
      const txt =
        (h && h.text) ||
        (h && h.content) ||
        (h && h.parts && h.parts[0] && h.parts[0].text) ||
        "";
      return txt ? role + ": " + String(txt).slice(0, 1500) : "";
    })
    .filter(Boolean)
    .join("\n");
}

function healthHandler(_req, res) {
  res.json({
    ok: true,
    mode: "STREAMING",
    model: "gemini-3.5-flash-lite",
    keysLoaded: GEMINI.keys.length,
    geminiConfigured: GEMINI.keys.length > 0,
    pixabayConfigured: Boolean(PIXABAY.key),
  });
}
app.get("/health", healthHandler);
app.get("/api/health", healthHandler);

function buildUserParts(text, images) {
  const parts = [];
  if (text) parts.push({ text: text });
  if (Array.isArray(images)) {
    for (let i = 0; i < Math.min(images.length, 4); i++) {
      const im = images[i];
      if (im && im.data) {
        parts.push({
          inlineData: {
            mimeType: im.mimeType || "image/jpeg",
            data: im.data,
          },
        });
      }
    }
  }
  return parts;
}

function buildGenerationConfig(cfg) {
  return { maxOutputTokens: cfg.maxOutputTokens };
}

async function askGemini(prompt, system, images, modeCfg) {
  if (!GEMINI.keys.length) throw new Error("AI_KEY_1..AI_KEY_6 missing in Render Environment");
  const cfg = modeCfg || getMode("standard");

  const body = {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: "user", parts: buildUserParts(prompt, images) }],
    generationConfig: buildGenerationConfig(cfg),
  };

  let lastErr = null;
  const attempts = GEMINI.keys.length;

  for (let a = 0; a < attempts; a++) {
    const key = nextKey();
    try {
      const r = await fetchT(
        GEMINI.url,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": key,
          },
          body: JSON.stringify(body),
        },
        cfg.timeoutMs
      );
      const raw = await r.text();
      let j = {};
      try { j = JSON.parse(raw); } catch (_e) {}
      if (!r.ok) {
        const msg = (j.error && j.error.message) || j.message || raw.slice(0, 200) || "HTTP " + r.status;
        throw new Error("Gemini HTTP " + r.status + ": " + msg);
      }
      const cand = j.candidates && j.candidates[0];
      const parts = (cand && cand.content && cand.content.parts) || [];
      const text = parts.map((x) => (x && x.text) || "").filter((t) => t.trim()).join("").trim();
      if (!text) {
        const reason = (cand && cand.finishReason) || "unknown";
        throw new Error("Empty Gemini response (finishReason: " + reason + ")");
      }
      return { text, usage: j.usageMetadata || null };
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error("All Gemini keys failed");
}

/* ---------- DUCKDUCKGO SEARCH ---------- */
async function ddgInstant(q) {
  try {
    const url = "https://api.duckduckgo.com/?q=" + encodeURIComponent(q) + "&format=json&no_html=1&skip_disambig=1";
    const r = await fetchT(url, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; ForgeBot/1.0)" }
    }, 12000);
    const j = await r.json().catch(() => ({}));
    const out = [];
    if (j.AbstractText && j.AbstractURL) {
      out.push({
        title: j.Heading || q,
        snippet: j.AbstractText,
        url: j.AbstractURL,
        domain: (j.AbstractSource || new URL(j.AbstractURL).hostname)
      });
    }
    if (Array.isArray(j.Results)) {
      for (const x of j.Results.slice(0, 6)) {
        if (x.FirstURL && x.Text) out.push({
          title: x.Text.slice(0, 90),
          snippet: x.Text,
          url: x.FirstURL,
          domain: new URL(x.FirstURL).hostname
        });
      }
    }
    if (Array.isArray(j.RelatedTopics)) {
      for (const x of j.RelatedTopics.slice(0, 8)) {
        if (x.FirstURL && x.Text) out.push({
          title: x.Text.slice(0, 90),
          snippet: x.Text,
          url: x.FirstURL,
          domain: new URL(x.FirstURL).hostname
        });
        if (Array.isArray(x.Topics)) {
          for (const t of x.Topics.slice(0, 4)) {
            if (t.FirstURL && t.Text) out.push({
              title: t.Text.slice(0, 90),
              snippet: t.Text,
              url: t.FirstURL,
              domain: new URL(t.FirstURL).hostname
            });
          }
        }
      }
    }
    return out;
  } catch (e) {
    console.error("[ddgInstant]", e.message);
    return [];
  }
}

async function ddgHtml(q) {
  try {
    const url = "https://html.duckduckgo.com/html/?q=" + encodeURIComponent(q);
    const r = await fetchT(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36",
        "Accept-Language": "en-US,en;q=0.9"
      }
    }, 15000);
    const html = await r.text();
    const out = [];
    const re = /<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?<a[^>]*class="result__snippet"[^>]*>([\s\S]*?)<\/a>/gi;
    let m;
    while ((m = re.exec(html)) !== null && out.length < 10) {
      let href = m[1];
      const uddg = href.match(/[?&]uddg=([^&]+)/);
      if (uddg) href = decodeURIComponent(uddg[1]);
      if (!/^https?:\/\//i.test(href)) continue;
      const strip = (s) => s.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').trim();
      out.push({
        title: strip(m[2]).slice(0, 120),
        snippet: strip(m[3]).slice(0, 260),
        url: href,
        domain: new URL(href).hostname
      });
    }
    return out;
  } catch (e) {
    console.error("[ddgHtml]", e.message);
    return [];
  }
}

async function ddgSearch(q) {
  const instant = await ddgInstant(q);
  const html = instant.length >= 4 ? [] : await ddgHtml(q);
  const all = [...instant, ...html];
  const seen = new Set();
  const deduped = [];
  for (const r of all) {
    if (!r.url || seen.has(r.url)) continue;
    seen.add(r.url);
    deduped.push(r);
    if (deduped.length >= 8) break;
  }
  return deduped;
}

app.get("/api/search", async function (req, res) {
  const q = String(req.query.q || req.query.query || "").trim();
  if (!q) return res.status(400).json({ ok: false, error: "q required" });
  const results = await ddgSearch(q);
  res.json({ ok: true, query: q, results });
});

/* ---------- /api/ai ---------- */
app.post("/api/ai", async function (req, res) {
  const b = req.body || {};
  const userText = b.prompt || b.message || "";
  if (!userText) return res.status(400).json({ ok: false, error: "Empty prompt" });

  const cfg = getMode(b.mode);
  let sources = [];
  if (b.enableSearch) sources = await ddgSearch(userText);

  const sourceContext = sources.length
    ? "\n\nWeb search results (cite using [Title](URL)):\n" + sources.map((s, i) => `${i + 1}. ${s.title} — ${s.snippet} (${s.url})`).join("\n")
    : "";
  const hist = historyToText(b.history || []);
  const fullPrompt = (hist ? hist + "\n" : "") + userText + sourceContext;
  const sysPrompt = b.system || cfg.system;

  try {
    const out = await askGemini(fullPrompt, sysPrompt, b.images || [], cfg);
    res.json({
      ok: true,
      provider: "gemini_pool",
      mode: cfg.name,
      text: out.text,
      usage: out.usage,
      sources: sources
    });
  } catch (e) {
    console.error("[/api/ai error]", e.message);
    res.status(502).json({ ok: false, error: e.message });
  }
});

/* ---------- /api/chat (NDJSON stream) ---------- */
app.post("/api/chat", async function (req, res) {
  const b = req.body || {};
  const userText = b.message || b.prompt || "";
  if (!userText) return res.status(400).json({ ok: false, error: "Empty message" });

  const cfg = getMode(b.mode);

  res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("X-Accel-Buffering", "no");
  if (typeof res.flushHeaders === "function") res.flushHeaders();

  let closed = false;
  const ctrl = new AbortController();
  req.on("close", () => { closed = true; ctrl.abort(); });
  function send(obj) {
    if (!closed && !res.writableEnded) {
      try { res.write(JSON.stringify(obj) + "\n"); } catch (_e) {}
    }
  }

  if (!GEMINI.keys.length) {
    send({ type: "error", text: "AI_KEY_1..AI_KEY_6 missing in Render Environment" });
    send({ type: "done" });
    return res.end();
  }

  let searchSources = [];
  if (b.enableSearch) {
    searchSources = await ddgSearch(userText);
    send({ type: "search", queries: [userText], sources: searchSources });
  }

  const sourceContext = searchSources.length
    ? "\n\nWeb search results (cite using [Title](URL)):\n" + searchSources.map((s, i) => `${i + 1}. ${s.title} — ${s.snippet} (${s.url})`).join("\n")
    : "";
  const hist = historyToText(b.history || []);
  const sysPrompt = b.system || cfg.system;
  const fullPrompt = (hist ? hist + "\n" : "") + "User: " + userText + sourceContext;

  const body = {
    systemInstruction: { parts: [{ text: sysPrompt }] },
    contents: [{ role: "user", parts: buildUserParts(fullPrompt, b.images || []) }],
    generationConfig: buildGenerationConfig(cfg),
  };

  let upstream = null;
  let lastErr = null;
  const attempts = GEMINI.keys.length;

  for (let a = 0; a < attempts; a++) {
    const key = nextKey();
    try {
      const r = await fetch(GEMINI.streamUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify(body),
        signal: ctrl.signal,
      });
      if (!r.ok || !r.body) {
        const raw = await r.text().catch(() => "");
        let j = {};
        try { j = JSON.parse(raw); } catch (_e) {}
        const msg = (j.error && j.error.message) || raw.slice(0, 200) || "HTTP " + r.status;
        throw new Error("Gemini HTTP " + r.status + ": " + msg);
      }
      upstream = r;
      break;
    } catch (err) {
      lastErr = err;
      if (closed) break;
    }
  }

  if (!upstream) {
    if (!closed) {
      console.error("[/api/chat error]", lastErr && lastErr.message);
      send({ type: "error", text: (lastErr && lastErr.message) || "All Gemini keys failed" });
      send({ type: "done" });
    }
    return res.end();
  }

  try {
    const reader = upstream.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let usage = null;
    let sentAny = false;

    while (!closed) {
      const step = await reader.read();
      if (step.done) break;
      buffer += decoder.decode(step.value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line || line.indexOf("data:") !== 0) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === "[DONE]") continue;
        let json;
        try { json = JSON.parse(payload); } catch (_e) { continue; }
        if (json.usageMetadata) usage = json.usageMetadata;
        const cand = json.candidates && json.candidates[0];
        const parts = (cand && cand.content && cand.content.parts) || [];
        for (const part of parts) {
          const chunk = part && part.text;
          if (!chunk) continue;
          if (part.thought) send({ type: "thinking", text: chunk });
          else { sentAny = true; send({ type: "answer", text: chunk }); }
        }
      }
    }

    if (!sentAny && !closed) send({ type: "error", text: "Empty response from model" });
    send({ type: "done", usage, provider: "gemini_pool", mode: cfg.name, queries: [userText], sources: searchSources });
  } catch (e) {
    if (!closed) {
      console.error("[/api/chat error]", e.message);
      send({ type: "error", text: e.message });
      send({ type: "done" });
    }
  }
  if (!res.writableEnded) res.end();
});

/* ---------- PIXABAY + VISION VERIFICATION ---------- */
async function runPixabay(prompt) {
  if (!PIXABAY.key) throw new Error("IMG_KEY_PIXABAY missing in Render Environment");
  const cleaned = String(prompt || "")
    .replace(/^(please\s+)?(generate|create|make|draw|show|find|get)?\s*(an?|the)?\s*(image|photo|picture|pic|illustration|drawing)?\s*(of|for|showing)?\s*/i, "")
    .trim()
    .split(/\s+/)
    .filter((w) => !/^(a|an|the|of|for|with|and|or|to|in|on|at|by|is|are|was|were|be|been|being)$/i.test(w))
    .join(" ");

  if (!cleaned) throw new Error("Empty image query");

  const url = PIXABAY.url + "?key=" + encodeURIComponent(PIXABAY.key) + "&q=" + encodeURIComponent(cleaned) + "&image_type=photo&per_page=6&safesearch=true";
  const r = await fetchT(url, { method: "GET" }, 15000);
  const raw = await r.text();
  let j = {};
  try { j = JSON.parse(raw); } catch (_e) {}
  if (!r.ok) throw new Error("Pixabay HTTP " + r.status + ": " + raw.slice(0, 200));

  const hits = (j.hits || []).map((h) => h.largeImageURL || h.webformatURL).filter(Boolean);
  if (!hits.length) throw new Error("No Pixabay hits for: " + cleaned);

  return { url: hits[0], images: hits, candidates: hits.slice(1).map((u) => ({ url: u })), query: cleaned };
}

async function verifyImageMatchesPrompt(prompt, imageUrl) {
  if (!GEMINI.keys.length) return { match: true, score: 0.8, reason: "no-key" };
  try {
    const imgRes = await fetchT(imageUrl, {}, 12000);
    if (!imgRes.ok) return { match: true, score: 0.5, reason: "fetch-failed" };
    const buf = Buffer.from(await imgRes.arrayBuffer());
    if (buf.length > 4 * 1024 * 1024) return { match: true, score: 0.6, reason: "too-large" };
    const b64 = buf.toString("base64");
    const mime = imgRes.headers.get("content-type") || "image/jpeg";

    const body = {
      contents: [{
        role: "user",
        parts: [
          { text: `Does this image accurately match the user's description: "${prompt}"? Reply ONLY with compact JSON: {"match":true|false,"score":0-1,"reason":"short"}` },
          { inlineData: { mimeType: mime, data: b64 } },
        ],
      }],
      generationConfig: { maxOutputTokens: 200 },
    };

    const key = nextKey();
    const r = await fetchT(GEMINI.url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify(body),
    }, 15000);
    const raw = await r.text();
    let j = {};
    try { j = JSON.parse(raw); } catch {}
    const text = (((j.candidates || [])[0]?.content?.parts || []).map((p) => p.text || "").join("") || "").trim();
    const m = text.match(/\{[\s\S]*\}/);
    if (m) {
      const parsed = JSON.parse(m[0]);
      return { match: Boolean(parsed.match), score: Number(parsed.score || 0), reason: String(parsed.reason || "") };
    }
  } catch (e) {
    console.error("[verifyImageMatchesPrompt]", e.message);
  }
  return { match: true, score: 0.5, reason: "verify-failed" };
}

async function handleImage(req, res) {
  const b = req.body || {};
  const prompt = String(b.prompt || b.message || b.query || "").trim();
  if (!prompt) return res.status(400).json({ ok: false, error: "Prompt/message required" });
  try {
    const r = await runPixabay(prompt);
    let best = r.images[0];
    let bestCheck = await verifyImageMatchesPrompt(prompt, best);

    if (!bestCheck.match || bestCheck.score < 0.65) {
      for (const candidate of r.images.slice(1, 4)) {
        const chk = await verifyImageMatchesPrompt(prompt, candidate);
        if (chk.match && chk.score > bestCheck.score) {
          best = candidate;
          bestCheck = chk;
          if (bestCheck.score >= 0.8) break;
        }
      }
    }

    res.json({
      ok: true,
      source: "pixabay",
      provider: "pixabay",
      url: best,
      images: [best, ...r.images.filter((u) => u !== best)].slice(0, 6),
      candidates: r.candidates,
      query: r.query,
      verification: bestCheck,
    });
  } catch (e) {
    console.error("[/api/image error]", e.message);
    res.status(502).json({ ok: false, error: e.message });
  }
}

app.post("/api/image", handleImage);
app.post("/api/image/smart", handleImage);
app.get("/api/image", async function (req, res) {
  const prompt = String(req.query.q || req.query.prompt || "").trim();
  if (!prompt) return res.status(400).json({ ok: false, error: "q parameter required" });
  try {
    const r = await runPixabay(prompt);
    res.json({ ok: true, source: "pixabay", url: r.url, images: r.images, query: r.query });
  } catch (e) {
    res.status(502).json({ ok: false, error: e.message });
  }
});

/* ---------- Safe URL Fetcher ---------- */
function isPrivateHost(hostname) {
  const h = String(hostname || "").toLowerCase();
  if (!h || h === "localhost" || h.endsWith(".local") || h.endsWith(".internal") || h === "::1" || h === "0.0.0.0") return true;
  const m = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (m) {
    const a = Number(m[1]); const b = Number(m[2]);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
  }
  return false;
}

app.get("/api/fetch-url", async function (req, res) {
  const raw = String(req.query.url || "").trim();
  let parsed;
  try { parsed = new URL(raw); } catch (_e) { return res.status(400).json({ error: "Invalid URL" }); }
  if (!/^https?:$/i.test(parsed.protocol)) return res.status(400).json({ error: "Only http/https allowed" });
  if (isPrivateHost(parsed.hostname)) return res.status(403).json({ error: "Private host blocked" });
  try {
    const r = await fetchT(parsed.href, { headers: { "User-Agent": "ForgeCLI/1.0" } }, 12000);
    const body = await r.text();
    res.json({ url: parsed.href, status: r.status, ok: r.ok, bytes: Buffer.byteLength(body, "utf8"), body: body.slice(0, 60000) });
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
});

const PORT = process.env.PORT || 10000;
app.listen(PORT, function () {
  console.log("Astral Forge Proxy live on " + PORT);
});