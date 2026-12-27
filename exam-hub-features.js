/* =========================================================================
   ASTRAL EXAM HUB — FEATURES (Sound Engine · Live Sync · Interactions)
   ========================================================================= */

/* === Feature Module 1: ASTRAL SOUND ENGINE === */
window.AstralSound = (() => {
  let ctx = null, master = null, unlocked = false;
  const enabled = () => { try { return !window.Store || Store.prefs?.sound !== false; } catch { return true; } };
  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }
  function tone(freq, t0, dur, type = 'sine', vol = 0.18, slideTo = null) {
    if (!ctx || !enabled()) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(master);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }
  function noiseBurst(t0, dur = 0.08, vol = 0.12, freq = 1800) {
    if (!ctx || !enabled()) return;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq;
    const g = ctx.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t0);
  }
  const now = () => ctx ? ctx.currentTime : 0;
  const sounds = {
    click()   { if (!ensure()) return; const t = now(); tone(720, t, 0.07, 'triangle', 0.10); },
    pop()     { if (!ensure()) return; const t = now(); tone(520, t, 0.09, 'sine', 0.14, 880); },
    send()    { if (!ensure()) return; const t = now(); tone(660, t, 0.08, 'sine', 0.12); tone(990, t + 0.07, 0.12, 'sine', 0.12); },
    receive() { if (!ensure()) return; const t = now(); tone(880, t, 0.09, 'sine', 0.12); tone(1174, t + 0.08, 0.14, 'sine', 0.10); },
    success() { if (!ensure()) return; const t = now(); [523.25, 659.25, 783.99].forEach((f, i) => tone(f, t + i * 0.09, 0.22, 'triangle', 0.14)); },
    error()   { if (!ensure()) return; const t = now(); tone(220, t, 0.16, 'square', 0.08); tone(174, t + 0.12, 0.2, 'square', 0.08); },
    tick()    { if (!ensure()) return; const t = now(); tone(1200, t, 0.04, 'square', 0.05); },
    alarm()   { if (!ensure()) return; const t = now(); [0, 0.18, 0.36].forEach(off => { tone(988, t + off, 0.14, 'triangle', 0.16); tone(1318, t + off + 0.07, 0.12, 'triangle', 0.12); }); },
    fanfare() {
      if (!ensure()) return; const t = now();
      [523.25, 523.25, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, t + i * 0.11, i === 5 ? 0.5 : 0.16, 'triangle', 0.15));
      [261.6, 329.6, 392].forEach(f => tone(f, t + 0.55, 0.45, 'sine', 0.08));
    },
    shutter() { if (!ensure()) return; const t = now(); noiseBurst(t, 0.05, 0.2, 3200); noiseBurst(t + 0.09, 0.07, 0.16, 2200); tone(1400, t + 0.02, 0.05, 'square', 0.05); },
    whoosh()  { if (!ensure()) return; const t = now(); tone(300, t, 0.18, 'sine', 0.08, 900); noiseBurst(t, 0.14, 0.05, 900); },
    toggle()  { if (!ensure()) return; const t = now(); tone(440, t, 0.06, 'triangle', 0.09); tone(660, t + 0.05, 0.08, 'triangle', 0.09); }
  };
  const unlock = () => { if (unlocked) return; unlocked = true; ensure(); };
  ['pointerdown', 'keydown', 'touchstart'].forEach(ev => document.addEventListener(ev, unlock, { passive: true }));
  return {
    play(name) { if (!enabled()) return; try { (sounds[name] || sounds.click)(); } catch {} },
    unlock,
    isEnabled: enabled
  };
})();

