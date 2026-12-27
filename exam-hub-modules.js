/* Astral Exam Hub — Modules (User Lounge, Countdowns, Timetable, Hall Sessions) */
(function () {
  "use strict";
  const FB_BASE = "https://astral-technologies-default-rtdb.firebaseio.com/astral_exam_hub";
  const read = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  /* --- Exam Countdowns (Home) --- */
  function renderCountdowns() {
    const list = read("ahp_countdowns_v2", []);
    const box = document.getElementById("examCountdownList");
    if (!box) return;
    if (!list.length) {
      box.innerHTML = `<div class="text-xs t-muted">No countdowns yet. Tap "+ Add Unit".</div>`;
      return;
    }
    box.innerHTML = list.map(x => {
      const days = Math.ceil((new Date(x.date) - Date.now()) / 86400000);
      const label = days < 0 ? "Passed" : days === 0 ? "Today!" : `${days} days left`;
      return `<div class="card-alt p-3"><div class="font-bold t-ink">${esc(x.name)}</div><div class="text-[11px] t-muted mt-1">${esc(x.date)} · <strong class="${days <= 3 ? 'text-rose-600' : 'text-emerald-600'}">${label}</strong></div></div>`;
    }).join("");
  }

  function initCountdownForm() {
    const form = document.getElementById("addCountdownForm");
    if (!form) return;
    form.onsubmit = (e) => {
      e.preventDefault();
      const name = document.getElementById("cdTitleInput").value.trim();
      const date = document.getElementById("cdDateInput").value;
      if (!name || !date) return;
      const list = read("ahp_countdowns_v2", []);
      list.push({ name, date });
      write("ahp_countdowns_v2", list);
      form.reset();
      form.classList.add("hidden");
      renderCountdowns();
    };
  }

  /* --- Lounge (Firebase Chat) --- */
  function initLounge() {
    const form = document.getElementById("loungeForm");
    const input = document.getElementById("loungeInput");
    const feed = document.getElementById("loungeFeed");
    if (!form || !input || !feed) return;

    const load = async () => {
      try {
        const r = await fetch(`${FB_BASE}/lounge.json`);
        const j = await r.json();
        if (!j) { feed.innerHTML = `<div class="text-xs t-muted text-center py-6">No messages yet. Say hello!</div>`; return; }
        const msgs = Object.values(j).sort((a, b) => (a.ts || 0) - (b.ts || 0)).slice(-50);
        const prof = read("ahp_profile", {}) || {};
        feed.innerHTML = msgs.map(m => {
          const mine = m.name === prof.name;
          return `<div class="${mine ? 'ml-auto' : ''} max-w-[82%]">
            <div class="text-[10px] font-bold t-muted mb-1 ${mine ? 'text-right' : ''}">${esc(m.name || "Student")}</div>
            <div class="p-2.5 rounded-2xl text-sm ${mine ? 'text-white' : 'card-alt t-ink'}" style="${mine ? 'background: linear-gradient(135deg, #4e6354, #71897a);' : ''}">${esc(m.msg)}</div>
          </div>`;
        }).join("");
        feed.scrollTop = feed.scrollHeight;
      } catch {
        feed.innerHTML = `<div class="text-xs t-muted text-center py-6">Lounge offline.</div>`;
      }
    };
    load();
    setInterval(load, 8000);

    form.onsubmit = async (e) => {
      e.preventDefault();
      const msg = input.value.trim();
      if (!msg) return;
      const prof = read("ahp_profile", {}) || {};
      input.value = "";
      await fetch(`${FB_BASE}/lounge.json`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: prof.name || "Student", msg: msg.slice(0, 500), ts: Date.now() }),
      }).catch(() => {});
      load();
    };
  }

  /* --- Multi-user Sessions (Hall) --- */
  function initHallSessions() {
    const box = document.getElementById("hallSessionsList");
    if (!box) return;
    fetch(`${FB_BASE}/sessions.json`).then(r => r.json()).then(j => {
      if (!j) return;
      const list = Object.values(j).sort((a, b) => (b.ts || 0) - (a.ts || 0)).slice(0, 8);
      box.innerHTML = list.map(s => `<div class="card-alt p-3 flex items-center justify-between gap-2">
        <div><div class="font-bold t-ink">${esc(s.subject || "Exam")}</div><div class="text-[11px] t-muted">${esc(s.uni || "")} · ${esc(s.year || "")} · ${esc(s.mode || "")}</div></div>
        <span class="px-2 py-1 rounded-lg bg-amber-400 text-slate-950 text-[10px] font-extrabold font-mono-ui">${esc(s.code || "")}</span>
      </div>`).join("");
    }).catch(() => {});
  }

  function init() {
    renderCountdowns();
    initCountdownForm();
    initLounge();
    initHallSessions();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
