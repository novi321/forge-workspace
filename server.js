/* Astral Forge Proxy — 7 Text AIs + 6 Image AIs Failover Engine
 * Zero hardcoded secrets: all API keys live in Render Environment Variables.
 */
const express = require("express");
const cors = require("cors");
const fetch = require("node-fetch");

const app = express();
app.use(cors());
app.use(express.json({ limit: "2mb" }));
app.use(express.static("."));

// ---------- 7 TEXT AI PROVIDERS (Failover Chain) ----------
const TEXT_PROVIDERS = [
  {
    name: "groq",
    url: "https://api.groq.com/openai/v1/chat/completions",
    key: process.env.AI_KEY_1,
    model: "llama-3.3-70b-versatile",
    openaiFormat: true,
  },
  {
    name: "gemini",
    url: "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent",
    key: process.env.AI_KEY_2,
    model: "gemini-2.0-flash",
    openaiFormat: false,
  },
  {
    name: "openrouter",
    url: "https://openrouter.ai/api/v1/chat/completions",
    key: process.env.AI_KEY_3,
    model: "meta-llama/llama-3.3-70b-instruct:free",
    openaiFormat: true,
  },
  {
    name: "mistral",
    url: "https://api.mistral.ai/v1/chat/completions",
    key: process.env.AI_KEY_4,
    model: "mistral-large-latest",
    openaiFormat: true,
  },
  {
    name: "together",
    url: "https://api.together.xyz/v1/chat/completions",
    key: process.env.AI_KEY_5,
    model: "meta-llama/Llama-3.3-70B-Instruct-Turbo",
    openaiFormat: true,
  },
  {
    name: "deepseek",
    url: "https://api.deepseek.com/chat/completions",
    key: process.env.AI_KEY_6,
    model: "deepseek-chat",
    openaiFormat: true,
  },
  {
    name: "openai",
    url: "https://api.openai.com/v1/chat/completions",
    key: process.env.AI_KEY_7,
    model: "gpt-4o-mini",
    openaiFormat: true,
  },
];

// ---------- 6 IMAGE AI PROVIDERS (Failover Chain) ----------
const IMAGE_PROVIDERS = [
  {
    name: "edenai",
    type: "eden",
    url: "https://api.edenai.run/v3/images/generations",
    key: process.env.IMG_KEY_EDEN,
  },
  {
    name: "deepai",
    type: "deepai",
    url: "https://api.deepai.org/api/text2img",
    key: process.env.IMG_KEY_DEEPAI,
  },
  {
    name: "renderful",
    type: "openai_img",
    url: "https://api.renderful.ai/v1/images/generations",
    key: process.env.IMG_KEY_RENDERFUL,
    model: "flux-schnell",
  },
  {
    name: "freeai",
    type: "openai_img",
    url: "https://api.free.ai/v1/images/generations",
    key: process.env.IMG_KEY_FREEAI,
    model: "flux",
  },
  {
    name: "cloudflare",
    type: "cloudflare",
    url: "https://api.cloudflare.com/client/v4/accounts/me/ai/run/@cf/black-forest-labs/flux-1-schnell",
    key: process.env.IMG_KEY_CF,
  },
  {
    name: "pixabay",
    type: "pixabay",
    url: "https://pixabay.com/api/",
    key: process.env.IMG_KEY_PIXABAY,
  },
];

// ---------- HELPERS ----------
async function fetchWithTimeout(url, options = {}, timeoutMs = 25000) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    return res;
  } finally {
    clearTimeout(id);
  }
}

// ---------- ROUTES ----------
app.get("/health", (_req, res) => {
  res.json({
    ok: true,
    textProviders: TEXT_PROVIDERS.map((p) => ({ name: p.name, configured: !!p.key })),
    imageProviders: IMAGE_PROVIDERS.map((p) => ({ name: p.name, configured: !!p.key })),
  });
});