/* === Feature Module 2: ASTRAL LIVE SYNC === */
window.AstralLive = (() => {
  const BASE = (window.CONFIG && CONFIG.fbBase) || 'https://astral-technologies-default-rtdb.firebaseio.com/astral_exam_hub';
  const LS = window.LS;
  const listeners = new Map();
  let connState = 'connecting';

  function setState(s, label) {
    connState = s;
    try {
      const pill = document.getElementById('netPill');
      if (pill) {
        const styles = {
          live: ['bg-emerald-100 text-emerald-800 border border-emerald-200', 'bg-emerald-500', 'Live'],
          syncing: ['bg-blue-100 text-blue-800 border border-blue-200', 'bg-blue-500', 'Syncing…'],
          offline: ['bg-amber-100 text-amber-900 border border-amber-200', 'bg-amber-500', 'Offline'],
          setup: ['bg-rose-100 text-rose-800 border border-rose-200', 'bg-rose-500', 'Setup needed']
        }[s] || [];
        pill.className = `hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-extrabold ${styles[0] || ''}`;
        pill.innerHTML = `<span class="w-1.5 h-1.5 rounded-full ${styles[1] || 'bg-slate-400'} ${s === 'live' ? 'pulse-dot' : ''}"></span>${label || styles[2] || s}`;
      }
      const mPill = document.getElementById('mobNetPill');
      if (mPill) mPill.textContent = label || ({ live: 'Live', syncing: 'Syncing…', offline: 'Offline', setup: 'Setup needed', connecting: 'Connecting…' }[s] || s);
      document.documentElement.setAttribute('data-live-state', s);
    } catch {}
  }

  function broadcast(path, data) {
    const entry = listeners.get(path);
    if (!entry) return;
    entry.handlers.forEach(h => { try { h(data); } catch {} });
  }

  function connect(path) {
    const entry = listeners.get(path);
    if (!entry || entry.es) return;
    if (!navigator.onLine) { setState('offline'); scheduleRetry(path); return; }
    let es;
    try { es = new EventSource(`${BASE}/${path}.json`); }
    catch { scheduleRetry(path); return; }
    entry.es = es;
    es.addEventListener('put', e => {
      try {
        const msg = JSON.parse(e.data);
        if (!msg || msg.path === '/') { if (msg && msg.data) broadcast(path, msg.data); }
        else if (entry.handlers.size) refresh(path).catch(() => {});
        entry.tries = 0;
        setState(entry.handlers.size ? 'live' : connState === 'connecting' ? 'syncing' : connState);
      } catch {}
    });
    es.addEventListener('patch', () => { refresh(path).catch(() => {}); });
    es.addEventListener('keep-alive', () => {});
    es.onerror = () => {
      try { es.close(); } catch {}
      entry.es = null;
      probe().then(ok => { if (!ok) setState('setup'); });
      scheduleRetry(path);
    };
  }

  async function probe() {
    try { const r = await fetch(`${BASE}/.json?shallow=true`, { method: 'GET' }); return r.ok; } catch { return false; }
  }

  async function refresh(path) {
    try {
      const r = await fetch(`${BASE}/${path}.json`);
      if (!r.ok) { setState('setup'); return null; }
      const data = await r.json();
      broadcast(path, data);
      setState('live');
      return data;
    } catch { setState(navigator.onLine ? 'setup' : 'offline'); return null; }
  }

  function scheduleRetry(path) {
    const entry = listeners.get(path);
    if (!entry || entry.retry) return;
    entry.tries = (entry.tries || 0) + 1;
    const delay = Math.min(30000, 1500 * Math.pow(1.6, entry.tries));
    entry.retry = setTimeout(() => {
      const e2 = listeners.get(path);
      if (e2) { e2.retry = null; connect(path); }
    }, delay);
  }

  function on(path, handler) {
    if (!listeners.has(path)) listeners.set(path, { handlers: new Set(), es: null, retry: null, tries: 0 });
    const entry = listeners.get(path);
    entry.handlers.add(handler);
    connect(path);
    refresh(path).catch(() => {});
    return () => { entry.handlers.delete(handler); };
  }

  window.addEventListener('online', () => {
    setState('syncing');
    listeners.forEach((_, p) => { const e = listeners.get(p); if (e) { e.retry = null; connect(p); refresh(p).catch(() => {}); } });
  });
  window.addEventListener('offline', () => setState('offline'));

  async function uploadWithRetry(fileOrBlob, name = 'upload.jpg', tries = 3) {
    let lastErr;
    for (let i = 0; i < tries; i++) {
      try {
        const fd = new FormData();
        fd.append('file', fileOrBlob, name);
        fd.append('upload_preset', (window.CONFIG?.cloudinary?.uploadPreset) || 'novi_uploads');
        fd.append('folder', 'astral_exam_hub');
        const r = await fetch(`https://api.cloudinary.com/v1_1/${(window.CONFIG?.cloudinary?.cloudName) || 'iiu9xncx'}/auto/upload`, { method: 'POST', body: fd });
        if (!r.ok) throw new Error(`Cloudinary HTTP ${r.status}`);
        const j = await r.json();
        return j.secure_url || '';
      } catch (e) { lastErr = e; await new Promise(res => setTimeout(res, 800 * (i + 1))); }
    }
    throw lastErr || new Error('Cloudinary upload failed');
  }

  function bindApp() {
    const S = window.Store, L = window.Lounge, G = window.GovStore;
    if (!S) return;
    on('users_lounge_msgs', data => {
      if (!data || typeof data !== 'object' || !L) return;
      const remote = Object.values(data).filter(m => m && m.id && m.text).sort((a, b) => (a.ts || 0) - (b.ts || 0));
      if (!remote.length) return;
      const before = L.msgs.length ? L.msgs[L.msgs.length - 1].id : '';
      const byId = new Map(L.msgs.map(m => [m.id, m]));
      remote.forEach(m => byId.set(m.id, m));
      L.msgs = Array.from(byId.values()).sort((a, b) => (a.ts || 0) - (b.ts || 0)).slice(-80);
      try { LS.set('astral_lounge_msgs_v2', L.msgs); } catch {}
      const newest = L.msgs[L.msgs.length - 1];
      if (newest && newest.id !== before && newest.author !== (S.profile?.fullName || '')) {
        try { window.AstralSound?.play('receive'); } catch {}
      }
      if (!document.getElementById('view-users')?.classList.contains('hidden')) { try { renderLounge(); } catch {} }
    });
    on('shared_pack_files', data => {
      if (!data || typeof data !== 'object' || !G) return;
      const list = Object.values(data).filter(f => f && f.id && f.name);
      if (!list.length) return;
      const byId = new Map((G.uploadedNotes || []).map(n => [n.id, n]));
      list.forEach(n => byId.set(n.id, n));
      G.uploadedNotes = Array.from(byId.values()).sort((a, b) => (b.ts || 0) - (a.ts || 0));
      try { LS.set('astral_uploaded_notes_v1', G.uploadedNotes); } catch {}
      if (!document.getElementById('view-study')?.classList.contains('hidden')) { try { renderStudyTab(); } catch {} }
    });
  }

  return {
    on, refresh, probe, bindApp, uploadWithRetry,
    state: () => connState,
    setState
  };
})();

