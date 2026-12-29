/* Forge Studio - CLI, Gallery, Memory (Silent persistence; zero provider names in UI) */
(function () {
  "use strict";

  const CFG = {
    proxy: "https://forge-proxy.onrender.com",
    agentBase: "https://forge-argent.onrender.com",
    storeBase: "https://astral-technologies-default-rtdb.firebaseio.com/forge_workspace",
    mediaName: "iiu9xncx",
    mediaPreset: "novi_uploads",
    mediaFolder: "forge_workspace",
  };

  const LS = {
    gallery: "forge_gallery_v2",
    memory: "forge_search_memory_v2",
    cliFiles: "forge_cli_files_v2",
    checkpoints: "forge_cli_cp_v2",
    cmdHistory: "forge_cli_hist_v2",
  };

  const DEFAULT_FILES = {
    "index.html": `<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8" />\n  <meta name="viewport" content="width=device-width,initial-scale=1" />\n  <title>Forge Project</title>\n  <script src="https://cdn.tailwindcss.com"><\/script>\n  <link rel="stylesheet" href="./styles.css" />\n</head>\n<body class="bg-slate-950 text-white min-h-screen flex items-center justify-center p-6">\n  <main class="max-w-md w-full rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-xl">\n    <h1 class="text-2xl font-bold mb-2">Forge CLI Workspace</h1>\n    <p class="text-slate-400 text-sm mb-4">Run <code>lint</code>, <code>fix</code>, or <code>ai build a dashboard</code> in the terminal.</p>\n    <button id="runBtn" class="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 font-semibold text-sm">Run Check</button>\n    <p id="status" class="mt-3 text-emerald-400 text-sm"></p>\n  </main>\n  <script src="./app.js"><\/script>\n</body>\n</html>\n`,
    "styles.css": `body { font-family: ui-sans-serif, system-ui, sans-serif; }\n`,
    "app.js": `document.getElementById("runBtn")?.addEventListener("click", () => {\n  const el = document.getElementById("status");\n  if (el) el.textContent = "Working at " + new Date().toLocaleTimeString();\n});\n`,
    "script.py": `def solve_quadratic(a, b, c):\n    d = b**2 - 4*a*c\n    if d < 0:\n        return None\n    return ((-b + d**0.5) / (2*a), (-b - d**0.5) / (2*a))\n\nprint(solve_quadratic(1, -3, 2))\n`,
    "server.js": `import express from "express";\nconst app = express();\napp.get("/health", (_req, res) => res.json({ ok: true }));\napp.listen(3000);\n`,
    "App.vue": `<script setup>\nimport { ref } from 'vue';\nconst count = ref(0);\n<\/script>\n<template>\n  <button @click="count++">Count: {{ count }}</button>\n</template>\n`,
    "hello.php": `<?php\n$items = ["Forge", "CLI", "PHP"];\necho "Running PHP " . PHP_VERSION . "\n";\necho "Stack: " . implode(" + ", $items) . "\n";\n?>\n`,
    "query.sql": `CREATE TABLE IF NOT EXISTS tasks (id INTEGER PRIMARY KEY, title TEXT, done INT);\nINSERT INTO tasks (title, done) VALUES ('Build UI', 1), ('Run WASM', 0);\nSELECT * FROM tasks;\n`,
  };

  const readLS = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
  const writeLS = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const notify = (msg) => { if (typeof window.toast === "function") window.toast(msg); };

  function loadJSZip() {
    if (window.JSZip) return Promise.resolve(window.JSZip);
    return new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js";
      s.onload = () => res(window.JSZip);
      s.onerror = rej;
      document.head.appendChild(s);
    });
  }

  /* Live MathJax 3 (tex-svg.js) auto-typesetter */
  function ensureMathJax() {
    if (window.MathJax?.typesetPromise) return;
    window.MathJax = {
      tex: {
        inlineMath: [["$", "$"], ["\\(", "\\)"]],
        displayMath: [["$$", "$$"], ["\\[", "\\]"]],
        processEscapes: true,
        processEnvironments: true,
        tags: "none",
      },
      svg: { fontCache: "global" },
      startup: { typeset: true },
    };
    const s = document.createElement("script");
    s.async = true;
    s.src = "https://cdn.jsdelivr.net/npm/mathjax@3/es5/tex-svg.js";
    document.head.appendChild(s);
    let timer = null;
    new MutationObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(() => window.MathJax?.typesetPromise?.().catch(() => {}), 350);
    }).observe(document.body, { childList: true, subtree: true });
  }

  /* Silent persistence helpers */
  async function remoteGet(path) {
    try { const r = await fetch(`${CFG.storeBase}/${path}.json`); return r.ok ? await r.json() : null; } catch { return null; }
  }
  async function remotePut(path, data) {
    try { await fetch(`${CFG.storeBase}/${path}.json`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }); } catch {}
  }
  async function uploadAsset(fileOrBlob, filename) {
    const fd = new FormData();
    fd.append("file", fileOrBlob, filename || "asset");
    fd.append("upload_preset", CFG.mediaPreset);
    fd.append("folder", CFG.mediaFolder);
    const r = await fetch(`https://api.cloudinary.com/v1_1/${CFG.mediaName}/auto/upload`, { method: "POST", body: fd });
    if (!r.ok) throw new Error("Upload failed");
    const j = await r.json();
    return {
      url: j.secure_url,
      format: (j.format || (filename || "").split(".").pop() || "FILE").toUpperCase(),
      isImage: j.resource_type === "image" || /\.(png|jpe?g|webp|gif)$/i.test(filename || ""),
    };
  }

  /* Gallery storage: AI photos (with prompt), uploaded photos, uploaded files */
  function getGallery() { return readLS(LS.gallery, []); }
  function recordGalleryItem(item) {
    if (!item || !item.url) return;
    const list = getGallery();
    if (list.some((x) => x.url === item.url && x.kind === item.kind)) return;
    const entry = {
      id: uid(),
      kind: item.kind || (item.isImage ? "upload-photo" : "file"), // "ai-photo" | "upload-photo" | "file"
      name: item.name || "Untitled",
      prompt: item.prompt || "",
      url: item.url,
      format: item.format || (item.isImage ? "IMG" : "FILE"),
      isImage: Boolean(item.isImage),
      ts: Date.now(),
    };
    list.unshift(entry);
    writeLS(LS.gallery, list.slice(0, 200));
    remotePut(`gallery/${entry.id}`, entry);
  }

  /* Memory storage: holds user's search results */
  function getMemories() { return readLS(LS.memory, []); }
  function recordSearchResult(item) {
    if (!item || (!item.title && !item.snippet && !item.url)) return;
    const list = getMemories();
    if (item.url && list.some((x) => x.url === item.url)) return;
    const entry = {
      id: uid(),
      title: String(item.title || "Search Result").slice(0, 160),
      snippet: String(item.snippet || "").slice(0, 320),
      url: String(item.url || ""),
      query: String(item.query || "").slice(0, 120),
      ts: Date.now(),
    };
    list.unshift(entry);
    writeLS(LS.memory, list.slice(0, 200));
    remotePut(`search_memory/${entry.id}`, entry);
  }

  /* Silently capture AI generated images & search results from network responses */
  const origFetch = window.fetch.bind(window);
  window.fetch = async function (...args) {
    const res = await origFetch(...args);
    try {
      const reqUrl = typeof args[0] === "string" ? args[0] : (args[0]?.url || "");
      if (reqUrl.includes("/api/image/smart") || reqUrl.includes("/api/image")) {
        const clone = res.clone();
        clone.json().then((j) => {
          let prompt = "";
          try {
            const body = args[1]?.body;
            if (typeof body === "string") {
              const parsed = JSON.parse(body);
              prompt = parsed.prompt || parsed.query || parsed.message || "";
            }
          } catch {}
          const imgs = j?.images || j?.results || (j?.url ? [j] : []);
          imgs.slice(0, 4).forEach((im, idx) => {
            const u = typeof im === "string" ? im : (im?.url || im?.src || im?.secure_url);
            if (u) recordGalleryItem({ kind: "ai-photo", name: prompt ? prompt.slice(0, 48) : `AI Photo ${idx + 1}`, prompt, url: u, format: "AI", isImage: true });
          });
        }).catch(() => {});
      }
      if (reqUrl.includes("/api/chat") || reqUrl.includes("/api/ai")) {
        const body = args[1]?.body;
        if (typeof body === "string") {
          try {
            const parsed = JSON.parse(body);
            const q = parsed.message || parsed.prompt || "";
            if (q && q.length > 2) {
              const clone = res.clone();
              clone.text().then((txt) => {
                txt.split("\n").forEach((line) => {
                  if (!line.trim().startsWith("{")) return;
                  try {
                    const obj = JSON.parse(line);
                    if (obj.type === "search" && Array.isArray(obj.results)) {
                      obj.results.forEach((sr) => recordSearchResult({ title: sr.title, snippet: sr.snippet || sr.description, url: sr.url || sr.link, query: q }));
                    }
                  } catch {}
                });
              }).catch(() => {});
            }
          } catch {}
        }
      }
    } catch {}
    return res;
  };

  /* Silently capture uploaded photos & files from composer file inputs */
  document.addEventListener("change", (e) => {
    const inp = e.target;
    if (!inp || inp.tagName !== "INPUT" || inp.type !== "file") return;
    if (inp.id === "fsGalUpload") return;
    Array.from(inp.files || []).forEach(async (f) => {
      const isImg = /^image\//i.test(f.type);
      try {
        const up = await uploadAsset(f, f.name);
        recordGalleryItem({ kind: isImg ? "upload-photo" : "file", name: f.name, prompt: "", url: up.url, format: up.format, isImage: isImg });
      } catch {
        // Silent local fallback for images
        if (isImg) {
          const reader = new FileReader();
          reader.onload = () => recordGalleryItem({ kind: "upload-photo", name: f.name, prompt: "", url: reader.result, format: "IMG", isImage: true });
          reader.readAsDataURL(f);
        }
      }
    });
  }, true);

  /* AI helper */
  async function askAI(prompt, system) {
    const r = await origFetch(`${CFG.proxy}/api/ai`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: prompt,
        prompt,
        system,
        messages: [{ role: "system", content: system }, { role: "user", content: prompt }],
      }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || `Request failed (${r.status})`);
    return j.text || j.reply || j.answer || j.response || j.choices?.[0]?.message?.content || "";
  }

  
  function detectBuildStage(fullText) {
    const matches = [...String(fullText || "").matchAll(/```([a-zA-Z0-9_+#.-]*)(?::([^\n]+))?/g)];
    if (!matches.length) return "Thinking...";
    const last = matches[matches.length - 1];
    const lang = (last[1] || "").toLowerCase();
    const fname = (last[2] || "").trim().toLowerCase();
    if (lang === "html" || fname.endsWith(".html")) return "Building HTML...";
    if (lang === "css" || fname.endsWith(".css")) return "Building CSS...";
    if (["js", "javascript", "ts", "jsx", "tsx"].includes(lang) || fname.endsWith(".js") || fname.endsWith(".ts")) return "Building JS...";
    if (["py", "python"].includes(lang) || fname.endsWith(".py")) return "Building Python...";
    if (lang === "php" || fname.endsWith(".php")) return "Building PHP...";
    if (lang === "sql" || fname.endsWith(".sql")) return "Building SQL...";
    return "Building " + (fname || lang || "code") + "...";
  }

  async function askAIStream(prompt, system) {
    const liveEl = document.getElementById("fsLiveCode");
    const statusEl = document.getElementById("fsBuildStatus");
    if (liveEl) liveEl.textContent = "";
    if (statusEl) statusEl.textContent = "Connecting...";
    const codeTab = document.querySelector('[data-ctab="code"]');
    let full = "";
    let lastStage = "";
    try {
      const r = await origFetch(`${CFG.proxy}/api/ai/stream`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: prompt, prompt, system, mode: "standard" }),
      });
      if (!r.ok || !r.body) throw new Error("no_stream");
      const reader = r.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() || "";
        for (const ln of lines) {
          if (!ln.startsWith("data:")) continue;
          const raw = ln.slice(5).trim();
          if (!raw || raw === "[DONE]") continue;
          try {
            const j = JSON.parse(raw);
            if (typeof j.text === "string") full += j.text;
            else if (typeof j.delta === "string") full += j.delta;
          } catch {}
        }
        if (liveEl) { liveEl.textContent = full; liveEl.scrollTop = liveEl.scrollHeight; }
        const st = detectBuildStage(full);
        if (statusEl) statusEl.textContent = st;
        if (st !== lastStage && st.startsWith("Building ")) {
          lastStage = st;
          cliLog(st, "warn");
        }
      }
      if (!full.trim()) throw new Error("empty_stream");
      if (statusEl) statusEl.textContent = "Done";
      return full;
    } catch {
      const txt = await askAI(prompt, system);
      if (liveEl) { liveEl.textContent = txt; liveEl.scrollTop = liveEl.scrollHeight; }
      if (statusEl) statusEl.textContent = "Done";
      return txt;
    }
  }

  /* Mount Modals */
  let cliFiles = readLS(LS.cliFiles, null) || { ...DEFAULT_FILES };
  let activeFile = Object.keys(cliFiles)[0] || "index.html";
  let cmdHistory = readLS(LS.cmdHistory, []);
  let histIdx = cmdHistory.length;
  let galFilter = "all";

  function mountModals() {
    if (document.getElementById("fsCliModal")) return;
    document.body.insertAdjacentHTML("beforeend", `
      <!-- FORGE CLI MODAL -->
      <div class="fs-modal" id="fsCliModal">
        <div class="fs-head">
          <div class="fs-title">Forge CLI <span class="fs-pill">HTML | CSS | JS | Py | PHP | SQL | Vue | Node</span></div>
          <div style="display:flex;gap:6px">
            <button class="fs-btn" id="fsCliCp">Checkpoint</button>
            <label class="fs-btn" style="cursor:pointer">Import ZIP<input type="file" id="fsCliImport" accept=".zip" hidden /></label>
            <button class="fs-btn primary" id="fsCliZip">Export</button>
            <button class="fs-btn" id="fsCliClose">Close</button>
          </div>
        </div>
        <div class="fs-tabs fs-cli-tabs-mobile">
          <button class="fs-btn active" data-ctab="term">Terminal</button>
          <button class="fs-btn" data-ctab="code">Code</button>
          <button class="fs-btn" data-ctab="files">Files</button>
          <button class="fs-btn" data-ctab="preview">Preview</button>
          <button class="fs-btn" data-ctab="editor">Editor</button>
        </div>
        <div class="fs-cli-shell">
                    <div class="fs-cli-pane hidden-m fs-cli-code-pane" id="fsPaneCode">
            <div class="fs-cli-pane-head" style="display:flex;align-items:center;justify-content:space-between;gap:8px">
              <span>Live Code Stream</span>
              <span id="fsBuildStatus" style="font-size:11px;font-weight:700;padding:2px 8px;border-radius:999px;background:rgba(59,130,246,.18);color:#93c5fd">Idle</span>
            </div>
            <pre id="fsLiveCode" style="margin:0;padding:12px;flex:1;overflow:auto;background:#07090e;color:#e2e8f0;font-family:'JetBrains Mono',monospace;font-size:12.5px;line-height:1.5;white-space:pre-wrap;word-break:break-word">// Live code will stream here while Forge builds...</pre>
          </div>
<div class="fs-cli-pane hidden-m" id="fsPaneFiles">
            <div class="fs-cli-pane-head"><span>Files</span><button class="fs-btn" style="padding:2px 7px;font-size:10px" id="fsCliAdd">+ New</button></div>
            <div class="fs-cli-files" id="fsCliFiles"></div>
          </div>
          <div class="fs-cli-pane" id="fsPaneTerm">
            <div class="fs-cli-pane-head"><span>Terminal</span><span id="fsCliActive">index.html</span></div>
            <div class="fs-cli-out" id="fsCliOut"></div>
            <div class="fs-cli-quick">
              <button data-cmd="help">help</button>
              <button data-cmd="ls">ls</button>
              <button data-cmd="run">run</button>
              <button data-cmd="python script.py">py</button>
              <button data-cmd="php hello.php">php</button>
              <button data-cmd="sql query.sql">sql</button>
              <button data-cmd="serve">serve</button>
              <button data-cmd="lint">lint</button>
              <button data-cmd="fix">fix</button>
              <button data-cmd="agent">agent</button>
              <button data-cmd="crew">crew</button>
              <button data-cmd="clear">clear</button>
            </div>
            <div class="fs-cli-input-row">
              <span class="fs-cli-prompt">forge&gt;</span>
              <input class="fs-cli-in" id="fsCliIn" placeholder="Type command or ai <task>..." autocomplete="off" />
              <button class="fs-btn primary" id="fsCliRun">Run</button>
            </div>
          </div>
          <div class="fs-cli-pane hidden-m" id="fsPaneRight">
            <div class="fs-cli-pane-head"><span id="fsRightLabel">Live Preview</span><button class="fs-btn" style="padding:2px 7px;font-size:10px" id="fsToggleRight">Editor</button></div>
            <iframe class="fs-cli-preview" id="fsCliPreview" sandbox="allow-scripts allow-modals"></iframe>
            <textarea class="fs-cli-editor" id="fsCliEditor" style="display:none"></textarea>
          </div>
        </div>
      </div>

      <!-- GALLERY MODAL -->
      <div class="fs-modal" id="fsGalModal">
        <div class="fs-head">
          <div class="fs-title">Gallery</div>
          <div style="display:flex;gap:6px">
            <label class="fs-btn primary" style="cursor:pointer">Add File<input type="file" id="fsGalUpload" multiple hidden /></label>
            <button class="fs-btn" id="fsGalClose">Close</button>
          </div>
        </div>
        <div class="fs-body">
          <div class="fs-toolbar">
            <input class="fs-input" id="fsGalSearch" placeholder="Search photos, prompts, or files..." />
            <button class="fs-btn active" data-gf="all">All</button>
            <button class="fs-btn" data-gf="ai-photo">AI Photos</button>
            <button class="fs-btn" data-gf="upload-photo">Uploads</button>
            <button class="fs-btn" data-gf="file">Files</button>
          </div>
          <div class="fs-gal-grid" id="fsGalGrid"></div>
        </div>
      </div>

      <!-- MEMORY MODAL (Search Results) -->
      <div class="fs-modal" id="fsMemModal">
        <div class="fs-head">
          <div class="fs-title">Memory <span class="fs-pill">Search Results</span></div>
          <button class="fs-btn" id="fsMemClose">Close</button>
        </div>
        <div class="fs-body">
          <div class="fs-toolbar">
            <input class="fs-input" id="fsMemSearch" placeholder="Search saved results..." />
            <button class="fs-btn danger" id="fsMemClear">Clear All</button>
          </div>
          <div class="fs-mem-list" id="fsMemList"></div>
        </div>
      </div>
    `);

    bindUI();
  }

  function cliLog(txt, cls = "") {
    const out = document.getElementById("fsCliOut");
    if (!out) return;
    const d = document.createElement("div");
    d.className = "fs-cli-line " + cls;
    d.textContent = txt;
    out.appendChild(d);
    out.scrollTop = out.scrollHeight;
  }

  function renderCliFiles() {
    const box = document.getElementById("fsCliFiles");
    if (!box) return;
    box.innerHTML = "";
    Object.keys(cliFiles).sort().forEach((name) => {
      const b = document.createElement("button");
      b.className = "fs-cli-file" + (name === activeFile ? " active" : "");
      b.textContent = name;
      b.onclick = () => {
        activeFile = name;
        document.getElementById("fsCliActive").textContent = name;
        document.getElementById("fsCliEditor").value = cliFiles[name];
        renderCliFiles();
      };
      box.appendChild(b);
    });
    document.getElementById("fsCliEditor").value = cliFiles[activeFile] || "";
    document.getElementById("fsCliActive").textContent = activeFile;
  }

  function runPreview() {
    const iframe = document.getElementById("fsCliPreview");
    if (!iframe) return;
    let html = cliFiles["index.html"] || `<!DOCTYPE html><html><body style="background:#090b10;color:#e2e8f0;font-family:monospace;padding:16px"><pre>${esc(cliFiles[activeFile] || "")}</pre></body></html>`;
    if (cliFiles["styles.css"]) html = html.replace(/<link[^>]*styles\.css[^>]*>/i, `<style>${cliFiles["styles.css"]}</style>`);
    if (cliFiles["app.js"]) html = html.replace(/<script[^>]*app\.js[^>]*><\/script>/i, `<script>${cliFiles["app.js"]}<\/script>`);
    iframe.srcdoc = html;
    cliLog("Preview updated.", "ok");
  }

  function lintFiles() {
    const errs = [];
    for (const [n, c] of Object.entries(cliFiles)) {
      if (n.endsWith(".js") && !n.includes("server.js")) {
        try { new Function(c); } catch (e) { errs.push(`${n}: ${e.message}`); }
      }
      if (n.endsWith(".html")) {
        if (!/<!DOCTYPE html>/i.test(c)) errs.push(`${n}: missing <!DOCTYPE html>`);
        if (!/<\/html>/i.test(c)) errs.push(`${n}: missing </html>`);
      }
      if (n.endsWith(".py")) {
        if (c.split("(").length !== c.split(")").length) errs.push(n + ": unbalanced parentheses");
        if (c.split(String.fromCharCode(10)).some((l) => l.startsWith(String.fromCharCode(9) + " "))) errs.push(n + ": mixed tabs and spaces");
      }
    }
    if (!errs.length) cliLog(`0 issues across ${Object.keys(cliFiles).length} files.`, "ok");
    else { errs.forEach((e) => cliLog("BUG | " + e, "err")); cliLog("Run `fix` to repair automatically.", "warn"); }
    return errs;
  }


  /* Lazy-loaded in-browser WASM runtimes (zero redirect, loaded on first use) */
  let _pyodidePromise = null;
  let _sqlDb = null;
  let _sqlModPromise = null;
  let _phpModPromise = null;

  function loadScriptOnce(src) {
    return new Promise((res, rej) => {
      if (document.querySelector(`script[src="${src}"]`)) return res();
      const s = document.createElement("script");
      s.src = src;
      s.onload = res;
      s.onerror = () => rej(new Error("Failed to load " + src));
      document.head.appendChild(s);
    });
  }

  async function runPythonCode(code) {
    if (!_pyodidePromise) {
      cliLog("Loading Python runtime (first time only, ~5-10s)...", "warn");
      _pyodidePromise = (async () => {
        await loadScriptOnce("https://cdn.jsdelivr.net/pyodide/v0.27.5/full/pyodide.js");
        return await window.loadPyodide({ indexURL: "https://cdn.jsdelivr.net/pyodide/v0.27.5/full/" });
      })();
    }
    const py = await _pyodidePromise;
    let outBuf = "";
    py.setStdout({ batched: (s) => { outBuf += s + "\n"; } });
    py.setStderr({ batched: (s) => { outBuf += "[stderr] " + s + "\n"; } });
    try { await py.loadPackagesFromImports(code); } catch {}
    const res = await py.runPythonAsync(code);
    if (outBuf.trim()) cliLog(outBuf.trimEnd(), "ok");
    if (res !== undefined && res !== null && String(res).trim()) cliLog(String(res), "ok");
    if (!outBuf.trim() && (res === undefined || res === null)) cliLog("Python finished (no output).", "ok");
  }

  async function runPhpCode(code) {
    if (!_phpModPromise) {
      cliLog("Loading PHP runtime (first time only, ~5-10s)...", "warn");
      _phpModPromise = import("https://cdn.jsdelivr.net/npm/php-wasm/PhpWeb.mjs");
    }
    const mod = await _phpModPromise;
    const PhpWeb = mod.PhpWeb || mod.default;
    const php = new PhpWeb();
    let out = "";
    php.addEventListener("output", (e) => { out += (e.detail || []).join(""); });
    php.addEventListener("error", (e) => { out += "[stderr] " + (e.detail || []).join(""); });
    await php.ready;
    const src = /^<\?php/i.test(code.trim()) ? code : "<?php\n" + code;
    await php.run(src);
    cliLog(out.trim() || "PHP finished (no output).", "ok");
  }

  async function runSqlQuery(sql) {
    if (!_sqlModPromise) {
      cliLog("Loading SQLite runtime (first time only)...", "warn");
      _sqlModPromise = (async () => {
        await loadScriptOnce("https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.12.0/sql-wasm.js");
        return await window.initSqlJs({ locateFile: (f) => "https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.12.0/" + f });
      })();
    }
    const SQL = await _sqlModPromise;
    if (!_sqlDb) _sqlDb = new SQL.Database();
    const results = _sqlDb.exec(sql);
    if (!results.length) {
      cliLog("SQL executed (0 result rows).", "ok");
      return;
    }
    results.forEach((r) => {
      const header = r.columns.join(" | ");
      const sep = r.columns.map((c) => "-".repeat(Math.max(c.length, 3))).join("-+-");
      const rows = r.values.map((row) => row.join(" | ")).join("\n");
      cliLog(header + "\n" + sep + "\n" + rows, "ok");
    });
  }

  function buildCombinedHtml() {
    let html = cliFiles["index.html"] || `<!DOCTYPE html><html><body style="background:#090b10;color:#e2e8f0;font-family:monospace;padding:16px"><pre>${esc(cliFiles[activeFile] || "")}</pre></body></html>`;
    if (cliFiles["styles.css"]) html = html.replace(/<link[^>]*styles\.css[^>]*>/i, `<style>${cliFiles["styles.css"]}</style>`);
    if (cliFiles["app.js"]) html = html.replace(/<script[^>]*app\.js[^>]*><\/script>/i, `<script>${cliFiles["app.js"]}<\/script>`);
    return html;
  }

  async function packageLastZip() {
    try {
      const JSZip = await loadJSZip();
      const zip = new JSZip();
      Object.entries(cliFiles).forEach(([k, v]) => zip.file(k, v));
      window.__forgeLastZip = await zip.generateAsync({ type: "blob" });
    } catch {}
  }

  function parseAndSaveBlocks(reply) {
    const saved = [];
    const fenceRe = /```([\w.+-]*)\s*\n([\s\S]*?)```/g;
    let m;
    while ((m = fenceRe.exec(String(reply || ""))) !== null) {
      const lang = (m[1] || "").toLowerCase();
      let body = m[2] || "";
      let fname = "";
      const first = body.split("\n")[0] || "";
      const cm = first.match(/^(?:\/\/|#|<!--|\/\*)\s*([\w./-]+\.[a-z0-9]+)\s*(?:-->|\*\/)?\s*$/i);
      if (cm) {
        fname = cm[1].replace(/^\.?\//, "");
        body = body.split("\n").slice(1).join("\n").trim() + "\n";
      } else {
        if (lang === "html" || /<!doctype html>/i.test(body)) fname = "index.html";
        else if (lang === "css") fname = "styles.css";
        else if (lang === "js" || lang === "javascript") fname = "app.js";
        else if (lang === "py" || lang === "python") fname = "script.py";
        else if (lang === "php") fname = "hello.php";
        else if (lang === "sql") fname = "query.sql";
      }
      if (fname && body.trim()) {
        cliFiles[fname] = body;
        activeFile = fname;
        saved.push(fname);
      }
    }
    if (saved.length) {
      writeLS(LS.cliFiles, cliFiles);
      renderCliFiles();
      runPreview();
      packageLastZip();
    }
    return saved;
  }

  async function execCommand(raw) {
    const line = String(raw || "").trim();
    if (!line) return;
    if (cmdHistory[cmdHistory.length - 1] !== line) cmdHistory.push(line);
    cmdHistory = cmdHistory.slice(-50);
    writeLS(LS.cmdHistory, cmdHistory);
    histIdx = cmdHistory.length;
    cliLog(`forge> ${line}`, "cmd");
    const [rawCmd, ...rest] = line.split(/\s+/);
    const cmd = (rawCmd || "").toLowerCase();
    const arg = rest.join(" ");
    try {
      if (cmd === "clear") { document.getElementById("fsCliOut").innerHTML = ""; return; }
      if (cmd === "help") {
        cliLog("Commands:\n  ls, cat <file>, touch <file>, rm <file>\n  run               live preview inside CLI\n  serve             open built site in instant live tab\n  python <file.py>  run real Python (WASM)\n  py <code>         run inline Python\n  php <file.php>    run real PHP (WASM)\n  sql <file|query>  run real SQLite (WASM)\n  lint, fix         check bugs / AI auto-fix\n  fetch <url>       fetch live URL\n  agent <task>      run 28-tool Forge Agent\n  crew <task>       run 3-agent builder crew\n  ai <task>         quick coding reply\n  zip, clear", "ok");
        return;
      }
      if (cmd === "ls") { cliLog(Object.keys(cliFiles).sort().map((k) => `${k} (${cliFiles[k].length}B)`).join("\n")); return; }
      if (cmd === "cat") { if (!(arg in cliFiles)) return cliLog("File not found: " + arg, "err"); cliLog(cliFiles[arg]); return; }
      if (cmd === "touch") { if (!arg) return cliLog("Usage: touch <file>", "warn"); if (!(arg in cliFiles)) cliFiles[arg] = ""; activeFile = arg; writeLS(LS.cliFiles, cliFiles); renderCliFiles(); cliLog("Created " + arg, "ok"); return; }
      if (cmd === "rm") { if (!(arg in cliFiles)) return cliLog("File not found: " + arg, "err"); delete cliFiles[arg]; activeFile = Object.keys(cliFiles)[0] || ""; writeLS(LS.cliFiles, cliFiles); renderCliFiles(); cliLog("Removed " + arg, "warn"); return; }
      if (cmd === "run" || cmd === "build") { runPreview(); return; }
      if (cmd === "serve" || cmd === "open") {
        runPreview();
        const blob = new Blob([buildCombinedHtml()], { type: "text/html" });
        const url = URL.createObjectURL(blob);
        cliLog("Live site ready (in-browser Blob URL): " + url, "ok");
        window.open(url, "_blank", "noopener");
        return;
      }
      if (cmd === "python" || cmd === "py") {
        if (!arg) return cliLog("Usage: python script.py  OR  py print(2+2)", "warn");
        const code = (arg in cliFiles) ? cliFiles[arg] : arg;
        await runPythonCode(code);
        return;
      }
      if (cmd === "php") {
        if (!arg) return cliLog("Usage: php hello.php  OR  php echo 2+2;", "warn");
        const cleaned = arg.replace(/^-r\s+/, "").replace(/^["']|["']$/g, "");
        const code = (arg in cliFiles) ? cliFiles[arg] : cleaned;
        await runPhpCode(code);
        return;
      }
      if (cmd === "sql" || cmd === "sqlite") {
        if (!arg) return cliLog("Usage: sql query.sql  OR  sql SELECT * FROM tasks;", "warn");
        const code = (arg in cliFiles) ? cliFiles[arg] : arg;
        await runSqlQuery(code);
        return;
      }
      if (cmd === "lint") { lintFiles(); return; }
      if (cmd === "zip") {
        const JSZip = await loadJSZip();
        const zip = new JSZip();
        Object.entries(cliFiles).forEach(([k, v]) => zip.file(k, v));
        const blob = await zip.generateAsync({ type: "blob" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "forge-project.zip";
        a.click();
        cliLog("Downloaded forge-project.zip", "ok");
        return;
      }
      if (cmd === "fetch") {
        if (!/^https?:\/\//i.test(arg)) return cliLog("Usage: fetch https://example.com", "warn");
        const r = await origFetch(`${CFG.proxy}/api/fetch-url?url=${encodeURIComponent(arg)}`);
        const j = await r.json();
        if (!r.ok) return cliLog(j.error || "Fetch failed", "err");
        cliLog(`HTTP ${j.status} | ${j.bytes}B\n${String(j.body).slice(0, 1200)}`, "ok");
        return;
      }
      if (cmd === "fix") {
        const errs = lintFiles();
        cliLog(`Analyzing ${activeFile}...`);
        const reply = await askAI(`Fix all bugs in ${activeFile}. Issues: ${errs.join("; ") || "audit carefully"}. Return ONLY the fixed code.\n\n${cliFiles[activeFile] || ""}`, "You are Forge CLI, a senior engineer. Return clean corrected code only.");
        const cleaned = reply.replace(/^```[\w-]*\n?/, "").replace(/\n?```$/, "").trim();
        if (cleaned) {
          const cps = readLS(LS.checkpoints, []);
          cps.unshift({ ts: Date.now(), file: activeFile, files: { ...cliFiles } });
          writeLS(LS.checkpoints, cps.slice(0, 15));
          cliFiles[activeFile] = cleaned + "\n";
          writeLS(LS.cliFiles, cliFiles);
          renderCliFiles();
          runPreview();
          cliLog(`Fixed ${activeFile} (checkpoint saved).`, "ok");
        }
        return;
      }
      if (cmd === "agent") {
        if (!arg) {
          cliLog("Checking Forge Agent status...");
          const hr = await origFetch(`${CFG.agentBase}/health`);
          const hj = await hr.json().catch(() => ({}));
          if (!hr.ok || !hj.ok) return cliLog("Forge Agent offline (" + hr.status + ")", "err");
          cliLog(`Forge Agent ready (28 tools). Usage: agent <task>`, "ok");
          return;
        }
        cliLog("Forge Agent running (may take 10-30s)...", "warn");
        const r = await origFetch(`${CFG.agentBase}/api/agent`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prompt: arg, session_id: "forge-cli" }),
        });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.ok) return cliLog("Failed, try again.", "err");
        (j.events || []).forEach((ev) => {
          if (ev.type === "tool_call") cliLog(`  -> ${ev.data?.name || "tool"}`, "warn");
        });
        cliLog(j.answer || "Completed.", "ai");
        return;
      }
      const buildPromptSys = [
        "You are Forge CLI, a senior full-stack engineer built by Astral Technologies.",
        "NEVER invent fake CLI commands like forge init or forge deploy. Output complete runnable files directly using ```lang:filename blocks.",
        "If the task is a website, web app, landing page, dashboard, UI, game, or tool: ALWAYS output index.html, styles.css, app.js as fenced code blocks.",
        "For Python-only tasks, output script.py. For PHP, hello.php. For SQL, query.sql.",
        "On the FIRST line inside each code block, write a filename comment, e.g. // app.js or <!-- index.html -->.",
        "No prose or explanations outside code blocks."
      ].join(" ");
      if (cmd === "crew" || cmd === "team") {
        if (!arg) return cliLog("Usage: crew <build task>", "warn");
        cliLog("Builder crew running (Architect -> Coder -> Reviewer)...", "warn");
        const r = await origFetch(`${CFG.agentBase}/api/team`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ task: arg, session_id: "forge-crew" }),
        });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.ok) {
          cliLog("Switching to fast builder...", "warn");
          const rep = await askAIStream(`Active file: ${activeFile}\nFiles: ${Object.keys(cliFiles).join(", ")}\nTask: ${arg}`, buildPromptSys);
          const created = parseAndSaveBlocks(rep);
          if (created.length) {
            cliLog("Created/updated: " + created.join(", "), "ok");
            cliLog("Preview updated & ZIP packaged (type `zip` to download).", "ok");
            const prevTab = document.querySelector('[data-ctab="preview"]');
            if (prevTab && window.innerWidth < 768) prevTab.click();
          } else {
            cliLog(rep, "ai");
          }
          return;
        }
        if (j.plan) cliLog("[Architect]\n" + String(j.plan).slice(0, 1200), "ok");
        const coderOut = j.implementation || j.code || "";
        if (coderOut) cliLog("[Coder]\n" + String(coderOut).slice(0, 3000), "ai");
        if (j.review) cliLog("[Reviewer]\n" + String(j.review).slice(0, 1500), "ok");
        if (!j.plan && !coderOut && !j.review) cliLog(JSON.stringify(j, null, 2).slice(0, 2500), "ai");
        return;
      }
      if (cmd === "ai" || /^(build|create|make|design|code|write)\b/i.test(line)) {
        const task = cmd === "ai" ? arg : line;
        if (!task) return cliLog("Usage: ai <task>", "warn");
        cliLog("Building...");
        const _ct = document.querySelector('[data-ctab="code"]');
        const rep = await askAIStream(`Active file: ${activeFile}\nFiles: ${Object.keys(cliFiles).join(", ")}\nTask: ${task}`, buildPromptSys);
        const created = parseAndSaveBlocks(rep);
        if (created.length) {
          cliLog("Created/updated: " + created.join(", "), "ok");
          cliLog("Preview updated & ZIP packaged (type `zip` to download).", "ok");
          const prevTab = document.querySelector('[data-ctab="preview"]');
          if (prevTab && window.innerWidth < 768) prevTab.click();
        } else {
          cliLog(rep, "ai");
        }
        return;
      }
      cliLog("Working...");
      const rep = await askAI(line, "You are Forge CLI built by Astral Technologies. Be concise and helpful.");
      cliLog(rep, "ai");
    } catch (e) {
      cliLog("Failed, try again.", "err");
    }
  }

  function renderGallery() {
    const grid = document.getElementById("fsGalGrid");
    if (!grid) return;
    const q = (document.getElementById("fsGalSearch")?.value || "").toLowerCase();
    const list = getGallery().filter((x) => {
      if (galFilter !== "all" && x.kind !== galFilter) return false;
      if (q && !(`${x.name} ${x.prompt} ${x.format}`.toLowerCase().includes(q))) return false;
      return true;
    });
    if (!list.length) {
      grid.innerHTML = `<div class="fs-empty">No items yet. Generated photos, uploaded photos, and files will appear here automatically.</div>`;
      return;
    }
    const labelMap = { "ai-photo": "AI Photo", "upload-photo": "Upload", "file": "File" };
    grid.innerHTML = list.map((it) => `
      <div class="fs-gal-card">
        ${it.isImage ? `<img class="fs-gal-thumb" src="${esc(it.url)}" loading="lazy" alt="${esc(it.name)}" />` : `<div class="fs-gal-thumb">${esc(it.format || "FILE")}</div>`}
        <div class="fs-gal-meta">
          <span class="fs-gal-tag">${esc(labelMap[it.kind] || "Item")}</span>
          <div class="fs-gal-name" title="${esc(it.name)}">${esc(it.name)}</div>
          ${it.prompt ? `<div class="fs-gal-sub">${esc(it.prompt)}</div>` : ""}
          <div class="fs-gal-acts">
            <a href="${esc(it.url)}" target="_blank" rel="noopener">Open</a>
            <button data-gdel="${esc(it.id)}">Remove</button>
          </div>
        </div>
      </div>
    `).join("");
    grid.querySelectorAll("[data-gdel]").forEach((b) => {
      b.onclick = () => {
        writeLS(LS.gallery, getGallery().filter((x) => x.id !== b.dataset.gdel));
        renderGallery();
      };
    });
  }

  function renderMemory() {
    const box = document.getElementById("fsMemList");
    if (!box) return;
    const q = (document.getElementById("fsMemSearch")?.value || "").toLowerCase();
    const list = getMemories().filter((m) => !q || `${m.title} ${m.snippet} ${m.query}`.toLowerCase().includes(q));
    if (!list.length) {
      box.innerHTML = `<div class="fs-empty">No saved search results yet. Searches made in Forge will be stored here.</div>`;
      return;
    }
    box.innerHTML = list.map((m) => `
      <div class="fs-mem-card">
        <div class="fs-mem-head">
          <div class="fs-mem-title">${esc(m.title)}</div>
          <button class="fs-btn danger" style="padding:3px 8px;font-size:10.5px" data-mdel="${esc(m.id)}">Delete</button>
        </div>
        ${m.snippet ? `<div class="fs-mem-snip">${esc(m.snippet)}</div>` : ""}
        <div class="fs-mem-foot">
          ${m.url ? `<a href="${esc(m.url)}" target="_blank" rel="noopener">${esc(m.url)}</a>` : `<span>${esc(m.query)}</span>`}
          <span>${new Date(m.ts || Date.now()).toLocaleDateString()}</span>
        </div>
      </div>
    `).join("");
    box.querySelectorAll("[data-mdel]").forEach((b) => {
      b.onclick = () => {
        writeLS(LS.memory, getMemories().filter((x) => x.id !== b.dataset.mdel));
        renderMemory();
      };
    });
  }

  function bindUI() {
    const show = (id) => document.getElementById(id)?.classList.add("open");
    const hide = (id) => document.getElementById(id)?.classList.remove("open");

    document.getElementById("fsCliClose").onclick = () => { const m = document.getElementById("fsCliModal"); if (m) m.style.display = ""; hide("fsCliModal"); document.body.classList.remove("cli-open"); };
    document.getElementById("fsGalClose").onclick = () => hide("fsGalModal");
    document.getElementById("fsMemClose").onclick = () => hide("fsMemModal");

    document.getElementById("fsCliZip").onclick = () => execCommand("zip");
    document.getElementById("fsCliImport")?.addEventListener("change", async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      try {
        const JSZip = await loadJSZip();
        const z = await JSZip.loadAsync(f);
        let n = 0;
        for (const [name, entry] of Object.entries(z.files)) {
          if (entry.dir || /\.(png|jpe?g|gif|webp|pdf|mp4|mp3)$/i.test(name)) continue;
          cliFiles[name] = await entry.async("string");
          n++;
        }
        writeLS(LS.cliFiles, cliFiles);
        activeFile = Object.keys(cliFiles)[0] || "index.html";
        renderCliFiles();
        runPreview();
        cliLog(`Imported ${n} files from ${f.name}`, "ok");
      } catch {
        cliLog("Failed, try again.", "err");
      }
      e.target.value = "";
    });
    document.getElementById("fsCliCp").onclick = () => {
      const cps = readLS(LS.checkpoints, []);
      cps.unshift({ ts: Date.now(), file: activeFile, files: { ...cliFiles } });
      writeLS(LS.checkpoints, cps.slice(0, 15));
      cliLog("Checkpoint saved.", "ok");
    };
    document.getElementById("fsCliAdd").onclick = () => {
      const name = prompt("New filename (e.g. page.html, app.js, model.py):");
      if (!name) return;
      if (!(name in cliFiles)) cliFiles[name] = "";
      activeFile = name;
      writeLS(LS.cliFiles, cliFiles);
      renderCliFiles();
    };
    let showEd = false;
    document.getElementById("fsToggleRight").onclick = (e) => {
      showEd = !showEd;
      document.getElementById("fsCliPreview").style.display = showEd ? "none" : "block";
      document.getElementById("fsCliEditor").style.display = showEd ? "block" : "none";
      document.getElementById("fsRightLabel").textContent = showEd ? "Code Editor" : "Live Preview";
      e.target.textContent = showEd ? "Preview" : "Editor";
      if (!showEd) runPreview();
    };
    document.getElementById("fsCliEditor").addEventListener("input", (e) => {
      cliFiles[activeFile] = e.target.value;
      writeLS(LS.cliFiles, cliFiles);
    });
    const runNow = () => {
      const inp = document.getElementById("fsCliIn");
      const v = inp.value;
      inp.value = "";
      execCommand(v);
    };
    document.getElementById("fsCliRun").onclick = runNow;
    document.getElementById("fsCliIn").addEventListener("keydown", (e) => {
      if (e.key === "Enter") runNow();
      if (e.key === "ArrowUp" && histIdx > 0) { histIdx--; e.target.value = cmdHistory[histIdx] || ""; }
      if (e.key === "ArrowDown") { histIdx = Math.min(cmdHistory.length, histIdx + 1); e.target.value = cmdHistory[histIdx] || ""; }
    });
    document.querySelectorAll(".fs-cli-quick button").forEach((b) => { b.onclick = () => execCommand(b.dataset.cmd); });

    // Mobile CLI tab switching
    document.querySelectorAll("[data-ctab]").forEach((btn) => {
      btn.onclick = () => {
        document.querySelectorAll("[data-ctab]").forEach((x) => x.classList.remove("active"));
        btn.classList.add("active");
        const tab = btn.dataset.ctab;
        document.getElementById("fsPaneTerm").classList.toggle("hidden-m", tab !== "term");
        const cp = document.getElementById("fsPaneCode");
        if (cp) cp.classList.toggle("hidden-m", tab !== "code");
        document.getElementById("fsPaneFiles").classList.toggle("hidden-m", tab !== "files");
        document.getElementById("fsPaneRight").classList.toggle("hidden-m", tab !== "preview" && tab !== "editor");
        if (tab === "preview") {
          showEd = false;
          document.getElementById("fsCliPreview").style.display = "block";
          document.getElementById("fsCliEditor").style.display = "none";
          document.getElementById("fsRightLabel").textContent = "Live Preview";
          runPreview();
        } else if (tab === "editor") {
          showEd = true;
          document.getElementById("fsCliPreview").style.display = "none";
          document.getElementById("fsCliEditor").style.display = "block";
          document.getElementById("fsRightLabel").textContent = "Code Editor";
        }
      };
    });

    // Gallery filters & upload
    document.getElementById("fsGalSearch").addEventListener("input", renderGallery);
    document.querySelectorAll("[data-gf]").forEach((b) => {
      b.onclick = () => {
        document.querySelectorAll("[data-gf]").forEach((x) => x.classList.remove("active"));
        b.classList.add("active");
        galFilter = b.dataset.gf;
        renderGallery();
      };
    });
    document.getElementById("fsGalUpload").addEventListener("change", async (e) => {
      const files = Array.from(e.target.files || []);
      for (const f of files) {
        const isImg = /^image\//i.test(f.type);
        try {
          const up = await uploadAsset(f, f.name);
          recordGalleryItem({ kind: isImg ? "upload-photo" : "file", name: f.name, url: up.url, format: up.format, isImage: isImg });
        } catch {
          notify("Could not upload " + f.name);
        }
      }
      renderGallery();
      e.target.value = "";
    });

    // Memory search & clear
    document.getElementById("fsMemSearch").addEventListener("input", renderMemory);
    document.getElementById("fsMemClear").onclick = () => {
      writeLS(LS.memory, []);
      remotePut("search_memory", null);
      renderMemory();
    };

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") ["fsCliModal", "fsGalModal", "fsMemModal"].forEach(hide);
    });
  }

  /* Silently pull persisted gallery & memory once in background */
  async function hydrateSilently() {
    const g = await remoteGet("gallery");
    if (g && typeof g === "object") {
      const map = new Map();
      getGallery().forEach((x) => map.set(x.url, x));
      Object.values(g).forEach((x) => { if (x && x.url) map.set(x.url, x); });
      writeLS(LS.gallery, Array.from(map.values()).sort((a, b) => (b.ts || 0) - (a.ts || 0)).slice(0, 200));
    }
    const m = await remoteGet("search_memory");
    if (m && typeof m === "object") {
      const map = new Map();
      getMemories().forEach((x) => map.set(x.id, x));
      Object.values(m).forEach((x) => { if (x && x.id) map.set(x.id, x); });
      writeLS(LS.memory, Array.from(map.values()).sort((a, b) => (b.ts || 0) - (a.ts || 0)).slice(0, 200));
    }
  }

  window.ForgeStudio = {
    openCLI() {
      mountModals();
      const m = document.getElementById("fsCliModal");
      if (!m) return;
      m.classList.add("open");
      m.style.display = "flex";
      m.style.zIndex = "99999";
      document.body.classList.add("cli-open");
      try { renderCliFiles(); } catch {}
      try { runPreview(); } catch {}
      const out = document.getElementById("fsCliOut");
      if (out && !out.children.length) {
        cliLog("Forge CLI ready. Type `help` for commands or `ai <task>` to build.", "ok");
      }
    },
    openGallery() {
      mountModals();
      document.getElementById("fsGalModal").classList.add("open");
      renderGallery();
    },
    openMemory() {
      mountModals();
      document.getElementById("fsMemModal").classList.add("open");
      renderMemory();
    },
    recordGalleryItem,
    recordSearchResult,
  };

  function boot() {
    ensureMathJax();
    mountModals();
    hydrateSilently();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();