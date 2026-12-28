/* Astral Forge Proxy — CLEAN TESTING MODE (backtick-free for safe mobile copy/paste)
 * 1 Gemini key (AI_KEY_1) + Pixabay (IMG_KEY_PIXABAY).
 * Uses Node built-in fetch (no node-fetch) and no express.static(".").
 */
const express = require("express");
const cors = require("cors");

const app = express();
app.use(cors());
app.use(express.json({ limit: "2mb" }));

const GEMINI = {
  url: "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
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
    .map(function (h) {
      const role = h && h.role === "user" ? "User" : "Assistant";
      const txt =
        (h && h.text) ||
        (h && h.content) ||
        (h && h.parts && h.parts[0] && h.parts[0].text) ||
        "";
      return txt ? role + ": " + txt : "";
    })
    .filter(Boolean)
    .join("\n");
}

// ---------- HEALTH (/health and /api/health) ----------
function healthHandler(_req, res) {
  res.json({
    ok: true,
    mode: "TESTING",
    geminiConfigured: Boolean(GEMINI.key),
    pixabayConfigured: Boolean(PIXABAY.key),
  });
}
app.get("/health", healthHandler);
app.get("/api/health", healthHandler);

// ---------- GEMINI HELPER ----------
async function askGemini(prompt, system) {
  if (!GEMINI.key) throw new Error("AI_KEY_1 missing in Render Environment");
  const body = {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: { temperature: 0.4 },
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
  try {
    j = JSON.parse(raw);
  } catch (_e) {}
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

// ---------- TEXT: /api/ai ----------
app.post("/api/ai", async function (req, res) {
  const b = req.body || {};
  const userText = b.prompt || b.message || "";
  if (!userText) return res.status(400).json({ ok: false, error: "Empty prompt" });
  const hist = historyToText(b.history || []);
  const fullPrompt = (hist ? hist + "\n" : "") + userText;
  const sysPrompt =
    b.system ||
    "You are Forge AI. Use valid LaTeX ($...$ and $$...$$) for math. Be clear and helpful.";
  try {
    const out = await askGemini(fullPrompt, sysPrompt);
    res.json({ ok: true, provider: "gemini_1", text: out.text, usage: out.usage });
  } catch (e) {
    console.error("[/api/ai error]", e.message);
    res.status(502).json({ ok: false, error: e.message });
  }
});

// ---------- STREAMING: /api/chat (NDJSON) ----------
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
  req.on("close", function () { closed = true; });
  function send(obj) {
    if (!closed && !res.writableEnded) {
      try { res.write(JSON.stringify(obj) + "\n"); } catch (_e) {}
    }
  }

  const hist = historyToText(b.history || []);
  const sysPrompt =
    "You are Forge AI. Use valid LaTeX ($...$ and $$...$$) for math. Be clear and helpful.";
  const fullPrompt = (hist ? hist + "\n" : "") + "User: " + userText;

  if (thinking) send({ type: "thinking", text: "Thinking..." });

  try {
    const out = await askGemini(fullPrompt, sysPrompt);
    const words = out.text.split(/(\s+)/);
    for (let i = 0; i < words.length; i++) {
      if (closed) break;
      send({ type: "answer", text: words[i] });
      await new Promise(function (resolve) { setTimeout(resolve, 4); });
    }
    send({ type: "done", usage: out.usage, provider: "gemini_1" });
  } catch (e) {
    console.error("[/api/chat error]", e.message);
    send({ type: "error", text: e.message });
    send({ type: "done" });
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
  try {
    j = JSON.parse(raw);
  } catch (_e) {}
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
  if (
    !h ||
    h === "localhost" ||
    h.endsWith(".local") ||
    h.endsWith(".internal") ||
    h === "::1" ||
    h === "0.0.0.0"
  ) {
    return true;
  }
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
  try {
    parsed = new URL(raw);
  } catch (_e) {
    return res.status(400).json({ error: "Invalid URL" });
  }
  if (!/^https?:$/i.test(parsed.protocol)) {
    return res.status(400).json({ error: "Only http/https allowed" });
  }
  if (isPrivateHost(parsed.hostname)) {
    return res.status(403).json({ error: "Private host blocked" });
  }
  try {
    const r = await fetchT(
      parsed.href,
      { headers: { "User-Agent": "ForgeCLI/1.0" } },
      12000
    );
    const body = await r.text();
    res.json({
      url: parsed.href,
      status: r.status,
      ok: r.ok,
      bytes: Buffer.byteLength(body, "utf8"),
      body: body.slice(0, 60000),
    });
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
});

// ---------- Past papers proxy routes ----------
app.get("/api/papers/chuka", async function (req, res) {
  const q = req.query.q || "calculus";
  try {
    const r = await fetchT(
      "https://repository.chuka.ac.ke/server/api/discover/search/objects?query=" +
        encodeURIComponent(q) +
        "&size=10"
    );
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
    const pdfs = Array.from(
      new Set(
        Array.from(matches).map(function (m) {
          try { return new URL(m[1], target).href; } catch (_e) { return m[1]; }
        })
      )
    );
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
  console.log("Astral Forge Proxy TESTING MODE live on port " + PORT);
});