/* === Feature Module 3: ASTRAL INTERACTIONS === */
(() => {
  const S = () => window.AstralSound;
  const play = n => { try { S()?.play(n); } catch {} };
  const haptic = (ms = 12) => { try { navigator.vibrate?.(ms); } catch {} };

  window.AstralConfetti = (opts = {}) => {
    const colors = opts.colors || ['#7c5cff', '#22d3ee', '#f59e0b', '#34d399', '#f472b6', '#ffffff'];
    const count = opts.count || 160;
    const cv = document.createElement('canvas');
    cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:120';
    cv.width = innerWidth; cv.height = innerHeight;
    document.body.appendChild(cv);
    const g = cv.getContext('2d');
    const parts = Array.from({ length: count }, () => ({
      x: Math.random() * cv.width,
      y: -20 - Math.random() * cv.height * 0.4,
      w: 5 + Math.random() * 7, h: 8 + Math.random() * 10,
      vy: 2 + Math.random() * 3.2, vx: -1.2 + Math.random() * 2.4,
      rot: Math.random() * Math.PI, vr: -0.12 + Math.random() * 0.24,
      c: colors[(Math.random() * colors.length) | 0],
      round: Math.random() < 0.35
    }));
    const t0 = performance.now();
    (function frame(t) {
      const el = t - t0;
      g.clearRect(0, 0, cv.width, cv.height);
      let alive = false;
      for (const p of parts) {
        p.x += p.vx; p.y += p.vy; p.rot += p.vr;
        if (p.y < cv.height + 30) alive = true;
        g.save(); g.translate(p.x, p.y); g.rotate(p.rot);
        g.globalAlpha = el > 3200 ? Math.max(0, 1 - (el - 3200) / 900) : 1;
        g.fillStyle = p.c;
        if (p.round) { g.beginPath(); g.arc(0, 0, p.w / 2, 0, 7); g.fill(); }
        else g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        g.restore();
      }
      if (alive && el < 4300) requestAnimationFrame(frame);
      else cv.remove();
    })(t0);
  };

  document.addEventListener('pointerdown', e => {
    const btn = e.target.closest('button, a.btn-primary, .btn-primary, .btn-dark');
    if (!btn || btn.disabled) return;
    const r = btn.getBoundingClientRect();
    const rip = document.createElement('span');
    rip.className = 'astral-ripple';
    const size = Math.max(r.width, r.height) * 2.2;
    rip.style.width = rip.style.height = size + 'px';
    rip.style.left = (e.clientX - r.left - size / 2) + 'px';
    rip.style.top = (e.clientY - r.top - size / 2) + 'px';
    const st = getComputedStyle(btn);
    if (st.position === 'static') btn.style.position = 'relative';
    btn.style.overflow = 'hidden';
    btn.appendChild(rip);
    setTimeout(() => rip.remove(), 650);
  }, { passive: true });

  document.addEventListener('click', e => {
    const t = e.target;
    if (t.closest('#loungeForm button[type="submit"], #studyChatForm button[type="submit"], #fbChatForm button[type="submit"]')) { play('send'); haptic(10); return; }
    if (t.closest('#submitScriptBtn')) { play('fanfare'); haptic([20, 40, 20]); return; }
    if (t.closest('#snapPhotoBtn')) { play('shutter'); haptic(15); return; }
    if (t.closest('#downloadCertBtn, #downloadPaperBtn, #topicDownloadBtn, #bpGenerateBtn')) { play('success'); return; }
    if (t.closest('.opt-card.selected, [data-theme-opt], [data-font-opt]')) { play('toggle'); return; }
    if (t.closest('[data-route]')) { play('whoosh'); return; }
    if (t.closest('button, a')) { play('click'); }
  }, { passive: true });

  const toastObserver = new MutationObserver(muts => {
    for (const m of muts) for (const node of m.addedNodes) {
      if (!(node instanceof HTMLElement)) continue;
      const cls = node.className || '';
      if (/emerald|success/.test(cls)) play('success');
      else if (/rose|error/.test(cls)) play('error');
      else if (/amber|warning/.test(cls)) play('toggle');
    }
  });
  const stack = document.getElementById('toastStack');
  if (stack) toastObserver.observe(stack, { childList: true });

  const resultsEl = document.getElementById('stageResults');
  if (resultsEl) {
    new MutationObserver(() => {
      if (!resultsEl.classList.contains('hidden')) {
        const pct = parseInt(document.getElementById('resPct')?.textContent || '0', 10);
        if (pct >= 50) { window.AstralConfetti(); play('fanfare'); haptic([15, 30, 15, 30, 25]); }
      }
    }).observe(resultsEl, { attributes: true, attributeFilter: ['class'] });
  }

  setInterval(() => {
    const clock = document.getElementById('liveClock');
    const shell = document.getElementById('activeShell');
    if (!clock || !shell || shell.classList.contains('hidden')) return;
    const txt = clock.textContent.trim();
    if (txt === '05:00' || txt === '01:00') play('alarm');
    else if (txt === '00:30') play('tick');
  }, 1000);

  const ring = document.getElementById('goalRingArc');
  if (ring) {
    const C = 113.1;
    const paint = () => {
      const label = document.getElementById('goalRingText')?.textContent || '';
      const m = label.match(/(\d+)\s*\/\s*(\d+)/);
      if (!m) return;
      const frac = Math.min(1, Number(m[1]) / Math.max(1, Number(m[2])));
      ring.style.transition = 'stroke-dashoffset .8s cubic-bezier(.2,.8,.2,1)';
      ring.style.strokeDashoffset = String(C * (1 - frac));
    };
    new MutationObserver(paint).observe(document.getElementById('goalRingText') || ring, { childList: true, characterData: true, subtree: true });
    paint();
  }

  const stagger = () => {
    document.querySelectorAll('#view-home .card, #view-hall .card, #view-governance .card, #view-settings .card').forEach((el, i) => {
      if (el.dataset.staggered) return;
      el.dataset.staggered = '1';
      el.style.animation = `astralRise .45s ${Math.min(i * 0.05, 0.4)}s cubic-bezier(.2,.8,.2,1) both`;
    });
  };
  new MutationObserver(stagger).observe(document.body, { childList: true, subtree: false });
  stagger();

  let pullY = null, pulling = false;
  document.addEventListener('touchstart', e => {
    if (scrollY === 0 && e.touches.length === 1) { pullY = e.touches[0].clientY; pulling = true; }
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (!pulling || pullY === null) return;
    const dy = e.touches[0].clientY - pullY;
    if (dy > 90) {
      pulling = false; pullY = null;
      play('pop');
      try { window.AstralLive?.refresh('users_lounge_msgs'); window.AstralLive?.refresh('shared_pack_files'); } catch {}
      try { if (typeof syncTimeline === 'function') syncTimeline(); } catch {}
      try { toast('Refreshed', 'success'); } catch {}
    }
  }, { passive: true });
  document.addEventListener('touchend', () => { pulling = false; pullY = null; }, { passive: true });

  const headerRight = document.querySelector('header .flex.items-center.gap-2.shrink-0');
  if (headerRight && !document.getElementById('mobNetPill')) {
    const pill = document.createElement('span');
    pill.id = 'mobNetPill';
    pill.className = 'sm:hidden inline-flex items-center px-2 py-1 rounded-full text-[9px] font-extrabold';
    pill.style.cssText = 'background:var(--brand-soft);color:var(--brand-ink);border:1px solid var(--border)';
    pill.textContent = 'Connecting…';
    headerRight.prepend(pill);
  }

  const boot = () => {
    try {
      if (window.AstralLive && window.Store) {
        if (window.Net && !Net.__astralWrapped) {
          const origUpload = Net.uploadCloud.bind(Net);
          Net.uploadCloud = async (f, n) => {
            try { return await window.AstralLive.uploadWithRetry(f, n, 2); }
            catch { return origUpload(f, n); }
          };
          Net.__astralWrapped = true;
        }
        window.AstralLive.bindApp();
        window.AstralLive.setState(navigator.onLine ? 'syncing' : 'offline');
      }
    } catch {}
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(boot, 600));
  else setTimeout(boot, 600);
})();

/* === Feature Module 4: Sound Toggle Bridge === */
(() => {
  const sync = () => {
    const t = document.getElementById('soundToggle');
    const hidden = document.getElementById('prefSoundChk');
    const label = document.getElementById('soundStateLabel');
    if (!t) return;
    const on = window.Store ? Store.prefs?.sound !== false : t.checked;
    t.checked = on;
    if (label) label.textContent = on ? 'On' : 'Off';
    if (hidden) hidden.checked = on;
  };
  document.addEventListener('change', e => {
    if (e.target?.id !== 'soundToggle') return;
    const on = e.target.checked;
    try {
      if (window.Store?.prefs) { Store.prefs.sound = on; LS.set('astral_prefs_v1', Store.prefs); }
      const hidden = document.getElementById('prefSoundChk');
      if (hidden) { hidden.checked = on; hidden.dispatchEvent(new Event('change', { bubbles: true })); }
      const label = document.getElementById('soundStateLabel');
      if (label) label.textContent = on ? 'On' : 'Off';
      if (on) window.AstralSound?.play('success');
    } catch {}
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(sync, 800));
  else setTimeout(sync, 800);
})();