/* Upgraded Native Astral Exam Hub (Real Repo Exams, Live Firebase + Cloudinary Sync, Drag-Drop Packs, Styled Exam Download, Screenshot Deterrence) */
(function () {
  "use strict";

  const PROXY = "https://forge-proxy.onrender.com";
  const RTDB = "https://astral-technologies-default-rtdb.firebaseio.com";
  const CLOUD_URL = "https://api.cloudinary.com/v1_1/iiu9xncx/auto/upload";
  const CLOUD_PRESET = "novi_uploads";
  const LS_KEY = "astral_v4";
  const DEFAULT_AVATAR = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 80 80'><rect width='80' height='80' fill='%232b1a08'/><circle cx='40' cy='31' r='14' fill='%23ffcc80'/><path d='M16 70c4-15 16-22 24-22s20 7 24 22' fill='%23c25400'/></svg>";
  const UNI_LOGO = "https://cdn-icons-png.flaticon.com/512/3135/3135810.png";
  const BG_THEMES = [
    "https://cdn.pixabay.com/photo/2018/05/28/23/39/star-3436086_1280.jpg",
    "https://cdn.pixabay.com/photo/2016/11/29/05/45/astronomy-1867616_1280.jpg",
    "https://cdn.pixabay.com/photo/2017/08/30/01/05/milky-way-2695569_1280.jpg"
  ];
  const CATEGORIES = [
    "Mathematics", "Computer Science", "Engineering", "Business & Economics",
    "Law", "Medicine & Health", "Education", "Humanities & Social Sciences",
    "Natural Sciences", "Architecture & Built Environment"
  ];
  const SUGGESTION_BANK = {
    "Mathematics": ["Linear Algebra", "Calculus I", "Calculus II", "Differential Equations", "Probability & Statistics", "Discrete Mathematics", "Real Analysis"],
    "Computer Science": ["Data Structures & Algorithms", "Operating Systems", "Database Systems", "Computer Networks", "Software Engineering", "Artificial Intelligence"],
    "Engineering": ["Engineering Mechanics", "Thermodynamics", "Circuit Theory", "Fluid Mechanics", "Digital Electronics", "Signals & Systems"],
    "Business & Economics": ["Microeconomics", "Macroeconomics", "Financial Accounting", "Corporate Finance", "Business Law", "Quantitative Methods"],
    "Law": ["Constitutional Law", "Contract Law", "Criminal Law", "Law of Torts", "Administrative Law"],
    "Medicine & Health": ["Human Anatomy", "Physiology", "Biochemistry", "Pharmacology", "Microbiology", "Pathology"],
    "Education": ["Educational Psychology", "Curriculum Development", "Instructional Methods", "Measurement & Evaluation"],
    "Humanities & Social Sciences": ["Sociology", "Communication Skills", "Development Studies", "Ethics & Integrity"],
    "Natural Sciences": ["Organic Chemistry", "Inorganic Chemistry", "General Physics", "Cell Biology", "Genetics"],
    "Architecture & Built Environment": ["Architectural Design", "Building Technology", "Structural Analysis", "Urban Planning"]
  };

  const DEFAULT_STORE = {
    papers: 0, totalScore: 0, certs: 0, focus: [], history: [], cards: [],
    units: [], streak: 0, known: 0, name: "", uni: "",
    avatar: DEFAULT_AVATAR, sound: false, theme: "Light", packs: [], books: [],
    multiResults: [], completedFeed: [], posts: []
  };

  let store = loadStore();
  let mounted = false;
  let ov = null;
  let sem = "1";
  let examType = "CAT";
  let examQuestions = [];
  let examRepoRefs = [];
  let examTimeLeft = 1800;
  let examTimer = null;
  let examViolations = 0;
  let curSubj = "";
  let curYear = "First Year";
  let curUni = store.uni;
  let curName = store.name;
  let isMulti = false;
  let multiCode = "";
  let activeSubId = null;
  let examStream = null;
  let themeIdx = 0;
  let selCat = "Mathematics";
  let fIdx = 0;
  let aiMode = "playground";
  let chatPoll = null;
  let lastChatSig = "";
  let acTimer = null;
  let sharedExamsCache = [];
  let autoQuestions = [
    {
      title: "Linear Algebra: Eigenvalues & Characteristic Polynomial",
      body: "<b>Question:</b> Find the eigenvalues of $A = \\begin{pmatrix} 2 & 1 \\\\ 1 & 2 \\end{pmatrix}$.<br><b>Solution:</b> Solve $\\det(A - \\lambda I) = (2-\\lambda)^2 - 1 = 0 \\implies \\lambda = 1, 3$."
    },
    {
      title: "Organic Chemistry: Electrophilic Addition vs Substitution",
      body: "<b>Question:</b> Compare ethene and bromoethane reaction mechanisms.<br><b>Solution:</b> Ethene undergoes electrophilic addition across the C=C bond; bromoethane undergoes nucleophilic substitution with OH<sup>-</sup>."
    },
    {
      title: "Calculus: Improper Integrals",
      body: "<b>Question:</b> Evaluate $\\int_1^{\\infty} \\frac{1}{x^2}\\,dx$.<br><b>Solution:</b> $\\lim_{b\\to\\infty} [-1/x]_1^b = \\lim_{b\\to\\infty} (1 - 1/b) = 1$."
    }
  ];

  function loadStore() {
    try {
      const parsed = JSON.parse(localStorage.getItem(LS_KEY) || localStorage.getItem("astral_v2") || "{}");
      return Object.assign({}, DEFAULT_STORE, parsed && typeof parsed === "object" ? parsed : {});
    } catch { return Object.assign({}, DEFAULT_STORE); }
  }
  function saveStore() {
    try { localStorage.setItem(LS_KEY, JSON.stringify(store)); } catch {}
  }
  function esc(s) {
    return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function safeUrl(u) {
    const s = String(u || "").trim();
    return /^(https?:|data:image\/)/i.test(s) ? s : DEFAULT_AVATAR;
  }
  function typeset(el) {
    if (window.MathJax?.typesetPromise && el) window.MathJax.typesetPromise([el]).catch(() => {});
  }
  function fmtRich(text) {
    return esc(text).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/\n/g, "<br>");
  }
  function toast(msg) {
    if (!ov) return;
    const t = ov.querySelector("#ahToast");
    if (!t) return;
    t.textContent = String(msg || "");
    t.classList.add("show");
    clearTimeout(t._tm);
    t._tm = setTimeout(() => t.classList.remove("show"), 2600);
  }
  
  async function runGenCountdown(title, steps, workFn) {
    const el = ov.querySelector("#ahGenOverlay");
    const fg = ov.querySelector("#ahRingFg");
    const num = ov.querySelector("#ahRingNum");
    const st = ov.querySelector("#ahGenStep");
    const box = ov.querySelector("#ahGenSources");
    const CIRC = 326.7;
    ov.querySelector("#ahGenTitle").textContent = title;
    box.innerHTML = steps.map((s, i) => `<div class="ah-gen-src" id="ahGs${i}"><span>${esc(s)}</span><span>…</span></div>`).join("");
    fg.style.strokeDashoffset = String(CIRC);
    num.textContent = "0%";
    st.textContent = steps[0] || "Preparing…";
    el.classList.add("open");

    let pct = 0;
    let doneWork = false;
    let result = null;
    const stepIdxDone = new Set();
    const timer = setInterval(() => {
      pct = doneWork ? Math.min(100, pct + 18) : Math.min(88, pct + 5);
      fg.style.strokeDashoffset = String(CIRC * (1 - pct / 100));
      num.textContent = Math.round(pct) + "%";
      const si = Math.min(steps.length - 1, Math.floor((pct / 100) * steps.length));
      st.textContent = steps[si] || "Finalizing…";
      for (let i = 0; i < si; i++) {
        if (!stepIdxDone.has(i)) {
          stepIdxDone.add(i);
          const row = ov.querySelector("#ahGs" + i);
          if (row) { row.classList.add("done"); row.lastElementChild.textContent = "✓"; }
        }
      }
    }, 160);

    try {
      result = await workFn();
    } finally {
      doneWork = true;
      await new Promise((res) => setTimeout(res, 720));
      clearInterval(timer);
      fg.style.strokeDashoffset = "0";
      num.textContent = "100%";
      steps.forEach((_, i) => {
        const row = ov.querySelector("#ahGs" + i);
        if (row) { row.classList.add("done"); row.lastElementChild.textContent = "✓"; }
      });
      await new Promise((res) => setTimeout(res, 220));
      el.classList.remove("open");
    }
    return result;
  }

  function beep(freq) {
    if (!store.sound) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.frequency.value = freq || 600;
      g.gain.value = 0.04;
      osc.connect(g); g.connect(ctx.destination);
      osc.start(); osc.stop(ctx.currentTime + 0.08);
    } catch {}
  }

  async function callForgeAI(prompt, sys) {
    const res = await fetch(PROXY + "/api/ai", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: prompt,
        system: sys || "You are Astral Tutor inside Astral Exam Hub. Give crisp university-level answers with LaTeX math when relevant. Never mention external providers or APIs.",
        mode: "standard",
        thinking: false
      })
    });
    if (!res.ok) throw new Error("Failed");
    const ct = res.headers.get("content-type") || "";
    if (ct.includes("application/json")) {
      const d = await res.json();
      return String(d.reply || d.text || d.response || "").trim();
    }
    const raw = await res.text();
    let out = "";
    for (const line of raw.split("\n")) {
      if (!line.startsWith("data:")) continue;
      const chunk = line.slice(5).trim();
      if (!chunk || chunk === "[DONE]") continue;
      try {
        const j = JSON.parse(chunk);
        if (typeof j.text === "string") out += j.text;
        else if (typeof j.delta === "string") out += j.delta;
        else if (typeof j.reply === "string") out += j.reply;
      } catch { out += chunk; }
    }
    return (out || raw).trim();
  }

  // Fetch real university repository past papers via Forge Proxy
  async function fetchUniversityPapers(query) {
    const q = encodeURIComponent(query || "calculus");
    const endpoints = [
      { name: "Chuka University", url: `${PROXY}/api/papers/chuka?q=${q}` },
      { name: "Karatina University", url: `${PROXY}/api/papers/oai?q=${q}` },
      { name: "Strathmore University", url: `${PROXY}/api/papers/strathmore?q=${q}` }
    ];
    const results = [];
    await Promise.allSettled(endpoints.map(async (ep) => {
      try {
        const r = await fetch(ep.url);
        if (!r.ok) return;
        const d = await r.json();
        const items = Array.isArray(d) ? d : (d.items || d.results || d.papers || []);
        items.slice(0, 3).forEach((it) => {
          const title = String(it.title || it.name || "").trim();
          if (title) results.push({ source: ep.name, title, url: it.url || it.link || "" });
        });
      } catch {}
    }));
    return results.slice(0, 5);
  }

  // Generate downloadable styled HTML exam + structured marking scheme matching the original exam paper
  function buildExamDownloadHtml(p) {
    const qBlocks = (p.questions || []).map((q) => `
      <div class="q">
        <h4>${esc(q.q)}</h4>
        ${(q.subs || []).map((s) => `<div class="sub"><span>${esc(s.t)}</span><span class="m">${esc(s.m || "")}</span></div>`).join("")}
      </div>`).join("");
    const schemeBlocks = (p.markingScheme || []).map((ms, i) => `
      <div class="ms-item">
        <h4>Solution ${i + 1}: ${esc(ms.heading || "")}</h4>
        <div class="ms-body">${fmtRich(ms.solution || "")}</div>
      </div>`).join("") || `<div class="ms-item"><div class="ms-body">${fmtRich(p.feedback || p.snippet || "")}</div></div>`;
    const repoLine = (p.repoRefs || []).length
      ? `<p class="repo">Referenced Public Repositories: ${p.repoRefs.map((r) => esc(r.source + " — " + r.title)).join(" | ")}</p>` : "";
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(p.subject || p.title)} — ${esc(p.type || "Exam")}</title>
<style>
  body{font-family:"Times New Roman",Georgia,serif;background:#f4efe6;color:#000;margin:0;padding:24px;line-height:1.55}
  .sheet{max-width:820px;margin:0 auto;background:#fff;padding:36px 40px;box-shadow:0 6px 24px rgba(0,0,0,.1);border-radius:4px}
  .hdr{text-align:center;border-bottom:2px solid #000;padding-bottom:14px;margin-bottom:18px}
  .hdr img{width:64px;height:64px;object-fit:contain;margin-bottom:6px}
  .hdr h1{font-size:20px;margin:4px 0;letter-spacing:.6px}
  .hdr p{font-size:12px;margin:2px 0}
  .meta{display:flex;justify-content:space-between;font-size:12px;font-weight:700;border-top:1px solid #000;border-bottom:1px solid #000;padding:6px 0;margin:12px 0}
  .q{margin:18px 0;padding-top:10px;border-top:1px dashed #aaa}
  .q h4{margin:0 0 8px;text-transform:uppercase;font-size:14px}
  .sub{display:flex;justify-content:space-between;gap:16px;margin:7px 0 7px 14px;font-size:13.5px}
  .m{white-space:nowrap;font-weight:700}
  .scheme{margin-top:34px;border-top:3px double #000;padding-top:18px;page-break-before:always}
  .ms-item{margin:14px 0;padding:12px 14px;background:#fffaf0;border-left:4px solid #c25400}
  .ms-item h4{margin:0 0 6px;color:#7a3300;font-size:13.5px}
  .ms-body{font-size:13px}
  .repo{font-size:11px;color:#444;font-style:italic;margin-top:8px}
  .ftr{margin-top:26px;border-top:1px solid #000;padding-top:8px;font-size:10px;display:flex;justify-content:space-between}
  @media print{body{background:#fff;padding:0}.sheet{box-shadow:none;padding:18px}}
</style>
</head>
<body>
  <div class="sheet">
    <div class="hdr">
      <img src="${UNI_LOGO}" alt="Logo">
      <h1>${esc((p.uni || store.uni).toUpperCase())}</h1>
      <p><b>${esc(p.subject || p.title)} — ${esc(p.type || "EXAMINATION")}</b></p>
      <p>${esc(p.year || "First Year")} • Semester ${esc(p.sem || "1")}</p>
      <div class="meta"><span>DATE: ${esc(new Date(p.ts || Date.now()).toLocaleDateString())}</span><span>TIME: ${p.type === "CAT" ? "30 MINS" : "1½ HOURS"}</span></div>
      <p><b>INSTRUCTIONS:</b> Answer all required questions clearly. Show all steps for full marks.</p>
      ${repoLine}
    </div>
    ${qBlocks}
    <div class="scheme">
      <h2 style="text-align:center;margin:0 0 12px;font-size:17px">MARKING SCHEME &amp; STRUCTURED SOLUTIONS</h2>
      <p style="text-align:center;font-size:12px;margin:0 0 14px">Candidate: <b>${esc(p.author || store.name)}</b> • Score: <b>${esc(p.score ?? "—")}%</b></p>
      ${schemeBlocks}
    </div>
    <div class="ftr"><span>Astral Exam Hub • ${esc(p.subject || p.title)}</span><span>Print or Save as PDF</span></div>
  </div>
</body>
</html>`;
  }

  function downloadExamPaper(p) {
    const html = buildExamDownloadHtml(p);
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${(p.subject || p.title || "Astral_Exam").replace(/[^\w\-]+/g, "_")}_${p.type || "Exam"}.html`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    toast("Downloaded styled Exam & Marking Scheme");
  }

  function buildMarkup() {
    return `
      <!-- TOPBAR -->
      <div class="ah-topbar">
        <div class="ah-logo-row">
          <button class="ah-back-forge" id="ahBackForgeBtn" type="button">← Forge</button>
          <div class="ah-logo"><img src="${safeUrl(store.avatar)}" id="ahTopLogo" alt=""></div>
          <h1>Astral Exam <span>Hub</span></h1>
        </div>
        <div class="ah-pill-top">
          <span class="ah-live">Live</span>
          <button class="ah-icon-btn" id="ahTopAiBtn" type="button" title="AI Study">
            <svg viewBox="0 0 24 24"><path d="M12 2a7 7 0 0 1 7 7c0 2.4-1.2 4.2-2.6 5.6-.9.9-1.4 1.8-1.4 3.4H9c0-1.6-.5-2.5-1.4-3.4C6.2 13.2 5 11.4 5 9a7 7 0 0 1 7-7z"/></svg>
          </button>
          <img class="ah-avatar" id="ahTopAvatar" src="${safeUrl(store.avatar)}" alt="Profile">
        </div>
      </div>

      <!-- HOME PAGE -->
      <div id="ah-page-home" class="ah-page active">
        <div class="ah-hero">
          <img class="ah-hero-avatar" id="ahHeroAvatar" src="${safeUrl(store.avatar)}" alt="">
          <div style="flex:1;min-width:0">
            <small>REVISION TIMELINE <span class="ah-badge">Live Sync</span></small>
            <h2 id="ahHeroName">Welcome, ${esc(store.name)}</h2>
            <p id="ahHeroUni">${esc(store.uni)}</p>
            <div class="ah-hero-btns">
              <div class="ah-streak">
                <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="#fff" stroke-width="2"><circle cx="12" cy="12" r="10" stroke-opacity=".4"/><path d="M12 6v6l4 2"/></svg>
                <div><b id="ahStreakLabel">0-Day Streak</b><span id="ahStreakText">0 / 5 Today</span></div>
              </div>
              <button class="ah-pill yellow" id="ahOpenFlashBtn" type="button">Flashcards</button>
              <button class="ah-pill orange" id="ahOpenHallBtn" type="button">Exam Hall</button>
            </div>
          </div>
        </div>

        <div class="ah-grid">
          <div class="ah-card"><div class="ah-card-top"><small>COMPLETED PAPERS</small></div><h3 id="ahStatPapers">0</h3><a style="color:#c25400" id="ahViewHistLink">View history →</a></div>
          <div class="ah-card"><div class="ah-card-top"><small>AVERAGE SCORE</small></div><h3 id="ahStatAvg">—</h3><a class="ah-muted" style="color:#5c4b3a">Across sat papers</a></div>
          <div class="ah-card"><div class="ah-card-top"><small>ACTIVE FOCUS AREAS</small></div><h3 style="color:#d96b00" id="ahStatFocus">0</h3><a style="color:#d96b00" id="ahOpenFocusLink">Review topics →</a></div>
          <div class="ah-card"><div class="ah-card-top"><small>CERTIFICATES</small></div><h3 style="color:#0b7a42" id="ahStatCerts">0</h3><a style="color:#0b7a42" id="ahOpenCertsLink">Open all →</a></div>
        </div>

        <div class="ah-section"><h3>Shared &amp; Completed Exams</h3><p>Recent papers appear for 2 hours with downloadable exams and structured marking schemes.</p></div>
        <div class="ah-pager" id="ahCompletedPager"></div>

        <div class="ah-feed-card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
            <b>Study Area Questions</b>
            <button id="ahNewAutoQBtn" type="button" class="ah-btn ah-btn-light" style="padding:5px 10px;font-size:11px">New Question</button>
          </div>
          <div id="ahAutoQuestionsList"></div>
        </div>

        <div class="ah-feed-card">
          <div class="ah-feed-head">
            <img id="ahPostAvatar" src="${safeUrl(store.avatar)}" alt="">
            <div style="flex:1"><b id="ahPostAuthor">${esc(store.name)}</b><small id="ahPostMeta">${esc(store.uni)} • Shared Revision Feed</small></div>
          </div>
          <textarea id="ahPostInput" rows="2" placeholder="Ask a question or share an update..."></textarea>
          <div class="ah-post-btns">
            <button class="ah-btn ah-btn-orange" id="ahPostBtn" type="button">Post</button>
            <button class="ah-btn ah-btn-dark" id="ahAskPostBtn" type="button">Ask Question</button>
          </div>
        </div>

        <div id="ahFeedList"></div>

        <div class="ah-count-card">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <b>EXAM COUNTDOWN</b>
            <button id="ahAddUnitBtn" type="button" class="ah-btn ah-btn-orange" style="padding:5px 11px;font-size:11px">+ Add Unit</button>
          </div>
          <div id="ahUnitList"></div>
        </div>

        <div class="ah-section"><h3>Academic</h3></div>
        <div class="ah-card" style="margin:0 14px">
          <button class="ah-btn ah-btn-dark ah-btn-big" id="ahOpenResultsBtn" type="button">View Multi-User Results</button>
        </div>
      </div>

      <!-- HALL PAGE -->
      <div id="ah-page-hall" class="ah-page">
        <div class="ah-hero"><div><small>EXAMINATION CENTRE <span class="ah-badge">University Repos</span></small><h2 style="font-size:23px">Exam Hall</h2><p style="font-size:11.5px">Grounded in public university repositories with live marking schemes and focus-loss protection.</p></div></div>
        <div class="ah-tabs">
          <button id="ahTabStart" class="active" type="button">Start Exam</button>
          <button id="ahTabHist" type="button">History &amp; Results</button>
        </div>
        <div id="ahViewStart">
          <div class="ah-card" style="margin:10px 14px"><span class="ah-tag ah-tag-brown">STANDARD</span><h3 style="font-size:16px;margin:8px 0 4px">Personal Exam / CAT</h3><p style="font-size:12px;opacity:.8">Solo timed paper pulled from public university repositories.</p><button class="ah-btn ah-btn-orange ah-btn-big" id="ahStartPersonalBtn" type="button">Start Personal</button></div>
          <div class="ah-card" style="margin:10px 14px"><span class="ah-tag ah-tag-green">SYNCHRONIZED</span><h3 style="font-size:16px;margin:8px 0 4px">Multi-User Exam</h3><p style="font-size:12px;opacity:.8">Sit together with classmates using a live shared session code.</p><button class="ah-btn ah-btn-dark ah-btn-big" id="ahOpenLobbyBtn" type="button">Open Group Lobby</button></div>
          <div class="ah-card" style="margin:10px 14px;border:2px solid #ffcc00"><span class="ah-tag ah-tag-yellow">ELITE • KSH 20</span><h3 style="font-size:16px;margin:8px 0 4px">ELITE Exam</h3><p style="font-size:12px;opacity:.8">Higher-order synthesis and applied mastery papers.</p><div class="ah-row2"><button class="ah-btn ah-btn-yellow ah-btn-big" id="ahElitePersBtn" type="button">Personal</button><button class="ah-btn ah-btn-dark ah-btn-big" id="ahEliteMultiBtn" type="button">Multi-User</button></div></div>
        </div>
        <div id="ahViewHistory" class="ah-hidden"><div class="ah-card" style="margin:10px 14px"><h3>History &amp; Results</h3><div id="ahHistoryList"></div></div></div>

        <div id="ahFormPersonal" class="ah-hidden"><div class="ah-form-card">
          <small>PAPER REQUEST</small><h2>Request Online Paper</h2>
          <label>University Name</label><input id="ahUni" value="${esc(store.uni)}">
          <label>Full Name</label><input id="ahFullname" value="${esc(store.name)}">
          <label>Subject / Topic</label><input id="ahSubject" placeholder="e.g. Linear Algebra">
          <label>Year of Study</label><input id="ahYear" value="First Year">
          <label>Semester</label><div class="ah-seg"><button id="ahSem1" class="sel" type="button">Semester 1</button><button id="ahSem2" type="button">Semester 2</button></div>
          <label>Assessment Type</label><div class="ah-seg"><button id="ahTypeCAT" class="sel" type="button">CAT (30 Marks)</button><button id="ahTypeFinal" type="button">Final Exam (70)</button></div>
          <button class="ah-btn ah-btn-orange ah-btn-big" id="ahGenExamBtn" type="button">Fetch &amp; Start Exam</button>
          <button class="ah-btn ah-btn-light ah-btn-big" id="ahBackStart1" type="button">Back</button>
        </div></div>

        <div id="ahFormLobby" class="ah-hidden"><div class="ah-form-card">
          <small>MULTI-USER EXAMS</small><h2>Group Lobby</h2>
          <label>Host Multi-User Exam</label><input id="ahHostUni" value="${esc(store.uni)}" readonly>
          <input id="ahHostSubject" placeholder="Subject / Topic (e.g. Linear Algebra)">
          <div class="ah-row2"><input id="ahHostYear" value="First Year"><select id="ahHostType"><option value="CAT">CAT (30 Marks)</option><option value="Final">Final (70 Marks)</option></select></div>
          <div class="ah-row2"><select id="ahHostSem"><option value="1">Semester 1</option><option value="2">Semester 2</option></select><input id="ahHostMins" value="30" type="number" min="5" max="180"></div>
          <button class="ah-btn ah-btn-orange ah-btn-big" id="ahHostBtn" type="button">Publish Session</button>
          <label style="margin-top:16px">Join Existing Session</label>
          <input id="ahJoinCode" placeholder="SESSION CODE (E.G. AX-1234)" style="text-transform:uppercase">
          <button class="ah-btn ah-btn-dark ah-btn-big" id="ahJoinBtn" type="button">Enter Lobby</button>
          <button class="ah-btn ah-btn-light ah-btn-big" id="ahBackStart2" type="button">Back</button>
        </div></div>

        <div id="ahLiveExam" class="ah-hidden"></div>
      </div>

      <!-- AI STUDY PAGE -->
      <div id="ah-page-ai" class="ah-page">
        <div class="ah-ai-menu-drawer" id="ahAiDrawer">
          <div class="ah-ai-menu-panel">
            <b style="font-size:14px;margin-bottom:4px">Study Assistant Menu</b>
            <button class="active" data-aimode="playground" type="button">Playground</button>
            <button data-aimode="math" type="button">Math Validator</button>
            <button data-aimode="gap" type="button">Gap Practice</button>
            <button data-aimode="files" type="button">Files</button>
            <button data-aimode="readiness" type="button">Readiness</button>
          </div>
        </div>
        <div class="ah-ai-top-bar">
          <button class="ah-ai-pill" id="ahAiMenuBtn" type="button">☰ Menu</button>
          <button class="ah-ai-pill active" id="ahPillTutor" type="button">Tutor Chat</button>
          <button class="ah-ai-pill" id="ahPillMath" type="button">Math Validator</button>
          <button class="ah-ai-pill" id="ahPillGap" type="button">Gap Practice</button>
          <select id="ahAiSubject" style="width:auto;margin:0;padding:6px 10px;border-radius:20px;font-size:11.5px;font-weight:700">
            <option>General Knowledge</option><option>Linear Algebra</option><option>Mathematics</option><option>Chemistry</option><option>Computer Science</option><option>Physics</option>
          </select>
        </div>
        <div class="ah-ai-chat-box">
          <div class="ah-chat-body" id="ahAiChatBody">
            <div class="ah-bubble in">Ask anything, verify equations step-by-step, or practice your weak areas.</div>
          </div>
          <div class="ah-chat-input">
            <input id="ahAiInput" placeholder="Message Astral Study...">
            <button class="ah-send-btn" id="ahAiSendBtn" type="button"><svg viewBox="0 0 24 24" width="18" height="18" fill="#fff"><path d="M2 21l21-9L2 3v7l15 2-15 2v7z"/></svg></button>
          </div>
        </div>
      </div>

      <!-- USERS CHAT PAGE -->
      <div id="ah-page-users" class="ah-page">
        <div class="ah-chat-wrap">
          <div class="ah-online-bar" id="ahOnlineBar"></div>
          <div class="ah-chat-body" id="ahUsersChatBody">
            <div class="ah-bubble in">Loading shared study room…</div>
          </div>
          <div class="ah-chat-input">
            <input id="ahUserMsg" placeholder="Message classmates...">
            <button class="ah-send-btn" id="ahUserSendBtn" type="button"><svg viewBox="0 0 24 24" width="18" height="18" fill="#fff"><path d="M2 21l21-9L2 3v7l15 2-15 2v7z"/></svg></button>
          </div>
        </div>
      </div>

      <!-- PACKS PAGE — Google-style live autocomplete + Drag-and-Drop upload -->
      <div id="ah-page-packs" class="ah-page">
        <div class="ah-card" style="margin:12px 14px">
          <small style="font-size:9.5px;letter-spacing:1.1px;opacity:.75;font-weight:800">SYLLABUS LIBRARY</small>
          <h2 style="font-size:19px;margin:3px 0 4px">Study Packs</h2>
          <p style="font-size:12px;opacity:.8">Type any unit or topic — smart suggestions appear instantly. Tap a suggestion or press Enter to build your pack.</p>
          <label>1. CATEGORY</label>
          <div class="ah-cat-chips" id="ahCategoryChips"></div>
          <label>2. SEARCH TOPIC</label>
          <div class="ah-ac-wrap">
            <input id="ahPackTopic" placeholder="Search unit or topic (e.g. Linear Algebra)..." autocomplete="off">
            <div class="ah-ac-list ah-hidden" id="ahPackAC"></div>
          </div>
          <input id="ahPackYear" placeholder="Year / Sem (optional)" value="Year 1 Sem 1">
          <button class="ah-btn ah-btn-orange ah-btn-big" id="ahGenPackBtn" type="button">Generate Study Pack</button>
        </div>

        <div class="ah-card" style="margin:10px 14px">
          <b style="font-size:14.5px">Upload PDF / Photo Book</b>
          <p style="font-size:11.5px;opacity:.8;margin:4px 0">Drag &amp; drop files below or tap to choose. Synced to your shared bookshelf.</p>
          <div class="ah-dropzone" id="ahDropzone">
            <b>Drop PDFs or Photos here</b>
            <small>or click to browse multiple files</small>
            <input type="file" id="ahBookFile" accept="application/pdf,image/*" multiple class="ah-hidden">
          </div>
          <div class="ah-prog-bar ah-hidden" id="ahProgBar"><div id="ahProgFill"></div></div>
          <div id="ahUploadProgress" style="font-size:11.5px;color:#c25400;margin-top:6px;font-weight:700"></div>
        </div>

        <div class="ah-section"><h3>Your Study Packs &amp; Books</h3></div>
        <div id="ahPacksList"></div>
      </div>

      <!-- MORE / SETTINGS PAGE -->
      <div id="ah-page-more" class="ah-page">
        <div class="ah-card" style="margin:12px 14px">
          <b>Profile</b>
          <img id="ahProfileAvatarPreview" class="ah-profile-avatar" src="${safeUrl(store.avatar)}" alt="">
          <div style="margin-bottom:8px"><input type="file" id="ahAvatarUpload" accept="image/*"></div>
          <label>Full Name</label><input id="ahSetName" value="${esc(store.name)}">
          <label>University</label><input id="ahSetUni" value="${esc(store.uni)}">
          <button class="ah-btn ah-btn-orange ah-btn-big" id="ahSaveProfileBtn" type="button">Save Profile</button>
        </div>
        <div class="ah-card" style="margin:10px 14px">
          <div class="ah-setting-row">
            <div><b style="font-size:14px">Certificates</b><p style="font-size:11.5px;color:#666">View and download earned certificates.</p></div>
            <button class="ah-btn ah-btn-dark" id="ahCertBtn" type="button">All (<span id="ahCertCountBadge">0</span>)</button>
          </div>
        </div>
        <div class="ah-card" style="margin:10px 14px">
          <div class="ah-setting-row"><div><b style="font-size:14px">Appearance</b></div><select id="ahThemeSelect" style="width:auto;margin:0"><option value="Light">Light</option><option value="Dark">Dark</option></select></div>
          <div class="ah-setting-row"><div><b style="font-size:14px">Sound Effects</b><p style="font-size:11.5px;color:#666">Clicks, chimes, completion tones.</p></div><input type="checkbox" id="ahSoundToggle" style="width:auto"></div>
          <label style="margin-top:8px">Background Theme</label>
          <button class="ah-btn ah-btn-light ah-btn-big" id="ahBgBtn" type="button">Change Dynamic Background</button>
        </div>
      </div>

      <!-- BOTTOM NAV -->
      <div class="ah-bottom">
        <button class="ah-nav-item active" data-ahnav="home" type="button"><svg viewBox="0 0 24 24"><path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z"/></svg>Home</button>
        <button class="ah-nav-item" data-ahnav="hall" type="button"><svg viewBox="0 0 24 24"><path d="M12 3L1 9l11 6 9-5V18h2V9L12 3z"/></svg>Hall</button>
        <button class="ah-nav-item" data-ahnav="ai" type="button"><svg viewBox="0 0 24 24"><path d="M12 2l1.8 5.6L19.5 9l-5.7 1.4L12 16l-1.8-5.6L4.5 9l5.7-1.4L12 2z"/></svg>AI Study</button>
        <button class="ah-nav-item" data-ahnav="users" type="button"><svg viewBox="0 0 24 24"><path d="M16 11a4 4 0 1 0-4-4 4 4 0 0 0 4 4zM8 11a4 4 0 1 0-4-4 4 4 0 0 0 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4zm8 0c-.29 0-.62.02-.97.05C16.52 13.4 19 14.63 19 17v2h5v-2c0-2.66-5.33-4-8-4z"/></svg>Users</button>
        <button class="ah-nav-item" data-ahnav="packs" type="button"><svg viewBox="0 0 24 24"><path d="M18 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2zM6 4h5v8l-2.5-1.5L6 12V4z"/></svg>Packs</button>
        <button class="ah-nav-item" data-ahnav="more" type="button"><svg viewBox="0 0 24 24"><path d="M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.488.488 0 0 0-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.484.484 0 0 0-.48-.41h-3.84a.484.484 0 0 0-.48.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96a.488.488 0 0 0-.59.22L2.74 8.87a.49.49 0 0 0 .12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.14.24.42.34.66.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.24.1.52 0 .66-.22l1.92-3.32c.14-.24.1-.52-.12-.61l-2.01-1.58z"/></svg>More</button>
      </div>

      <!-- MODAL, TOAST, CAMERA, ANTI-SCREENSHOT SHIELD -->
      <div class="ah-modal" id="ahModal"><div class="ah-modal-box"><div style="display:flex;justify-content:space-between;align-items:center"><h3 id="ahMTitle">Modal</h3><button id="ahModalClose" type="button" class="ah-btn ah-btn-light" style="padding:5px 12px">Close</button></div><div id="ahMBody" style="margin-top:10px"></div></div></div>
      <div class="ah-toast" id="ahToast"></div>
      <div class="ah-scan-overlay" id="ahCameraModal">
        <h3>Capture Written Answer</h3>
        <video id="ahExamVideo" autoplay playsinline></video>
        <div style="display:flex;gap:8px">
          <button class="ah-btn ah-btn-orange" id="ahCaptureBtn" type="button">Capture</button>
          <button class="ah-btn ah-btn-light" id="ahCloseCamBtn" type="button">Close</button>
        </div>
      </div>
            <div class="ah-onboard" id="ahOnboard">
        <div class="ah-onboard-box">
          <h2>Welcome to Astral Exam Hub</h2>
          <p>Set up your student profile to get started. Saved securely on your device.</p>
          <div style="text-align:center;margin-bottom:10px">
            <img id="ahObPreview" class="ah-profile-avatar" src="${safeUrl(store.avatar)}" alt="">
            <input type="file" id="ahObAvatar" accept="image/*" style="margin-top:6px">
          </div>
          <label>Your Full Name</label>
          <input id="ahObName" placeholder="e.g. Jane Doe">
          <label>Your University / College</label>
          <input id="ahObUni" placeholder="e.g. Chuka University">
          <button class="ah-btn ah-btn-orange ah-btn-big" id="ahObSaveBtn" type="button">Enter Astral Exam Hub</button>
        </div>
      </div>
            <div class="ah-gen-overlay" id="ahGenOverlay">
        <div class="ah-ring-wrap">
          <svg viewBox="0 0 120 120">
            <circle class="ah-ring-bg" cx="60" cy="60" r="52"></circle>
            <circle class="ah-ring-fg" id="ahRingFg" cx="60" cy="60" r="52"></circle>
          </svg>
          <div class="ah-ring-num" id="ahRingNum">100%</div>
        </div>
        <div class="ah-gen-title" id="ahGenTitle">Generating…</div>
        <div class="ah-gen-step" id="ahGenStep">Fetching sources…</div>
        <div class="ah-gen-sources" id="ahGenSources"></div>
      </div>
      <div class="ah-shield" id="ahShield">
        <h2>Exam Protected</h2>
        <p id="ahShieldMsg">Screen capture or app switching detected. Your paper is hidden until you resume.</p>
        <button class="ah-btn ah-btn-yellow" id="ahShieldResume" type="button">Resume Exam</button>
      </div>
    `;
  }

  function ensureOverlay() {
    ov = document.getElementById("examHubOverlay");
    if (!ov) {
      ov = document.createElement("div");
      ov.id = "examHubOverlay";
      ov.className = "hidden";
      document.body.appendChild(ov);
    }
    if (mounted) return ov;
    mounted = true;
    ov.innerHTML = buildMarkup();
    applyTheme(store.theme);
    ov.querySelector("#ahThemeSelect").value = store.theme || "Light";
    ov.querySelector("#ahSoundToggle").checked = !!store.sound;
    bindEvents();
    renderAll();
    renderAutoQuestions();
    renderCategories();
    renderOnlineBar();
    syncFromCloud();
    return ov;
  }

  function applyDynamicBg() {
    if (!ov) return;
    const tint = store.theme === "Dark" ? "rgba(20,16,13,0.78)" : "rgba(249,241,225,0.72)";
    ov.style.backgroundImage = `linear-gradient(${tint},${tint}), url('${BG_THEMES[themeIdx]}')`;
    ov.style.backgroundSize = "cover";
    ov.style.backgroundPosition = "center";
  }
  function applyTheme(t) {
    store.theme = t === "Dark" ? "Dark" : "Light";
    if (!ov) return;
    ov.classList.toggle("ah-dark", store.theme === "Dark");
    applyDynamicBg();
  }

  function go(p) {
    ov.querySelectorAll(".ah-page").forEach((el) => el.classList.toggle("active", el.id === "ah-page-" + p));
    ov.querySelectorAll(".ah-nav-item").forEach((btn) => btn.classList.toggle("active", btn.dataset.ahnav === p));
    ov.scrollTop = 0;
    if (p === "users") startChatSync();
    else stopChatSync();
    if (p === "home") syncSharedExams();
    beep(520);
  }

  async function syncFromCloud() {
    syncSharedExams();
    try {
      const r = await fetch(`${RTDB}/astral_hub/posts.json?orderBy="$key"&limitToLast=20`);
      const d = await r.json();
      if (d && typeof d === "object") {
        const remote = Object.values(d).reverse();
        const existing = new Set(store.posts.map((p) => p.ts));
        remote.forEach((p) => { if (!existing.has(p.ts)) store.posts.push(p); });
        store.posts.sort((a, b) => (b.ts || 0) - (a.ts || 0));
        store.posts = store.posts.slice(0, 25);
        renderPosts();
      }
    } catch {}
    try {
      const r = await fetch(`${RTDB}/astral_hub/books.json?orderBy="$key"&limitToLast=20`);
      const d = await r.json();
      if (d && typeof d === "object") {
        const seen = new Set(store.books.map((b) => b.url));
        Object.values(d).forEach((b) => {
          if (b?.url && !seen.has(b.url)) {
            store.books.push(b);
            store.packs.push({ name: b.name, topic: "Uploaded Book", url: b.url, outline: ["Open File", "Key Concepts", "Practice Questions"] });
          }
        });
        renderPacks();
      }
    } catch {}
  }

  async function syncSharedExams() {
    try {
      const r = await fetch(`${RTDB}/astral_hub/shared_exams.json?orderBy="$key"&limitToLast=20`);
      const d = await r.json();
      if (d && typeof d === "object") {
        sharedExamsCache = Object.values(d);
        renderCompletedPager();
      }
    } catch {}
  }

  function renderAll() {
    ov.querySelector("#ahStatPapers").textContent = store.papers;
    ov.querySelector("#ahStatAvg").textContent = store.papers === 0 ? "—" : Math.round(store.totalScore / store.papers) + "%";
    ov.querySelector("#ahStatFocus").textContent = store.focus.length;
    ov.querySelector("#ahStatCerts").textContent = store.certs;
    ov.querySelector("#ahCertCountBadge").textContent = store.certs;
    ov.querySelector("#ahStreakText").textContent = store.known + " / 5 Today";
    ov.querySelector("#ahStreakLabel").textContent = (store.streak > 0 ? store.streak : 0) + "-Day Streak";
    ov.querySelector("#ahHeroName").textContent = "Welcome, " + (store.name || "Student");
    ov.querySelector("#ahHeroUni").textContent = store.uni || "SET YOUR UNIVERSITY IN MORE";
    ov.querySelector("#ahPostAuthor").textContent = store.name || "Student";
    ov.querySelector("#ahPostMeta").textContent = store.uni + " • Shared Revision Feed";
    const av = safeUrl(store.avatar);
    ["#ahHeroAvatar", "#ahTopAvatar", "#ahTopLogo", "#ahProfileAvatarPreview", "#ahPostAvatar"].forEach((id) => {
      const el = ov.querySelector(id);
      if (el) el.src = av;
    });
    renderHistory();
    renderUnits();
    renderCompletedPager();
    renderPacks();
    renderPosts();
  }

  // Home Completed / Shared Exams pager: JUST the Exam Heading + Scheme + Download!
  function renderCompletedPager() {
    const now = Date.now();
    const merged = [...(store.completedFeed || []), ...(sharedExamsCache || [])];
    const seen = new Set();
    const active = merged.filter((x) => {
      if (!x || !x.id || seen.has(x.id)) return false;
      if (now - (x.ts || 0) >= 2 * 60 * 60 * 1000) return false;
      seen.add(x.id);
      return true;
    }).sort((a, b) => (b.ts || 0) - (a.ts || 0));

    const pager = ov.querySelector("#ahCompletedPager");
    if (!active.length) {
      pager.innerHTML = `<div class="ah-pager-card" style="text-align:center;font-size:12.5px;opacity:.75">Completed &amp; shared exams appear here for 2 hours.</div>`;
      return;
    }
    pager.innerHTML = active.map((p) => `
      <div class="ah-pager-card">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
          <div class="ah-pager-title">${esc(p.subject || p.title)} — ${esc(p.type || "Exam")}</div>
          <span class="ah-tag ah-tag-orange">${esc(p.type || "Exam")}</span>
        </div>
        <div style="font-size:11px;opacity:.72">${esc(p.uni || store.uni)} • 2h</div>
        <div class="ah-pager-actions">
          <button class="ah-btn ah-btn-dark" data-viewscheme="${esc(p.id)}" type="button" style="padding:7px 11px;font-size:11.5px">Marking Scheme</button>
          <button class="ah-btn ah-btn-orange" data-dlpaper="${esc(p.id)}" type="button" style="padding:7px 11px;font-size:11.5px">Download Exam</button>
        </div>
      </div>
    `).join("");

    pager.querySelectorAll("[data-viewscheme]").forEach((btn) => {
      btn.onclick = () => {
        const p = active.find((x) => x.id === btn.dataset.viewscheme);
        if (!p) return;
        const body = (p.markingScheme || []).length
          ? p.markingScheme.map((ms, i) => `<div class="ah-hist-item"><b>Solution ${i + 1}: ${esc(ms.heading || "")}</b><div style="margin-top:5px;line-height:1.55">${fmtRich(ms.solution || "")}</div></div>`).join("")
          : `<div class="ah-hist-item">${fmtRich(p.feedback || p.snippet || "No marking scheme saved.")}</div>`;
        openModal(`${p.subject || p.title} — Marking Scheme`, body + `<button class="ah-btn ah-btn-orange ah-btn-big" id="ahModalDlBtn" type="button">Download Full Exam &amp; Scheme</button>`);
        ov.querySelector("#ahModalDlBtn").onclick = () => downloadExamPaper(p);
        typeset(ov.querySelector("#ahMBody"));
      };
    });
    pager.querySelectorAll("[data-dlpaper]").forEach((btn) => {
      btn.onclick = () => {
        const p = active.find((x) => x.id === btn.dataset.dlpaper);
        if (p) downloadExamPaper(p);
      };
    });
  }

  function renderAutoQuestions() {
    const box = ov.querySelector("#ahAutoQuestionsList");
    box.innerHTML = autoQuestions.map((q) => `
      <div class="ah-ai-question-block">
        <div class="ah-ai-question-head"><span>${esc(q.title)}</span><span>▼</span></div>
        <div class="ah-ai-question-body">${q.body}</div>
      </div>
    `).join("");
    box.querySelectorAll(".ah-ai-question-head").forEach((h) => { h.onclick = () => h.parentElement.classList.toggle("open"); });
    typeset(box);
  }

  function renderPosts() {
    const el = ov.querySelector("#ahFeedList");
    el.innerHTML = (store.posts || []).map((p, idx) => `
      <div class="ah-post-item">
        <div class="ah-feed-head">
          <img src="${safeUrl(p.avatar || store.avatar)}" alt="">
          <div style="flex:1"><b>${esc(p.author)} ${p.isQ ? '<span class="ah-tag ah-tag-blue">QUESTION</span>' : ''}</b><small>${esc(p.time || "Just now")}</small></div>
        </div>
        <p style="margin-top:8px;font-size:13.5px;line-height:1.48">${fmtRich(p.text)}</p>
        ${p.answer ? `<div style="margin-top:8px;padding:9px 11px;border-radius:10px;background:rgba(194,84,0,.1);font-size:12.5px;line-height:1.5">${fmtRich(p.answer)}</div>` : ""}
        <div class="ah-post-actions">
          <button type="button" data-like="${idx}" class="${p.liked ? "liked" : ""}">${p.liked ? "Liked" : "Like"}${p.likes ? " (" + p.likes + ")" : ""}</button>
          <button type="button" data-solve="${idx}">AI Solve</button>
        </div>
      </div>
    `).join("");
    el.querySelectorAll("[data-like]").forEach((b) => {
      b.onclick = () => {
        const p = store.posts[+b.dataset.like];
        if (!p) return;
        p.liked = !p.liked;
        p.likes = Math.max(0, (p.likes || 0) + (p.liked ? 1 : -1));
        saveStore(); renderPosts();
      };
    });
    el.querySelectorAll("[data-solve]").forEach((b) => {
      b.onclick = async () => {
        const p = store.posts[+b.dataset.solve];
        if (!p) return;
        toast("Solving question…");
        try {
          p.answer = await callForgeAI("Answer concisely with LaTeX if helpful:\n" + p.text);
          saveStore(); renderPosts(); typeset(el);
        } catch { toast("Failed, try again."); }
      };
    });
  }

  function renderHistory() {
    const el = ov.querySelector("#ahHistoryList");
    if (!store.history.length) { el.innerHTML = `<p style="opacity:.7;font-size:12.5px;margin-top:6px">No exams done yet.</p>`; return; }
    el.innerHTML = store.history.slice().reverse().map((h) => `
      <div class="ah-hist-item">
        <b>${esc(h.subj)}</b> — ${esc(h.type)} • <b>${esc(h.score)}%</b><br>
        <small>${esc(h.date || "")} ${h.score >= 80 ? "• Certificate Earned" : ""}</small>
      </div>
    `).join("");
  }

  function renderUnits() {
    const list = ov.querySelector("#ahUnitList");
    if (!store.units.length) { list.innerHTML = `<p style="text-align:center;opacity:.65;font-size:12.5px;padding:12px 0">No units yet.</p>`; return; }
    list.innerHTML = store.units.map((u, i) => `
      <div class="ah-unit-row">
        <b>${esc(u.name)}</b>
        <div style="display:flex;gap:10px;align-items:center">
          <span style="font-weight:800;color:#c25400">${esc(u.days)} DAYS</span>
          <button type="button" data-delunit="${i}" class="ah-btn ah-btn-light" style="padding:3px 8px;font-size:11px">✕</button>
        </div>
      </div>
    `).join("");
    list.querySelectorAll("[data-delunit]").forEach((b) => {
      b.onclick = () => { store.units.splice(+b.dataset.delunit, 1); saveStore(); renderUnits(); };
    });
  }

  function renderCategories() {
    const el = ov.querySelector("#ahCategoryChips");
    el.innerHTML = CATEGORIES.map((c) => `<button type="button" class="ah-cat-chip ${c === selCat ? "sel" : ""}" data-cat="${esc(c)}">${esc(c)}</button>`).join("");
    el.querySelectorAll("[data-cat]").forEach((b) => {
      b.onclick = () => { selCat = b.dataset.cat; renderCategories(); showSuggestions(ov.querySelector("#ahPackTopic").value); };
    });
  }

  function renderPacks() {
    const el = ov.querySelector("#ahPacksList");
    if (!store.packs.length) { el.innerHTML = `<p style="opacity:.7;font-size:12.5px;margin:0 14px">No study packs yet. Search a topic above or drop a PDF.</p>`; return; }
    el.innerHTML = store.packs.slice().reverse().map((p) => `
      <div class="ah-pack-card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
          <b style="font-size:14.5px">${esc(p.name)}</b>
          <span class="ah-tag ah-tag-blue">${p.url ? "Book" : "Pack"}</span>
        </div>
        <p style="font-size:11.5px;opacity:.75;margin-top:2px">${esc(p.topic || "")}</p>
        <div class="ah-pack-tags">
          ${p.url ? `<a class="ah-btn ah-btn-orange" href="${safeUrl(p.url)}" target="_blank" rel="noopener" style="padding:5px 10px;font-size:11.5px;text-decoration:none">Open File</a>` : ""}
          ${(p.outline || []).map((o) => `<button type="button" class="ah-pack-tag" data-packq="${esc(p.name + ": " + o)}">${esc(o)}</button>`).join("")}
        </div>
      </div>
    `).join("");
    el.querySelectorAll("[data-packq]").forEach((b) => {
      b.onclick = async () => {
        const topic = b.dataset.packq;
        let lesson = "";
        await runGenCountdown("Loading Study Notes…", [
          "Opening topic outline",
          "Checking uploaded Astral books",
          "Preparing definitions & LaTeX formulas",
          "Structuring worked example"
        ], async () => {
          const bookCtx = store.books.length ? "\nUploaded books: " + store.books.map((bk) => bk.name).join(", ") : "";
          try {
            lesson = await callForgeAI(
              `Write clean, concise university study notes for "${topic}". Include Key Definitions, Essential Formulas in LaTeX ($...$), one Worked Example, and 2 likely exam questions.${bookCtx}`,
              "You are an expert university lecturer. Output clear structured notes with clean LaTeX math."
            );
          } catch {
            lesson = "Failed, try again.";
          }
        });
        openModal(topic, `<div class="ah-pack-lesson">${fmtRich(lesson)}</div>`);
        typeset(ov.querySelector("#ahMBody"));
      };
    });
  }

  function renderOnlineBar() {
    const names = ["Shared Study Room", "Live Sync Active"];
    ov.querySelector("#ahOnlineBar").innerHTML = names.map((u) => `<div class="ah-user-pill"><span class="ah-dot"></span>${esc(u)}</div>`).join("");
  }

  // Google-style live autocomplete inside Packs
  function showSuggestions(rawQ) {
    const ac = ov.querySelector("#ahPackAC");
    const q = String(rawQ || "").trim().toLowerCase();
    const base = (SUGGESTION_BANK[selCat] || []).filter((t) => !q || t.toLowerCase().includes(q));
    const list = base.slice(0, 6);
    if (rawQ && rawQ.trim().length > 1 && !list.some((x) => x.toLowerCase() === q)) {
      list.unshift(rawQ.trim());
    }
    renderACList(list);
    if (q.length >= 2) {
      clearTimeout(acTimer);
      acTimer = setTimeout(async () => {
        try {
          const rep = await callForgeAI(`Suggest 5 short university study topics matching "${rawQ.trim()}" under ${selCat}. Return JSON array of strings only.`);
          const arr = JSON.parse(rep.replace(/```json|```/g, "").trim());
          if (Array.isArray(arr) && arr.length) renderACList([rawQ.trim(), ...arr.slice(0, 5).map(String)]);
        } catch {}
      }, 380);
    }
    ac.classList.toggle("ah-hidden", !list.length);
  }
  function renderACList(items) {
    const ac = ov.querySelector("#ahPackAC");
    const uniq = [...new Set(items.filter(Boolean))].slice(0, 6);
    ac.innerHTML = uniq.map((t) => `<button type="button" class="ah-ac-item" data-pick="${esc(t)}"><span>${esc(t)}</span><span style="font-size:10.5px;color:#c25400;font-weight:800">Build →</span></button>`).join("");
    ac.querySelectorAll("[data-pick]").forEach((b) => {
      b.onclick = () => {
        ac.classList.add("ah-hidden");
        ov.querySelector("#ahPackTopic").value = "";
        buildStudyPack(b.dataset.pick);
      };
    });
  }
  async function buildStudyPack(topic) {
    const year = ov.querySelector("#ahPackYear").value.trim() || "Year 1 Sem 1";
    let outline = ["Core Concepts", "Key Theorems & Formulas", "Worked Examples", "Most-Tested Exam Questions"];
    await runGenCountdown("Building Study Pack…", [
      "Checking syllabus category: " + selCat,
      "Scanning uploaded Astral books",
      "Selecting high-yield subtopics",
      "Saving study pack locally"
    ], async () => {
      const bookCtx = store.books.length ? " Consider uploaded books: " + store.books.map((b) => b.name).join(", ") : "";
      try {
        const rep = await callForgeAI(`Give 5 high-yield, most-tested syllabus subtopics for "${topic}" (${selCat}, ${year}).${bookCtx} Return JSON string array only.`);
        const parsed = JSON.parse(rep.replace(/```json|```/g, "").trim());
        if (Array.isArray(parsed) && parsed.length) outline = parsed.slice(0, 6).map(String);
      } catch {}
    });
    store.packs.push({ name: topic, topic: selCat + " • " + year, outline });
    saveStore(); renderPacks(); toast("Study Pack ready — tap any topic to read!");
  }

  // Real drag-and-drop Cloudinary upload + Firebase sync
  async function handleBookUpload(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    const bar = ov.querySelector("#ahProgBar");
    const fill = ov.querySelector("#ahProgFill");
    const prog = ov.querySelector("#ahUploadProgress");
    bar.classList.remove("ah-hidden");
    fill.style.width = "10%";
    prog.textContent = `Uploading ${files.length} file(s)…`;
    try {
      let done = 0;
      for (const f of files) {
        const fd = new FormData();
        fd.append("file", f);
        fd.append("upload_preset", CLOUD_PRESET);
        const r = await fetch(CLOUD_URL, { method: "POST", body: fd });
        const d = await r.json();
        if (!r.ok || !d.secure_url) throw new Error("Upload failed");
        const book = { name: f.name.replace(/\.[^.]+$/, ""), url: d.secure_url, ts: Date.now() };
        store.books.push(book);
        store.packs.push({ name: book.name, topic: "Uploaded Book", url: book.url, outline: ["Key Concepts", "Practice Questions"] });
        fetch(`${RTDB}/astral_hub/books.json`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(book) }).catch(() => {});
        done++;
        fill.style.width = Math.round((done / files.length) * 100) + "%";
      }
      saveStore(); renderPacks();
      prog.textContent = "Uploaded to your shared bookshelf!";
      setTimeout(() => { bar.classList.add("ah-hidden"); prog.textContent = ""; }, 2200);
      toast("Upload complete!");
    } catch {
      bar.classList.add("ah-hidden");
      prog.textContent = "";
      toast("Failed, try again.");
    }
  }

  // Modal & Camera
  function openModal(title, html) {
    ov.querySelector("#ahMTitle").textContent = title;
    ov.querySelector("#ahMBody").innerHTML = html;
    ov.querySelector("#ahModal").classList.add("open");
  }
  function closeModal() { ov.querySelector("#ahModal").classList.remove("open"); }
  function stopCamera() {
    if (examStream) { examStream.getTracks().forEach((t) => t.stop()); examStream = null; }
    const vid = ov?.querySelector("#ahExamVideo");
    if (vid) vid.srcObject = null;
    ov?.querySelector("#ahCameraModal")?.classList.remove("open");
  }

  // Anti-screenshot & focus-loss shield
  function triggerShield(reason) {
    if (!ov || ov.classList.contains("hidden") || !ov.classList.contains("exam-mode")) return;
    examViolations++;
    const msg = ov.querySelector("#ahShieldMsg");
    if (msg) msg.textContent = `${reason} (Warning ${examViolations}). Copy, print, and screen-capture attempts are logged during active sittings.`;
    ov.querySelector("#ahShield").classList.add("open");
  }

  // Hall flow
  function switchHallTab(t) {
    ov.querySelector("#ahTabStart").classList.toggle("active", t === "start");
    ov.querySelector("#ahTabHist").classList.toggle("active", t === "history");
    ov.querySelector("#ahViewStart").classList.toggle("ah-hidden", t !== "start");
    ov.querySelector("#ahViewHistory").classList.toggle("ah-hidden", t !== "history");
    hideHallForms();
  }
  function hideHallForms() {
    ["#ahFormPersonal", "#ahFormLobby", "#ahLiveExam"].forEach((id) => ov.querySelector(id).classList.add("ah-hidden"));
  }
  function showHallForm(which) {
    hideHallForms();
    ov.querySelector("#ahViewStart").classList.add("ah-hidden");
    ov.querySelector("#ahViewHistory").classList.add("ah-hidden");
    ov.querySelector(which === "personal" ? "#ahFormPersonal" : "#ahFormLobby").classList.remove("ah-hidden");
  }
  function setSeg(k, v) {
    if (k === "sem") { sem = v; ov.querySelector("#ahSem1").classList.toggle("sel", v === "1"); ov.querySelector("#ahSem2").classList.toggle("sel", v === "2"); }
    else { examType = v; ov.querySelector("#ahTypeCAT").classList.toggle("sel", v === "CAT"); ov.querySelector("#ahTypeFinal").classList.toggle("sel", v === "Final"); }
  }

  async function generateExam() {
    curSubj = ov.querySelector("#ahSubject").value.trim() || "Linear Algebra";
    curYear = ov.querySelector("#ahYear").value.trim() || "First Year";
    curUni = ov.querySelector("#ahUni").value.trim() || store.uni;
    curName = ov.querySelector("#ahFullname").value.trim() || store.name;
    examViolations = 0;
    examQuestions = [
      {
        q: "QUESTION ONE (30 MARKS)",
        subs: [
          { t: "a) Define the core principles of " + curSubj + ".", m: "(8 marks)" },
          { t: "b) Solve a standard worked problem demonstrating key methods.", m: "(12 marks)" },
          { t: "c) Discuss one practical application.", m: "(10 marks)" }
        ]
      }
    ];
    await runGenCountdown("Generating High-Quality Exam…", [
      "Fetching Chuka, Karatina & Strathmore repos",
      "Scanning uploaded Astral books (" + store.books.length + ")",
      "Selecting most-set & predictable questions",
      "Formatting marks & LaTeX equations"
    ], async () => {
      examRepoRefs = await fetchUniversityPapers(curSubj);
      const repoContext = examRepoRefs.length
        ? "Public university repository references:\n" + examRepoRefs.map((r) => `- ${r.source}: ${r.title}`).join("\n")
        : "Follow standard East African university syllabus.";
      const bookContext = store.books.length
        ? "\nStudent uploaded books/notes in Astral (draw predictable questions from these topics too):\n" + store.books.map((b) => `- ${b.name}`).join("\n")
        : "";
      try {
        const prompt = `${repoContext}${bookContext}\n\nGenerate the MOST-SET, HIGH-PROBABILITY, high-quality university ${examType} exam paper for "${curSubj}" (${curUni}, ${curYear}, Semester ${sem}). Use clean LaTeX math ($...$) where appropriate. Return ONLY a valid JSON array of 3 objects: [{"q":"QUESTION ONE (30 MARKS)","subs":[{"t":"a) ...","m":"(10 marks)"}]}]. No markdown fences.`;
        const reply = await callForgeAI(prompt, "You are a senior university examiner. Return ONLY valid JSON with crisp academic questions and valid LaTeX.");
        const parsed = JSON.parse(reply.replace(/```json|```/g, "").trim());
        if (Array.isArray(parsed) && parsed.length) examQuestions = parsed;
      } catch {}
    });
    renderExamPaper();
    hideHallForms();
    ov.querySelector("#ahLiveExam").classList.remove("ah-hidden");
    ov.classList.add("exam-mode");
    examTimeLeft = examType === "CAT" ? 1800 : 5400;
    startExamTimer();
    ov.scrollTop = 0;
  }

  function renderExamPaper() {
    const container = ov.querySelector("#ahLiveExam");
    const repoChips = examRepoRefs.length
      ? `<div>${examRepoRefs.map((r) => `<span class="ah-repo-chip">${esc(r.source)}: ${esc(r.title.slice(0, 58))}</span>`).join(" ")}</div>` : "";
    let html = `
      <div class="ah-exam-paper">
        <div class="ah-watermark">${esc(curName)}\n${esc(new Date().toLocaleDateString())}</div>
        <div class="ah-paper-header">
          <img src="${UNI_LOGO}" alt="Logo">
          <h2>${esc(curUni.toUpperCase())}</h2>
          <p>Official Assessment Sheet • Astral Exam Hub</p>
          <div class="ah-paper-meta">${esc(curSubj.toUpperCase())} — ${esc(examType.toUpperCase())}<br>${esc(curYear.toUpperCase())} • SEMESTER ${esc(sem)}</div>
          <div style="display:flex;justify-content:space-between;font-size:11px;font-weight:700;border-top:1px solid #000;border-bottom:1px solid #000;padding:4px 0;margin-top:8px">
            <span>DATE: ${esc(new Date().toLocaleDateString())}</span>
            <span>TIME: ${examType === "CAT" ? "30 MINS" : "1½ HOURS"}</span>
          </div>
          <div class="ah-paper-instructions">INSTRUCTIONS: Copy, print, and screen capture are monitored. Switching apps pauses the paper.</div>
          ${repoChips}
        </div>
        <div id="ahTimer" style="text-align:center;font-size:21px;font-weight:800;color:#c25400;margin:8px 0">30:00</div>
    `;
    examQuestions.forEach((q, qi) => {
      html += `<div class="ah-paper-q"><h4>${esc(q.q)}</h4>`;
      (q.subs || []).forEach((s, si) => {
        const subId = `q_${qi}_${si}`;
        html += `
          <div class="ah-paper-sub">
            <div style="flex:1">${esc(s.t)}
              <div class="ah-q-answer-zone">
                <textarea id="ah_ans_${subId}" placeholder="Type your answer here..."></textarea>
                <div class="ah-cam-box" data-cam="${subId}">
                  <svg viewBox="0 0 24 24"><path d="M12 15.2A3.2 3.2 0 1 0 8.8 12 3.2 3.2 0 0 0 12 15.2zM9 2L7.17 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-3.17L15 2H9zm3 15a5 5 0 1 1 5-5 5 5 0 0 1-5 5z"/></svg>
                  Camera Capture — Attach written solution
                </div>
                <div class="ah-cam-preview" id="ah_prev_${subId}"></div>
              </div>
            </div>
            <span class="ah-marks">${esc(s.m || "")}</span>
          </div>`;
      });
      html += `</div><div class="ah-page-break"></div>`;
    });
    html += `
        <button class="ah-btn ah-btn-orange ah-btn-big" id="ahSubmitExamBtn" type="button">Finish &amp; Submit for Marking Scheme</button>
        <button class="ah-btn ah-btn-light ah-btn-big" id="ahExitExamBtn" type="button">Exit Exam</button>
        <div class="ah-paper-footer"><img src="${UNI_LOGO}" alt=""><span>Astral Exam Hub • ${esc(curSubj)}</span></div>
      </div>`;
    container.innerHTML = html;
    container.querySelectorAll("[data-cam]").forEach((box) => {
      box.onclick = () => {
        activeSubId = box.dataset.cam;
        ov.querySelector("#ahCameraModal").classList.add("open");
        navigator.mediaDevices?.getUserMedia({ video: { facingMode: "environment" } })
          .then((stream) => { examStream = stream; ov.querySelector("#ahExamVideo").srcObject = stream; })
          .catch(() => { stopCamera(); toast("Camera access denied."); });
      };
    });
    container.querySelector("#ahSubmitExamBtn").onclick = submitExam;
    container.querySelector("#ahExitExamBtn").onclick = exitExam;
    typeset(container);
  }

  function startExamTimer() {
    clearInterval(examTimer);
    const upd = () => {
      const m = Math.floor(examTimeLeft / 60);
      const s = examTimeLeft % 60;
      const el = ov.querySelector("#ahTimer");
      if (el) el.textContent = m + ":" + (s < 10 ? "0" : "") + s;
    };
    upd();
    examTimer = setInterval(() => {
      examTimeLeft--; upd();
      if (examTimeLeft <= 0) { clearInterval(examTimer); submitExam(); }
    }, 1000);
  }

  function exitExam() {
    clearInterval(examTimer); stopCamera();
    ov.classList.remove("exam-mode");
    ov.querySelector("#ahShield").classList.remove("open");
    hideHallForms();
    ov.querySelector("#ahViewStart").classList.remove("ah-hidden");
  }

  async function submitExam() {
    clearInterval(examTimer); stopCamera();
    ov.classList.remove("exam-mode");
    ov.querySelector("#ahShield").classList.remove("open");
    toast("Generating structured marking scheme…");
    let answersSummary = "";
    examQuestions.forEach((q, qi) => {
      (q.subs || []).forEach((s, si) => {
        const val = ov.querySelector(`#ah_ans_q_${qi}_${si}`)?.value?.trim() || "(blank)";
        answersSummary += `${q.q} ${s.t}\nStudent: ${val}\n\n`;
      });
    });

    let score = 70;
    let feedback = "Review definitions and show complete step-by-step workings.";
    let markingScheme = examQuestions.map((q) => ({ heading: q.q, solution: "Show full derivations, define terms clearly, and state units/conclusions." }));
    try {
      const res = await callForgeAI(
        `Grade this "${curSubj}" (${examType}) exam and produce structured step-by-step solutions for every question. Return JSON ONLY: {"score":0-100,"feedback":"short summary","weakTopic":"topic","markingScheme":[{"heading":"QUESTION ONE","solution":"well-structured step-by-step answer"}]}.\n\n${answersSummary.slice(0, 3800)}`,
        "You are a senior university examiner. Return ONLY valid JSON."
      );
      const parsed = JSON.parse(res.replace(/```json|```/g, "").trim());
      if (typeof parsed.score === "number") score = Math.max(0, Math.min(100, Math.round(parsed.score)));
      if (parsed.feedback) feedback = String(parsed.feedback);
      if (Array.isArray(parsed.markingScheme) && parsed.markingScheme.length) markingScheme = parsed.markingScheme;
      if (parsed.weakTopic) store.focus.push(curSubj + " — " + String(parsed.weakTopic));
    } catch {}

    const examRec = {
      id: "ex_" + Date.now(),
      subject: curSubj,
      title: curSubj,
      type: examType,
      year: curYear,
      sem,
      uni: curUni,
      author: curName,
      score,
      feedback,
      snippet: feedback,
      questions: examQuestions,
      markingScheme,
      repoRefs: examRepoRefs,
      ts: Date.now()
    };
    store.papers++;
    store.totalScore += score;
    if (score >= 80) store.certs++;
    store.history.push({ subj: curSubj, score, date: new Date().toLocaleString(), type: examType });
    store.cards.push({ cardQ: curSubj + ": Key concept review", cardA: feedback });
    store.completedFeed.unshift(examRec);
    store.completedFeed = store.completedFeed.slice(0, 12);

    // Publish shared exam to Firebase RTDB so Home shows it with Download & Marking Scheme
    fetch(`${RTDB}/astral_hub/shared_exams.json`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(examRec) }).catch(() => {});
    if (isMulti && multiCode) {
      const mrec = { code: multiCode, subj: curSubj, student: curName, score, ts: Date.now() };
      store.multiResults.push(mrec);
      fetch(`${RTDB}/astral_hub/results/${encodeURIComponent(multiCode)}.json`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(mrec) }).catch(() => {});
    }
    saveStore(); renderAll(); exitExam(); go("home");
    toast("Graded: " + score + "% — Exam & Marking Scheme ready");
    beep(880);
  }

  // AI Study
  function setAIMode(mode) {
    aiMode = mode;
    ov.querySelector("#ahAiDrawer").classList.remove("open");
    ov.querySelectorAll("[data-aimode]").forEach((b) => b.classList.toggle("active", b.dataset.aimode === mode));
    const body = ov.querySelector("#ahAiChatBody");
    const intro = {
      playground: "Ask anything or verify your coursework step-by-step.",
      math: "Math Validator: Enter an equation or integral to check step-by-step.",
      gap: "Gap Practice: Name a weak topic and I'll quiz you right away.",
      files: store.books.length ? "Uploaded Books: " + store.books.map((b) => esc(b.name)).join(", ") : "No books yet. Drag & drop PDFs inside Packs.",
      readiness: `Readiness Score: ${store.papers ? Math.round(store.totalScore / store.papers) : 0}% across ${store.papers} paper(s).`
    };
    body.innerHTML = `<div class="ah-bubble in">${intro[mode] || intro.playground}</div>`;
  }
  async function askAI() {
    const inp = ov.querySelector("#ahAiInput");
    const q = inp.value.trim(); if (!q) return;
    const body = ov.querySelector("#ahAiChatBody");
    body.innerHTML += `<div class="ah-bubble out">${esc(q)}<div class="ah-meta">You</div></div>`;
    inp.value = "";
    const loading = document.createElement("div");
    loading.className = "ah-bubble in"; loading.textContent = "Thinking…";
    body.appendChild(loading); body.scrollTop = body.scrollHeight;
    try {
      const reply = await callForgeAI(`[Mode: ${aiMode} | Subject: ${ov.querySelector("#ahAiSubject").value}]\n${q}`);
      loading.innerHTML = `${fmtRich(reply)}<div class="ah-meta">Astral Tutor</div>`;
      typeset(loading);
    } catch { loading.textContent = "Failed, try again."; }
    body.scrollTop = body.scrollHeight;
  }

  // Real-time Shared Users Chat (Firebase RTDB)
  async function loadChat() {
    try {
      const r = await fetch(`${RTDB}/astral_hub/chat.json?orderBy="$key"&limitToLast=40`);
      if (!r.ok) return;
      const data = await r.json();
      const body = ov.querySelector("#ahUsersChatBody");
      const list = data && typeof data === "object" ? Object.values(data) : [];
      const sig = JSON.stringify(list.map((x) => x.ts + ":" + x.text));
      if (sig === lastChatSig) return;
      lastChatSig = sig;
      if (!list.length) { body.innerHTML = `<div class="ah-bubble in">Say hi to start the shared study room.</div>`; return; }
      body.innerHTML = list.map((m) => {
        const mine = m.author === store.name;
        return `<div class="ah-bubble ${mine ? "out" : "in"}">${mine ? "" : `<b>${esc(m.author || "Student")}</b><br>`}${esc(m.text)}<div class="ah-meta">${esc(m.time || "")}</div></div>`;
      }).join("");
      body.scrollTop = body.scrollHeight;
    } catch {}
  }
  function startChatSync() { loadChat(); if (chatPoll) clearInterval(chatPoll); chatPoll = setInterval(loadChat, 3500); }
  function stopChatSync() { if (chatPoll) { clearInterval(chatPoll); chatPoll = null; } }
  async function sendUserMsg() {
    const inp = ov.querySelector("#ahUserMsg");
    const v = inp.value.trim(); if (!v) return;
    inp.value = "";
    const msg = { author: store.name, text: v, ts: Date.now(), time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) };
    const body = ov.querySelector("#ahUsersChatBody");
    body.innerHTML += `<div class="ah-bubble out">${esc(msg.text)}<div class="ah-meta">${esc(msg.time)}</div></div>`;
    body.scrollTop = body.scrollHeight;
    try { await fetch(`${RTDB}/astral_hub/chat.json`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(msg) }); loadChat(); }
    catch { toast("Failed, try again."); }
  }

  function openCertificates() {
    if (!store.certs) return openModal("Certificates", `<p style="font-size:13px">Score 80% or higher on an exam to earn a certificate.</p>`);
    openModal("Certificates", `<canvas id="ahCertCanvas" class="ah-cert-canvas" width="600" height="400"></canvas><button class="ah-btn ah-btn-orange ah-btn-big" id="ahDlCertBtn" type="button">Download Certificate (PNG)</button>`);
    const canvas = ov.querySelector("#ahCertCanvas");
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fffdf8"; ctx.fillRect(0, 0, 600, 400);
    ctx.strokeStyle = "#c25400"; ctx.lineWidth = 8; ctx.strokeRect(12, 12, 576, 376);
    ctx.fillStyle = "#c25400"; ctx.font = "bold 24px Georgia"; ctx.textAlign = "center";
    ctx.fillText("CERTIFICATE OF ACHIEVEMENT", 300, 70);
    ctx.fillStyle = "#333"; ctx.font = "14px Georgia"; ctx.fillText("This certifies that", 300, 118);
    ctx.fillStyle = "#111"; ctx.font = "bold 28px Georgia"; ctx.fillText(store.name, 300, 162);
    ctx.fillStyle = "#333"; ctx.font = "13px Georgia";
    ctx.fillText("has successfully completed the assessment at", 300, 200);
    ctx.fillText(store.uni, 300, 222);
    ctx.fillText("Average: " + (store.papers ? Math.round(store.totalScore / store.papers) : 0) + "% • " + new Date().toLocaleDateString(), 300, 258);
    ctx.font = "italic 16px Georgia"; ctx.fillText("Astral Academic Registrar", 300, 338);
    ov.querySelector("#ahDlCertBtn").onclick = () => {
      const a = document.createElement("a"); a.href = canvas.toDataURL("image/png");
      a.download = "Astral_Certificate_" + store.name.replace(/\s+/g, "_") + ".png"; a.click();
      toast("Certificate Downloaded!");
    };
  }

  function openFlash() {
    if (!store.cards.length) {
      store.cards.push({ cardQ: "State the Rank-Nullity Theorem (Linear Algebra).", cardA: "For a linear map T: V → W, rank(T) + nullity(T) = dim(V)." });
      saveStore();
    }
    fIdx = 0;
    const render = () => {
      const c = store.cards[fIdx];
      openModal("Flashcards", `
        <div style="background:#2b1a08;color:#fff;padding:18px;border-radius:14px;text-align:center">
          <small style="letter-spacing:1px;color:#ffcc80">CARD ${fIdx + 1} / ${store.cards.length}</small>
          <h3 style="margin:10px 0;font-size:15.5px;color:#fff">${esc(c.cardQ)}</h3>
          <button class="ah-btn ah-btn-yellow" id="ahFlipBtn" type="button">Flip Answer</button>
          <p id="ahFlashAns" class="ah-hidden" style="margin-top:10px;font-size:13.5px;line-height:1.5;color:#fff">${esc(c.cardA)}</p>
        </div>
        <div style="display:flex;gap:8px;margin-top:12px;justify-content:center">
          <button class="ah-btn ah-btn-light" id="ahFcPrev" type="button">Prev</button>
          <button class="ah-btn ah-btn-orange" id="ahFcKnow" type="button">I Know It</button>
          <button class="ah-btn ah-btn-dark" id="ahFcNext" type="button">Next</button>
        </div>`);
      ov.querySelector("#ahFlipBtn").onclick = () => ov.querySelector("#ahFlashAns").classList.toggle("ah-hidden");
      ov.querySelector("#ahFcPrev").onclick = () => { fIdx = (fIdx - 1 + store.cards.length) % store.cards.length; render(); };
      ov.querySelector("#ahFcNext").onclick = () => { fIdx = (fIdx + 1) % store.cards.length; render(); };
      ov.querySelector("#ahFcKnow").onclick = () => {
        store.known++; if (store.known >= 5) { store.streak++; store.known = 0; toast("5/5 Done! Streak +1"); }
        saveStore(); renderAll(); fIdx = (fIdx + 1) % store.cards.length; render();
      };
    };
    render();
  }

  function bindEvents() {
    ov.querySelector("#ahBackForgeBtn").onclick = () => window.closeExamHub();
    ov.querySelector("#ahTopAiBtn").onclick = () => go("ai");
    ov.querySelector("#ahTopAvatar").onclick = () => go("more");
    ov.querySelector("#ahOpenHallBtn").onclick = () => go("hall");
    ov.querySelector("#ahOpenFlashBtn").onclick = openFlash;
    ov.querySelector("#ahViewHistLink").onclick = () => { go("hall"); switchHallTab("history"); };
    ov.querySelector("#ahOpenFocusLink").onclick = () => openModal("Active Focus Areas", store.focus.length ? store.focus.map((f) => `<div class="ah-hist-item">${esc(f)}</div>`).join("") : `<p style="font-size:12.5px">No focus areas yet.</p>`);
    ov.querySelector("#ahOpenCertsLink").onclick = openCertificates;
    ov.querySelector("#ahCertBtn").onclick = openCertificates;
    ov.querySelector("#ahModalClose").onclick = closeModal;
    ov.querySelector("#ahModal").onclick = (e) => { if (e.target.id === "ahModal") closeModal(); };
    ov.querySelector("#ahShieldResume").onclick = () => ov.querySelector("#ahShield").classList.remove("open");
    ov.querySelectorAll(".ah-nav-item").forEach((b) => { b.onclick = () => go(b.dataset.ahnav); });

    // Auto question
    ov.querySelector("#ahNewAutoQBtn").onclick = async () => {
      toast("Generating question…");
      try {
        const res = await callForgeAI('Give one short university revision question & solution in JSON only: {"title":"Subject: Topic","body":"<b>Question:</b> ...<br><b>Solution:</b> ..."}');
        const parsed = JSON.parse(res.replace(/```json|```/g, "").trim());
        if (parsed.title && parsed.body) {
          autoQuestions.unshift({ title: String(parsed.title), body: fmtRich(String(parsed.body)).replace(/&lt;(\/?)(b|br|sup|sub)&gt;/gi, "<$1$2>") });
          autoQuestions = autoQuestions.slice(0, 6);
          renderAutoQuestions();
        }
      } catch { toast("Failed, try again."); }
    };

    // Shared Posts -> Firebase RTDB
    const addPost = (isQ) => {
      const inp = ov.querySelector("#ahPostInput");
      const text = inp.value.trim(); if (!text) return toast("Type something first");
      const post = { author: store.name, avatar: store.avatar, text, isQ, time: "Just now", ts: Date.now(), likes: 0, liked: false };
      store.posts.unshift(post); store.posts = store.posts.slice(0, 25);
      inp.value = ""; saveStore(); renderPosts();
      fetch(`${RTDB}/astral_hub/posts.json`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(post) }).catch(() => {});
      toast("Posted!");
    };
    ov.querySelector("#ahPostBtn").onclick = () => addPost(false);
    ov.querySelector("#ahAskPostBtn").onclick = () => addPost(true);

    // Add unit modal
    ov.querySelector("#ahAddUnitBtn").onclick = () => {
      openModal("Add Exam Unit", `<label>Unit Name</label><input id="ahUnitName" placeholder="e.g. Linear Algebra"><label>Days Left</label><input id="ahUnitDays" type="number" min="1" value="14"><button class="ah-btn ah-btn-orange ah-btn-big" id="ahSaveUnitBtn" type="button">Add Unit</button>`);
      ov.querySelector("#ahSaveUnitBtn").onclick = () => {
        const name = ov.querySelector("#ahUnitName").value.trim();
        const days = ov.querySelector("#ahUnitDays").value.trim();
        if (!name || !days) return;
        store.units.push({ name, days }); saveStore(); renderUnits(); closeModal(); toast("Unit added");
      };
    };

    ov.querySelector("#ahOpenResultsBtn").onclick = async () => {
      openModal("Multi-User Results", `<p style="font-size:12.5px">Loading shared results…</p>`);
      let rows = store.multiResults.slice();
      if (multiCode) {
        try {
          const r = await fetch(`${RTDB}/astral_hub/results/${encodeURIComponent(multiCode)}.json`);
          const data = await r.json();
          if (data && typeof data === "object") rows = Object.values(data);
        } catch {}
      }
      ov.querySelector("#ahMBody").innerHTML = rows.length ? rows.map((r) => `<div class="ah-hist-item"><b>${esc(r.subj)}</b> (${esc(r.code || "")})<br>${esc(r.student || store.name)} — <b>${esc(r.score)}%</b></div>`).join("") : `<p style="font-size:13px">No multi-user results yet.</p>`;
    };

    // Hall
    ov.querySelector("#ahTabStart").onclick = () => switchHallTab("start");
    ov.querySelector("#ahTabHist").onclick = () => switchHallTab("history");
    ov.querySelector("#ahStartPersonalBtn").onclick = () => { isMulti = false; showHallForm("personal"); };
    ov.querySelector("#ahOpenLobbyBtn").onclick = () => showHallForm("lobby");
    ov.querySelector("#ahBackStart1").onclick = () => switchHallTab("start");
    ov.querySelector("#ahBackStart2").onclick = () => switchHallTab("start");
    ov.querySelector("#ahSem1").onclick = () => setSeg("sem", "1");
    ov.querySelector("#ahSem2").onclick = () => setSeg("sem", "2");
    ov.querySelector("#ahTypeCAT").onclick = () => setSeg("type", "CAT");
    ov.querySelector("#ahTypeFinal").onclick = () => setSeg("type", "Final");
    ov.querySelector("#ahGenExamBtn").onclick = generateExam;
    ov.querySelector("#ahElitePersBtn").onclick = () => { isMulti = false; showHallForm("personal"); toast("ELITE practice mode ready."); };
    ov.querySelector("#ahEliteMultiBtn").onclick = () => { isMulti = true; showHallForm("lobby"); toast("ELITE group mode ready."); };
    ov.querySelector("#ahHostBtn").onclick = async () => {
      const subj = ov.querySelector("#ahHostSubject").value.trim() || "Linear Algebra";
      const code = "AX-" + Math.floor(1000 + Math.random() * 9000);
      multiCode = code; isMulti = true;
      try {
        await fetch(`${RTDB}/astral_hub/lobbies/${code}.json`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code, subj, host: store.name, uni: store.uni, ts: Date.now() }) });
        toast("Session Published! Code: " + code);
      } catch { toast("Saved locally. Code: " + code); }
      ov.querySelector("#ahJoinCode").value = code;
    };
    ov.querySelector("#ahJoinBtn").onclick = async () => {
      const c = ov.querySelector("#ahJoinCode").value.trim().toUpperCase();
      if (!/^AX-\d{4}$/.test(c)) return toast("Invalid code format (AX-1234)");
      try {
        const r = await fetch(`${RTDB}/astral_hub/lobbies/${c}.json`);
        const d = await r.json();
        if (d && d.subj) { ov.querySelector("#ahSubject").value = d.subj; toast("Joined " + c + " — " + d.subj); }
        else if (c !== multiCode) return toast("Session code not found.");
      } catch {}
      isMulti = true; multiCode = c; showHallForm("personal");
    };

    // Camera modal
    ov.querySelector("#ahCloseCamBtn").onclick = stopCamera;
    ov.querySelector("#ahCaptureBtn").onclick = () => {
      const vid = ov.querySelector("#ahExamVideo");
      const c = document.createElement("canvas"); c.width = 240; c.height = 240;
      c.getContext("2d").drawImage(vid, 0, 0, 240, 240);
      const data = c.toDataURL("image/jpeg", 0.78);
      const prev = ov.querySelector("#ah_prev_" + activeSubId);
      if (prev) prev.innerHTML += `<img src="${data}" alt="Captured">`;
      stopCamera(); toast("Captured and attached.");
    };

    // Packs — Google-style autocomplete + drag-drop
    const packIn = ov.querySelector("#ahPackTopic");
    packIn.addEventListener("input", () => showSuggestions(packIn.value));
    packIn.addEventListener("focus", () => showSuggestions(packIn.value));
    packIn.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && packIn.value.trim()) {
        e.preventDefault();
        ov.querySelector("#ahPackAC").classList.add("ah-hidden");
        const val = packIn.value.trim(); packIn.value = "";
        buildStudyPack(val);
      }
    });
    document.addEventListener("click", (e) => {
      if (!e.target.closest?.(".ah-ac-wrap")) ov.querySelector("#ahPackAC")?.classList.add("ah-hidden");
    });

    const dz = ov.querySelector("#ahDropzone");
    const fi = ov.querySelector("#ahBookFile");
    dz.onclick = () => fi.click();
    fi.onchange = () => handleBookUpload(fi.files);
    ["dragenter", "dragover"].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add("dragover"); }));
    ["dragleave", "drop"].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove("dragover"); }));
    dz.addEventListener("drop", (e) => handleBookUpload(e.dataTransfer?.files));

    // AI Study & Users Chat
    ov.querySelector("#ahAiMenuBtn").onclick = () => ov.querySelector("#ahAiDrawer").classList.add("open");
    ov.querySelector("#ahAiDrawer").onclick = (e) => { if (e.target.id === "ahAiDrawer") e.target.classList.remove("open"); };
    ov.querySelectorAll("[data-aimode]").forEach((b) => { b.onclick = () => setAIMode(b.dataset.aimode); });
    ov.querySelector("#ahPillTutor").onclick = () => setAIMode("playground");
    ov.querySelector("#ahPillMath").onclick = () => setAIMode("math");
    ov.querySelector("#ahPillGap").onclick = () => setAIMode("gap");
    ov.querySelector("#ahAiSendBtn").onclick = askAI;
    ov.querySelector("#ahAiInput").addEventListener("keydown", (e) => { if (e.key === "Enter") askAI(); });
    ov.querySelector("#ahUserSendBtn").onclick = sendUserMsg;
    ov.querySelector("#ahUserMsg").addEventListener("keydown", (e) => { if (e.key === "Enter") sendUserMsg(); });

    // Settings
    ov.querySelector("#ahSaveProfileBtn").onclick = () => {
      store.name = ov.querySelector("#ahSetName").value.trim() || store.name;
      store.uni = ov.querySelector("#ahSetUni").value.trim() || store.uni;
      saveStore(); renderAll(); toast("Profile Saved");
    };
    ov.querySelector("#ahAvatarUpload").onchange = (e) => {
      const f = e.target.files?.[0]; if (!f) return;
      const r = new FileReader();
      r.onload = (ev) => { store.avatar = ev.target.result; saveStore(); renderAll(); toast("Avatar Updated"); };
      r.readAsDataURL(f);
    };
    ov.querySelector("#ahThemeSelect").onchange = (e) => { applyTheme(e.target.value); saveStore(); toast("Theme: " + e.target.value); };
    ov.querySelector("#ahSoundToggle").onchange = (e) => { store.sound = e.target.checked; saveStore(); toast("Sound " + (store.sound ? "On" : "Off")); };
    
    // Explicit Generate Study Pack button
    const genPackBtn = ov.querySelector("#ahGenPackBtn");
    if (genPackBtn) {
      genPackBtn.onclick = () => {
        const val = ov.querySelector("#ahPackTopic").value.trim();
        if (!val) return toast("Type a subject or topic first");
        ov.querySelector("#ahPackAC")?.classList.add("ah-hidden");
        ov.querySelector("#ahPackTopic").value = "";
        buildStudyPack(val);
      };
    }

    // First-time student profile onboarding
    const obAvatar = ov.querySelector("#ahObAvatar");
    if (obAvatar) {
      obAvatar.onchange = (e) => {
        const f = e.target.files?.[0]; if (!f) return;
        const r = new FileReader();
        r.onload = (ev) => { store.avatar = ev.target.result; ov.querySelector("#ahObPreview").src = store.avatar; };
        r.readAsDataURL(f);
      };
    }
    const obSave = ov.querySelector("#ahObSaveBtn");
    if (obSave) {
      obSave.onclick = () => {
        const n = ov.querySelector("#ahObName").value.trim();
        const u = ov.querySelector("#ahObUni").value.trim();
        if (!n) return toast("Please enter your name");
        store.name = n;
        store.uni = u || "My University";
        store.onboarded = true;
        saveStore();
        renderAll();
        ov.querySelector("#ahOnboard").classList.remove("open");
        toast("Profile ready, " + store.name + "!");
      };
    }
    ov.querySelector("#ahBgBtn").onclick = () => {
      themeIdx = (themeIdx + 1) % BG_THEMES.length;
      const tint = store.theme === "Dark" ? "rgba(20,16,13,.90)" : "rgba(249,241,225,.90)";
      ov.style.backgroundImage = `linear-gradient(${tint},${tint}), url('${BG_THEMES[themeIdx]}')`;
      toast("Background updated");
    };

    // Anti-cheat & screenshot deterrence
    const guard = (e) => {
      if (ov && !ov.classList.contains("hidden") && ov.classList.contains("exam-mode")) {
        e.preventDefault();
        triggerShield("Copy or print blocked");
      }
    };
    document.addEventListener("copy", guard);
    document.addEventListener("paste", guard);
    document.addEventListener("contextmenu", guard);
    document.addEventListener("keydown", (e) => {
      if (!ov || ov.classList.contains("hidden") || !ov.classList.contains("exam-mode")) return;
      if (e.key === "PrintScreen" || ((e.ctrlKey || e.metaKey) && ["p", "s", "c", "v"].includes(e.key.toLowerCase())) || (e.metaKey && e.shiftKey && e.key.toLowerCase() === "s")) {
        e.preventDefault();
        try { navigator.clipboard?.writeText(""); } catch {}
        triggerShield("Screen capture shortcut blocked");
      }
    });
    document.addEventListener("visibilitychange", () => { if (document.hidden) triggerShield("App or tab switch detected"); });
    window.addEventListener("blur", () => triggerShield("Window focus lost"));
  }

  window.openExamHub = function (tab) {
    ensureOverlay().classList.remove("hidden");
    if (!store.onboarded && !store.name) {
      ov.querySelector("#ahOnboard")?.classList.add("open");
    }
    const map = { papers: "hall", tutor: "ai", countdown: "home", cards: "home", focus: "home", home: "home", hall: "hall", ai: "ai", users: "users", packs: "packs", more: "more" };
    if (tab && map[String(tab).toLowerCase()]) go(map[String(tab).toLowerCase()]);
    renderAll();
  };
  window.closeExamHub = function () {
    stopCamera(); stopChatSync(); clearInterval(examTimer);
    if (ov) {
      ov.classList.remove("exam-mode");
      ov.querySelector("#ahShield")?.classList.remove("open");
      ov.classList.add("hidden");
    }
  };
})();