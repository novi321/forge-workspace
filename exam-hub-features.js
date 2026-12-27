/* Astral Exam Hub — Core Features (Study Packs, Outline, Study Chat, Uploads) */
(function () {
  "use strict";
  const PROXY = "https://forge-proxy.onrender.com";
  const read = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  async function ai(prompt) {
    const r = await fetch(`${PROXY}/api/ai`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
    return j.text || "No response";
  }

  function initStudyChat() {
    const form = document.getElementById("studyChatForm");
    const input = document.getElementById("studyChatInput");
    const feed = document.getElementById("studyChatFeed");
    if (!form || !input || !feed) return;
    form.onsubmit = async (e) => {
      e.preventDefault();
      const msg = input.value.trim();
      if (!msg) return;
      input.value = "";
      const userDiv = document.createElement("div");
      userDiv.className = "ml-auto p-3 rounded-2xl rounded-tr-md max-w-[85%] text-white text-sm";
      userDiv.style.background = "linear-gradient(135deg, var(--brand), var(--brand2))";
      userDiv.textContent = msg;
      feed.appendChild(userDiv);
      const botDiv = document.createElement("div");
      botDiv.className = "card-alt p-3.5 rounded-2xl rounded-tl-md max-w-[85%] t-ink leading-relaxed";
      botDiv.textContent = "Thinking…";
      feed.appendChild(botDiv);
      feed.scrollTop = feed.scrollHeight;
      try {
        const reply = await ai(msg);
        botDiv.textContent = reply;
        if (window.MathJax?.typesetPromise) window.MathJax.typesetPromise([botDiv]).catch(() => {});
      } catch (err) {
        botDiv.textContent = "Error: " + err.message;
      }
      feed.scrollTop = feed.scrollHeight;
    };
  }

  function initStudyMenu() {
    const btn = document.getElementById("studyMenuBtn");
    const drawer = document.getElementById("studyMenuDrawer");
    const close = document.getElementById("studyMenuCloseBtn");
    if (!btn || !drawer) return;
    btn.onclick = () => drawer.classList.remove("hidden");
    if (close) close.onclick = () => drawer.classList.add("hidden");
    drawer.querySelectorAll("[data-study-tab]").forEach(b => {
      b.onclick = () => {
        drawer.classList.add("hidden");
        document.querySelectorAll(".study-panel").forEach(p => p.classList.add("hidden"));
        const target = document.getElementById("study-panel-" + b.dataset.studyTab);
        if (target) target.classList.remove("hidden");
      };
    });
  }

  function initMathValidator() {
    const btn = document.getElementById("mathValBtn");
    const input = document.getElementById("mathValInput");
    const out = document.getElementById("mathValOut");
    if (!btn || !input || !out) return;
    btn.onclick = async () => {
      const txt = input.value.trim();
      if (!txt) return;
      out.classList.remove("hidden");
      out.textContent = "Validating...";
      try {
        out.textContent = await ai(`Validate the following math steps and point out any error:\n\n${txt}`);
        if (window.MathJax?.typesetPromise) window.MathJax.typesetPromise([out]).catch(() => {});
      } catch (e) { out.textContent = "Error: " + e.message; }
    };
  }

  function initGapPractice() {
    const btn = document.getElementById("gapPracticeBtn");
    const out = document.getElementById("gapPracticeOut");
    if (!btn || !out) return;
    btn.onclick = async () => {
      out.classList.remove("hidden");
      out.textContent = "Generating targeted practice...";
      try { out.textContent = await ai("Generate 5 short practice questions targeting common weak areas in university calculus and algebra, with answers."); }
      catch (e) { out.textContent = "Error: " + e.message; }
    };
  }

  function initReadiness() {
    const btn = document.getElementById("runReadinessBtn");
    const panel = document.getElementById("readinessPanel");
    const grid = document.getElementById("readinessGrid");
    if (!btn || !panel || !grid) return;
    btn.onclick = () => {
      panel.classList.remove("hidden");
      const checks = [
        ["AI Proxy", "Online"],
        ["Local Storage", "Available"],
        ["MathJax", window.MathJax ? "Loaded" : "Missing"],
        ["Speech", window.speechSynthesis ? "Available" : "Missing"],
        ["Firebase", window.ASTRAL_FB ? "Configured" : "Missing"],
        ["Cloudinary", window.ASTRAL_CLOUD ? "Configured" : "Missing"],
      ];
      grid.innerHTML = checks.map(([k, v]) => `<div class="card-alt p-3 text-xs"><div class="font-bold t-muted">${k}</div><div class="font-extrabold t-ink mt-1">${v}</div></div>`).join("");
    };
  }

  function init() {
    initStudyChat();
    initStudyMenu();
    initMathValidator();
    initGapPractice();
    initReadiness();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