// Unified Text AI
app.post("/api/ai", async (req, res) => {
  const { message, prompt, system, messages } = req.body || {};
  const userText =
    message ||
    prompt ||
    (Array.isArray(messages) ? messages.find((m) => m.role === "user")?.content : "") ||
    "";
  const sysPrompt =
    system ||
    "You are Astral Exam Hub AI Tutor. Use valid LaTeX ($...$ and $$...$$) for math.";

  if (!userText) return res.status(400).json({ ok: false, error: "Empty prompt" });

  const errors = [];
  for (const p of TEXT_PROVIDERS) {
    if (!p.key) {
      errors.push({ provider: p.name, error: "missing key" });
      continue;
    }
    try {
      let url = p.url;
      let headers = { "Content-Type": "application/json" };
      let body;

      if (p.openaiFormat) {
        headers.Authorization = `Bearer ${p.key}`;
        body = {
          model: p.model,
          messages: [
            { role: "system", content: sysPrompt },
            { role: "user", content: userText },
          ],
          temperature: 0.4,
        };
      } else {
        // Gemini
        url = `${p.url}?key=${p.key}`;
        body = {
          systemInstruction: { parts: [{ text: sysPrompt }] },
          contents: [{ role: "user", parts: [{ text: userText }] }],
          generationConfig: { temperature: 0.4 },
        };
      }

      const r = await fetchWithTimeout(url, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        throw new Error(j.error?.message || j.message || `HTTP ${r.status}`);
      }

      let text = "";
      if (p.openaiFormat) {
        text = j.choices?.[0]?.message?.content || "";
      } else {
        text = j.candidates?.[0]?.content?.parts?.map((x) => x.text).join("") || "";
      }
      if (!text.trim()) throw new Error("Empty response from provider");

      return res.json({ ok: true, provider: p.name, text });
    } catch (e) {
      errors.push({ provider: p.name, error: e.message });
    }
  }
  res.status(502).json({ ok: false, error: "All 7 text AI providers failed", errors });
});

// Unified Image AI
app.post("/api/image", async (req, res) => {
  const { prompt } = req.body || {};
  if (!prompt) return res.status(400).json({ ok: false, error: "Prompt required" });

  const errors = [];
  for (const p of IMAGE_PROVIDERS) {
    if (!p.key) {
      errors.push({ provider: p.name, error: "missing key" });
      continue;
    }
    try {
      let url = p.url;
      let headers = {};
      let body;
      let imageUrl = null;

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
      } else if (p.type === "pixabay") {
        url = `${p.url}?key=${p.key}&q=${encodeURIComponent(prompt)}&image_type=illustration&per_page=3`;
        headers = {};
        body = null;
      }

      const r = await fetchWithTimeout(
        url,
        {
          method: body ? "POST" : "GET",
          headers,
          body: body ? (typeof body === "string" ? body : JSON.stringify(body)) : undefined,
        },
        30000
      );
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error?.message || j.detail || `HTTP ${r.status}`);

      if (p.type === "eden") imageUrl = j.data?.[0]?.url || j.images?.[0];
      else if (p.type === "deepai") imageUrl = j.output_url;
      else if (p.type === "openai_img") imageUrl = j.data?.[0]?.url;
      else if (p.type === "cloudflare") imageUrl = j.result?.image ? `data:image/png;base64,${j.result.image}` : null;
      else if (p.type === "pixabay") imageUrl = j.hits?.[0]?.largeImageURL;

      if (!imageUrl) throw new Error("No image URL returned");

      return res.json({ ok: true, provider: p.name, url: imageUrl });
    } catch (e) {
      errors.push({ provider: p.name, error: e.message });
    }
  }
  res.status(502).json({ ok: false, error: "All 6 image providers failed", errors });
});

// Past Papers Proxy Routes
app.get("/api/papers/chuka", async (req, res) => {
  const q = req.query.q || "calculus";
  try {
    const r = await fetchWithTimeout(
      `https://repository.chuka.ac.ke/server/api/discover/search/objects?query=${encodeURIComponent(q)}&size=10`
    );
    res.json(await r.json());
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
});

app.get("/api/papers/oai", async (_req, res) => {
  try {
    const r = await fetchWithTimeout(
      `https://repository.karatina.ac.ke/oai/request?verb=ListRecords&metadataPrefix=oai_dc&set=collections`
    );
    res.json(await r.json());
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
});

app.get("/api/papers/strathmore", async (req, res) => {
  const target = req.query.url || "https://su-plus.strathmore.edu/";
  try {
    const r = await fetchWithTimeout(target);
    res.json({ status: r.status, url: target });
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
});

const PORT = process.env.PORT || 10000;
app.listen(PORT, () => console.log(`Astral Forge Proxy live on port ${PORT}`));
