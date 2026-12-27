/* Forge Studio — CLI, Gallery, Memory (silent persistence, zero provider names in UI) */
(function () {
  "use strict";
  const CFG = {
    proxy: "https://forge-proxy.onrender.com",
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
  };
  const DEFAULT_FILES = {
    "index.html": `<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8" />\n  <meta name="viewport" content="width=device-width,initial-scale=1" />\n  <title>Forge Project</title>\n  <script src="https://cdn.tailwindcss.com"><\/script>\n  <link rel="stylesheet" href="./styles.css" />\n</head>\n<body class="bg-slate-950 text-white min-h-screen flex items-center justify-center p-6">\n  <main class="max-w-md w-full rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-xl">\n    <h1 class="text-2xl font-bold mb-2">Forge CLI Workspace</h1>\n    <p class="text-slate-400 text-sm mb-4">Run <code>lint</code>, <code>fix</code>, or <code>ai build a dashboard</code> in the terminal.</p>\n    <button id="runBtn" class="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 font-semibold text-sm">Run Check</button>\n    <p id="status" class="mt-3 text-emerald-400 text-sm"></p>\n  </main>\n  <script src="./app.js"><\/script>\n</body>\n</html>\n`,
    "styles.css": `body { font-family: ui-sans-serif, system-ui, sans-serif; }\n`,
    "app.js": `document.getElementById("runBtn")?.addEventListener("click", () => {\n  const el = document.getElementById("status");\n  if (el) el.textContent = "Working at " + new Date().toLocaleTimeString();\n});\n`,
    "script.py": `def solve_quadratic(a, b, c):\n    d = b**2 - 4*a*c\n    if d < 0:\n        return None\n    return ((-b + d**0.5) / (2*a), (-b - d**0.5) / (2*a))\n\nprint(solve_quadratic(1, -3, 2))\n`,
  };
  const readLS = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
  const writeLS = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const notify = (msg) => { if (typeof window.toast === "function") window.toast(msg); };

  async function uploadAsset(fileOrBlob, filename) {
    const fd = new FormData();
    fd.append("file", fileOrBlob, filename || "asset");
    fd.append("upload_preset", CFG.mediaPreset);
    fd.append("folder", CFG.mediaFolder);
    const r = await fetch(`https://api.cloudinary.com/v1_1/${CFG.mediaName}/auto/upload`, { method: "POST", body: fd });
    if (!r.ok) throw new Error("Upload failed");
    const j = await r.json();
    return { url: j.secure_url, format: (j.format || (filename || "").split(".").pop() || "FILE").toUpperCase(), isImage: j.resource_type === "image" || /\.(png|jpe?g|webp|gif)$/i.test(filename || "") };
  }

  function getGallery() { return readLS(LS.gallery, []); }
  function recordGalleryItem(item) {
    if (!item || !item.url) return;
    const list = getGallery();
    if (list.some((x) => x.url === item.url && x.kind === item.kind)) return;
    const entry = { id: uid(), kind: item.kind || (item.isImage ? "upload-photo" : "file"), name: item.name || "Untitled", prompt: item.prompt || "", url: item.url, format: item.format || (item.isImage ? "IMG" : "FILE"), isImage: Boolean(item.isImage), ts: Date.now() };
    list.unshift(entry);
    writeLS(LS.gallery, list.slice(0, 200));
  }
  function getMemories() { return readLS(LS.memory, []); }
  function recordSearchResult(item) {
    if (!item || (!item.title && !item.snippet && !item.url)) return;
    const list = getMemories();
    if (item.url && list.some((x) => x.url === item.url)) return;
    const entry = { id: uid(), title: String(item.title || "Search Result").slice(0, 160), snippet: String(item.snippet || "").slice(0, 320), url: String(item.url || ""), query: String(item.query || "").slice(0, 120), ts: Date.now() };
    list.unshift(entry);
    writeLS(LS.memory, list.slice(0, 200));
  }

  /* Capture uploaded files via composer inputs */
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
        const reader = new FileReader();
        reader.onload = () => recordGalleryItem({ kind: isImg ? "upload-photo" : "file", name: f.name, prompt: "", url: reader.result, format: isImg ? "IMG" : "FILE", isImage: isImg });
        reader.readAsDataURL(f);
      }
    });
  }, true);

  async function askAI(prompt, system) {
    const r = await fetch(`${CFG.proxy}/api/ai`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message: prompt, prompt, system, messages: [{ role: "system", content: system }, { role: "user", content: prompt }] }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || `Request failed (${r.status})`);
    return j.text || j.reply || j.answer || j.response || j.choices?.[0]?.message?.content || "";
  }

  let cliFiles = readLS(LS.cliFiles, null) || { ...DEFAULT_FILES };
  let activeFile = Object.keys(cliFiles)[0] || "index.html";
  let cmdHistory = []; let histIdx = -1; let galFilter = "all";

  function mountModals() {
    if (document.getElementById("fsCliModal")) return;
    document.body.insertAdjacentHTML("beforeend", `
      <div class="fs-modal" id="fsCliModal">
        <div class="fs-head">
          <div class="fs-title">Forge CLI <span class="fs-pill">HTML · CSS · JS · Py · Vue · Node</span></div>
          <div style="display:flex;gap:6px">
            <button class="fs-btn" id="fsCliClose">Close</button>
          </div>
        </div>
        <div class="fs-tabs fs-cli-tabs-mobile">
          <button class="fs-btn active" data-ctab="term">Terminal</button>
          <button class="fs-btn" data-ctab="files">Files</button>
          <button class="fs-btn" data-ctab="preview">Preview</button>
          <button class="fs-btn" data-ctab="editor">Editor</button>
        </div>
        <div class="fs-cli-shell">
          <div class="fs-cli-pane hidden-m" id="fsPaneFiles">
            <div class="fs-cli-pane-head"><span>Files</span><button class="fs-btn" style="padding:2px 7px;font-size:10px" id="fsCliAdd">+ New</button></div>
            <div class="fs-cli-files" id="fsCliFiles"></div>
          </div>
          <div class="fs-cli-pane" id="fsPaneTerm">
            <div class="fs-cli-pane-head"><span>Terminal</span><span id="fsCliActive">index.html</span></div>
            <div class="fs-cli-out" id="fsCliOut"></div>
            <div class="fs-cli-quick">
              <button data-cmd="help">help</button><button data-cmd="ls">ls</button><button data-cmd="run">run</button><button data-cmd="lint">lint</button><button data-cmd="fix">fix</button><button data-cmd="clear">clear</button>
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
      b.onclick = () => { activeFile = name; document.getElementById("fsCliActive").textContent = name; document.getElementById("fsCliEditor").value = cliFiles[name]; renderCliFiles(); };
      box.appendChild(b);
    });
    const ed = document.getElementById("fsCliEditor");
    if (ed) ed.value = cliFiles[activeFile] || "";
    const act = document.getElementById("fsCliActive");
    if (act) act.textContent = activeFile;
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
      if (n.endsWith(".js")) { try { new Function(c); } catch (e) { errs.push(`${n}: ${e.message}`); } }
      if (n.endsWith(".html")) { if (!/<!DOCTYPE html>/i.test(c)) errs.push(`${n}: missing <!DOCTYPE html>`); if (!/<\/html>/i.test(c)) errs.push(`${n}: missing </html>`); }
    }
    if (!errs.length) cliLog(`0 issues across ${Object.keys(cliFiles).length} files.`, "ok");
    else { errs.forEach(e => cliLog("BUG · " + e, "err")); cliLog("Run `fix` to repair automatically.", "warn"); }
    return errs;
  }

  async function execCommand(raw) {
    const line = String(raw || "").trim();
    if (!line) return;
    cmdHistory.push(line); histIdx = cmdHistory.length;
    cliLog(`forge> ${line}`, "cmd");
    const [cmd, ...rest] = line.split(/\s+/);
    const arg = rest.join(" ");
    try {
      if (cmd === "clear") { document.getElementById("fsCliOut").innerHTML = ""; return; }
      if (cmd === "help") { cliLog("Commands: ls, cat <file>, touch <file>, rm <file>, run, lint, fix, ai <task>, clear", "ok"); return; }
      if (cmd === "ls") { cliLog(Object.keys(cliFiles).sort().map(k => `${k} (${cliFiles[k].length}B)`).join("\n")); return; }
      if (cmd === "cat") { if (!(arg in cliFiles)) return cliLog("File not found: " + arg, "err"); cliLog(cliFiles[arg]); return; }
      if (cmd === "touch") { if (!arg) return cliLog("Usage: touch <file>", "warn"); if (!(arg in cliFiles)) cliFiles[arg] = ""; activeFile = arg; writeLS(LS.cliFiles, cliFiles); renderCliFiles(); cliLog("Created " + arg, "ok"); return; }
      if (cmd === "rm") { if (!(arg in cliFiles)) return cliLog("File not found: " + arg, "err"); delete cliFiles[arg]; activeFile = Object.keys(cliFiles)[0] || ""; writeLS(LS.cliFiles, cliFiles); renderCliFiles(); cliLog("Removed " + arg, "warn"); return; }
      if (cmd === "run" || cmd === "build") { runPreview(); return; }
      if (cmd === "lint") { lintFiles(); return; }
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
          renderCliFiles(); runPreview();
          cliLog(`Fixed ${activeFile} (checkpoint saved).`, "ok");
        }
        return;
      }
      if (cmd === "ai") {
        if (!arg) return cliLog("Usage: ai <task>", "warn");
        cliLog("Working...");
        const rep = await askAI(`Active file: ${activeFile}\nFiles: ${Object.keys(cliFiles).join(", ")}\nTask: ${arg}`, "You are Forge CLI supporting HTML, CSS, JS, Python, Tailwind, Vue, and Node. Answer concisely with production-ready code.");
        cliLog(rep, "ai");
        return;
      }
      cliLog("Working...");
      const rep = await askAI(line, "You are Forge CLI. Be concise and helpful.");
      cliLog(rep, "ai");
    } catch (e) { cliLog("Error: " + (e?.message || e), "err"); }
  }

  function renderGallery() {
    const grid = document.getElementById("fsGalGrid");
    if (!grid) return;
    const q = (document.getElementById("fsGalSearch")?.value || "").toLowerCase();
    const list = getGallery().filter(x => {
      if (galFilter !== "all" && x.kind !== galFilter) return false;
      if (q && !(`${x.name} ${x.prompt} ${x.format}`.toLowerCase().includes(q))) return false;
      return true;
    });
    if (!list.length) { grid.innerHTML = `<div class="fs-empty">No items yet. Generated photos, uploaded photos, and files will appear here automatically.</div>`; return; }
    const labelMap = { "ai-photo": "AI Photo", "upload-photo": "Upload", "file": "File" };
    grid.innerHTML = list.map(it => `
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
    grid.querySelectorAll("[data-gdel]").forEach(b => { b.onclick = () => { writeLS(LS.gallery, getGallery().filter(x => x.id !== b.dataset.gdel)); renderGallery(); }; });
  }

  function renderMemory() {
    const box = document.getElementById("fsMemList");
    if (!box) return;
    const q = (document.getElementById("fsMemSearch")?.value || "").toLowerCase();
    const list = getMemories().filter(m => !q || `${m.title} ${m.snippet} ${m.query}`.toLowerCase().includes(q));
    if (!list.length) { box.innerHTML = `<div class="fs-empty">No saved search results yet. Searches made in Forge will be stored here.</div>`; return; }
    box.innerHTML = list.map(m => `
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
    box.querySelectorAll("[data-mdel]").forEach(b => { b.onclick = () => { writeLS(LS.memory, getMemories().filter(x => x.id !== b.dataset.mdel)); renderMemory(); }; });
  }

  function bindUI() {
    const show = (id) => document.getElementById(id)?.classList.add("open");
    const hide = (id) => document.getElementById(id)?.classList.remove("open");
    document.getElementById("fsCliClose").onclick = () => hide("fsCliModal");
    document.getElementById("fsGalClose").onclick = () => hide("fsGalModal");
    document.getElementById("fsMemClose").onclick = () => hide("fsMemModal");
    document.getElementById("fsCliAdd").onclick = () => { const name = prompt("New filename:"); if (!name) return; if (!(name in cliFiles)) cliFiles[name] = ""; activeFile = name; writeLS(LS.cliFiles, cliFiles); renderCliFiles(); };
    let showEd = false;
    document.getElementById("fsToggleRight").onclick = (e) => {
      showEd = !showEd;
      document.getElementById("fsCliPreview").style.display = showEd ? "none" : "block";
      document.getElementById("fsCliEditor").style.display = showEd ? "block" : "none";
      document.getElementById("fsRightLabel").textContent = showEd ? "Code Editor" : "Live Preview";
      e.target.textContent = showEd ? "Preview" : "Editor";
      if (!showEd) runPreview();
    };
    document.getElementById("fsCliEditor").addEventListener("input", (e) => { cliFiles[activeFile] = e.target.value; writeLS(LS.cliFiles, cliFiles); });
    const runNow = () => { const inp = document.getElementById("fsCliIn"); const v = inp.value; inp.value = ""; execCommand(v); };
    document.getElementById("fsCliRun").onclick = runNow;
    document.getElementById("fsCliIn").addEventListener("keydown", (e) => {
      if (e.key === "Enter") runNow();
      if (e.key === "ArrowUp" && histIdx > 0) { histIdx--; e.target.value = cmdHistory[histIdx] || ""; }
      if (e.key === "ArrowDown") { histIdx = Math.min(cmdHistory.length, histIdx + 1); e.target.value = cmdHistory[histIdx] || ""; }
    });
    document.querySelectorAll(".fs-cli-quick button").forEach(b => { b.onclick = () => execCommand(b.dataset.cmd); });
    document.querySelectorAll("[data-ctab]").forEach(btn => {
      btn.onclick = () => {
        document.querySelectorAll("[data-ctab]").forEach(x => x.classList.remove("active"));
        btn.classList.add("active");
        const tab = btn.dataset.ctab;
        document.getElementById("fsPaneTerm").classList.toggle("hidden-m", tab !== "term");
        document.getElementById("fsPaneFiles").classList.toggle("hidden-m", tab !== "files");
        document.getElementById("fsPaneRight").classList.toggle("hidden-m", tab !== "preview" && tab !== "editor");
        if (tab === "preview") { showEd = false; document.getElementById("fsCliPreview").style.display = "block"; document.getElementById("fsCliEditor").style.display = "none"; document.getElementById("fsRightLabel").textContent = "Live Preview"; runPreview(); }
        else if (tab === "editor") { showEd = true; document.getElementById("fsCliPreview").style.display = "none"; document.getElementById("fsCliEditor").style.display = "block"; document.getElementById("fsRightLabel").textContent = "Code Editor"; }
      };
    });
    document.getElementById("fsGalSearch").addEventListener("input", renderGallery);
    document.querySelectorAll("[data-gf]").forEach(b => { b.onclick = () => { document.querySelectorAll("[data-gf]").forEach(x => x.classList.remove("active")); b.classList.add("active"); galFilter = b.dataset.gf; renderGallery(); }; });
    document.getElementById("fsGalUpload").addEventListener("change", async (e) => {
      const files = Array.from(e.target.files || []);
      for (const f of files) {
        const isImg = /^image\//i.test(f.type);
        try { const up = await uploadAsset(f, f.name); recordGalleryItem({ kind: isImg ? "upload-photo" : "file", name: f.name, url: up.url, format: up.format, isImage: isImg }); }
        catch { notify("Could not upload " + f.name); }
      }
      renderGallery(); e.target.value = "";
    });
    document.getElementById("fsMemSearch").addEventListener("input", renderMemory);
    document.getElementById("fsMemClear").onclick = () => { writeLS(LS.memory, []); renderMemory(); };
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") ["fsCliModal", "fsGalModal", "fsMemModal"].forEach(hide); });
  }

  window.ForgeStudio = {
    openCLI() { mountModals(); document.getElementById("fsCliModal").classList.add("open"); renderCliFiles(); runPreview(); if (!document.getElementById("fsCliOut").children.length) cliLog("Forge CLI ready. Type `help` for commands or `ai <task>` to build.", "ok"); },
    openGallery() { mountModals(); document.getElementById("fsGalModal").classList.add("open"); renderGallery(); },
    openMemory() { mountModals(); document.getElementById("fsMemModal").classList.add("open"); renderMemory(); },
    recordGalleryItem, recordSearchResult,
  };
  function boot() { mountModals(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
