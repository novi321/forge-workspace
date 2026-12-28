/* Astral Forge Proxy — FAST TRUE STREAMING (backtick-free for mobile copy/paste)
 * Uses Gemini 3.5 Flash Lite (:streamGenerateContent?alt=sse) + Pixabay (IMG_KEY_PIXABAY).
 */
const express = require("express");
const cors = require("cors");

const app = express();
app.use(cors());
app.use(express.json({ limit: "10mb" }));

const GEMINI = {
  url: "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
  streamUrl: "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:streamGenerateContent?alt=sse",
  key: process.env.AI_KEY_1 || "",
};

const PIXABAY = {
  url: "https://pixabay.com/api/",
  key: process.env.IMG_KEY_PIXABAY || "",
};

async function fetchT(url, opts, ms) {
  const options = opts || {};
  const timeout = ms || 25000;
  const ctrl = new AbortController();
  const id = setTimeout(function () { ctrl.abort(); }, timeout);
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
      return txt ? role + ": " + String(txt).slice(0, 1200) : "";
    })
    .filter(Boolean)
    .join("\n");
}

function healthHandler(_req, res) {
  res.json({
    ok: true,
    mode: "STREAMING",
    model: "gemini-3.5-flash-lite",
    geminiConfigured: Boolean(GEMINI.key),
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

async function askGemini(prompt, system, images) {
  if (!GEMINI.key) throw new Error("AI_KEY_1 missing in Render Environment");
  const body = {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: "user", parts: buildUserParts(prompt, images) }],
    generationConfig: { temperature: 0.4, maxOutputTokens: 2048 },
  };
  const r = await fetchT(
    GEMINI.url,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": GEMINI.key,
      },
      body: JSON.stringify(body),
    },
    30000
  );
  const raw = await r.text();
  let j = {};
  try { j = JSON.parse(raw); } catch (_e) {}
  if (!r.ok) {
    const msg =
      (j.error && j.error.message) ||
      j.message ||
      raw.slice(0, 200) ||
      "HTTP " + r.status;
    throw new Error("Gemini HTTP " + r.status + ": " + msg);
  }
  const cand = j.candidates && j.candidates[0];
  const parts = (cand && cand.content && cand.content.parts) || [];
  const text = parts
    .map(function (x) { return (x && x.text) || ""; })
    .filter(function (t) { return t.trim(); })
    .join("")
    .trim();
  if (!text) {
    const reason = (cand && cand.finishReason) || "unknown";
    throw new Error("Empty Gemini response (finishReason: " + reason + ")");
  }
  return { text: text, usage: j.usageMetadata || null };
}

// ---------- FAST JSON: /api/ai ----------
app.post("/api/ai", async function (req, res) {
  const b = req.body || {};
  const userText = b.prompt || b.message || "";
  if (!userText) return res.status(400).json({ ok: false, error: "Empty prompt" });
  const hist = historyToText(b.history || []);
  const fullPrompt = (hist ? hist + "\n" : "") + userText;
  const sysPrompt =
    b.system ||
    "You are Forge AI. Use valid LaTeX ($...$ and $$...$$) for math. Be clear and concise.";
  try {
    const out = await askGemini(fullPrompt, sysPrompt, b.images || []);
    res.json({ ok: true, provider: "gemini_1", text: out.text, usage: out.usage });
  } catch (e) {
    console.error("[/api/ai error]", e.message);
    res.status(502).json({ ok: false, error: e.message });
  }
});

// ---------- TRUE ZERO-BUFFER STREAMING: /api/chat (NDJSON) ----------
app.post("/api/chat", async function (req, res) {
  const b = req.body || {};
  const userText = b.message || b.prompt || "";
  const thinking = b.thinking !== false;
  if (!userText) return res.status(400).json({ ok: false, error: "Empty message" });

  res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("X-Accel-Buffering", "no");
  if (typeof res.flushHeaders === "function") res.flushHeaders();

  let closed = false;
  const ctrl = new AbortController();
  req.on("close", function () {
    closed = true;
    ctrl.abort();
  });
  function send(obj) {
    if (!closed && !res.writableEnded) {
      try { res.write(JSON.stringify(obj) + "\n"); } catch (_e) {}
    }
  }

  if (!GEMINI.key) {
    send({ type: "error", text: "AI_KEY_1 missing in Render Environment" });
    send({ type: "done" });
    return res.end();
  }

  const hist = historyToText(b.history || []);
  const sysPrompt =
    b.system ||
    "You are Forge AI. Use valid LaTeX ($...$ and $$...$$) for math. Be clear and concise.";
  const fullPrompt = (hist ? hist + "\n" : "") + "User: " + userText;

  // Real thoughts stream directly via part.thought from Gemini thinkingConfig

  try {
    const upstream = await fetch(GEMINI.streamUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": GEMINI.key,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: sysPrompt }] },
        contents: [{ role: "user", parts: buildUserParts(fullPrompt, b.images || []) }],
        generationConfig: {
          temperature: 0.4,
          maxOutputTokens: 3072,
          thinkingConfig: { includeThoughts: thinking },
        },
      }),
      signal: ctrl.signal,
    });

    if (!upstream.ok || !upstream.body) {
      const raw = await upstream.text().catch(function () { return ""; });
      let j = {};
      try { j = JSON.parse(raw); } catch (_e) {}
      const msg = (j.error && j.error.message) || raw.slice(0, 200) || "HTTP " + upstream.status;
      throw new Error("Gemini HTTP " + upstream.status + ": " + msg);
    }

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

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line || line.indexOf("data:") !== 0) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === "[DONE]") continue;
        let json;
        try { json = JSON.parse(payload); } catch (_e) { continue; }
        if (json.usageMetadata) usage = json.usageMetadata;
        const cand = json.candidates && json.candidates[0];
        const parts = (cand && cand.content && cand.content.parts) || [];
        for (let p = 0; p < parts.length; p++) {
          const chunk = parts[p] && parts[p].text;
          if (!chunk) continue;
          if (parts[p].thought) {
            send({ type: "thinking", text: chunk });
          } else {
            sentAny = true;
            send({ type: "answer", text: chunk });
          }
        }
      }
    }

    if (!sentAny && !closed) {
      send({ type: "error", text: "Empty response from model" });
    }
    send({ type: "done", usage: usage, provider: "gemini_1" });
  } catch (e) {
    if (!closed) {
      console.error("[/api/chat error]", e.message);
      send({ type: "error", text: e.message });
      send({ type: "done" });
    }
  }
  if (!res.writableEnded) res.end();
});

