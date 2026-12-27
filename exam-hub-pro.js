/* Astral Exam Hub Pro — 20 Features + Image Studio (clean rebuild)
 * Zero hardcoded private API keys. All AI/papers route via https://forge-proxy.onrender.com
 */
(function () {
  "use strict";

  const CFG = {
    proxy: "https://forge-proxy.onrender.com",
    fbBase: "https://astral-technologies-default-rtdb.firebaseio.com/astral_exam_hub",
    cloudName: "iiu9xncx",
    uploadPreset: "novi_uploads",
    cloudFolder: "astral_exam_hub",
  };

  const LS = {
    cards: "ahp_flashcards_v2",
    exams: "ahp_countdowns_v2",
    syllabus: "ahp_syllabus_v2",
    bookmarks: "ahp_bookmarks_v2",
    scores: "ahp_scores_v2",
    vault: "ahp_vault_v2",
    theme: "ahp_theme_v2",
    viva: "ahp_viva_v2",
    imageStudio: "ahp_imgstudio_v2",
  };

  const readLS = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
  const writeLS = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  const typeset = () => { if (window.MathJax?.typesetPromise) window.MathJax.typesetPromise().catch(() => {}); };

  async function fetchT(url, opts = {}, ms = 25000) {
    const ctrl = new AbortController();
    const id = setTimeout(() => ctrl.abort(), ms);
    try { return await fetch(url, { ...opts, signal: ctrl.signal }); }
    finally { clearTimeout(id); }
  }

  async function aiAsk(prompt, system) {
    const sys = system || "You are Astral Exam Hub AI Tutor. Use valid LaTeX ($...$ and $$...$$) for math.";
    const r = await fetchT(`${CFG.proxy}/api/ai`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: prompt, prompt, system: sys,
        messages: [{ role: "system", content: sys }, { role: "user", content: prompt }],
      }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      const detail = j.errors ? j.errors.map(e => `${e.provider}: ${e.error}`).join("; ") : (j.error || `HTTP ${r.status}`);
      throw new Error(detail);
    }
    return j.text || "No response";
  }

  async function aiImage(prompt) {
    const r = await fetchT(`${CFG.proxy}/api/image`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt }),
    }, 35000);
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.url) {
      const detail = j.errors ? j.errors.map(e => `${e.provider}: ${e.error}`).join("; ") : (j.error || `HTTP ${r.status}`);
      throw new Error(detail);
    }
    return { url: j.url, candidates: j.candidates || [], provider: j.provider };
  }

  function loadJSZip() {
    if (window.JSZip) return Promise.resolve(window.JSZip);
    return new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js";
      const timer = setTimeout(() => rej(new Error("JSZip load timeout")), 8000);
      s.onload = () => { clearTimeout(timer); res(window.JSZip); };
      s.onerror = () => {
        clearTimeout(timer);
        const s2 = document.createElement("script");
        s2.src = "https://unpkg.com/jszip@3.10.1/dist/jszip.min.js";
        s2.onload = () => res(window.JSZip);
        s2.onerror = () => rej(new Error("JSZip CDN blocked"));
        document.head.appendChild(s2);
      };
      document.head.appendChild(s);
    });
  }

  const FEATURES = [
    ["01", "Uni Papers", "UoN · KU · Chuka · KarU"],
    ["02", "CBT Exam", "Timed simulator"],
    ["03", "Analytics", "Score & mastery"],
    ["04", "Timetable", "AI study plan"],
    ["05", "Flashcards", "SM-2 repetition"],
    ["06", "AI Grader", "Marking scheme"],
    ["07", "Formulas", "LaTeX vault"],
    ["08", "Peer Forum", "Firebase Q&A"],
    ["09", "Audio Notes", "Text-to-speech"],
    ["10", "Pomodoro", "25/5 focus timer"],
    ["11", "GPA Calc", "Kenyan degree scale"],
    ["12", "Countdowns", "CAT & exam dates"],
    ["13", "Study ZIP", "Offline pack"],
    ["14", "Bookmarks", "Saved highlights"],
    ["15", "Heatmap", "Topic frequency"],
    ["16", "Summarizer", "Concise notes"],
    ["17", "Oral Viva", "AI examiner"],
    ["18", "Themes", "Light · Dark · OLED"],
    ["19", "Syllabus", "Unit checklist"],
    ["20", "Cloud Vault", "Cloudinary store"],
    ["21", "Image Studio", "6-provider AI gen"],
  ];

  let activeId = "01";
  let timerInt = null;
  let cbtInt = null;

  function mount() {
    if (document.getElementById("ahpFab")) return;
    const savedTheme = readLS(LS.theme, "");
    if (savedTheme) document.documentElement.setAttribute("data-ahp-theme", savedTheme);

    const fab = document.createElement("button");
    fab.id = "ahpFab";
    fab.className = "ahp-fab";
    fab.innerHTML = `<span>Pro Portal</span><span class="ahp-chip">21</span>`;
    fab.onclick = () => {
      const m = document.getElementById("ahpModal");
      m.classList.add("open");
      document.body.style.overflow = "hidden";
      renderFeature(activeId);
    };
    document.body.appendChild(fab);

    const modal = document.createElement("div");
    modal.id = "ahpModal";
    modal.className = "ahp-modal";
    modal.innerHTML = `
      <div class="ahp-head">
        <div class="ahp-title">Astral Exam Hub Pro <span class="ahp-chip">21 Features</span></div>
        <button class="ahp-btn" id="ahpClose">Close</button>
      </div>
      <div class="ahp-body">
        <div class="ahp-grid" id="ahpGrid"></div>
        <div class="ahp-panel" id="ahpPanel"></div>
      </div>
    `;
    document.body.appendChild(modal);
    document.getElementById("ahpClose").onclick = () => {
      modal.classList.remove("open");
      document.body.style.overflow = "";
      clearInterval(timerInt);
      clearInterval(cbtInt);
      if (window.speechSynthesis) window.speechSynthesis.cancel();
    };
    renderGrid();
  }

  function renderGrid() {
    const g = document.getElementById("ahpGrid");
    g.innerHTML = FEATURES.map(([id, lbl, sub]) => `
      <button class="ahp-tile ${id === activeId ? "active" : ""}" data-fid="${id}">
        <span class="num">#${id}</span>
        <span class="lbl">${lbl}</span>
        <span class="sub">${sub}</span>
      </button>
    `).join("");
    g.querySelectorAll("[data-fid]").forEach((b) => {
      b.onclick = () => { activeId = b.dataset.fid; renderGrid(); renderFeature(activeId); };
    });
  }

  function renderFeature(id) {
    const p = document.getElementById("ahpPanel");
    clearInterval(timerInt);
    clearInterval(cbtInt);
    if (window.speechSynthesis) window.speechSynthesis.cancel();

    /* 01 — UNI PAPERS */
    if (id === "01") {
      p.innerHTML = `<h3>01 · Multi-University Past Paper Aggregator</h3>
        <div class="ahp-row">
          <select class="ahp-sel" id="ahpUni">
            <option value="chuka">Chuka (DSpace)</option>
            <option value="oai">Karatina (OAI-PMH)</option>
            <option value="strathmore">Strathmore (HTML)</option>
            <option value="uon">UoN / KU (AI outline)</option>
          </select>
          <input class="ahp-in" id="ahpPaperQ" placeholder="e.g. Calculus II, SMA 102..." />
          <button class="ahp-btn primary" id="ahpPaperGo">Search</button>
        </div>
        <div class="ahp-out" id="ahpPaperOut">Choose a source and search.</div>`;
      document.getElementById("ahpPaperGo").onclick = async () => {
        const uni = document.getElementById("ahpUni").value;
        const q = document.getElementById("ahpPaperQ").value.trim() || "calculus";
        const out = document.getElementById("ahpPaperOut");
        out.textContent = "Fetching...";
        try {
          if (uni === "chuka") {
            const r = await fetchT(`${CFG.proxy}/api/papers/chuka?q=${encodeURIComponent(q)}`);
            out.textContent = JSON.stringify(await r.json(), null, 2).slice(0, 6000);
          } else if (uni === "oai") {
            const r = await fetchT(`${CFG.proxy}/api/papers/oai`);
            out.textContent = JSON.stringify(await r.json(), null, 2).slice(0, 6000);
          } else if (uni === "strathmore") {
            const target = /^https?:\/\//i.test(q) ? q : "https://su-plus.strathmore.edu/";
            const r = await fetchT(`${CFG.proxy}/api/papers/strathmore?url=${encodeURIComponent(target)}`);
            out.textContent = JSON.stringify(await r.json(), null, 2).slice(0, 6000);
          } else {
            out.textContent = await aiAsk(`List verified Kenyan university past-paper repositories and a practice outline for: ${q}`);
            typeset();
          }
        } catch (e) { out.textContent = "Error: " + e.message; }
      };
      return;
    }

    /* 02 — CBT */
    if (id === "02") {
      const qs = [
        { q: "What is $\\frac{d}{dx}(\\sin x)$?", opts: ["cos x", "-cos x", "sec²x", "tan x"], a: 0 },
        { q: "Time complexity of binary search on sorted array of size $n$?", opts: ["O(n)", "O(log n)", "O(n log n)", "O(1)"], a: 1 },
        { q: "If $A$ is invertible, $(A^{-1})^{-1}$ equals:", opts: ["I", "A^T", "A", "0"], a: 2 },
      ];
      let sec = 180;
      p.innerHTML = `<h3>02 · Timed CBT Exam Simulator</h3>
        <div class="ahp-row"><strong id="ahpCbtTimer">03:00</strong><button class="ahp-btn ok" id="ahpCbtSub">Submit</button></div>
        <div>${qs.map((x, i) => `<div class="ahp-card"><div><strong>Q${i + 1}.</strong> ${x.q}</div>${x.opts.map((o, j) => `<label style="display:block;margin-top:4px;font-size:12.5px"><input type="radio" name="cbt${i}" value="${j}"> ${o}</label>`).join("")}</div>`).join("")}</div>
        <div class="ahp-out" id="ahpCbtOut">Answer all questions.</div>`;
      typeset();
      const tick = () => {
        const el = document.getElementById("ahpCbtTimer");
        if (!el) return;
        el.textContent = `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(Math.max(0, sec % 60)).padStart(2, "0")}`;
        if (sec <= 0) { clearInterval(cbtInt); grade(); }
        sec--;
      };
      const grade = () => {
        let score = 0;
        qs.forEach((x, i) => {
          const picked = document.querySelector(`input[name="cbt${i}"]:checked`);
          if (picked && Number(picked.value) === x.a) score++;
        });
        const pct = Math.round((score / qs.length) * 100);
        const scores = readLS(LS.scores, []);
        scores.unshift({ unit: "CBT Drill", pct, date: Date.now() });
        writeLS(LS.scores, scores.slice(0, 30));
        const out = document.getElementById("ahpCbtOut");
        if (out) out.textContent = `Score: ${score}/${qs.length} (${pct}%). Saved to #03.`;
      };
      tick();
      cbtInt = setInterval(tick, 1000);
      document.getElementById("ahpCbtSub").onclick = () => { clearInterval(cbtInt); grade(); };
      return;
    }

    /* 03 — ANALYTICS */
    if (id === "03") {
      const scores = readLS(LS.scores, []);
      const avg = scores.length ? Math.round(scores.reduce((a, b) => a + (b.pct || 0), 0) / scores.length) : 0;
      p.innerHTML = `<h3>03 · Exam Analytics</h3>
        <div class="ahp-card"><strong>Average: ${avg}%</strong><div class="ahp-bar"><span style="width:${avg}%"></span></div></div>
        ${scores.length ? scores.map(s => `<div class="ahp-card">${esc(s.unit)} — <strong>${s.pct}%</strong><div class="ahp-bar"><span style="width:${s.pct}%"></span></div></div>`).join("") : "<div class='ahp-out'>No scores yet. Take the CBT drill in #02.</div>"}`;
      return;
    }

    /* 04 — TIMETABLE */
    if (id === "04") {
      p.innerHTML = `<h3>04 · AI Study Timetable</h3>
        <div class="ahp-row"><input class="ahp-in" id="ahpUnits" placeholder="Units" /><input class="ahp-in" id="ahpDays" type="number" min="1" max="60" value="7" style="max-width:90px" /><button class="ahp-btn primary" id="ahpGenPlan">Generate</button></div>
        <div class="ahp-out" id="ahpPlanOut">Enter units & days.</div>`;
      document.getElementById("ahpGenPlan").onclick = async () => {
        const units = document.getElementById("ahpUnits").value.trim() || "Calculus, Physics, Programming";
        const days = document.getElementById("ahpDays").value || "7";
        const out = document.getElementById("ahpPlanOut");
        out.textContent = "Generating...";
        try { out.textContent = await aiAsk(`Create a concise ${days}-day exam revision timetable for: ${units}. Include active recall and past-paper blocks.`); typeset(); }
        catch (e) { out.textContent = "Error: " + e.message; }
      };
      return;
    }

    /* 05 — FLASHCARDS (REAL SM-2) */
    if (id === "05") {
      const cards = readLS(LS.cards, [{ q: "Derivative of $\\ln(x)$?", a: "$\\frac{1}{x}$", interval: 1, ease: 2.5, due: Date.now() }]);
      const due = cards.filter(c => !c.due || c.due <= Date.now()).length;
      p.innerHTML = `<h3>05 · SM-2 Flashcards <span style="font-size:12px;color:#94a3b8">(${due} due)</span></h3>
        <div class="ahp-row"><input class="ahp-in" id="ahpFcQ" placeholder="Question" /><input class="ahp-in" id="ahpFcA" placeholder="Answer" /><button class="ahp-btn primary" id="ahpFcAdd">Add</button></div>
        <div>${cards.map((c, i) => `<div class="ahp-card"><div><strong>Q:</strong> ${esc(c.q)}</div><div style="color:#93c5fd;margin-top:4px"><strong>A:</strong> ${esc(c.a)}</div><div style="font-size:11px;color:#94a3b8;margin-top:4px">Interval: ${c.interval || 1}d · Ease: ${(c.ease || 2.5).toFixed(2)}</div><div style="margin-top:6px;display:flex;gap:6px"><button class="ahp-btn" data-grade="0" data-ci="${i}" style="font-size:11px">Again</button><button class="ahp-btn" data-grade="1" data-ci="${i}" style="font-size:11px">Hard</button><button class="ahp-btn ok" data-grade="2" data-ci="${i}" style="font-size:11px">Good</button></div></div>`).join("")}</div>`;
      typeset();
      document.getElementById("ahpFcAdd").onclick = () => {
        const q = document.getElementById("ahpFcQ").value.trim();
        const a = document.getElementById("ahpFcA").value.trim();
        if (!q || !a) return;
        cards.unshift({ q, a, interval: 1, ease: 2.5, due: Date.now() });
        writeLS(LS.cards, cards);
        renderFeature("05");
      };
      p.querySelectorAll("[data-grade]").forEach(btn => {
        btn.onclick = () => {
          const i = Number(btn.dataset.ci);
          const g = Number(btn.dataset.grade);
          const c = cards[i];
          const ease = c.ease || 2.5;
          const interval = c.interval || 1;
          if (g === 0) { c.interval = 1; c.ease = Math.max(1.3, ease - 0.2); }
          else if (g === 1) { c.interval = Math.max(1, Math.round(interval * 1.2)); c.ease = Math.max(1.3, ease - 0.15); }
          else { c.interval = Math.round(interval * ease); c.ease = ease + 0.1; }
          c.due = Date.now() + c.interval * 86400000;
          writeLS(LS.cards, cards);
          renderFeature("05");
        };
      });
      return;
    }

    /* 06 — AI GRADER */
    if (id === "06") {
      p.innerHTML = `<h3>06 · AI Grader</h3>
        <textarea class="ahp-ta" id="ahpGradeIn" placeholder="Paste question & your answer..."></textarea>
        <div class="ahp-row" style="margin-top:8px"><button class="ahp-btn primary" id="ahpGradeBtn">Grade</button></div>
        <div class="ahp-out" id="ahpGradeOut">Rubric appears here.</div>`;
      document.getElementById("ahpGradeBtn").onclick = async () => {
        const txt = document.getElementById("ahpGradeIn").value.trim();
        if (!txt) return;
        const out = document.getElementById("ahpGradeOut");
        out.textContent = "Grading...";
        try { out.textContent = await aiAsk(`Act as a strict university examiner. Provide marking scheme, marks, corrections, and model solution for:\n\n${txt}`); typeset(); }
        catch (e) { out.textContent = "Error: " + e.message; }
      };
      return;
    }

    /* 07 — FORMULAS */
    if (id === "07") {
      p.innerHTML = `<h3>07 · Formula Vault</h3>
        <div class="ahp-card"><strong>Quadratic:</strong> $$x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$$</div>
        <div class="ahp-card"><strong>Integration by Parts:</strong> $$\\int u\\,dv = uv - \\int v\\,du$$</div>
        <div class="ahp-card"><strong>Bayes:</strong> $$P(A|B) = \\frac{P(B|A)P(A)}{P(B)}$$</div>
        <div class="ahp-card"><strong>Euler:</strong> $$e^{i\\pi} + 1 = 0$$</div>
        <div class="ahp-card"><strong>Std Dev:</strong> $$\\sigma = \\sqrt{\\frac{1}{N}\\sum_{i=1}^{N}(x_i-\\mu)^2}$$</div>`;
      typeset();
      return;
    }

    /* 08 — FORUM */
    if (id === "08") {
      p.innerHTML = `<h3>08 · Peer Forum</h3>
        <div class="ahp-row"><input class="ahp-in" id="ahpForumName" placeholder="Name" style="max-width:130px" /><input class="ahp-in" id="ahpForumMsg" placeholder="Message..." /><button class="ahp-btn primary" id="ahpForumPost">Post</button></div>
        <div id="ahpForumList" class="ahp-out">Loading...</div>`;
      const load = async () => {
        try {
          const r = await fetchT(`${CFG.fbBase}/forum.json`);
          const j = await r.json();
          const box = document.getElementById("ahpForumList");
          if (!j) { box.textContent = "No posts yet."; return; }
          box.innerHTML = Object.values(j).sort((a, b) => (b.ts || 0) - (a.ts || 0)).slice(0, 25)
            .map(x => `<div class="ahp-card"><strong>${esc(x.name || "Student")}</strong>: ${esc(x.msg)}</div>`).join("");
        } catch { document.getElementById("ahpForumList").textContent = "Forum offline."; }
      };
      load();
      document.getElementById("ahpForumPost").onclick = async () => {
        const name = document.getElementById("ahpForumName").value.trim().slice(0, 40) || "Student";
        const msg = document.getElementById("ahpForumMsg").value.trim().slice(0, 500);
        if (!msg) return;
        await fetchT(`${CFG.fbBase}/forum.json`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, msg, ts: Date.now() }),
        });
        document.getElementById("ahpForumMsg").value = "";
        load();
      };
      return;
    }

    /* 09 — AUDIO NOTES */
    if (id === "09") {
      p.innerHTML = `<h3>09 · Audio Notes (TTS)</h3>
        <textarea class="ahp-ta" id="ahpTtsIn" placeholder="Paste notes to listen..."></textarea>
        <div class="ahp-row" style="margin-top:8px"><button class="ahp-btn primary" id="ahpTtsPlay">Play</button><button class="ahp-btn" id="ahpTtsStop">Stop</button></div>`;
      document.getElementById("ahpTtsPlay").onclick = () => {
        const txt = document.getElementById("ahpTtsIn").value.trim();
        if (!txt || !window.speechSynthesis) return;
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(new SpeechSynthesisUtterance(txt));
      };
      document.getElementById("ahpTtsStop").onclick = () => window.speechSynthesis?.cancel();
      return;
    }

    /* 10 — POMODORO */
    if (id === "10") {
      let s = 25 * 60;
      p.innerHTML = `<h3>10 · Pomodoro</h3><div style="font-size:38px;font-weight:800;margin:10px 0" id="ahpPomo">25:00</div>
        <div class="ahp-row"><button class="ahp-btn primary" id="ahpPomoStart">Start 25m</button><button class="ahp-btn warn" id="ahpPomoBreak">5m Break</button><button class="ahp-btn" id="ahpPomoReset">Reset</button></div>`;
      const draw = () => {
        const el = document.getElementById("ahpPomo");
        if (el) el.textContent = `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
      };
      const run = () => { clearInterval(timerInt); timerInt = setInterval(() => { if (s > 0) { s--; draw(); } }, 1000); };
      document.getElementById("ahpPomoStart").onclick = () => { s = 25 * 60; draw(); run(); };
      document.getElementById("ahpPomoBreak").onclick = () => { s = 5 * 60; draw(); run(); };
      document.getElementById("ahpPomoReset").onclick = () => { clearInterval(timerInt); s = 25 * 60; draw(); };
      return;
    }

    /* 11 — GPA */
    if (id === "11") {
      p.innerHTML = `<h3>11 · Kenyan GPA Calculator</h3>
        <textarea class="ahp-ta" id="ahpGpaIn" placeholder="One score per line (0-100)"></textarea>
        <div class="ahp-row" style="margin-top:8px"><button class="ahp-btn primary" id="ahpGpaCalc">Calculate</button></div>
        <div class="ahp-out" id="ahpGpaOut">70+ First, 60-69 Second Upper, 50-59 Second Lower, 40-49 Pass.</div>`;
      document.getElementById("ahpGpaCalc").onclick = () => {
        const nums = document.getElementById("ahpGpaIn").value.split(/[\s,;]+/).map(Number).filter(n => !Number.isNaN(n) && n >= 0 && n <= 100);
        if (!nums.length) return;
        const avg = nums.reduce((a, b) => a + b, 0) / nums.length;
        const cls = avg >= 70 ? "First Class" : avg >= 60 ? "Second Upper" : avg >= 50 ? "Second Lower" : avg >= 40 ? "Pass" : "Fail";
        document.getElementById("ahpGpaOut").textContent = `Units: ${nums.length}\nAverage: ${avg.toFixed(2)}%\nClassification: ${cls}`;
      };
      return;
    }

    /* 12 — COUNTDOWNS */
    if (id === "12") {
      const list = readLS(LS.exams, []);
      p.innerHTML = `<h3>12 · Exam Countdowns</h3>
        <div class="ahp-row"><input class="ahp-in" id="ahpExName" placeholder="Unit" /><input class="ahp-in" id="ahpExDate" type="date" style="max-width:160px" /><button class="ahp-btn primary" id="ahpExAdd">Add</button></div>
        <div>${list.length ? list.map(x => { const days = Math.ceil((new Date(x.date) - Date.now()) / 86400000); return `<div class="ahp-card"><strong>${esc(x.name)}</strong> — ${esc(x.date)} (${days >= 0 ? days + " days left" : "passed"})</div>`; }).join("") : "No exams added."}</div>`;
      document.getElementById("ahpExAdd").onclick = () => {
        const name = document.getElementById("ahpExName").value.trim();
        const date = document.getElementById("ahpExDate").value;
        if (!name || !date) return;
        list.push({ name, date });
        writeLS(LS.exams, list);
        renderFeature("12");
      };
      return;
    }

    /* 13 — ZIP */
    if (id === "13") {
      p.innerHTML = `<h3>13 · Study ZIP Pack</h3>
        <button class="ahp-btn primary" id="ahpZipPack">Download .ZIP</button>`;
      document.getElementById("ahpZipPack").onclick = async () => {
        try {
          const JSZip = await loadJSZip();
          const zip = new JSZip();
          zip.file("flashcards.json", JSON.stringify(readLS(LS.cards, []), null, 2));
          zip.file("countdowns.json", JSON.stringify(readLS(LS.exams, []), null, 2));
          zip.file("syllabus.json", JSON.stringify(readLS(LS.syllabus, []), null, 2));
          zip.file("bookmarks.json", JSON.stringify(readLS(LS.bookmarks, []), null, 2));
          zip.file("formulas.md", "# Key Formulas\n- Quadratic: $$x = \\frac{-b \\pm \\sqrt{b^2-4ac}}{2a}$$\n");
          const blob = await zip.generateAsync({ type: "blob" });
          const a = document.createElement("a");
          a.href = URL.createObjectURL(blob);
          a.download = "astral-study-pack.zip";
          a.click();
        } catch (e) { alert("ZIP error: " + e.message); }
      };
      return;
    }

    /* 14 — BOOKMARKS */
    if (id === "14") {
      const bm = readLS(LS.bookmarks, []);
      p.innerHTML = `<h3>14 · Bookmarks</h3>
        <div class="ahp-row"><input class="ahp-in" id="ahpBmIn" placeholder="Save a quote / URL..." /><button class="ahp-btn primary" id="ahpBmAdd">Save</button></div>
        ${bm.length ? bm.map(x => `<div class="ahp-card">${esc(x)}</div>`).join("") : "<div class='ahp-out'>No bookmarks yet.</div>"}`;
      document.getElementById("ahpBmAdd").onclick = () => {
        const v = document.getElementById("ahpBmIn").value.trim();
        if (!v) return;
        bm.unshift(v);
        writeLS(LS.bookmarks, bm);
        renderFeature("14");
      };
      return;
    }

    /* 15 — HEATMAP */
    if (id === "15") {
      const topics = [["Integration", 92], ["Matrices", 84], ["Probability", 79], ["Diff. Eq.", 73], ["Vectors", 64], ["Logic", 58]];
      p.innerHTML = `<h3>15 · Topic Frequency Heatmap</h3>
        <div class="ahp-heat">${topics.map(([t, pct]) => `<span style="background:rgba(37,99,235,${pct / 110});color:#fff">${t} · ${pct}%</span>`).join("")}</div>`;
      return;
    }

    /* 16 — SUMMARIZER */
    if (id === "16") {
      p.innerHTML = `<h3>16 · Summarizer</h3>
        <textarea class="ahp-ta" id="ahpSumIn" placeholder="Paste long notes..."></textarea>
        <div class="ahp-row" style="margin-top:8px"><button class="ahp-btn primary" id="ahpSumBtn">Summarize</button></div>
        <div class="ahp-out" id="ahpSumOut"></div>`;
      document.getElementById("ahpSumBtn").onclick = async () => {
        const t = document.getElementById("ahpSumIn").value.trim();
        if (!t) return;
        const out = document.getElementById("ahpSumOut");
        out.textContent = "Summarizing...";
        try { out.textContent = await aiAsk(`Summarize into crisp exam-revision bullets:\n\n${t}`); typeset(); }
        catch (e) { out.textContent = "Error: " + e.message; }
      };
      return;
    }

    /* 17 — ORAL VIVA (persisted) */
    if (id === "17") {
      const history = readLS(LS.viva, []);
      p.innerHTML = `<h3>17 · AI Oral Viva</h3>
        <div class="ahp-row"><input class="ahp-in" id="ahpVivaIn" placeholder="Topic or answer..." /><button class="ahp-btn primary" id="ahpVivaGo">Ask / Reply</button><button class="ahp-btn" id="ahpVivaClear">Clear</button></div>
        <div class="ahp-out" id="ahpVivaOut" style="white-space:pre-wrap">${esc(history.join("\n\n") || "Enter a topic to start.")}</div>`;
      document.getElementById("ahpVivaClear").onclick = () => { writeLS(LS.viva, []); renderFeature("17"); };
      document.getElementById("ahpVivaGo").onclick = async () => {
        const msg = document.getElementById("ahpVivaIn").value.trim();
        if (!msg) return;
        history.push("You: " + msg);
        document.getElementById("ahpVivaIn").value = "";
        try {
          const rep = await aiAsk(history.join("\n"), "You are a university oral examiner. Briefly critique the last answer and ask ONE sharp follow-up question.");
          history.push("Examiner: " + rep);
          writeLS(LS.viva, history.slice(-40));
          const out = document.getElementById("ahpVivaOut");
          if (out) out.textContent = history.join("\n\n");
          typeset();
        } catch (e) { document.getElementById("ahpVivaOut").textContent = "Error: " + e.message; }
      };
      return;
    }

    /* 18 — THEMES */
    if (id === "18") {
      p.innerHTML = `<h3>18 · Reading Themes</h3>
        <div class="ahp-row">
          <button class="ahp-btn" data-th="">Default</button>
          <button class="ahp-btn" data-th="dark">Dark</button>
          <button class="ahp-btn" data-th="oled">OLED</button>
        </div>`;
      p.querySelectorAll("[data-th]").forEach(b => {
        b.onclick = () => {
          const t = b.dataset.th;
          writeLS(LS.theme, t);
          if (t) document.documentElement.setAttribute("data-ahp-theme", t);
          else document.documentElement.removeAttribute("data-ahp-theme");
        };
      });
      return;
    }

    /* 19 — SYLLABUS */
    if (id === "19") {
      const sy = readLS(LS.syllabus, [{ t: "Limits & Continuity", done: true }, { t: "Differentiation Rules", done: false }]);
      const pct = sy.length ? Math.round((sy.filter(x => x.done).length / sy.length) * 100) : 0;
      p.innerHTML = `<h3>19 · Syllabus Checklist (${pct}%)</h3>
        <div class="ahp-bar" style="margin-bottom:10px"><span style="width:${pct}%"></span></div>
        <div class="ahp-row"><input class="ahp-in" id="ahpSyIn" placeholder="Add topic..." /><button class="ahp-btn primary" id="ahpSyAdd">Add</button></div>
        ${sy.map((x, i) => `<label class="ahp-card" style="display:flex;gap:8px;align-items:center"><input type="checkbox" data-syi="${i}" ${x.done ? "checked" : ""}> <span>${esc(x.t)}</span></label>`).join("")}`;
      p.querySelectorAll("[data-syi]").forEach(cb => {
        cb.onchange = () => { sy[Number(cb.dataset.syi)].done = cb.checked; writeLS(LS.syllabus, sy); renderFeature("19"); };
      });
      document.getElementById("ahpSyAdd").onclick = () => {
        const t = document.getElementById("ahpSyIn").value.trim();
        if (!t) return;
        sy.push({ t, done: false });
        writeLS(LS.syllabus, sy);
        renderFeature("19");
      };
      return;
    }

    /* 20 — CLOUD VAULT */
    if (id === "20") {
      const vault = readLS(LS.vault, []);
      p.innerHTML = `<h3>20 · Cloudinary Vault</h3>
        <div class="ahp-row"><label class="ahp-btn primary" style="cursor:pointer">Upload File<input type="file" id="ahpVaultUp" multiple hidden /></label></div>
        <div class="ahp-out" id="ahpVaultStatus"></div>
        <div id="ahpVaultList">${vault.length ? vault.map(v => `<div class="ahp-card"><strong>${esc(v.name)}</strong> · <a href="${esc(v.url)}" target="_blank" rel="noopener" style="color:#93c5fd">Open</a></div>`).join("") : "No files uploaded."}</div>`;
      document.getElementById("ahpVaultUp").onchange = async (e) => {
        const files = Array.from(e.target.files || []);
        const status = document.getElementById("ahpVaultStatus");
        const allowed = ["image/", "application/pdf", "text/", "application/msword", "application/vnd.openxmlformats"];
        for (const f of files) {
          if (f.size > 10 * 1024 * 1024) { status.textContent = `${f.name} is >10MB — skipped`; continue; }
          if (!allowed.some(a => f.type.startsWith(a))) { status.textContent = `${f.name} type not allowed`; continue; }
          status.textContent = `Uploading ${f.name}...`;
          const fd = new FormData();
          fd.append("file", f, f.name);
          fd.append("upload_preset", CFG.uploadPreset);
          fd.append("folder", CFG.cloudFolder);
          try {
            const r = await fetchT(`https://api.cloudinary.com/v1_1/${CFG.cloudName}/auto/upload`, { method: "POST", body: fd }, 45000);
            const j = await r.json();
            if (j.secure_url) {
              vault.unshift({ name: f.name, url: j.secure_url, ts: Date.now() });
              writeLS(LS.vault, vault);
              fetchT(`${CFG.fbBase}/vault.json`, {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ name: f.name, url: j.secure_url, ts: Date.now() }),
              }).catch(() => {});
              status.textContent = `Uploaded ${f.name}`;
            } else { status.textContent = `Failed: ${j.error?.message || "unknown"}`; }
          } catch (err) { status.textContent = `Error: ${err.message}`; }
        }
        renderFeature("20");
      };
      return;
    }

    /* 21 — IMAGE STUDIO */
    if (id === "21") {
      const history = readLS(LS.imageStudio, []);
      p.innerHTML = `<h3>21 · Image Studio <span style="font-size:12px;color:#94a3b8">(6-provider failover)</span></h3>
        <div class="ahp-row"><input class="ahp-in" id="ahpImgPrompt" placeholder="e.g. Labelled diagram of the human heart..." /><button class="ahp-btn primary" id="ahpImgGo">Generate</button></div>
        <div class="ahp-out" id="ahpImgOut">Generated images appear here.</div>
        <div>${history.length ? history.map(h => `<div class="ahp-card"><div style="font-size:11px;color:#94a3b8;margin-bottom:6px">${esc(h.prompt)} · <em>${esc(h.provider || "")}</em></div><img src="${esc(h.url)}" style="max-width:100%;border-radius:8px" loading="lazy"></div>`).join("") : ""}</div>`;
      document.getElementById("ahpImgGo").onclick = async () => {
        const prompt = document.getElementById("ahpImgPrompt").value.trim();
        if (!prompt) return;
        const out = document.getElementById("ahpImgOut");
        out.textContent = "Trying 6 image providers...";
        try {
          const { url, provider } = await aiImage(prompt);
          history.unshift({ prompt, url, provider, ts: Date.now() });
          writeLS(LS.imageStudio, history.slice(0, 20));
          renderFeature("21");
        } catch (e) { out.textContent = "Error: " + e.message; }
      };
      return;
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();
})();
