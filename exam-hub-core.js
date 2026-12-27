/* Astral Exam Hub — Core Router, Profile, Theme, Sound */
(function () {
  "use strict";
  const FB = {
    apiKey: "AIzaSyB5dDxKU5yogpbrradvLJhqg7KRg8eBK_w",
    databaseURL: "https://astral-technologies-default-rtdb.firebaseio.com/",
    projectId: "astral-technologies",
  };
  const CLOUD = { cloudName: "iiu9xncx", uploadPreset: "novi_uploads" };
  window.ASTRAL_FB = FB;
  window.ASTRAL_CLOUD = CLOUD;

  const LS = {
    profile: "ahp_profile",
    theme: "ahp_site_theme",
    sound: "ahp_sound",
    font: "ahp_fontsize",
  };
  const read = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

  let activeRoute = "home";

  function navigate(route) {
    const views = document.querySelectorAll("main > section");
    views.forEach(s => s.classList.add("hidden"));
    const target = document.getElementById("view-" + route);
    if (target) target.classList.remove("hidden");
    activeRoute = route;
    document.querySelectorAll("[data-route]").forEach(b => {
      b.classList.toggle("active", b.dataset.route === route);
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  window.astralNavigate = navigate;

  function applyTheme(t) {
    if (t && t !== "light") document.documentElement.setAttribute("data-theme", t);
    else document.documentElement.removeAttribute("data-theme");
    write(LS.theme, t || "light");
  }
  window.astralApplyTheme = applyTheme;

  function applyFont(n) {
    document.documentElement.style.fontSize = (Number(n) || 16) + "px";
    write(LS.font, n);
  }

  function loadProfile() {
    const prof = read(LS.profile, null);
    if (!prof) return;
    const nameEls = ["headerName", "fFullName", "editProfName", "jName"];
    nameEls.forEach(id => { const el = document.getElementById(id); if (el && !el.value) el.value = prof.name || ""; });
    const uniEls = ["fUniversity", "editProfUni", "hUni"];
    uniEls.forEach(id => { const el = document.getElementById(id); if (el && prof.uni) el.value = prof.uni; });
    const greet = document.getElementById("homeGreeting");
    if (greet) greet.textContent = "Welcome back, " + (prof.name?.split(" ")[0] || "Candidate");
    const sub = document.getElementById("homeSubGreeting");
    if (sub) sub.textContent = (prof.uni || "UNIVERSITY OF NAIROBI").toUpperCase();
    if (prof.photo) {
      ["headerAvatar", "homeAvatar", "loungeMyAvatar", "editProfAvatar"].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.innerHTML = `<img src="${prof.photo}" class="w-full h-full object-cover" alt="Profile">`;
      });
    }
  }

  function initProfileForm() {
    const modal = document.getElementById("profileModal");
    const form = document.getElementById("profileForm");
    if (!modal || !form) return;
    if (read(LS.profile, null)) {
      modal.classList.add("hidden");
    } else {
      modal.classList.remove("hidden");
    }
    form.onsubmit = (e) => {
      e.preventDefault();
      const name = document.getElementById("profName").value.trim();
      const uni = document.getElementById("profUni").value.trim();
      if (!name || !uni) return;
      const existing = read(LS.profile, {}) || {};
      const prof = { ...existing, name, uni };
      write(LS.profile, prof);
      modal.classList.add("hidden");
      loadProfile();
    };
    const photoInput = document.getElementById("profPhotoInput");
    if (photoInput) {
      photoInput.onchange = (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        const reader = new FileReader();
        reader.onload = () => {
          const prof = read(LS.profile, {}) || {};
          prof.photo = reader.result;
          write(LS.profile, prof);
          const box = document.getElementById("profPreviewBox");
          if (box) box.innerHTML = `<img src="${reader.result}" class="w-full h-full object-cover">`;
        };
        reader.readAsDataURL(f);
      };
    }
  }

  function initThemeAndSound() {
    const savedTheme = read(LS.theme, "light");
    applyTheme(savedTheme);
    const savedFont = read(LS.font, 16);
    applyFont(savedFont);

    const quick = document.getElementById("quickThemeBtn");
    if (quick) {
      quick.onclick = () => {
        const order = ["light", "bluish", "sepia", "dark"];
        const cur = read(LS.theme, "light");
        const next = order[(order.indexOf(cur) + 1) % order.length];
        applyTheme(next);
      };
    }
    document.querySelectorAll("[data-theme-opt]").forEach(btn => {
      btn.onclick = () => {
        applyTheme(btn.dataset.themeOpt);
        document.querySelectorAll("[data-theme-opt]").forEach(b => b.classList.remove("selected"));
        btn.classList.add("selected");
      };
    });
    document.querySelectorAll("[data-font-opt]").forEach(btn => {
      btn.onclick = () => {
        applyFont(btn.dataset.fontOpt);
        document.querySelectorAll("[data-font-opt]").forEach(b => b.classList.remove("selected"));
        btn.classList.add("selected");
      };
    });

    const soundToggle = document.getElementById("soundToggle");
    const soundLabel = document.getElementById("soundStateLabel");
    const savedSound = read(LS.sound, true);
    if (soundToggle) {
      soundToggle.checked = savedSound;
      if (soundLabel) soundLabel.textContent = savedSound ? "On" : "Off";
      soundToggle.onchange = () => {
        write(LS.sound, soundToggle.checked);
        if (soundLabel) soundLabel.textContent = soundToggle.checked ? "On" : "Off";
      };
    }
  }

  function initScrollProgress() {
    const bar = document.getElementById("scrollProgressBar");
    const topBtn = document.getElementById("scrollTopBtn");
    if (bar) {
      window.addEventListener("scroll", () => {
        const h = document.documentElement.scrollHeight - window.innerHeight;
        const pct = h > 0 ? (window.scrollY / h) * 100 : 0;
        bar.style.width = pct + "%";
      }, { passive: true });
    }
    if (topBtn) {
      window.addEventListener("scroll", () => {
        topBtn.classList.toggle("hidden", window.scrollY < 300);
      }, { passive: true });
      topBtn.onclick = () => window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  function init() {
    document.querySelectorAll("[data-route]").forEach(b => {
      b.addEventListener("click", () => navigate(b.dataset.route));
    });
    initProfileForm();
    loadProfile();
    initThemeAndSound();
    initScrollProgress();
    navigate("home");
    if (window.lucide?.createIcons) window.lucide.createIcons();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