// ---------- IMAGE: Pixabay (IMG_KEY_PIXABAY) ----------
async function runPixabay(prompt) {
  if (!PIXABAY.key) throw new Error("IMG_KEY_PIXABAY missing in Render Environment");
  const cleaned =
    String(prompt)
      .replace(
        /^(please\s+)?(generate|create|make|draw|show|find|get)?\s*(an?|the)?\s*(image|photo|picture|pic|illustration|drawing)?\s*(of|for|showing)?\s*/i,
        ""
      )
      .trim() || String(prompt);
  const url =
    PIXABAY.url +
    "?key=" +
    encodeURIComponent(PIXABAY.key) +
    "&q=" +
    encodeURIComponent(cleaned) +
    "&image_type=photo&per_page=6&safesearch=true";
  const r = await fetchT(url, { method: "GET" }, 15000);
  const raw = await r.text();
  let j = {};
  try { j = JSON.parse(raw); } catch (_e) {}
  if (!r.ok) {
    throw new Error("Pixabay HTTP " + r.status + ": " + raw.slice(0, 160));
  }
  const hits = (j.hits || [])
    .map(function (h) { return h.largeImageURL; })
    .filter(Boolean);
  if (!hits.length) throw new Error("No Pixabay hits for: " + cleaned);
  return {
    url: hits[0],
    candidates: hits.slice(1).map(function (u) { return { url: u }; }),
    query: cleaned,
  };
}

async function handleImage(req, res) {
  const prompt = (req.body && req.body.prompt) || "";
  if (!prompt) return res.status(400).json({ ok: false, error: "Prompt required" });
  try {
    const r = await runPixabay(prompt);
    res.json({
      ok: true,
      source: "pixabay",
      provider: "pixabay",
      url: r.url,
      candidates: r.candidates,
      query: r.query,
    });
  } catch (e) {
    console.error("[/api/image error]", e.message);
    res.status(502).json({ ok: false, error: e.message });
  }
}
app.post("/api/image", handleImage);
app.post("/api/image/smart", handleImage);

// ---------- Safe URL Fetcher for Forge CLI ----------
function isPrivateHost(hostname) {
  const h = String(hostname || "").toLowerCase();
  if (!h || h === "localhost" || h.endsWith(".local") || h.endsWith(".internal") || h === "::1" || h === "0.0.0.0") return true;
  const m = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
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

// ---------- Past papers proxy routes ----------
app.get("/api/papers/chuka", async function (req, res) {
  const q = req.query.q || "calculus";
  try {
    const r = await fetchT("https://repository.chuka.ac.ke/server/api/discover/search/objects?query=" + encodeURIComponent(q) + "&size=10");
    res.json(await r.json());
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
});

app.get("/api/papers/oai", async function (req, res) {
  const base = String(req.query.base || "https://karuspace.karu.ac.ke/oai/request");
  try {
    const r = await fetchT(base + "?verb=ListRecords&metadataPrefix=oai_dc");
    const xml = await r.text();
    res.setHeader("Content-Type", "application/xml; charset=utf-8");
    res.send(xml);
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
});

app.get("/api/papers/strathmore", async function (req, res) {
  const target = String(req.query.url || "https://su-plus.strathmore.edu/");
  if (!/^https?:\/\//i.test(target)) return res.status(400).json({ error: "Invalid url" });
  try {
    const r = await fetchT(target);
    const html = await r.text();
    const matches = html.matchAll(/href=["']([^"']+\.pdf(?:\?[^"']*)?)["']/gi);
    const pdfs = Array.from(new Set(Array.from(matches).map(function (m) {
      try { return new URL(m[1], target).href; } catch (_e) { return m[1]; }
    })));
    res.json({ ok: true, count: pdfs.length, pdfs: pdfs });
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
});

app.get("/api/papers/pdf", async function (req, res) {
  const pdfUrl = String(req.query.url || "").trim();
  if (!/^https?:\/\//i.test(pdfUrl)) return res.status(400).json({ error: "Invalid PDF URL" });
  try {
    const r = await fetchT(pdfUrl, {}, 25000);
    if (!r.ok) return res.status(502).json({ error: "PDF HTTP " + r.status });
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length < 4 || buf.subarray(0, 4).toString("ascii") !== "%PDF") {
      return res.status(422).json({ error: "Not a valid PDF" });
    }
    res.setHeader("Content-Type", "application/pdf");
    res.send(buf);
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
});

const PORT = process.env.PORT || 10000;
app.listen(PORT, function () {
  console.log("Astral Forge Proxy STREAMING live on port " + PORT);
});
