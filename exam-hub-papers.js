/* Astral Exam Hub — Papers Engine (Request Form, Blueprint, Exam Hall Buttons) */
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

  /* --- Request Paper Form --- */
  function initRequestForm() {
    const form = document.getElementById("requestForm");
    if (!form) return;
    let sem = "Semester 1", mode = "cat";
    form.querySelectorAll("[data-sem]").forEach(b => {
      b.onclick = () => { sem = b.dataset.sem; form.querySelectorAll("[data-sem]").forEach(x => x.classList.remove("selected")); b.classList.add("selected"); };
    });
    form.querySelectorAll("[data-mode]").forEach(b => {
      b.onclick = () => { mode = b.dataset.mode; form.querySelectorAll("[data-mode]").forEach(x => x.classList.remove("selected")); b.classList.add("selected"); };
    });
    form.onsubmit = async (e) => {
      e.preventDefault();
      const uni = document.getElementById("fUniversity").value.trim();
      const name = document.getElementById("fFullName").value.trim();
      const subj = document.getElementById("fSubject").value.trim();
      const year = document.getElementById("fYear").value.trim();
      const err = document.getElementById("formErr");
      if (!uni || !name || !subj || !year) { err.textContent = "Please fill all fields."; err.classList.remove("hidden"); return; }
      err.classList.add("hidden");
      const prompt = `Generate a ${mode === "cat" ? "30-mark CAT" : "70-mark Final Exam"} for ${subj} (${year}, ${sem}) at ${uni}. Include 5 questions with clear marks, and provide a marking scheme.`;
      try {
        const out = await ai(prompt);
        const detailBody = document.getElementById("detailModalBody");
        const detailModal = document.getElementById("detailModal");
        const title = document.getElementById("detailModalTitle");
        if (detailBody && detailModal && title) {
          title.textContent = `${subj} · ${mode.toUpperCase()}`;
          detailBody.innerHTML = `<div class="whitespace-pre-wrap text-sm t-ink">${esc(out)}</div>`;
          detailModal.classList.remove("hidden");
        }
      } catch (ex) {
        err.textContent = "AI error: " + ex.message;
        err.classList.remove("hidden");
      }
    };
  }

  /* --- Blueprint Generator (Exam Hall) --- */
  function initBlueprint() {
    const btn = document.getElementById("bpGenerateBtn");
    if (!btn) return;
    btn.onclick = async () => {
      const fac = document.getElementById("bpFaculty").value.trim();
      const dept = document.getElementById("bpDept").value.trim();
      const course = document.getElementById("bpCourse").value.trim();
      const mode = document.getElementById("bpMode").value;
      const fmt = document.getElementById("bpFormat").value;
      const out = document.getElementById("bpOutput");
      out.classList.remove("hidden");
      out.innerHTML = `<div class="text-xs t-muted">Generating blueprint…</div>`;
      const prompt = `Generate a structured exam blueprint for ${course} (${dept}, ${fac}). Mode: ${mode}. Format preference: ${fmt}. Provide question breakdown, marks distribution, and quality score out of 100.`;
      try {
        const res = await ai(prompt);
        out.innerHTML = `<div class="whitespace-pre-wrap text-sm t-ink">${esc(res)}</div>`;
      } catch (e) {
        out.innerHTML = `<div class="text-xs text-rose-600">Error: ${esc(e.message)}</div>`;
      }
    };
  }

  /* --- Hall Buttons --- */
  function initHallButtons() {
    const p = document.getElementById("hallPersonalBtn");
    if (p) p.onclick = () => window.astralNavigate?.("portal");
    const m = document.getElementById("hallMultiBtn");
    if (m) m.onclick = () => window.astralNavigate?.("group");
    const ep = document.getElementById("hallElitePersonalBtn");
    if (ep) ep.onclick = () => document.getElementById("elitePayModal")?.classList.remove("hidden");
    const em = document.getElementById("hallEliteMultiBtn");
    if (em) em.onclick = () => document.getElementById("elitePayModal")?.classList.remove("hidden");
  }

  function init() {
    initRequestForm();
    initBlueprint();
    initHallButtons();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
