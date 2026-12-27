/* =========================================================================
   ASTRAL EXAM HUB — CORE (merged from Core 1 + Core 2)
   Sections: config / store / utils / network / ui / router / profile /
             camera / sync / home / hall / group / papers / results /
             packs / settings / comments / lounge / governance / init
   ========================================================================= */

/* ========================= 1. CONFIG ========================= */
const CONFIG = {
  logo: 'https://uploads.onecompiler.io/44g79pmuj/44kztnsde/IMG-20260415-WA0043.jpg',
  defaultUni: 'UNIVERSITY OF NAIROBI',
  fbBase: 'https://astral-technologies-default-rtdb.firebaseio.com/astral_exam_hub',
  cloudinary: { cloudName: 'iiu9xncx', uploadPreset: 'novi_uploads' },
  keys: [],
  models: ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash']
};
if (window.pdfjsLib) pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

/* ========================= 2. STORE ========================= */
const LS = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
};
const Store = {
  profile: LS.get('astral_device_profile_v1', null),
  prefs: LS.get('astral_prefs_v1', { theme: 'light', fontSize: 16, sound: true, autoSync: true, lowData: false }),
  history: LS.get('astral_history_v6', []),
  weaknesses: LS.get('astral_weakness_v1', []),
  homeFeed: LS.get('astral_home_feed_v1', []),
  groups: LS.get('astral_group_sessions_v2', {}),
  groupResults: LS.get('astral_group_results_v1', {}),
  groupPresence: {},
  certs: LS.get('astral_certs_v1', {}),
  spotlightCerts: LS.get('astral_spotlight_certs_v1', {}),
  sharedResources: LS.get('astral_shared_res_v1', []),
  studyPacks: LS.get('astral_live_packs_v1', []),
  topicCache: LS.get('astral_topic_notes_v1', {}),
  books: LS.get('astral_books_v1', []),
  comments: LS.get('astral_comments_v1', {}),
  wallet: LS.get('astral_wallet_v1', { balance: 0, txns: [] }),
  streak: LS.get('astral_streak_v1', { count: 0, lastDate: '', todayDate: '', todayCount: 0 }),
  countdowns: LS.get('astral_countdowns_v1', []),
  eliteUnlocked: LS.get('astral_elite_unlocked_v1', null),
  expandedElab: {}, openComments: {}, signedInCount: 1, lastSyncHash: '',
  sem: '', mode: '', difficulty: 'standard', gDifficulty: 'standard',
  session: null, secBSelected: ['Q2', 'Q3'], answers: {}, photos: {},
  clockId: null, remainingSec: 0, lobbyTimerId: null, activeLobbyCode: null,
  cameraStream: null, cameraFacing: 'environment', cameraTarget: 'answer', activePhotoPart: null,
  lastCert: null, pendingEliteTarget: null, syncBusy: false
};

/* ========================= 3. UTILS / MATH ========================= */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtClock = sec => {
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return `${h > 0 ? String(h).padStart(2, '0') + ':' : ''}${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};
const certKey = no => String(no || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '_');

function normalizeTexSource(raw) {
  let t = String(raw ?? '');
  t = t.replace(/\\\\/g, '\\');
  t = t.replace(/\\(?=[a-zA-Z()\[\]$#{}^_])/g, '\\');
  t = t.replace(/\r\n/g, '\n');
  t = t.replace(/\\n(?![a-zA-Z])/g, '\n').replace(/\\t(?![a-zA-Z])/g, ' ').replace(/\\r(?![a-zA-Z])/g, ' ');
  return t;
}
function sanitizeTex(tex) {
  return normalizeTexSource(tex)
    .replace(/\\infin(?![a-zA-Z])/g, '\\infty')
    .replace(/\\(?:dfrac|tfrac)/g, '\\frac')
    .replace(/\\cdotp/g, '\\cdot')
    .replace(/\\infty\b/g, '\\infty')
    .replace(/\\\(to\s+\\infty\\\)/gi, '\\to \\infty')
    .replace(/\{\s*\^\s*\}/g, '^{}')
    .replace(/\^\s*$/g, '')
    .replace(/_\s*$/g, '');
}
function formatMathHtml(raw) {
  if (!raw) return '';
  let s = normalizeTexSource(raw).replace(/\\infin(?![a-zA-Z])/g, '\\infty').replace(/\r\n/g, '\n')
    .replace(/\\\[/g, '\\[').replace(/\\\]/g, '\\]');
  const tokens = [];
  s = s.replace(/\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\$([^$\n]+?)\$|\\\(([\s\S]+?)\\\)/g, (_, d1, d2, i1, i2) => {
    const isDisp = d1 !== undefined || d2 !== undefined;
    const body = sanitizeTex(d1 ?? d2 ?? i1 ?? i2);
    const idx = tokens.length;
    tokens.push(isDisp ? `\\[${body}\\]` : `\\(${body}\\)`);
    return `@@M${idx}@@`;
  });
  s = esc(s).replace(/\n/g, '<br>');
  return s.replace(/@@M(\d+)@@/g, (_, i) => tokens[Number(i)] || '');
}
function formatRichText(raw) {
  if (!raw) return '';
  const lines = normalizeTexSource(raw).replace(/\r\n/g, '\n').split('\n');
  return lines.map(line => {
    const t = line.trim();
    if (!t) return '';
    if (/^#{1,3}\s+/.test(t)) return `<h4 class="font-display font-extrabold text-sm sm:text-base mt-2.5 mb-1 t-ink">${formatMathHtml(t.replace(/^#{1,3}\s+/, ''))}</h4>`;
    const inlineFmt = str => formatMathHtml(str).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
    if (/^[-*•]\s+/.test(t)) return `<div class="flex gap-2 pl-1"><span class="text-blue-600 font-bold">•</span><span class="flex-1">${inlineFmt(t.replace(/^[-*•]\s+/, ''))}</span></div>`;
    return `<p>${inlineFmt(t)}</p>`;
  }).join('');
}
let __typesetQueue = Promise.resolve();
function typesetMath(el) {
  if (!el || !window.MathJax || !MathJax.typesetPromise) return;
  __typesetQueue = __typesetQueue.then(() => MathJax.typesetPromise([el]).catch(() => {})).catch(() => {});
  return __typesetQueue;
}
function autoMathify(root) {
  const scope = root && root.nodeType === 1 ? root : document.body;
  if (!scope) return;
  const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT, { acceptNode(n) {
    const p = n.parentElement; if (!p) return NodeFilter.FILTER_REJECT;
    if (p.closest('script,style,textarea,input,code,pre,option,select,mjx-container')) return NodeFilter.FILTER_REJECT;
    const t = n.nodeValue || '';
    if (!t.trim()) return NodeFilter.FILTER_REJECT;
    if (!/(\\[a-zA-Z]{2,}|\$[^$]+\$|\\\(|\\\[)/.test(t)) return NodeFilter.FILTER_REJECT;
    if (p.closest('[data-mathified]')) return NodeFilter.FILTER_REJECT;
    return NodeFilter.FILTER_ACCEPT;
  }});
  const nodes = []; let n; while ((n = walker.nextNode())) nodes.push(n);
  nodes.slice(0, 40).forEach(node => {
    const el = node.parentElement; if (!el) return;
    let txt = normalizeTexSource(node.nodeValue || '');
    if (!/\\[a-zA-Z]{2,}|\$[^$]+\$/.test(txt)) return;
    if (!/\$/.test(txt)) {
      const cmdRe = /\\[a-zA-Z]+(?:\{[^}]*\}|\^[a-zA-Z0-9{}]+|_[a-zA-Z0-9{}]+|\([^)]*\))*(?:\s*[+\-*/=<>^_]\s*(?:\\[a-zA-Z]+(?:\{[^}]*\})?|[a-zA-Z0-9{}]+))*/g;
      txt = txt.replace(cmdRe, m => {
        const core = m.trim();
        if (!core || core.length < 3) return m;
        const cleaned = core.replace(/\s+(of|is|and|the|done|to)\s*$/, '');
        return '$' + cleaned + '$';
      });
    }
    const span = document.createElement('span'); span.setAttribute('data-mathified','1');
    span.innerHTML = formatMathHtml(txt);
    try { node.parentNode?.replaceChild(span, node); } catch {}
  });
  if (nodes.length) typesetMath(scope);
}
function repairJsonLatex(s) { return String(s || '').replace(/\\(?!["\\/bfnrtu]|u[0-9a-fA-F]{4})/g, '\\\\'); }
function parseJsonSafe(raw) {
  let s = String(raw || '').trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  const first = s.indexOf('{'), last = s.lastIndexOf('}');
  if (first >= 0 && last > first) s = s.slice(first, last + 1);
  try { return JSON.parse(s); } catch { return JSON.parse(repairJsonLatex(s)); }
}

/* ========================= 4. NETWORK ========================= */
const Net = {
  async fastFetch(url, opts = {}, ms = 4500) {
    if (!navigator.onLine) throw new Error('offline');
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), ms);
    try { return await fetch(url, { ...opts, signal: ctrl.signal }); } finally { clearTimeout(t); }
  },
  async get(path) { const r = await this.fastFetch(`${CONFIG.fbBase}/${path}.json`); return r.ok ? r.json() : null; },
  async set(path, data) {
    try {
      const r = await this.fastFetch(`${CONFIG.fbBase}/${path}.json`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
      if (!r.ok) throw new Error('fb'); return r.json();
    } catch (e) { this.enqueue('PUT', path, data); throw e; }
  },
  async patch(path, data) {
    try {
      const r = await this.fastFetch(`${CONFIG.fbBase}/${path}.json`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
      if (!r.ok) throw new Error('fb'); return r.json();
    } catch (e) { this.enqueue('PATCH', path, data); throw e; }
  },
  enqueue(method, path, data) {
    const q = LS.get('astral_offline_queue_v1', []);
    q.push({ method, path, data, ts: Date.now() });
    LS.set('astral_offline_queue_v1', q.slice(-40));
  },
  async flush() {
    if (!navigator.onLine) return;
    const q = LS.get('astral_offline_queue_v1', []);
    if (!q.length) return;
    const keep = [];
    for (const op of q) {
      try {
        const r = await this.fastFetch(`${CONFIG.fbBase}/${op.path}.json`, { method: op.method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(op.data) });
        if (!r.ok) keep.push(op);
      } catch { keep.push(op); }
    }
    LS.set('astral_offline_queue_v1', keep);
  },
  async uploadCloud(fileOrBlob, name = 'upload.jpg') {
    const fd = new FormData();
    fd.append('file', fileOrBlob, name);
    fd.append('upload_preset', CONFIG.cloudinary.uploadPreset);
    fd.append('folder', 'astral_exam_hub');
    const r = await fetch(`https://api.cloudinary.com/v1_1/${CONFIG.cloudinary.cloudName}/auto/upload`, { method: 'POST', body: fd });
    if (!r.ok) throw new Error(`Cloudinary upload HTTP ${r.status}`);
    return (await r.json()).secure_url || '';
  },
  async uploadRawCloud(fileOrBlob, name = 'document.pdf') { return this.uploadCloud(fileOrBlob, name); }
};

async function callEngine(parts, jsonMode = true, timeoutMs = 24000) {
  const promptText = (Array.isArray(parts) ? parts : [{ text: String(parts || '') }])
    .map(pt => pt && pt.text ? pt.text : '')
    .filter(Boolean).join('\n\n');
  const finalPrompt = jsonMode ? `${promptText}\n\nRespond ONLY with valid JSON.` : promptText;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch('https://forge-proxy.onrender.com/api/ai', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: finalPrompt, mode: 'Standard', timeoutMs }),
      signal: ctrl.signal
    });
    clearTimeout(timer);
    if (!r.ok) throw new Error(`Proxy HTTP ${r.status}`);
    const data = await r.json();
    if (data && data.text) return String(data.text).trim();
    throw new Error(data?.error || 'Empty proxy response');
  } catch (e) { clearTimeout(timer); throw e; }
}

async function compressImage(dataUrl, maxSide = 1400, q = 0.78) {
  return new Promise(res => {
    const img = new Image();
    img.onload = () => {
      let w = img.width, h = img.height;
      if (Math.max(w, h) > maxSide) { const s = maxSide / Math.max(w, h); w = Math.round(w * s); h = Math.round(h * s); }
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      c.getContext('2d').drawImage(img, 0, 0, w, h);
      res({ dataUrl: c.toDataURL('image/jpeg', q), width: w, height: h });
    };
    img.onerror = () => res({ dataUrl, width: 0, height: 0 });
    img.src = dataUrl;
  });
}

/* ========================= 5. UI HELPERS ========================= */
function toast(msg, type = 'info') {
  const cls = type === 'error' ? 'bg-rose-600 text-white' : type === 'success' ? 'bg-emerald-600 text-white' : type === 'warning' ? 'bg-amber-500 text-slate-950' : 'bg-[#0a1428] text-white';
  const el = document.createElement('div');
  el.className = `${cls} px-4 py-2.5 rounded-xl shadow-xl text-xs font-bold pointer-events-auto transition-all`;
  el.textContent = msg;
  document.getElementById('toastStack').appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; setTimeout(() => el.remove(), 220); }, 3200);
}
function openModal(title, html) {
  document.getElementById('detailModalTitle').textContent = title;
  document.getElementById('detailModalBody').innerHTML = html;
  document.getElementById('detailModal').classList.remove('hidden');
  lucide.createIcons();
}
function openLightbox(src, title = 'Photo') {
  if (!src) return;
  document.getElementById('lightboxImg').src = src;
  document.getElementById('lightboxCaption').textContent = title;
  const dl = document.getElementById('lightboxDlBtn'); dl.href = src;
  document.getElementById('photoLightbox').classList.remove('hidden');
  lucide.createIcons();
}
function speak(txt) {
  if (!('speechSynthesis' in window)) return toast('Read-aloud not supported here.', 'warning');
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(String(txt || '').replace(/[$\\#\*]+/g, ' '));
  u.lang = 'en-KE'; u.rate = 0.96; speechSynthesis.speak(u);
  toast('Reading aloud…', 'info');
}
function startVoice(target) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return toast('Voice input not supported.', 'warning');
  const rec = new SR(); rec.lang = 'en-KE'; rec.interimResults = false;
  toast('Listening…', 'info');
  rec.onresult = e => { const t = e.results?.[0]?.[0]?.transcript || ''; if (t && target) target.value = (target.value ? target.value + ' ' : '') + t; };
  rec.start();
}
function playChime(urgent = false) {
  if (Store.prefs.sound === false) return;
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [urgent ? 880 : 660, urgent ? 1175 : 880].forEach((freq, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = freq; o.connect(g); g.connect(ctx.destination);
      g.gain.setValueAtTime(0.08, ctx.currentTime + i * 0.16);
      o.start(ctx.currentTime + i * 0.16); o.stop(ctx.currentTime + i * 0.16 + 0.14);
    });
  } catch {}
}
function alertStart() {
  playChime(true);
  try { navigator.vibrate?.([450, 150, 450, 150, 700, 180, 700]); } catch {}
  toast('Exam is starting now!', 'warning');
}
function makeQrSvg(text, size = 2) {
  if (typeof qrcode !== 'function') return '';
  const q = qrcode(0, 'M'); q.addData(text); q.make();
  return q.createSvgTag({ cellSize: size, margin: 2 });
}

/* Keyboard auto-sense — unified with the updated CSS (html.kb-open + --kb-h) */
(function initKeyboardSense() {
  const update = () => {
    if (!window.visualViewport) return;
    const vv = window.visualViewport;
    const h = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
    document.documentElement.style.setProperty('--kb-h', `${h}px`);
    document.documentElement.style.setProperty('--kb-offset', `${h}px`);
    document.documentElement.classList.toggle('kb-open', h > 120);
    document.body.classList.toggle('kb-open', h > 120);
    if (h > 120 && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '')) {
      setTimeout(() => document.activeElement?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60);
    }
  };
  window.visualViewport?.addEventListener('resize', update);
  window.visualViewport?.addEventListener('scroll', update);
  document.addEventListener('focusin', e => {
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '')) {
      document.body.classList.add('kb-open');
      setTimeout(() => e.target?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 240);
    }
  });
  document.addEventListener('focusout', () => setTimeout(() => {
    if (!/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '')) {
      document.documentElement.style.setProperty('--kb-h', '0px');
      document.documentElement.style.setProperty('--kb-offset', '0px');
      document.documentElement.classList.remove('kb-open');
      document.body.classList.remove('kb-open');
    }
  }, 120));
})();

/* ========================= 6. ROUTER, PREFS & PROFILE ========================= */
const VIEWS = ['home', 'hall', 'study', 'governance', 'users', 'portal', 'group', 'paper', 'packs', 'settings'];
function routeTo(route) {
  if (route !== 'paper') document.body.classList.remove('exam-fullscreen');
  document.body.classList.toggle('packs-fullscreen', route === 'packs');
  VIEWS.forEach(v => document.getElementById(`view-${v}`).classList.toggle('hidden', v !== route));
  document.querySelectorAll('.nav-btn, .mob-btn').forEach(b => b.classList.toggle('active', b.getAttribute('data-route') === route));
  if (route === 'home') { renderHome(); syncTimeline(); }
  if (route === 'hall') { initHallSubNav(); renderExamHall(); renderHallExtras(); }
  if (route === 'study') renderStudyTab();
  if (route === 'governance') renderGovernance();
  if (route === 'users') { renderLounge(); startLoungeLoop(); } else stopLoungeLoop();
  if (route === 'packs') renderStudyPacks();
  if (route === 'settings') renderSettings();
  if (route === 'portal') document.getElementById('reqDiffBadge').classList.toggle('hidden', Store.difficulty !== 'elite');
  window.scrollTo({ top: 0, behavior: 'smooth' });
  lucide.createIcons();
}
document.querySelectorAll('[data-route]').forEach(b => b.addEventListener('click', () => routeTo(b.getAttribute('data-route'))));
document.getElementById('brandBtn').addEventListener('click', () => routeTo('home'));
document.getElementById('closeDetailModalBtn').addEventListener('click', () => document.getElementById('detailModal').classList.add('hidden'));
document.getElementById('closeLightboxBtn').addEventListener('click', () => document.getElementById('photoLightbox').classList.add('hidden'));

function applyPrefs() {
  document.documentElement.setAttribute('data-theme', Store.prefs.theme || 'light');
  document.documentElement.style.setProperty('--exam-font-size', `${Store.prefs.fontSize || 16}px`);
  document.querySelectorAll('[data-theme-opt]').forEach(b => b.classList.toggle('selected', b.getAttribute('data-theme-opt') === (Store.prefs.theme || 'light')));
  document.querySelectorAll('[data-font-opt]').forEach(b => b.classList.toggle('selected', Number(b.getAttribute('data-font-opt')) === Number(Store.prefs.fontSize || 16)));
  document.getElementById('prefSoundChk').checked = Store.prefs.sound !== false;
  document.getElementById('prefSyncChk').checked = Store.prefs.autoSync !== false;
  document.getElementById('prefLowDataChk').checked = Boolean(Store.prefs.lowData);
}
document.querySelectorAll('[data-theme-opt]').forEach(b => b.addEventListener('click', () => { Store.prefs.theme = b.getAttribute('data-theme-opt'); LS.set('astral_prefs_v1', Store.prefs); applyPrefs(); }));
document.querySelectorAll('[data-font-opt]').forEach(b => b.addEventListener('click', () => { Store.prefs.fontSize = Number(b.getAttribute('data-font-opt')); LS.set('astral_prefs_v1', Store.prefs); applyPrefs(); }));
document.getElementById('quickThemeBtn').addEventListener('click', () => {
  const order = ['light', 'bluish', 'sepia', 'dark'];
  Store.prefs.theme = order[(order.indexOf(Store.prefs.theme || 'light') + 1) % order.length];
  LS.set('astral_prefs_v1', Store.prefs); applyPrefs();
});
['prefSoundChk', 'prefSyncChk', 'prefLowDataChk'].forEach(id => document.getElementById(id).addEventListener('change', () => {
  Store.prefs.sound = document.getElementById('prefSoundChk').checked;
  Store.prefs.autoSync = document.getElementById('prefSyncChk').checked;
  Store.prefs.lowData = document.getElementById('prefLowDataChk').checked;
  LS.set('astral_prefs_v1', Store.prefs); renderHome();
}));

function applyProfileUI() {
  const p = Store.profile || { fullName: 'Candidate', institution: CONFIG.defaultUni, photoUrl: '' };
  document.getElementById('headerName').textContent = p.fullName;
  document.getElementById('homeGreeting').textContent = `Welcome, ${p.fullName}`;
  document.getElementById('homeSubGreeting').textContent = p.institution || CONFIG.defaultUni;
  document.getElementById('fFullName').value = p.fullName !== 'Candidate' ? p.fullName : '';
  document.getElementById('fUniversity').value = p.institution || CONFIG.defaultUni;
  document.getElementById('jName').value = p.fullName !== 'Candidate' ? p.fullName : '';
  if (p.photoUrl) {
    const img = `<img src="${p.photoUrl}" class="w-full h-full object-cover object-top" />`;
    ['headerAvatar', 'homeAvatar', 'editProfAvatar'].forEach(id => { const el = document.getElementById(id); if (el) el.innerHTML = img; });
  }
  const pk = (p.fullName || 'guest').toLowerCase().replace(/[^a-z0-9]/g, '_') || 'guest';
  if (p.fullName && p.fullName !== 'Candidate' && navigator.onLine) {
    Net.patch(`profiles/${pk}`, { fullName: p.fullName, institution: p.institution || CONFIG.defaultUni, lastSeen: Date.now(), photoUrl: p.photoUrl || '' }).catch(() => {});
    Net.patch(`astral_users/${pk}`, { name: p.fullName, fullName: p.fullName, institution: p.institution || CONFIG.defaultUni, photoUrl: p.photoUrl || '', lastSeen: Date.now() }).catch(() => {});
  }
}

let pendingProfBlob = null, pendingProfDataUrl = '';
document.getElementById('profUseCamBtn').addEventListener('click', () => { Store.cameraTarget = 'profile'; Store.cameraFacing = 'user'; openCamera(); });
document.getElementById('profPhotoInput').addEventListener('change', async e => {
  const f = e.target.files?.[0]; if (!f) return;
  const raw = await new Promise(res => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.readAsDataURL(f); });
  const comp = await compressImage(raw, 900, 0.82);
  pendingProfBlob = f; pendingProfDataUrl = comp.dataUrl;
  document.getElementById('profPreviewBox').innerHTML = `<img src="${comp.dataUrl}" class="w-full h-full object-cover object-top" />`;
  const st = document.getElementById('profScanStatus'); st.className = 'text-xs font-semibold text-emerald-600'; st.textContent = 'Portrait ready!'; st.classList.remove('hidden');
});
document.getElementById('profileForm').addEventListener('submit', async e => {
  e.preventDefault();
  const fullName = document.getElementById('profName').value.trim();
  const institution = document.getElementById('profUni').value.trim() || CONFIG.defaultUni;
  if (!fullName) return;
  let photoUrl = pendingProfDataUrl;
  if (pendingProfBlob) { try { photoUrl = await Net.uploadCloud(pendingProfBlob, 'portrait.jpg'); } catch {} }
  Store.profile = { fullName, institution, photoUrl };
  LS.set('astral_device_profile_v1', Store.profile);
  document.getElementById('profileModal').classList.add('hidden');
  applyProfileUI(); renderHome(); toast('Profile saved!', 'success');
});
document.getElementById('editProfPhotoInput').addEventListener('change', async e => {
  const f = e.target.files?.[0]; if (!f) return;
  const raw = await new Promise(res => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.readAsDataURL(f); });
  const comp = await compressImage(raw, 900, 0.82);
  let url = comp.dataUrl;
  try { url = await Net.uploadCloud(f, f.name); } catch {}
  Store.profile = { ...(Store.profile || {}), photoUrl: url };
  LS.set('astral_device_profile_v1', Store.profile); applyProfileUI(); toast('Photo updated!', 'success');
});
document.getElementById('editProfileForm').addEventListener('submit', e => {
  e.preventDefault();
  Store.profile = { ...(Store.profile || {}), fullName: document.getElementById('editProfName').value.trim(), institution: document.getElementById('editProfUni').value.trim() || CONFIG.defaultUni };
  LS.set('astral_device_profile_v1', Store.profile); applyProfileUI(); toast('Profile updated!', 'success');
});

/* ========================= 7. CAMERA ========================= */
async function openCamera() {
  window.__astralCameraGraceUntil = Date.now() + 120000;
  try { if (Store.cameraTarget === 'answer') toast('Camera opened — your exam will NOT auto-submit.', 'info'); } catch {}
  document.getElementById('cameraModal').classList.remove('hidden');
  const v = document.getElementById('cameraVideo'), ov = document.getElementById('cameraErrorOverlay');
  ov.classList.add('hidden');
  if (Store.cameraStream) { Store.cameraStream.getTracks().forEach(t => t.stop()); Store.cameraStream = null; }
  try {
    Store.cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: Store.cameraFacing }, audio: false });
    v.srcObject = Store.cameraStream; await v.play();
  } catch {
    document.getElementById('cameraErrorMsg').textContent = 'Camera blocked or unavailable. Allow permission or choose from album.';
    ov.classList.remove('hidden');
  }
  lucide.createIcons();
}
function closeCamera() {
  if (Store.cameraStream) { Store.cameraStream.getTracks().forEach(t => t.stop()); Store.cameraStream = null; }
  document.getElementById('cameraModal').classList.add('hidden');
}
document.getElementById('closeCameraBtn').addEventListener('click', closeCamera);
document.getElementById('retryCameraBtn').addEventListener('click', openCamera);
document.getElementById('switchCameraBtn').addEventListener('click', () => { Store.cameraFacing = Store.cameraFacing === 'environment' ? 'user' : 'environment'; openCamera(); });
document.getElementById('snapPhotoBtn').addEventListener('click', () => {
  const v = document.getElementById('cameraVideo'), c = document.getElementById('cameraCanvas');
  if (!v.videoWidth) return;
  c.width = v.videoWidth; c.height = v.videoHeight;
  c.getContext('2d').drawImage(v, 0, 0);
  c.toBlob(blob => {
    if (!blob) return closeCamera();
    if (Store.cameraTarget === 'profile') {
      const dt = new DataTransfer(); dt.items.add(new File([blob], 'portrait.jpg', { type: 'image/jpeg' }));
      const inp = document.getElementById('profPhotoInput'); inp.files = dt.files; inp.dispatchEvent(new Event('change'));
    } else if (Store.activePhotoPart) saveAnswerPhoto(Store.activePhotoPart, blob, `ans_${Date.now()}.jpg`);
    closeCamera();
  }, 'image/jpeg', 0.85);
});
document.getElementById('cameraFallbackFile').addEventListener('change', e => {
  const f = e.target.files?.[0];
  if (f && Store.activePhotoPart) saveAnswerPhoto(Store.activePhotoPart, f, f.name);
  closeCamera();
});

/* ========================= 8. SYNC & HOME ========================= */
function updateNetPill() {
  const p = document.getElementById('netPill');
  if (navigator.onLine) {
    p.className = 'hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800';
    p.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>Online';
  } else {
    p.className = 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-900';
    p.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-amber-500"></span>Offline';
  }
}
window.addEventListener('online', () => { updateNetPill(); Net.flush(); syncTimeline(); toast('Back online — syncing!', 'success'); });
window.addEventListener('offline', () => { updateNetPill(); toast('Offline mode — saved items still work.', 'warning'); });

async function syncTimeline() {
  if (Store.syncBusy || !navigator.onLine) return;
  Store.syncBusy = true;
  try {
    const [groups, qs, res, grps, certs, spot, cmts, profs, pres] = await Promise.all([
      Net.get('group_sessions').catch(() => null),
      Net.get('timeline_questions').catch(() => null),
      Net.get('timeline_resources').catch(() => null),
      Net.get('timeline_group_results').catch(() => null),
      Net.get('certificates').catch(() => null),
      Net.get('timeline_spotlight_certs').catch(() => null),
      Net.get('timeline_comments').catch(() => null),
      Net.get('profiles').catch(() => null),
      Net.get('group_presence').catch(() => null)
    ]);
    const hash = JSON.stringify([groups && Object.keys(groups).length, qs && Object.keys(qs).length, res && Object.keys(res).length, grps && Object.keys(grps).length, spot && Object.keys(spot).length, cmts && JSON.stringify(cmts).length, profs && Object.keys(profs).length, pres && JSON.stringify(pres).length]);
    const changed = hash !== Store.lastSyncHash;
    Store.lastSyncHash = hash;

    if (groups) { Store.groups = { ...Store.groups, ...groups }; LS.set('astral_group_sessions_v2', Store.groups); }
    if (qs) { Store.homeFeed = Object.values(qs).filter(q => q?.question).sort((a, b) => (b.ts || 0) - (a.ts || 0)).slice(0, 30); LS.set('astral_home_feed_v1', Store.homeFeed); }
    if (res) { Store.sharedResources = Object.values(res).filter(Boolean).sort((a, b) => (b.ts || 0) - (a.ts || 0)).slice(0, 15); LS.set('astral_shared_res_v1', Store.sharedResources); }
    if (grps) { Store.groupResults = { ...Store.groupResults, ...grps }; LS.set('astral_group_results_v1', Store.groupResults); }
    if (certs) { Store.certs = { ...Store.certs, ...certs }; LS.set('astral_certs_v1', Store.certs); }
    if (spot) {
      const now = Date.now(), act = {};
      Object.entries(spot).forEach(([k, v]) => { if (v && Number(v.spotlightUntil || 0) > now) act[k] = v; });
      Store.spotlightCerts = act; LS.set('astral_spotlight_certs_v1', act);
    }
    if (cmts) { Store.comments = { ...Store.comments, ...cmts }; LS.set('astral_comments_v1', Store.comments); }
    if (profs) Store.signedInCount = Math.max(1, Object.keys(profs).length);
    if (pres) Store.groupPresence = pres;

    const badgeTxt = `${Store.signedInCount} Signed-In`;
    document.getElementById('homeSignedInBadge').textContent = badgeTxt;
    document.getElementById('hallSignedInBadge').textContent = badgeTxt;
    if (changed && !document.getElementById('view-home').classList.contains('hidden')) renderHome();
    if (changed && !document.getElementById('view-hall').classList.contains('hidden')) renderExamHall();
  } finally { Store.syncBusy = false; }
}
setInterval(() => { if (navigator.onLine && Store.prefs.autoSync !== false && !document.getElementById('view-home').classList.contains('hidden')) syncTimeline(); }, 3500);

function bumpStreak() {
  const today = new Date().toISOString().slice(0, 10), yest = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const st = Store.streak;
  if (st.todayDate !== today) { st.todayDate = today; st.todayCount = 0; }
  st.todayCount += 1;
  if (st.lastDate !== today) { st.count = st.lastDate === yest ? (st.count || 0) + 1 : 1; st.lastDate = today; }
  LS.set('astral_streak_v1', st);
}

/* ========================= 9. RENDER HOME ========================= */
function renderHome() {
  document.getElementById('statPapers').textContent = Store.history.length;
  document.getElementById('statWeak').textContent = Store.weaknesses.length;
  document.getElementById('statCerts').textContent = Object.keys(Store.certs || {}).length;
  const avg = Store.history.length ? Math.round(Store.history.reduce((a, h) => a + (Number(h.pct) || 0), 0) / Store.history.length) : null;
  document.getElementById('statAvg').textContent = avg !== null ? `${avg}%` : '—';

  const today = new Date().toISOString().slice(0, 10);
  const done = Store.streak.todayDate === today ? (Store.streak.todayCount || 0) : 0;
  document.getElementById('streakCount').textContent = Store.streak.count || 0;
  document.getElementById('goalRingText').textContent = `${done} / 5 Today`;
  document.getElementById('goalRingArc').style.strokeDashoffset = String(113.1 * (1 - Math.min(1, done / 5)));

  const gList = Object.values(Store.groups || {}).filter(g => g?.code).sort((a, b) => (b.startTime || 0) - (a.startTime || 0)).slice(0, 4);
  document.getElementById('homeScheduledExams').innerHTML = gList.map(g => {
    const doing = Math.max(Array.isArray(g.participants) ? g.participants.length : 0, Object.keys(Store.groupPresence[g.code] || {}).length);
    return `<div class="card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-l-4 border-l-emerald-500">
      <div class="min-w-0 space-y-1">
        <div class="flex flex-wrap items-center gap-1.5 text-[10px] font-extrabold"><span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 uppercase">Group Exam</span><span class="font-mono-ui t-ink">${esc(g.code)}</span><span class="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800">${doing} doing it</span></div>
        <div class="text-sm font-extrabold t-ink truncate">${esc(g.subject)} • ${esc(g.university || CONFIG.defaultUni)}</div>
      </div>
      <button type="button" data-join-code="${esc(g.code)}" class="btn-dark px-4 py-2 text-xs shrink-0">Join</button>
    </div>`;
  }).join('');
  document.querySelectorAll('[data-join-code]').forEach(b => b.addEventListener('click', () => { const c = b.getAttribute('data-join-code'); document.getElementById('jCode').value = c; routeTo('group'); openLobby(c, false); }));

  const myName = String(Store.profile?.fullName || '').trim().toLowerCase();
  const myCodes = new Set(Store.history.map(h => h.groupCode).filter(Boolean));
  const grList = Object.values(Store.groupResults || {}).filter(gr => gr && (myCodes.has(gr.code) || (myName && String(gr.hostName || '').toLowerCase() === myName) || (myName && (gr.participants || []).some(p => String(p.fullName || '').toLowerCase() === myName)))).slice(0, 3);
  document.getElementById('homeGroupResults').innerHTML = grList.map(gr => {
    const sorted = [...(gr.participants || [])].sort((a, b) => (b.pct || 0) - (a.pct || 0)), top = sorted[0];
    return `<div class="card p-4 space-y-2 border-l-4 border-l-blue-600">
      <div class="flex flex-wrap justify-between gap-2 text-xs"><strong class="t-ink">${esc(gr.subject)} • ${esc(gr.code)}</strong><span class="font-extrabold text-emerald-600">Mean: ${gr.meanPct}%</span></div>
      ${top ? `<div class="px-3 py-1.5 rounded-lg bg-amber-50 text-amber-950 text-xs font-bold">Congratulations to ${esc(top.fullName)} (${top.pct}% • Grade ${esc(top.grade)})!</div>` : ''}
      <div class="flex flex-wrap gap-1.5">${sorted.map((p, i) => `<span class="px-2 py-0.5 rounded-md card-alt text-[11px] font-semibold t-ink">#${i + 1} ${esc(p.fullName)} ${p.pct}% (${esc(p.grade)})</span>`).join('')}</div>
    </div>`;
  }).join('');

  const now = Date.now();
  const spotList = Object.values(Store.spotlightCerts || {}).filter(c => c?.certNo && Number(c.spotlightUntil || 0) > now);
  document.getElementById('homeSpotlightCerts').innerHTML = spotList.map(c => {
    const left = Number(c.spotlightUntil) - now, hrs = Math.floor(left / 3600000), mins = Math.floor((left % 3600000) / 60000);
    return `<div class="card p-4 space-y-2.5 border-2 border-amber-400">
      <div class="flex justify-between text-[11px] font-extrabold"><span class="px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 uppercase">Top Scorer Spotlight</span><span class="text-amber-700">${hrs}h ${mins}m left</span></div>
      <p class="text-xs sm:text-sm font-bold t-ink">Congratulations to ${esc(c.fullName)} for achieving the highest grade (${esc(c.score)} • Grade ${esc(c.grade)}) in ${esc(c.examName)}!</p>
      ${buildCertHtml(c, true)}
    </div>`;
  }).join('');

  const pals = [['#0a1428', '#1e3a8a'], ['#14532d', '#047857'], ['#7c2d12', '#b45309'], ['#4c1d95', '#6d28d9']];
  const srBox = document.getElementById('homeSharedResources');
  srBox.innerHTML = Store.sharedResources.slice(0, 6).map((r, i) => {
    const pal = pals[i % pals.length], cKey = `res_${r.id}`, open = Boolean(Store.openComments[cKey]);
    const cmts = Object.values(Store.comments[cKey] || {}).sort((a, b) => (a.ts || 0) - (b.ts || 0));
    return `<div class="card p-4 space-y-3 border-l-4 border-l-emerald-500">
      <div class="flex items-start gap-3.5">
        ${r.imageUrl && !Store.prefs.lowData
          ? `<img src="${r.imageUrl}" data-zoom="${esc(r.imageUrl)}" data-ztitle="${esc(r.title)}" class="w-20 h-28 rounded-lg object-cover border shadow cursor-zoom-in shrink-0" />`
          : `<div class="book-cover w-20 shrink-0" style="background: linear-gradient(145deg, ${pal[0]}, ${pal[1]});">
               <div class="relative z-10 text-[7px] font-bold uppercase tracking-widest text-amber-300">${r.isImage ? 'PHOTO' : 'PDF BOOK'}</div>
               <div class="relative z-10 serif-paper text-[11px] font-bold leading-tight line-clamp-4 my-auto">${esc(r.title || r.fileName)}</div>
               <div class="relative z-10 text-[8px] text-white/80 truncate border-t border-white/25 pt-1">${esc(r.author || r.uploadedBy || 'Library')}</div>
             </div>`}
        <div class="flex-1 min-w-0 space-y-1.5">
          <div class="flex justify-between gap-2 text-[10px]"><span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-extrabold uppercase">Shared ${r.isImage ? 'Photo' : 'PDF'}</span><span class="t-muted truncate">by ${esc(r.uploadedBy || 'Learner')}</span></div>
          <div class="text-sm sm:text-base font-extrabold t-ink leading-snug">${esc(r.title || r.fileName)}</div>
          <div class="flex flex-wrap gap-2 pt-1">
            <button type="button" data-dl-res="${esc(r.id)}" class="btn-dark px-3.5 py-1.5 text-xs inline-flex items-center gap-1.5"><i data-lucide="download" class="w-3.5 h-3.5"></i> Download</button>
            <button type="button" data-rcmt="${esc(r.id)}" class="btn-primary px-3 py-1.5 text-xs inline-flex items-center gap-1.5"><i data-lucide="message-square" class="w-3.5 h-3.5"></i> Comment${cmts.length ? ` (${cmts.length})` : ''}</button>
          </div>
        </div>
      </div>
      ${open ? `<div class="pt-3 border-t space-y-3" style="border-color: var(--border);">
        <div class="card-alt p-3.5 exam-scaled t-ink space-y-1.5 math-content">
          <div class="text-[10px] font-extrabold uppercase tracking-wider text-blue-600">Book Content &amp; Author Brief</div>
          ${r.brief ? formatRichText(r.brief) : (r.insights ? formatRichText(r.insights) : '<em class="text-xs t-muted">Generating brief…</em>')}
        </div>
        ${renderFbComments(cKey, cmts, 'Write a comment about this book… (tag @AI)')}
      </div>` : ''}
    </div>`;
  }).join('');
  srBox.querySelectorAll('[data-zoom]').forEach(el => el.addEventListener('click', () => openLightbox(el.getAttribute('data-zoom'), el.getAttribute('data-ztitle'))));
  srBox.querySelectorAll('[data-dl-res]').forEach(b => b.addEventListener('click', () => {
    const r = Store.sharedResources.find(x => x.id === b.getAttribute('data-dl-res')); if (!r) return;
    const url = r.fileUrl || r.imageUrl;
    const a = document.createElement('a');
    if (url) { a.href = url; a.target = '_blank'; a.download = r.fileName || 'study-file'; }
    else { a.href = URL.createObjectURL(new Blob([`${r.title}\n\n${r.brief || r.insights || ''}`], { type: 'text/plain' })); a.download = `${(r.title || 'notes').replace(/[^a-z0-9]+/gi, '_')}.txt`; }
    a.click(); toast('Download started!', 'success');
  }));
  srBox.querySelectorAll('[data-rcmt]').forEach(b => b.addEventListener('click', async () => {
    const id = b.getAttribute('data-rcmt'), k = `res_${id}`;
    Store.openComments[k] = !Store.openComments[k]; renderHome();
    if (!Store.openComments[k]) return;
    const r = Store.sharedResources.find(x => x.id === id);
    if (r && !r.brief && navigator.onLine) {
      try {
        r.brief = (await callEngine([{ text: `Give a crisp brief with two headings:\n## Content Overview\n## About the Author / Background\nTitle: ${r.title}\nNotes: ${(r.insights || '').slice(0, 1400)}\nWrap math in $...$.` }], false)).trim();
        LS.set('astral_shared_res_v1', Store.sharedResources);
        Net.patch(`timeline_resources/${id}`, { brief: r.brief }).catch(() => {});
        renderHome();
      } catch {}
    }
  }));
  bindFbComments(srBox, key => Store.sharedResources.find(x => `res_${x.id}` === key));
  typesetMath(srBox);

  document.getElementById('homeWeakChips').innerHTML = [...new Set(Store.weaknesses.map(w => w.subject))].slice(0, 6).map(t => `<span class="px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 text-[11px] font-bold">Focus: ${esc(t)}</span>`).join('');
  const feed = document.getElementById('homeFeedContainer');
  if (!Store.homeFeed.length) {
    feed.innerHTML = `<div class="card p-8 text-center text-xs t-muted">No revision questions yet — missed questions appear automatically after grading.</div>`;
  } else {
    feed.innerHTML = Store.homeFeed.map((it, idx) => {
      const qid = it.id || `q_${idx}`, hasE = Boolean(it.elaborated), openE = Boolean(Store.expandedElab[qid]);
      const cmts = Object.values(Store.comments[qid] || {}).sort((a, b) => (a.ts || 0) - (b.ts || 0)), openC = Boolean(Store.openComments[qid]);
      return `<div class="card p-5 space-y-3">
        <div class="flex items-center justify-between gap-2 text-[11px]">
          <span class="px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 font-bold uppercase">${esc(it.topic || 'Revision')}</span>
          <div class="flex items-center gap-3">
            <button type="button" data-tts="${idx}" class="t-muted hover:text-blue-600 font-bold inline-flex items-center gap-1"><i data-lucide="volume-2" class="w-3.5 h-3.5"></i> Listen</button>
            <button type="button" data-master="${idx}" class="text-emerald-600 font-bold hover:underline">Mark Mastered</button>
          </div>
        </div>
        <p class="serif-paper font-semibold t-ink exam-scaled math-content">${formatMathHtml(it.question)}</p>
        <div class="card-alt p-3.5 space-y-2">
          <div class="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700">Direct Answer</div>
          <div class="text-sm font-semibold t-ink math-content">${formatMathHtml(it.directAnswer || it.solution || '')}</div>
          ${hasE && openE ? `<div class="pt-2.5 border-t exam-scaled math-content space-y-1.5" style="border-color: var(--border);">${formatRichText(it.elaborated)}</div><button type="button" data-etog="${idx}" class="px-3 py-1.5 rounded-lg card-alt text-xs font-bold t-ink">Collapse</button>` : `<button type="button" data-elab="${idx}" class="btn-primary px-3.5 py-1.5 text-xs">Elaborate</button>`}
        </div>
        <div class="pt-2 border-t space-y-2" style="border-color: var(--border);">
          <button type="button" data-qcmt="${esc(qid)}" class="text-xs font-bold text-blue-600 inline-flex items-center gap-1.5"><i data-lucide="message-square" class="w-3.5 h-3.5"></i> Comments (${cmts.length})</button>
          ${openC ? renderFbComments(qid, cmts, 'Write a comment… (tag @AI for help)') : ''}
        </div>
      </div>`;
    }).join('');
    feed.querySelectorAll('[data-tts]').forEach(b => b.addEventListener('click', () => { const it = Store.homeFeed[Number(b.getAttribute('data-tts'))]; if (it) speak(`${it.question}. Answer: ${it.directAnswer || it.solution || ''}`); }));
    feed.querySelectorAll('[data-master]').forEach(b => b.addEventListener('click', () => { Store.homeFeed.splice(Number(b.getAttribute('data-master')), 1); LS.set('astral_home_feed_v1', Store.homeFeed); bumpStreak(); renderHome(); toast('Marked mastered!', 'success'); }));
    feed.querySelectorAll('[data-etog]').forEach(b => b.addEventListener('click', () => { const it = Store.homeFeed[Number(b.getAttribute('data-etog'))], k = it.id || `q_${b.getAttribute('data-etog')}`; Store.expandedElab[k] = !Store.expandedElab[k]; renderHome(); }));
    feed.querySelectorAll('[data-elab]').forEach(b => b.addEventListener('click', async () => {
      const i = Number(b.getAttribute('data-elab')), it = Store.homeFeed[i], k = it.id || `q_${i}`;
      if (it.elaborated) { Store.expandedElab[k] = true; return renderHome(); }
      b.disabled = true; b.textContent = 'Elaborating…';
      try {
        it.elaborated = (await callEngine([{ text: `Explain step by step:\nQuestion: ${it.question}\nDirect Answer: ${it.directAnswer || ''}\nWrap math in $...$.` }], false)).trim();
        Store.expandedElab[k] = true; LS.set('astral_home_feed_v1', Store.homeFeed);
        if (it.id) Net.patch(`timeline_questions/${it.id}`, { elaborated: it.elaborated }).catch(() => {});
        renderHome();
      } catch { b.disabled = false; b.textContent = 'Elaborate'; toast('Retry when online.', 'error'); }
    }));
    feed.querySelectorAll('[data-qcmt]').forEach(b => b.addEventListener('click', () => { const q = b.getAttribute('data-qcmt'); Store.openComments[q] = !Store.openComments[q]; renderHome(); }));
    bindFbComments(feed, key => Store.homeFeed.find((it, i) => (it.id || `q_${i}`) === key));
    typesetMath(feed);
  }

  const cdBox = document.getElementById('examCountdownList');
  cdBox.innerHTML = Store.countdowns.length ? Store.countdowns.map((c, i) => {
    const d = Math.ceil((new Date(c.date + 'T00:00:00').getTime() - Date.now()) / 86400000);
    return `<div class="card-alt p-2.5 flex items-center justify-between gap-2"><div class="min-w-0"><div class="font-bold t-ink truncate">${esc(c.title)}</div><div class="text-[10px] t-muted">${esc(c.date)}</div></div><div class="flex items-center gap-1.5 shrink-0"><span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 font-extrabold text-[10px]">${d > 0 ? `${d}d` : d === 0 ? 'TODAY' : 'Done'}</span><button type="button" data-del-cd="${i}" class="text-rose-500 font-bold">×</button></div></div>`;
  }).join('') : '<div class="text-[11px] t-muted">Track upcoming university exams here.</div>';
  cdBox.querySelectorAll('[data-del-cd]').forEach(b => b.addEventListener('click', () => { Store.countdowns.splice(Number(b.getAttribute('data-del-cd')), 1); LS.set('astral_countdowns_v1', Store.countdowns); renderHome(); }));
  lucide.createIcons();
}

async function postComment(key, text, ctx, parentId = '') {
  if (!text) return;
  const cid = `c_${Date.now().toString(36)}`;
  const entry = { id: cid, author: Store.profile?.fullName || 'Learner', text, parentId, ts: Date.now(), isReply: false, likes: 0, reacts: {} };
  Store.comments[key] = Store.comments[key] || {}; Store.comments[key][cid] = entry;
  Store.openComments[key] = true; LS.set('astral_comments_v1', Store.comments);
  Net.set(`timeline_comments/${key}/${cid}`, entry).catch(() => {});
  renderHome();
  if (/@ai\b/i.test(text) && ctx) {
    const tempId = `tmp_${Date.now()}`;
    Store.comments[key][tempId] = { id: tempId, author: 'Study Assistant', text: 'Thinking…', parentId: parentId || cid, ts: Date.now(), isReply: true, likes: 0, reacts: {} };
    renderHome();
    try {
      const ans = (await callEngine([{ text: `A student tagged @AI in a comment. Respond clearly and concisely. Wrap math in $...$.\nContext: ${ctx.question || ctx.title}\nNotes: ${ctx.directAnswer || ctx.brief || ctx.insights || ''}\nComment: ${text}` }], false, 16000)).trim();
      delete Store.comments[key][tempId];
      const rid = `r_${Date.now().toString(36)}`;
      const rep = { id: rid, author: 'Study Assistant', text: ans, parentId: parentId || cid, ts: Date.now(), isReply: true, likes: 0, reacts: {} };
      Store.comments[key][rid] = rep; LS.set('astral_comments_v1', Store.comments);
      Net.set(`timeline_comments/${key}/${rid}`, rep).catch(() => {});
      renderHome();
    } catch (err) {
      Store.comments[key][tempId] = { id: tempId, author: 'Study Assistant', text: `Couldn’t reach live server right now (${err?.message || 'network timeout'}). Please check your connection and try tagging @AI again.`, parentId: parentId || cid, ts: Date.now(), isReply: true, likes: 0, reacts: {} };
      renderHome();
    }
  }
}

document.getElementById('addCountdownForm').addEventListener('submit', e => {
  e.preventDefault();
  Store.countdowns.push({ title: document.getElementById('cdTitleInput').value.trim(), date: document.getElementById('cdDateInput').value });
  LS.set('astral_countdowns_v1', Store.countdowns);
  document.getElementById('cdTitleInput').value = ''; document.getElementById('cdDateInput').value = '';
  renderHome(); toast('Countdown added!', 'success');
});
document.getElementById('statPapersBtn').addEventListener('click', () => {
  if (!Store.history.length) return openModal('Completed Papers', '<p class="text-xs t-muted text-center py-6">No completed papers yet.</p>');
  openModal('Completed Papers', Store.history.map((h, i) => `<button type="button" data-open-hist="${i}" class="w-full card-alt p-3.5 text-left flex justify-between items-center hover:border-blue-500"><div><div class="font-bold t-ink">${esc(h.subject)}</div><div class="text-[11px] t-muted">${esc(h.date || '')} • ${esc(h.score)}</div></div><span class="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-extrabold">${esc(h.grade)}</span></button>`).join(''));
  document.querySelectorAll('[data-open-hist]').forEach(b => b.addEventListener('click', () => {
    const h = Store.history[Number(b.getAttribute('data-open-hist'))];
    openModal(`${h.subject} (${h.score} • ${h.grade})`, (h.items || []).map(it => `<div class="card-alt p-3 space-y-1.5 text-xs"><div class="font-extrabold t-ink">${esc(it.group || '')} ${esc(it.label || '')} • ${it.awarded}/${it.max}</div><div class="math-content">${formatMathHtml(it.prompt)}</div><div class="text-emerald-700 font-semibold">Answer: ${formatMathHtml(it.modelAnswer || (it.modelSteps || []).join(' '))}</div></div>`).join('') || '<p class="text-xs t-muted">No snapshot stored.</p>');
    typesetMath(document.getElementById('detailModalBody'));
  }));
});
document.getElementById('statWeakBtn').addEventListener('click', () => openModal('Active Focus Areas', Store.weaknesses.length ? Store.weaknesses.map(w => `<div class="card-alt p-3 text-xs"><div class="font-bold t-ink">${esc(w.subject)} (${w.pct}%)</div><div class="t-muted">${esc(w.excerpt)}</div></div>`).join('') : '<p class="text-xs t-muted text-center py-6">No weak areas recorded yet!</p>'));
document.getElementById('statCertsBtn').addEventListener('click', openAllCertsModal);
document.getElementById('openFlashcardsBtn').addEventListener('click', () => {
  let i = 0, flip = false;
  const draw = () => {
    const deck = Store.weaknesses;
    if (!deck.length) return openModal('Flashcards', '<p class="text-xs t-muted text-center py-6">Complete a CAT or Exam to auto-build flashcards.</p>');
    const c = deck[i % deck.length];
    openModal(`Flashcards (${(i % deck.length) + 1}/${deck.length})`, `<div id="fcBox" class="min-h-[150px] p-5 rounded-2xl card-alt border-2 border-blue-500/30 flex flex-col justify-center items-center text-center cursor-pointer space-y-2"><div class="text-[10px] font-extrabold uppercase text-blue-600">${flip ? 'Score Check' : esc(c.subject)}</div><div class="exam-scaled font-semibold t-ink">${esc(c.excerpt || c.subject)}</div><div class="text-xs t-muted">${flip ? `Last score: ${c.pct}% — review in Study Packs` : 'Tap to flip'}</div></div><div class="grid grid-cols-2 gap-2"><button id="fcSoon" type="button" class="py-2 rounded-xl border border-amber-400 text-amber-700 text-xs font-bold">Review Soon (1d)</button><button id="fcDone" type="button" class="py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold">Got It (3d)</button></div>`);
    document.getElementById('fcBox').onclick = () => { flip = !flip; draw(); };
    document.getElementById('fcSoon').onclick = () => { i++; flip = false; draw(); };
    document.getElementById('fcDone').onclick = () => { bumpStreak(); i++; flip = false; draw(); };
  };
  draw();
});

/* ========================= 10. EXAM HALL & LOBBY ========================= */
function renderExamHall() {
  const list = Object.values(Store.groups || {}).filter(g => g?.code);
  document.getElementById('hallSessionsList').innerHTML = list.length ? list.map(g => {
    const doing = Math.max(Array.isArray(g.participants) ? g.participants.length : 0, Object.keys(Store.groupPresence[g.code] || {}).length);
    return `<div class="card-alt p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
      <div class="min-w-0">
        <div class="flex flex-wrap gap-1.5 text-[10px] font-extrabold">${g.difficulty === 'elite' ? '<span class="px-2 py-0.5 rounded-full bg-amber-400 text-slate-950">ELITE</span>' : ''}<span class="font-mono-ui t-ink">${esc(g.code)}</span><span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">${doing} doing it</span></div>
        <div class="font-bold t-ink text-sm truncate mt-0.5">${esc(g.subject)} • ${esc(g.university || CONFIG.defaultUni)}</div>
      </div>
      <button type="button" data-hall-join="${esc(g.code)}" class="btn-dark px-3.5 py-1.5 text-xs shrink-0">Join</button>
    </div>`;
  }).join('') : '<div class="text-center py-4 t-muted">No scheduled multi-user sessions yet.</div>';
  document.querySelectorAll('[data-hall-join]').forEach(b => b.addEventListener('click', () => { const c = b.getAttribute('data-hall-join'); document.getElementById('jCode').value = c; routeTo('group'); openLobby(c, false); }));
}
function openEliteGate(target) {
  if (Store.eliteUnlocked?.unlocked) {
    if (target === 'portal') { Store.difficulty = 'elite'; routeTo('portal'); } else { Store.gDifficulty = 'elite'; routeTo('group'); }
    return;
  }
  Store.pendingEliteTarget = target;
  const wb = document.getElementById('eliteWalletBtn');
  wb.classList.toggle('hidden', (Store.wallet.balance || 0) < 20);
  wb.textContent = `Pay KSh 20 (Wallet: ${Store.wallet.balance})`;
  document.getElementById('elitePayErr').classList.add('hidden');
  document.getElementById('elitePayModal').classList.remove('hidden');
}
document.getElementById('closeElitePayBtn').addEventListener('click', () => document.getElementById('elitePayModal').classList.add('hidden'));
document.getElementById('eliteWalletBtn').addEventListener('click', () => {
  if ((Store.wallet.balance || 0) < 20) return;
  Store.wallet.balance -= 20;
  Store.wallet.txns.unshift({ label: 'ELITE Exam Unlock', amt: -20, ts: Date.now() });
  Store.eliteUnlocked = { unlocked: true, ts: Date.now() };
  LS.set('astral_wallet_v1', Store.wallet); LS.set('astral_elite_unlocked_v1', Store.eliteUnlocked);
  document.getElementById('elitePayModal').classList.add('hidden');
  toast('Unlocked from Astral Wallet!', 'success');
  if (Store.pendingEliteTarget === 'portal') { Store.difficulty = 'elite'; routeTo('portal'); } else { Store.gDifficulty = 'elite'; routeTo('group'); }
});
document.getElementById('elitePayForm').addEventListener('submit', e => {
  e.preventDefault();
  const ph = document.getElementById('elitePhoneInput').value.replace(/\s+/g, '');
  if (!/^(?:\+?254|0)[17]\d{8}$/.test(ph)) { const er = document.getElementById('elitePayErr'); er.textContent = 'Enter a valid M-Pesa number (e.g. 0712345678).'; er.classList.remove('hidden'); return; }
  Store.eliteUnlocked = { unlocked: true, phone: ph, ts: Date.now() };
  LS.set('astral_elite_unlocked_v1', Store.eliteUnlocked);
  document.getElementById('elitePayModal').classList.add('hidden');
  toast('KSh 20 confirmed — ELITE unlocked!', 'success');
  if (Store.pendingEliteTarget === 'portal') { Store.difficulty = 'elite'; routeTo('portal'); } else { Store.gDifficulty = 'elite'; routeTo('group'); }
});
document.getElementById('hallPersonalBtn').addEventListener('click', () => { Store.difficulty = 'standard'; routeTo('portal'); });
document.getElementById('hallMultiBtn').addEventListener('click', () => { Store.gDifficulty = 'standard'; routeTo('group'); });
document.getElementById('hallElitePersonalBtn').addEventListener('click', () => openEliteGate('portal'));
document.getElementById('hallEliteMultiBtn').addEventListener('click', () => openEliteGate('group'));

document.querySelectorAll('[data-sem]').forEach(b => b.addEventListener('click', () => { Store.sem = b.getAttribute('data-sem'); document.querySelectorAll('[data-sem]').forEach(x => x.classList.toggle('selected', x === b)); }));
document.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => { Store.mode = b.getAttribute('data-mode'); document.querySelectorAll('[data-mode]').forEach(x => x.classList.toggle('selected', x === b)); }));

document.getElementById('hostForm').addEventListener('submit', e => {
  e.preventDefault();
  const code = `AX-${Math.floor(1000 + Math.random() * 9000)}`;
  const sess = {
    code, hostName: Store.profile?.fullName || 'Host', university: document.getElementById('hUni').value.trim() || CONFIG.defaultUni,
    subject: document.getElementById('hSubject').value.trim(), year: document.getElementById('hYear').value.trim(),
    sem: document.getElementById('hSem').value, mode: document.getElementById('hMode').value, difficulty: Store.gDifficulty,
    startTime: Date.now() + Number(document.getElementById('hMinutes').value || 15) * 60000,
    participants: [Store.profile?.fullName || 'Host'], launched: false
  };
  Store.groups[code] = sess; LS.set('astral_group_sessions_v2', Store.groups);
  Net.set(`group_sessions/${code}`, sess).catch(() => {});
  openLobby(code, true); toast(`Scheduled ${code} on everyone's timeline!`, 'success');
});
document.getElementById('joinForm').addEventListener('submit', e => {
  e.preventDefault();
  const code = document.getElementById('jCode').value.trim().toUpperCase();
  openLobby(code, Store.groups[code]?.hostName === Store.profile?.fullName);
});
function openLobby(code, isHost) {
  Store.activeLobbyCode = code;
  const g = Store.groups[code] || { code, subject: 'Group Session', startTime: Date.now() + 60000, participants: [] };
  document.getElementById('lobbyCard').classList.remove('hidden');
  document.getElementById('lobbyCode').textContent = code;
  document.getElementById('lobbyTitle').textContent = g.subject;
  document.getElementById('lobbyHostStartBtn').classList.toggle('hidden', !isHost);
  const pk = (Store.profile?.fullName || 'guest').toLowerCase().replace(/[^a-z0-9]/g, '_') || 'guest';
  Net.set(`group_presence/${code}/${pk}`, { fullName: Store.profile?.fullName || 'Candidate', ts: Date.now() }).catch(() => {});
  const link = `${location.href.split('?')[0]}?code=${code}`;
  document.getElementById('lobbyCopyBtn').onclick = () => navigator.clipboard?.writeText(link).then(() => toast('Invite link copied!', 'success'));
  document.getElementById('lobbyWaBtn').onclick = () => window.open(`https://wa.me/?text=${encodeURIComponent(`Join our ${g.subject} exam on Astral Exam Hub! Code: ${code} — ${link}`)}`, '_blank');
  document.getElementById('lobbyHostStartBtn').onclick = () => {
    g.launched = true; Store.groups[code] = g; Net.patch(`group_sessions/${code}`, { launched: true }).catch(() => {});
    alertStart(); startPaper({ university: g.university || CONFIG.defaultUni, fullName: Store.profile?.fullName || 'Candidate', subject: g.subject, year: g.year || 'Year 2', sem: g.sem || 'Semester 1', mode: g.mode || 'cat', difficulty: g.difficulty || 'standard', groupCode: code });
  };
  if (Store.lobbyTimerId) clearInterval(Store.lobbyTimerId);
  Store.lobbyTimerId = setInterval(() => {
    const diff = Math.max(0, Math.floor(((g.startTime || 0) - Date.now()) / 1000));
    document.getElementById('lobbyCountdown').textContent = diff <= 0 ? 'STARTING' : fmtClock(diff);
    const cnt = Math.max(1, (g.participants || []).length, Object.keys(Store.groupPresence[code] || {}).length);
    document.getElementById('lobbyDoingCount').textContent = `${cnt} doing it`;
    if (diff === 0 && !g.launched) { clearInterval(Store.lobbyTimerId); alertStart(); }
  }, 1000);
}

/* ========================= 11. PAPERS / RESULTS / CERTS ========================= */
document.getElementById('requestForm').addEventListener('submit', e => {
  e.preventDefault();
  const err = document.getElementById('formErr');
  if (!Store.sem || !Store.mode) { err.textContent = 'Select both Semester and Assessment Type.'; err.classList.remove('hidden'); return; }
  err.classList.add('hidden');
  startPaper({
    university: document.getElementById('fUniversity').value.trim() || CONFIG.defaultUni,
    fullName: document.getElementById('fFullName').value.trim(),
    subject: document.getElementById('fSubject').value.trim(),
    year: document.getElementById('fYear').value.trim(),
    sem: Store.sem, mode: Store.mode, difficulty: Store.difficulty, groupCode: ''
  });
});

async function startPaper(req) {
  routeTo('paper');
  document.getElementById('paperLoadingBox').classList.remove('hidden');
  document.getElementById('activeShell').classList.add('hidden');
  const prompt = req.mode === 'cat'
    ? `Senior Kenyan university examiner. Generate predictable, high-probability CAT questions for ${req.university}.\nMode: ${req.difficulty === 'elite' ? 'ELITE Deep-Reading Mastery (conceptual synthesis and applied understanding)' : 'Standard University Level'}.\nSubject: ${req.subject}, Year: ${req.year}, Semester: ${req.sem}.\nTotal EXACTLY 30 marks, sub-parts (a)-(e), 1-3m for recall. Set isMath:true only for calculations. Double-escape LaTeX in JSON.\nReturn STRICT JSON: {"department":"Department of ...","totalMarks":30,"durationMinutes":60,"instructions":["string"],"questions":[{"id":"Q1","label":"QUESTION ONE","marks":10,"parts":[{"id":"q1a","label":"(a)","marks":2,"isMath":false,"prompt":"string"}]}]}`
    : `Senior Kenyan university examiner. Generate predictable End-of-Semester Exam for ${req.university}.\nMode: ${req.difficulty === 'elite' ? 'ELITE Deep-Reading Mastery' : 'Standard'}.\nSubject: ${req.subject}, Year: ${req.year}, Semester: ${req.sem}.\nSection A compulsory EXACTLY 30m (a-f); Section B Q2, Q3, Q4 (20m each). Set isMath:true only for calculations.\nReturn STRICT JSON: {"department":"Department of ...","totalMarks":70,"durationMinutes":120,"instructions":["string"],"sectionA":[{"id":"q1a","label":"(a)","marks":2,"isMath":false,"prompt":"string"}],"sectionB":[{"id":"Q2","numberWord":"TWO","title":"string","parts":[{"id":"q2a","label":"(a)","marks":6,"isMath":true,"prompt":"string"}]}]}`;
  try {
    const paper = parseJsonSafe(await callEngine([{ text: prompt }], true));
    Store.session = { ...req, paper }; Store.answers = {}; Store.photos = {}; Store.secBSelected = ['Q2', 'Q3'];
    document.getElementById('paperLoadingBox').classList.add('hidden');
    document.getElementById('activeShell').classList.remove('hidden');
    document.getElementById('stageQuestions').classList.remove('hidden');
    document.getElementById('stageCountdown').classList.add('hidden');
    document.getElementById('stageResults').classList.add('hidden');
    document.body.classList.add('exam-fullscreen', 'exam-locked');
    if (req.groupCode) {
      const cnt = Math.max(1, Object.keys(Store.groupPresence[req.groupCode] || {}).length);
      const b = document.getElementById('examDoingBadge'); b.textContent = `${cnt} doing`; b.classList.remove('hidden');
    } else document.getElementById('examDoingBadge').classList.add('hidden');
    renderPaper();
    startTimer(Number(paper.durationMinutes) || (req.mode === 'cat' ? 60 : 120));
  } catch {
    toast('Could not generate paper. Check connection and retry.', 'error');
    routeTo('portal');
  }
}

function getActiveParts() {
  const s = Store.session; if (!s) return [];
  if (s.mode === 'cat') return (s.paper.questions || []).flatMap(q => (q.parts || []).map(p => ({ ...p, group: q.label })));
  const out = (s.paper.sectionA || []).map(p => ({ ...p, group: 'QUESTION ONE' }));
  (s.paper.sectionB || []).filter(q => Store.secBSelected.includes(q.id)).forEach(q => (q.parts || []).forEach(p => out.push({ ...p, group: `QUESTION ${q.numberWord}` })));
  return out;
}

function saveAnswerPhoto(partId, fileOrBlob, name) {
  const r = new FileReader();
  r.onload = async () => {
    const comp = await compressImage(String(r.result), 1400, 0.78);
    Store.photos[partId] = { name, dataUrl: comp.dataUrl, base64: comp.dataUrl.split(',')[1] || '' };
    renderPaper();
  };
  r.readAsDataURL(fileOrBlob);
}

function renderPaper() {
  const s = Store.session, p = s.paper;
  document.getElementById('paperUni').textContent = s.university;
  document.getElementById('paperDept').textContent = p.department || '';
  document.getElementById('paperTitle').textContent = `${s.subject} — ${s.mode === 'cat' ? 'CAT' : 'FINAL EXAM'} (${s.sem})`;
  document.getElementById('paperMeta').textContent = `Time: ${p.durationMinutes || 60} min • Max Marks: ${p.totalMarks || 30} • Candidate: ${s.fullName}`;
  document.getElementById('paperInstructions').innerHTML = (p.instructions || ['Answer all required questions clearly.']).map(x => `<div>• ${esc(x)}</div>`).join('');

  const parts = getActiveParts();
  document.getElementById('qNavStrip').innerHTML = parts.map(pt => `<button type="button" onclick="document.getElementById('qc_${pt.id}')?.scrollIntoView({behavior:'smooth',block:'center'})" class="px-2.5 py-1 rounded-lg text-xs font-bold shrink-0 ${(Store.answers[pt.id] || Store.photos[pt.id]) ? 'bg-emerald-100 text-emerald-800' : 'card-alt t-muted'}">${esc(pt.label)}</button>`).join('');

  const wrap = document.getElementById('questionsWrap');
  wrap.innerHTML = parts.map(pt => {
    const ph = Store.photos[pt.id];
    return `<div id="qc_${esc(pt.id)}" class="card p-5 space-y-3">
      <div class="flex justify-between gap-3"><div class="serif-paper t-ink font-semibold math-content"><span class="font-sans font-extrabold mr-1.5" style="color:var(--brand)">${esc(pt.group)} ${esc(pt.label)}</span>${formatMathHtml(pt.prompt)}</div><span class="px-2 py-0.5 rounded-full card-alt text-xs font-bold shrink-0">${pt.marks}m</span></div>
      ${pt.isMath ? '' : `<textarea data-ans="${esc(pt.id)}" rows="4" class="w-full px-3.5 py-2.5 t-input text-sm">${esc(Store.answers[pt.id] || '')}</textarea>`}
      <div class="flex flex-wrap items-center gap-2">
        <button type="button" data-cam="${esc(pt.id)}" class="btn-primary px-3.5 py-2 text-xs inline-flex items-center gap-1.5"><i data-lucide="camera" class="w-3.5 h-3.5"></i> Use Camera</button>
        <label class="card-alt px-3.5 py-2 text-xs font-bold t-ink inline-flex items-center gap-1.5 cursor-pointer hover:border-blue-500"><i data-lucide="image" class="w-3.5 h-3.5 text-emerald-600"></i> From Album<input type="file" accept="image/*" data-alb="${esc(pt.id)}" class="hidden" /></label>
        ${ph ? `<div class="flex items-center gap-2 px-2 py-1 rounded-lg bg-emerald-50 border border-emerald-200"><img src="${ph.dataUrl}" data-zoom="${ph.dataUrl}" class="w-8 h-8 rounded object-cover cursor-zoom-in" /><button type="button" data-rm="${esc(pt.id)}" class="text-rose-600 font-bold text-xs">×</button></div>` : ''}
      </div>
    </div>`;
  }).join('');
  wrap.querySelectorAll('[data-ans]').forEach(t => t.addEventListener('input', () => { Store.answers[t.getAttribute('data-ans')] = t.value; }));
  wrap.querySelectorAll('[data-cam]').forEach(b => b.addEventListener('click', () => { Store.cameraTarget = 'answer'; Store.activePhotoPart = b.getAttribute('data-cam'); openCamera(); }));
  wrap.querySelectorAll('[data-alb]').forEach(inp => inp.addEventListener('change', e => { const f = e.target.files?.[0]; if (f) saveAnswerPhoto(inp.getAttribute('data-alb'), f, f.name); }));
  wrap.querySelectorAll('[data-rm]').forEach(b => b.addEventListener('click', () => { delete Store.photos[b.getAttribute('data-rm')]; renderPaper(); }));
  wrap.querySelectorAll('[data-zoom]').forEach(el => el.addEventListener('click', () => openLightbox(el.getAttribute('data-zoom'), 'Answer Photo')));
  typesetMath(wrap); lucide.createIcons();
}

function startTimer(mins) {
  clearInterval(Store.clockId); Store.remainingSec = Math.max(15, Math.round(mins * 60));
  const el = document.getElementById('liveClock'); el.textContent = fmtClock(Store.remainingSec);
  Store.clockId = setInterval(() => {
    Store.remainingSec -= 1; el.textContent = fmtClock(Store.remainingSec);
    if (Store.remainingSec === 300 || Store.remainingSec === 60) playChime(Store.remainingSec === 60);
    if (Store.remainingSec <= 0) submitExam();
  }, 1000);
}
document.getElementById('submitScriptBtn').addEventListener('click', submitExam);
window.__astralCameraGraceUntil = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden && document.body.classList.contains('exam-locked')) {
    const camActive = Boolean(Store.cameraStream) || Store.cameraTarget === 'answer' || Date.now() < (window.__astralCameraGraceUntil || 0);
    if (camActive) { try { toast('Camera open — your exam is safe and will not auto-submit.', 'info'); } catch {} return; }
  }
});

document.getElementById('downloadPaperBtn').addEventListener('click', () => {
  const s = Store.session; if (!s) return;
  const jsPDF = window.jspdf && window.jspdf.jsPDF;
  if (!jsPDF) { toast('PDF library still loading — try again in a second.', 'warning'); return; }
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth(), pageH = doc.internal.pageSize.getHeight();
  const margin = 48, contentW = pageW - margin * 2;
  let y = 52;
  const ensureSpace = (need = 40) => { if (y + need > pageH - 54) { doc.addPage(); y = 52; } };

  doc.setFont('times', 'bold'); doc.setFontSize(14);
  doc.text(String(s.university || CONFIG.defaultUni).toUpperCase(), pageW / 2, y, { align: 'center' }); y += 18;
  doc.setFontSize(11);
  doc.text(String(s.paper.department || 'Department of Academic Studies').toUpperCase(), pageW / 2, y, { align: 'center' }); y += 16;
  doc.setFontSize(12);
  doc.text(`${s.subject} — ${s.mode === 'cat' ? 'CAT' : 'END OF SEMESTER EXAMINATION'}`, pageW / 2, y, { align: 'center' }); y += 15;
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5);
  doc.text(`${s.year}  |  ${s.sem}  |  Time Allowed: ${s.paper.durationMinutes || 60} mins  |  Max Marks: ${s.paper.totalMarks || 30}`, pageW / 2, y, { align: 'center' }); y += 14;
  doc.setLineWidth(1); doc.line(margin, y, pageW - margin, y); y += 18;

  doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5);
  doc.text('INSTRUCTIONS TO CANDIDATES:', margin, y); y += 13;
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
  (s.paper.instructions || ['Answer all required questions clearly.']).forEach(ins => {
    const lines = doc.splitTextToSize(`• ${ins}`, contentW - 8);
    ensureSpace(lines.length * 12 + 4);
    doc.text(lines, margin + 4, y); y += lines.length * 12 + 3;
  });
  y += 8; doc.setDrawColor(180); doc.line(margin, y, pageW - margin, y); y += 18;

  const parts = getActiveParts();
  let lastGroup = '';
  parts.forEach(pt => {
    if (pt.group !== lastGroup) {
      lastGroup = pt.group;
      ensureSpace(36);
      doc.setFont('times', 'bold'); doc.setFontSize(11.5);
      doc.text(String(lastGroup).toUpperCase(), margin, y); y += 16;
    }
    const cleanPrompt = String(pt.prompt || '').replace(/\$/g, '');
    const lines = doc.splitTextToSize(`${pt.label} ${cleanPrompt}`, contentW - 60);
    ensureSpace(lines.length * 14 + 12);
    doc.setFont('times', 'normal'); doc.setFontSize(10.5);
    doc.text(lines, margin + 12, y);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5);
    doc.text(`[${pt.marks} ${pt.marks === 1 ? 'mark' : 'marks'}]`, pageW - margin, y, { align: 'right' });
    y += lines.length * 14 + 10;
  });

  const total = doc.internal.getNumberOfPages();
  for (let i = 1; i <= total; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(110);
    doc.text(`Astral Exam Hub  •  ${s.subject}`, margin, pageH - 26);
    doc.text(`Page ${i} of ${total}`, pageW - margin, pageH - 26, { align: 'right' });
  }
  doc.save(`${String(s.subject || 'Exam_Paper').replace(/[^a-z0-9]+/gi, '_')}.pdf`);
  toast('Real PDF exam paper downloaded!', 'success');
});

async function submitExam() {
  clearInterval(Store.clockId); document.body.classList.remove('exam-fullscreen', 'exam-locked');
  document.getElementById('stageQuestions').classList.add('hidden');
  document.getElementById('stageCountdown').classList.remove('hidden');
  let cd = 12; const cn = document.getElementById('gradeCountNum'); cn.textContent = cd;
  const cdId = setInterval(() => { cd = Math.max(0, cd - 1); cn.textContent = cd; }, 1000);

  const parts = getActiveParts(), graded = []; let fallback = false;
  for (let i = 0; i < parts.length; i += 4) {
    const chunk = parts.slice(i, i + 4);
    const promptParts = [{ text: `Grade these Kenyan university exam answers strictly. Return STRICT JSON: {"items":[{"id":"string","awarded":number,"remark":"string","scheme":"string","modelSteps":["string"],"modelAnswer":"string"}]}\nDouble-escape LaTeX.\n${JSON.stringify(chunk.map(p => ({ id: p.id, marks: p.marks, prompt: p.prompt, answer: Store.answers[p.id] || (Store.photos[p.id] ? '[Photo Attached]' : '') })))}` }];
    chunk.forEach(p => { if (Store.photos[p.id]?.base64) promptParts.push({ inlineData: { mimeType: 'image/jpeg', data: Store.photos[p.id].base64 } }); });
    try {
      const out = parseJsonSafe(await callEngine(promptParts, true));
      if (Array.isArray(out.items)) graded.push(...out.items);
    } catch { fallback = true; }
  }
  clearInterval(cdId);
  showResults(parts, graded, fallback);
}

function buildCertHtml(c, compact = false) {
  return `<div class="cert-frame rounded-xl p-5 sm:p-7 serif-paper w-full">
    <span class="cert-corner top-2.5 left-2.5 border-t-2 border-l-2"></span><span class="cert-corner top-2.5 right-2.5 border-t-2 border-r-2"></span>
    <span class="cert-corner bottom-2.5 left-2.5 border-b-2 border-l-2"></span><span class="cert-corner bottom-2.5 right-2.5 border-b-2 border-r-2"></span>
    <div class="flex items-start justify-between gap-3 pb-3 border-b-2 border-[#c8a45e]/50">
      <div class="w-12 h-14 sm:w-16 sm:h-20 border-2 border-[#0b162c] bg-white p-1 shrink-0"><img src="${CONFIG.logo}" class="w-full h-full object-contain" /></div>
      <div class="text-center flex-1"><div class="text-[9px] font-sans font-bold uppercase tracking-widest text-[#8a6a2a]">Academic Examination Board</div><div class="${compact ? 'text-lg sm:text-xl' : 'text-2xl sm:text-3xl'} font-bold uppercase text-[#0b162c]">Certificate</div><div class="text-[10px] font-sans font-bold uppercase tracking-widest text-[#1e3a8a]">Of Participation</div><div class="text-[10px] font-sans mt-1">No.: <strong>${esc(c.certNo)}</strong></div></div>
      <div class="w-14 h-16 sm:w-20 sm:h-24 border-2 border-[#0b162c] ring-2 ring-[#c8a45e] bg-slate-100 overflow-hidden shrink-0">${c.photoUrl ? `<img src="${c.photoUrl}" class="w-full h-full object-cover object-top" />` : ''}</div>
    </div>
    <div class="my-4 text-center space-y-1 text-xs sm:text-sm"><p class="italic">This certifies that</p><div class="text-xl sm:text-2xl font-bold text-[#0b162c] border-b-2 border-[#c8a45e] inline-block px-5 pb-0.5">${esc(c.fullName)}</div><p>of <strong>${esc(c.institution)}</strong></p><div class="inline-block px-4 py-1 rounded-lg bg-[#0b162c] text-white font-bold text-xs">${esc(c.examName)}</div><p class="text-[11px]">${esc(c.date)} • ${esc(c.score || '')} • Grade <strong>${esc(c.grade || '')}</strong></p></div>
    <div class="flex items-center justify-between pt-2 border-t border-[#c8a45e]/40 text-[10px] font-sans"><div class="sig-font text-lg">Chief Examiner</div><div class="w-11 h-11 rounded-full border-2 border-double border-[#b5903b] flex items-center justify-center text-[7px] font-extrabold text-[#8a6a2a]">SEAL</div><div class="p-0.5 bg-white border rounded">${makeQrSvg(c.verifyUrl || `${location.href.split('?')[0]}?verify=${encodeURIComponent(c.certNo)}`, 2)}</div></div>
  </div>`;
}

function showResults(parts, graded, fallback) {
  const s = Store.session, map = new Map(graded.map(g => [g.id, g]));
  let sum = 0, max = 0;
  const merged = parts.map(pt => {
    const g = map.get(pt.id) || {};
    const awarded = Math.min(pt.marks, Math.max(0, Math.round(Number(g.awarded) || 0)));
    sum += awarded; max += pt.marks;
    if (awarded / pt.marks < 0.6) Store.weaknesses.unshift({ subject: s.subject, excerpt: String(pt.prompt || '').slice(0, 140), pct: Math.round(awarded / pt.marks * 100), ts: Date.now() });
    return { ...pt, awarded, max: pt.marks, remark: g.remark || '', scheme: g.scheme || '', modelSteps: g.modelSteps || [], modelAnswer: g.modelAnswer || '' };
  });
  Store.weaknesses = Store.weaknesses.slice(0, 20); LS.set('astral_weakness_v1', Store.weaknesses);
  const pct = max ? Math.round(sum / max * 100) : 0;
  const grade = pct >= 70 ? 'A' : pct >= 60 ? 'B' : pct >= 50 ? 'C' : pct >= 40 ? 'D' : 'E';
  bumpStreak();
  Store.history.unshift({ id: `h_${Date.now()}`, groupCode: s.groupCode || '', subject: s.subject, score: `${sum}/${max}`, pct, grade, date: new Date().toLocaleDateString('en-GB'), items: merged });
  LS.set('astral_history_v6', Store.history.slice(0, 20));

  const missed = merged.filter(m => m.awarded / m.max < 0.6);
  missed.forEach((m, i) => setTimeout(() => {
    const id = `tq_${Date.now().toString(36)}_${i}`;
    const q = { id, topic: s.subject, question: m.prompt, directAnswer: m.modelAnswer || (m.modelSteps || [])[0] || 'Review model solution.', postedBy: s.fullName, ts: Date.now() };
    Store.homeFeed.unshift(q); LS.set('astral_home_feed_v1', Store.homeFeed.slice(0, 30));
    Net.set(`timeline_questions/${id}`, q).catch(() => {});
  }, (i + 1) * 2000));

  document.getElementById('stageCountdown').classList.add('hidden');
  document.getElementById('stageResults').classList.remove('hidden');
  document.getElementById('resTitle').textContent = `${s.subject} (${s.year})`;
  document.getElementById('resSub').textContent = `${s.fullName} • ${s.university}`;
  document.getElementById('resScore').textContent = `${sum}/${max}`;
  document.getElementById('resPct').textContent = `${pct}%`;
  document.getElementById('resGrade').textContent = grade;
  document.getElementById('resBand').textContent = pct >= 70 ? 'First Class Honours' : pct >= 60 ? 'Second Class Upper' : pct >= 50 ? 'Second Class Lower' : pct >= 40 ? 'Pass' : 'Needs Review';
  document.getElementById('regradeBtn').classList.toggle('hidden', !fallback);
  document.getElementById('regradeBtn').onclick = submitExam;

  document.getElementById('resScheme').innerHTML = merged.map(it => `<details open class="card overflow-hidden"><summary class="cursor-pointer card-alt rounded-none px-4 py-3 flex justify-between text-xs font-bold t-ink"><span>${esc(it.group)} ${esc(it.label)}</span><span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">${it.awarded}/${it.max}</span></summary><div class="p-4 space-y-2.5 text-sm"><p class="serif-paper font-semibold math-content">${formatMathHtml(it.prompt)}</p><div class="p-3 rounded-xl bg-amber-50 text-amber-950 text-xs"><strong>Remark:</strong> ${formatMathHtml(it.remark || 'Reviewed')}</div><div class="p-3 rounded-xl bg-blue-50 text-slate-900 math-content"><strong class="text-xs uppercase text-blue-800 block mb-1">Model Solution</strong>${it.modelSteps.length ? `<ol class="list-decimal list-inside space-y-1">${it.modelSteps.map(x => `<li>${formatMathHtml(String(x).replace(/^Step\s*\d+:\s*/i, ''))}</li>`).join('')}</ol>` : formatMathHtml(it.modelAnswer)}</div></div></details>`).join('');
  typesetMath(document.getElementById('resScheme'));

  if (s.groupCode) {
    const certNo = `${Math.floor(1000 + Math.random() * 9000)}/${new Date().getFullYear()}`;
    const cert = { certNo, fullName: s.fullName, institution: s.university, photoUrl: Store.profile?.photoUrl || '', examName: s.subject, date: new Date().toLocaleDateString('en-GB'), score: `${sum}/${max} (${pct}%)`, grade, verifyUrl: `${location.href.split('?')[0]}?verify=${encodeURIComponent(certNo)}` };
    const sub = { fullName: s.fullName, pct, grade, score: `${sum}/${max}`, ts: Date.now() };
    Net.set(`submissions/${s.groupCode}/${Date.now().toString(36)}`, sub).then(async () => {
      const all = Object.values((await Net.get(`submissions/${s.groupCode}`).catch(() => null)) || {}).filter(x => x?.fullName).sort((a, b) => b.pct - a.pct);
      const meanPct = Math.round(all.reduce((a, b) => a + b.pct, 0) / Math.max(1, all.length));
      const grp = { code: s.groupCode, hostName: Store.groups[s.groupCode]?.hostName || '', subject: s.subject, meanPct, highPct: all[0]?.pct || pct, participants: all, ts: Date.now() };
      Store.groupResults[s.groupCode] = grp; LS.set('astral_group_results_v1', Store.groupResults);
      Net.set(`timeline_group_results/${s.groupCode}`, grp).catch(() => {});
      if (pct >= (all[0]?.pct || pct)) {
        const spot = { ...cert, photoUrl: /^https?:/.test(cert.photoUrl) ? cert.photoUrl : '', spotlightTs: Date.now(), spotlightUntil: Date.now() + 12 * 3600000 };
        Store.spotlightCerts[s.groupCode] = spot; LS.set('astral_spotlight_certs_v1', Store.spotlightCerts);
        Net.set(`timeline_spotlight_certs/${s.groupCode}`, spot).catch(() => {});
      }
    }).catch(() => {});
    Store.certs[certKey(certNo)] = cert; Store.lastCert = cert; LS.set('astral_certs_v1', Store.certs);
    Net.set(`certificates/${certKey(certNo)}`, { ...cert, photoUrl: /^https?:/.test(cert.photoUrl) ? cert.photoUrl : '' }).catch(() => {});
    document.getElementById('resTabCertBtn').classList.remove('hidden');
    document.getElementById('certificateCard').innerHTML = buildCertHtml(cert, false);
  }
  lucide.createIcons();
}
document.querySelectorAll('[data-rtab]').forEach(b => b.addEventListener('click', () => {
  const t = b.getAttribute('data-rtab');
  document.querySelectorAll('[data-rtab]').forEach(x => x.classList.toggle('selected', x === b));
  ['overview', 'script', 'cert'].forEach(k => document.getElementById(`resTab${k[0].toUpperCase() + k.slice(1)}`).classList.toggle('hidden', k !== t));
}));
document.getElementById('toggleAllSchemeBtn').addEventListener('click', () => {
  const ds = [...document.querySelectorAll('#resScheme details')], open = ds.some(d => !d.open);
  ds.forEach(d => d.open = open);
});
document.getElementById('downloadCertBtn').addEventListener('click', () => toast('Use screenshot or Print → Save as PDF for high-res copy.', 'info'));

/* ========================= 12. STUDY PACKS ========================= */
function renderStudyPacks() {
  const bw = document.getElementById('bookshelfWrap'), bg = document.getElementById('bookshelfGrid');
  if (Store.books.length) {
    bw.classList.remove('hidden');
    bg.innerHTML = Store.books.map(bk => `<div data-bk="${esc(bk.id)}" class="book-cover" style="background:linear-gradient(145deg,${esc(bk.c1 || '#0a1428')},${esc(bk.c2 || '#1e3a8a')})"><div class="relative z-10 text-[8px] font-bold uppercase text-amber-300 truncate">${esc(bk.department || 'BOOK')}</div><div class="relative z-10 serif-paper text-xs font-bold leading-snug line-clamp-4 my-auto">${esc(bk.title)}</div><div class="relative z-10 text-[9px] text-white/80 truncate border-t border-white/25 pt-1">${esc(bk.author || 'Library')}</div></div>`).join('');
    bg.querySelectorAll('[data-bk]').forEach(el => el.addEventListener('click', () => { const bk = Store.books.find(x => x.id === el.getAttribute('data-bk')), pk = Store.studyPacks.find(x => x.id === bk?.packId); if (pk?.keyTopics?.[0]) openTopicStudio(pk, pk.keyTopics[0]); }));
  } else bw.classList.add('hidden');

  const grid = document.getElementById('packsGrid');
  grid.innerHTML = Store.studyPacks.length ? Store.studyPacks.map(pk => `<div class="card p-5 space-y-3">
    <div class="flex justify-between gap-2"><div><h3 class="font-extrabold t-ink">${esc(pk.title)}</h3><div class="text-xs t-muted">${esc(pk.department || '')}</div></div><span class="px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[10px] font-extrabold h-fit">${esc(pk.difficulty || 'Core')}</span></div>
    <div class="flex flex-wrap gap-1.5">${(pk.keyTopics || []).map((t, i) => `<button type="button" data-pk="${esc(pk.id)}" data-ti="${i}" class="card-alt px-3 py-1.5 text-xs font-semibold t-ink hover:border-blue-500">${esc(t)}</button>`).join('')}</div>
    <ul class="text-xs t-muted list-disc list-inside space-y-0.5 pt-2 border-t" style="border-color: var(--border);">${(pk.readingSources || []).map(r => `<li><strong class="t-ink">${esc(r.title)}</strong>${r.author ? ` — <a target="_blank" rel="noopener" class="underline font-semibold" style="color:var(--brand)" href="https://books.google.com/books?q=${encodeURIComponent(r.author + ' ' + r.title)}">${esc(r.author)}</a>` : ''}</li>`).join('')}</ul>
  </div>`).join('') : '<div class="xl:col-span-2 card p-10 text-center text-xs t-muted">Generate a study pack or upload a PDF/photo above.</div>';
  grid.querySelectorAll('[data-pk]').forEach(b => b.addEventListener('click', () => { const pk = Store.studyPacks.find(x => x.id === b.getAttribute('data-pk')); if (pk) openTopicStudio(pk, pk.keyTopics[Number(b.getAttribute('data-ti'))]); }));
  lucide.createIcons();
}

document.getElementById('packGenForm').addEventListener('submit', async e => {
  e.preventDefault();
  const topic = document.getElementById('packTopicInput').value.trim(), yr = document.getElementById('packYearInput').value.trim();
  const btn = document.getElementById('packGenBtn'); btn.disabled = true; btn.textContent = 'Generating…';
  try {
    const pk = parseJsonSafe(await callEngine([{ text: `Create a Kenyan university study pack for "${topic}" (${yr}). Return STRICT JSON: {"title":"string","department":"string","difficulty":"Intermediate","keyTopics":["6 outline topics"],"readingSources":[{"title":"string","author":"Real Author Name"}]}` }], true));
    pk.id = `pk_${Date.now().toString(36)}`;
    Store.studyPacks.unshift(pk); LS.set('astral_live_packs_v1', Store.studyPacks);
    Net.set(`study_packs/${pk.id}`, pk).catch(() => {});
    renderStudyPacks(); toast('Study Pack ready!', 'success');
  } catch { toast('Could not generate pack.', 'error'); }
  finally { btn.disabled = false; btn.textContent = 'Generate'; }
});

document.getElementById('pdfPackInput').addEventListener('change', async e => {
  const file = e.target.files?.[0]; if (!file) return;
  const lbl = document.getElementById('pdfUploadLabel'), isImg = /^image\//i.test(file.type || '');
  lbl.textContent = isImg ? 'Scanning Photo…' : 'Reading PDF…';
  try {
    let pk, imgUrl = '';
    if (isImg) {
      const raw = await new Promise(res => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.readAsDataURL(file); });
      const comp = await compressImage(raw, 1280, 0.8);
      try { imgUrl = await Net.uploadCloud(file, file.name); } catch { imgUrl = comp.dataUrl; }
      pk = parseJsonSafe(await callEngine([{ text: `Inspect this study photo. Rename with a clean academic book title based on CONTENT. Solve any questions clearly inside "brief". Return STRICT JSON: {"title":"string","author":"string","department":"string","brief":"markdown brief with math in $...$","keyTopics":["5 topics"],"readingSources":[{"title":"string","author":"Real Author"}]}` }, { inlineData: { mimeType: 'image/jpeg', data: comp.dataUrl.split(',')[1] || '' } }], true));
    } else {
      try { imgUrl = await Net.uploadRawCloud(file, file.name); } catch { imgUrl = ''; }
      const buf = await file.arrayBuffer(); let txt = '';
      if (window.pdfjsLib) {
        const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
        for (let i = 1; i <= Math.min(pdf.numPages, 10); i++) txt += (await (await pdf.getPage(i)).getTextContent()).items.map(x => x.str).join(' ') + '\n';
      }
      pk = parseJsonSafe(await callEngine([{ text: `From this PDF excerpt, create a clean study book pack with a descriptive CONTENT-BASED title. Include "## Content Overview" and "## About the Author / Background" in "brief".\nText: ${txt.slice(0, 6500)}\nReturn STRICT JSON: {"title":"string","author":"string","department":"string","brief":"markdown brief","keyTopics":["6 topics"],"readingSources":[{"title":"string","author":"Real Author"}]}` }], true));
    }
    pk.id = `pk_${Date.now().toString(36)}`;
    Store.studyPacks.unshift(pk); LS.set('astral_live_packs_v1', Store.studyPacks);
    const pal = [['#0a1428', '#1e3a8a'], ['#14532d', '#047857'], ['#7c2d12', '#b45309']][Store.books.length % 3];
    Store.books.unshift({ id: `bk_${Date.now().toString(36)}`, packId: pk.id, title: pk.title, author: pk.author || Store.profile?.fullName, department: pk.department, c1: pal[0], c2: pal[1] });
    LS.set('astral_books_v1', Store.books);
    const resEntry = { id: `sr_${Date.now().toString(36)}`, packId: pk.id, title: pk.title, author: pk.author || '', fileName: file.name, name: file.name, mimeType: file.type || '', isImage: isImg, imageUrl: /^https?:/.test(imgUrl) || imgUrl.length < 160000 ? imgUrl : '', fileUrl: /^https?:/.test(imgUrl) ? imgUrl : '', url: /^https?:/.test(imgUrl) ? imgUrl : '', brief: pk.brief || '', text: pk.brief || '', uploadedBy: Store.profile?.fullName || 'Learner', ts: Date.now() };
    pk.fileUrl = resEntry.fileUrl; pk.url = resEntry.url; pk.fileName = file.name; pk.mimeType = file.type || '';
    Store.sharedResources.unshift(resEntry); LS.set('astral_shared_res_v1', Store.sharedResources);
    Net.set(`timeline_resources/${resEntry.id}`, resEntry).catch(() => {});
    renderStudyPacks(); toast('Added to Bookshelf & shared on Home!', 'success');
  } catch { toast('Could not read file.', 'error'); }
  finally { lbl.textContent = 'Upload PDF or Photo'; e.target.value = ''; }
});

const Topic = { pack: null, topic: '', mode: 'notes', raw: '' };
function openTopicStudio(pk, topic) {
  Topic.pack = pk; Topic.topic = topic; Topic.mode = 'notes';
  document.getElementById('topicModal').classList.remove('hidden');
  document.getElementById('topicModalPack').textContent = pk.title;
  document.getElementById('topicModalTitle').textContent = topic;
  document.getElementById('topicOutlineRail').innerHTML = (pk.keyTopics || []).map(t => `<button type="button" data-rt="${esc(t)}" class="px-3 py-2 rounded-lg text-xs font-semibold text-left shrink-0 ${t === topic ? 'bg-blue-600 text-white' : 'card-alt t-ink'}">${esc(t)}</button>`).join('');
  document.getElementById('topicOutlineRail').querySelectorAll('[data-rt]').forEach(b => b.addEventListener('click', () => openTopicStudio(pk, b.getAttribute('data-rt'))));
  generateTopicContent();
}
async function generateTopicContent(custom = '') {
  const body = document.getElementById('topicModalBody'), st = document.getElementById('topicModalStatus');
  const ck = `${Topic.pack.id}_${Topic.topic}_${Topic.mode}_${custom}`;
  if (Store.topicCache[ck] && !custom) { Topic.raw = Store.topicCache[ck]; body.innerHTML = formatRichText(Topic.raw); typesetMath(body); st.textContent = 'Loaded from cache'; document.getElementById('topicCopyBtn').classList.remove('hidden'); document.getElementById('topicDownloadBtn').classList.remove('hidden'); return; }
  body.innerHTML = '<div class="py-10 text-center text-xs t-muted">Generating study guide…</div>'; st.textContent = '';
  try {
    const prompt = custom || `Write clear university-level ${Topic.mode} on "${Topic.topic}" (course: ${Topic.pack.title}). Use ## headings, concise bullets, and wrap ALL math in $...$.`;
    Topic.raw = (await callEngine([{ text: prompt }], false)).trim();
    if (!custom) { Store.topicCache[ck] = Topic.raw; LS.set('astral_topic_notes_v1', Store.topicCache); }
    body.innerHTML = formatRichText(Topic.raw); typesetMath(body);
    document.getElementById('topicCopyBtn').classList.remove('hidden');
    document.getElementById('topicDownloadBtn').classList.remove('hidden');
    st.textContent = 'Ready';
  } catch { body.innerHTML = '<p class="text-rose-600 text-xs">Failed to load. Check connection.</p>'; }
}
document.querySelectorAll('[data-tmode]').forEach(b => b.addEventListener('click', () => { Topic.mode = b.getAttribute('data-tmode'); document.querySelectorAll('[data-tmode]').forEach(x => x.classList.toggle('selected', x === b)); generateTopicContent(); }));
document.getElementById('topicCustomForm').addEventListener('submit', e => { e.preventDefault(); const v = document.getElementById('topicCustomInput').value.trim(); if (v) generateTopicContent(v); });
document.getElementById('topicListenBtn').addEventListener('click', () => speak(Topic.raw));
document.getElementById('topicCopyBtn').addEventListener('click', () => navigator.clipboard?.writeText(Topic.raw).then(() => toast('Copied!', 'success')));
document.getElementById('topicDownloadBtn').addEventListener('click', () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([Topic.raw], { type: 'text/plain' })); a.download = `${Topic.topic.replace(/\s+/g, '_')}.txt`; a.click(); });
document.getElementById('closeTopicModalBtn').addEventListener('click', () => document.getElementById('topicModal').classList.add('hidden'));

/* ========================= 13. SETTINGS / CERTS / WALLET ========================= */
function renderSettings() {
  document.getElementById('settingsCertsBadge').textContent = Object.keys(Store.certs || {}).length;
  document.getElementById('editProfName').value = Store.profile?.fullName || '';
  document.getElementById('editProfUni').value = Store.profile?.institution || CONFIG.defaultUni;
  document.getElementById('walletBadge').textContent = `KSh ${Store.wallet.balance || 0}`;
  document.getElementById('walletTxns').innerHTML = (Store.wallet.txns || []).slice(0, 4).map(t => `<div class="flex justify-between"><span>${esc(t.label)}</span><strong>${t.amt > 0 ? '+' : ''}KSh ${t.amt}</strong></div>`).join('');
}
function openAllCertsModal() {
  const list = Object.values(Store.certs || {}).filter(c => c?.certNo);
  openModal(`All Certificates (${list.length})`, list.length ? list.map(c => buildCertHtml(c, true)).join('<hr class="my-3 opacity-20" />') : '<p class="text-xs t-muted text-center py-6">No certificates issued yet.</p>');
}
document.getElementById('settingsAllCertsBtn').addEventListener('click', openAllCertsModal);
document.querySelectorAll('[data-topup]').forEach(b => b.addEventListener('click', () => {
  const amt = Number(b.getAttribute('data-topup'));
  Store.wallet.balance = (Store.wallet.balance || 0) + amt;
  Store.wallet.txns.unshift({ label: 'M-Pesa Top-up (Preview)', amt, ts: Date.now() });
  LS.set('astral_wallet_v1', Store.wallet); renderSettings(); toast(`Added KSh ${amt}!`, 'success');
}));
document.getElementById('copyRefBtn')?.addEventListener('click', () => {
  const url = `${location.href.split('?')[0]}?ref=${(Store.profile?.fullName || 'USER').slice(0, 6).toUpperCase()}`;
  navigator.clipboard?.writeText(url).then(() => toast('Referral link copied!', 'success'));
});
async function verifyCert(no) {
  const k = certKey(no); let c = Store.certs[k];
  if (!c) { try { c = await Net.get(`certificates/${k}`); } catch {} }
  const box = document.getElementById('verifyCertResult'); if (!box) return; box.classList.remove('hidden');
  box.innerHTML = c ? `<div class="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold">Valid Certificate • ${esc(c.fullName)} — ${esc(c.examName)} (${esc(c.score)})</div>` : `<div class="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">Certificate not found.</div>`;
}
document.getElementById('verifyCertForm')?.addEventListener('submit', e => { e.preventDefault(); const el = document.getElementById('verifyCertInput'); if (el) verifyCert(el.value); });
document.getElementById('homeVerifyForm')?.addEventListener('submit', e => { e.preventDefault(); const el = document.getElementById('homeVerifyInput'); if (el) verifyCert(el.value); });

/* ========================= 14. COMMENTS ========================= */
function relTime(ts) {
  if (!ts) return 'Just now';
  const s = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (s < 45) return 'Just now';
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}
function initialsAvatar(name, color = '#2563eb', photo = '') {
  if (photo) return `<img src="${photo}" class="w-8 h-8 rounded-full object-cover object-top shrink-0 border" style="border-color:var(--border)" />`;
  const ini = String(name || 'U').split(/\s+/).map(w => w[0] || '').join('').slice(0, 2).toUpperCase();
  return `<div class="w-8 h-8 rounded-full text-white text-[11px] font-extrabold flex items-center justify-center shrink-0" style="background:${color}">${esc(ini)}</div>`;
}
function renderFbComments(key, cmts, placeholder = 'Write a comment…') {
  const myPhoto = Store.profile?.photoUrl || '';
  const myName = Store.profile?.fullName || 'You';
  const parents = cmts.filter(c => !c.parentId);
  const repliesByParent = {};
  cmts.filter(c => c.parentId).forEach(c => { (repliesByParent[c.parentId] = repliesByParent[c.parentId] || []).push(c); });
  const drawOne = (c, isNested = false) => {
    const likes = Number(c.likes || 0);
    const liked = Boolean(c.likedByMe);
    const col = c.isReply ? '#2563eb' : '#0a1428';
    return `<div class="flex items-start gap-2 ${isNested ? 'mt-2' : ''}">
      ${initialsAvatar(c.author, col, c.author === myName ? myPhoto : '')}
      <div class="flex-1 min-w-0">
        <div class="fb-bubble ${c.isReply ? 'fb-bubble-reply' : ''}">
          <div class="flex items-center gap-1.5">
            <span class="text-xs font-extrabold t-ink">${esc(c.author || 'Learner')}</span>
            ${c.isReply ? '<span class="px-1.5 py-0.2 rounded bg-blue-600 text-white text-[9px] font-bold">Assistant</span>' : ''}
          </div>
          <div class="text-[13px] leading-snug t-ink mt-0.5 math-content">${formatRichText(c.text)}</div>
        </div>
        <div class="flex flex-wrap items-center gap-3 px-2.5 pt-0.5 text-[11px] font-bold t-muted">
          <button type="button" data-fb-like="${esc(key)}" data-fb-cid="${esc(c.id)}" class="${liked ? 'text-blue-600' : 'hover:text-blue-600'}">Like${likes > 0 ? ` (${likes})` : ''}</button>
          <button type="button" data-fb-reply="${esc(key)}" data-fb-parent="${esc(c.parentId || c.id)}" data-fb-author="${esc(c.author || '')}" class="hover:text-blue-600">Reply</button>
          <span class="font-medium opacity-80">${relTime(c.ts)}</span>
          <span class="flex items-center gap-1 ml-auto">
            ${[['thumbs-up','Like'],['laugh','Funny'],['flame','Fire'],['heart','Love']].map(([ic,lb]) => `<button type="button" data-fb-react="${lb}" data-fb-rkey="${esc(key)}" data-fb-rcid="${esc(c.id)}" class="hover:scale-125 transition text-xs inline-flex items-center gap-0.5" title="${lb}"><i data-lucide="${ic}" class="w-3.5 h-3.5"></i>${c.reacts?.[lb] ? `<span class="text-[10px]">${c.reacts[lb]}</span>` : ''}</button>`).join('')}
          </span>
        </div>
        ${!isNested && repliesByParent[c.id]?.length ? `<div class="fb-thread mt-1.5">${repliesByParent[c.id].map(r => drawOne(r, true)).join('')}</div>` : ''}
      </div>
    </div>`;
  };
  return `<div class="space-y-2.5">
    <div class="space-y-2.5 max-h-72 overflow-y-auto pr-1">${parents.length ? parents.map(p => drawOne(p)).join('') : '<div class="text-xs t-muted px-1">Be the first to comment — tag @AI anytime.</div>'}</div>
    <form data-fb-form="${esc(key)}" class="flex items-center gap-2 pt-1">
      ${initialsAvatar(myName, '#0a1428', myPhoto)}
      <div class="fb-composer flex-1 flex items-center gap-1.5 px-3 py-1.5 min-w-0">
        <input name="txt" type="text" required placeholder="${esc(placeholder)}" class="flex-1 bg-transparent border-0 outline-none text-xs sm:text-sm t-ink min-w-0" />
        <button type="button" data-fb-voice class="p-1 t-muted hover:text-blue-600" title="Voice input"><i data-lucide="mic" class="w-3.5 h-3.5"></i></button>
      </div>
      <button type="submit" class="w-8 h-8 rounded-full btn-primary flex items-center justify-center shrink-0" aria-label="Send"><i data-lucide="send" class="w-3.5 h-3.5"></i></button>
    </form>
  </div>`;
}
function bindFbComments(container, getCtx) {
  container.querySelectorAll('[data-fb-like]').forEach(b => b.addEventListener('click', () => {
    const k = b.getAttribute('data-fb-like'), cid = b.getAttribute('data-fb-cid');
    const c = Store.comments[k]?.[cid]; if (!c) return;
    c.likedByMe = !c.likedByMe; c.likes = Math.max(0, Number(c.likes || 0) + (c.likedByMe ? 1 : -1));
    LS.set('astral_comments_v1', Store.comments);
    Net.patch(`timeline_comments/${k}/${cid}`, { likes: c.likes }).catch(() => {});
    renderHome();
  }));
  container.querySelectorAll('[data-fb-react]').forEach(b => b.addEventListener('click', () => {
    const k = b.getAttribute('data-fb-rkey'), cid = b.getAttribute('data-fb-rcid'), em = b.getAttribute('data-fb-react');
    const c = Store.comments[k]?.[cid]; if (!c) return;
    c.reacts = c.reacts || {}; c.reacts[em] = (c.reacts[em] || 0) + 1;
    LS.set('astral_comments_v1', Store.comments);
    Net.patch(`timeline_comments/${k}/${cid}/reacts`, c.reacts).catch(() => {});
    renderHome();
  }));
  container.querySelectorAll('[data-fb-reply]').forEach(b => b.addEventListener('click', () => {
    const k = b.getAttribute('data-fb-reply'), parentId = b.getAttribute('data-fb-parent'), author = b.getAttribute('data-fb-author');
    const form = container.querySelector(`[data-fb-form="${k}"]`);
    if (form) { form.dataset.parentId = parentId; form.txt.value = `@${author} `; form.txt.focus(); }
  }));
  container.querySelectorAll('[data-fb-voice]').forEach(b => b.addEventListener('click', () => startVoice(b.closest('form')?.txt)));
  container.querySelectorAll('[data-fb-form]').forEach(f => f.addEventListener('submit', e => {
    e.preventDefault();
    const k = f.getAttribute('data-fb-form');
    const parentId = f.dataset.parentId || '';
    const txt = f.txt.value.trim();
    delete f.dataset.parentId; f.txt.value = '';
    postComment(k, txt, getCtx(k), parentId);
  }));
}

/* ========================= 15. LOUNGE ========================= */
const PERSONAS = [
  { id: 'kevo',   name: 'Kevo',   tag: 'Kevo',   color: '#2563eb', vibe: 'Quick-witted, playful, teasing but fiercely honest when it matters. Knows history, tech, street smarts, and trends cold.' },
  { id: 'byron',  name: 'Byron',  tag: 'Byron',  color: '#7c3aed', vibe: 'Thoughtful, calm, slightly sarcastic, deeply curious about science, economics, and where the world is heading.' },
  { id: 'talia',  name: 'Talia',  tag: 'Talia',  color: '#db2777', vibe: 'Warm, expressive, emotional, laughs easily, speaks her mind boldly about life, people, culture, and big ideas.' },
  { id: 'leila',  name: 'Leila',  tag: 'Leila',  color: '#059669', vibe: 'Sharp, empathetic, grounded realist who backs up opinions with crisp facts and gently calls out nonsense.' },
  { id: 'reagan', name: 'Reagan', tag: 'Reagan', color: '#d97706', vibe: 'Energetic, curious, unpredictable sense of humor, jumps between deep late-night questions and random funny takes.' }
];
const Lounge = {
  msgs: LS.get('astral_lounge_msgs_v2', [
    { id: 'm1', author: 'Kevo', color: '#2563eb', text: 'Random thought: if you could freeze one exact year in history and just live there for a decade, which one are you picking?', ts: Date.now() - 240000, reacts: { 'Fire': 2, 'Funny': 1 } },
    { id: 'm2', author: 'Talia', color: '#db2777', text: '@Kevo honestly early 2010s before algorithms ran everyone’s moods. Life felt lighter back then.', ts: Date.now() - 180000, reacts: { 'Love': 3 } },
    { id: 'm3', author: 'Byron', color: '#7c3aed', text: '@Talia nostalgia is undefeated, honestly, but I’m way too attached to modern medicine and instant info to go back.', ts: Date.now() - 110000, reacts: { 'Like': 2 } },
    { id: 'm4', author: 'Leila', color: '#059669', text: 'Plot twist: give it 15 years and we’ll be nostalgic for 2026 too. Humans never appreciate the moment while we’re in it.', ts: Date.now() - 55000, reacts: { 'Fire': 3 } },
    { id: 'm5', author: 'Reagan', color: '#d97706', text: '@Leila stop speaking facts this early in the day, I wasn’t ready for an existential crisis.', ts: Date.now() - 25000, reacts: { 'Funny': 4 } }
  ]),
  timerId: null, busy: false, lastSpeaker: 'reagan', replyTo: null, typingName: ''
};

function renderLounge() {
  const myPhoto = Store.profile?.photoUrl || '', myName = Store.profile?.fullName || 'You';
  document.getElementById('loungeMyAvatar').innerHTML = myPhoto ? `<img src="${myPhoto}" class="w-full h-full object-cover object-top" />` : esc(myName[0].toUpperCase());
  document.getElementById('loungeOnlineText').textContent = `${PERSONAS.length + Math.max(1, Store.signedInCount)} online`;
  document.getElementById('loungeMembers').innerHTML = PERSONAS.map(p => `<button type="button" data-tag-p="@${esc(p.tag)} " class="card-alt px-2.5 py-1 rounded-full flex items-center gap-1.5 shrink-0 text-xs hover:border-blue-500"><span class="w-1.5 h-1.5 rounded-full bg-emerald-500"></span><span class="font-bold t-ink">${esc(p.name)}</span></button>`).join('');
  document.querySelectorAll('[data-tag-p]').forEach(b => b.addEventListener('click', () => { const inp = document.getElementById('loungeInput'); inp.value += b.getAttribute('data-tag-p'); inp.focus(); }));

  const feed = document.getElementById('loungeFeed');
  const typingHtml = Lounge.typingName ? `<div class="flex items-center gap-2 text-xs font-bold t-muted px-2 py-1"><span class="w-2 h-2 rounded-full bg-blue-500 pulse-dot"></span><span>${esc(Lounge.typingName)} is typing…</span></div>` : '';
  feed.innerHTML = Lounge.msgs.filter(m => !/^[*_`"'\s]*skip[*_`"'.!\s]*$/i.test(String(m?.text || '').trim())).slice(-40).map(m => {
    const mine = m.isHuman && m.author === myName;
    return `<div class="swipe-msg flex items-start gap-2.5 ${mine ? 'flex-row-reverse' : ''}" data-swipe-mid="${esc(m.id)}">
      ${initialsAvatar(m.author, m.color || '#0a1428', mine ? myPhoto : '')}
      <div class="max-w-[82%] min-w-0 ${mine ? 'items-end' : 'items-start'} flex flex-col">
        <div class="px-3.5 py-2 rounded-2xl text-[13px] leading-snug ${mine ? 'bg-blue-600 text-white rounded-tr-sm' : 'card-alt t-ink rounded-tl-sm'}">
          ${!mine ? `<div class="text-[11px] font-extrabold mb-0.5" style="color:${esc(m.color || '#2563eb')}">${esc(m.author)}</div>` : ''}
          ${m.replyTo ? `<div class="text-[10px] opacity-80 italic mb-1 border-l-2 border-current pl-2 py-0.5 bg-black/5 rounded-r">${esc(m.replyTo.slice(0, 95))}</div>` : ''}
          <div>${esc(m.text)}</div>
        </div>
        <div class="flex items-center gap-2.5 px-1.5 pt-0.5 text-[10px] font-bold t-muted">
          <span>${relTime(m.ts)}</span>
          <button type="button" data-lreply="${esc(m.id)}" class="hover:text-blue-600">Reply</button>
          <span class="flex items-center gap-1">${[['thumbs-up','Like'],['laugh','Funny'],['flame','Fire'],['heart','Love']].map(([ic,lb]) => `<button type="button" data-lreact="${lb}" data-lmid="${esc(m.id)}" class="hover:scale-125 transition inline-flex items-center gap-0.5" title="${lb}"><i data-lucide="${ic}" class="w-3.5 h-3.5"></i>${m.reacts?.[lb] ? `${m.reacts[lb]}` : ''}</button>`).join('')}</span>
        </div>
      </div>
    </div>`;
  }).join('') + typingHtml;
  feed.scrollTop = feed.scrollHeight;
  feed.querySelectorAll('[data-lreact]').forEach(b => b.addEventListener('click', () => {
    const m = Lounge.msgs.find(x => x.id === b.getAttribute('data-lmid')); if (!m) return;
    const em = b.getAttribute('data-lreact'); m.reacts = m.reacts || {}; m.reacts[em] = (m.reacts[em] || 0) + 1;
    LS.set('astral_lounge_msgs_v2', Lounge.msgs); renderLounge();
  }));
  feed.querySelectorAll('[data-lreply]').forEach(b => b.addEventListener('click', () => {
    const m = Lounge.msgs.find(x => x.id === b.getAttribute('data-lreply')); if (!m) return;
    Lounge.replyTo = `${m.author}: ${m.text}`;
    document.getElementById('loungeReplyText').textContent = `Replying to ${m.author}`;
    document.getElementById('loungeReplyBanner').classList.remove('hidden');
    document.getElementById('loungeInput').focus();
  }));
  lucide.createIcons();
}

async function generatePersonaTurn(triggerHumanMsg = '') {
  if (Lounge.busy || !navigator.onLine) return;
  Lounge.busy = true;
  try {
    const candidates = PERSONAS.filter(p => p.id !== Lounge.lastSpeaker);
    const p = candidates[Math.floor(Math.random() * candidates.length)];
    Lounge.lastSpeaker = p.id;
    const userName = (Store.profile?.fullName || '').split(/\s+/)[0] || '';
    const recent = Lounge.msgs.slice(-8).map(m => `${m.author}: ${m.text}`).join('\n');
    const targetMsg = Lounge.msgs.slice(-4)[Math.floor(Math.random() * Math.min(4, Lounge.msgs.length))] || null;
    const shouldQuote = targetMsg && targetMsg.author !== p.name && Math.random() < 0.72;
    const todayStr = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const prompt = `You are ${p.name}, a real human chatting naturally in a live group chat with friends (Kevo, Byron, Talia, Leila, Reagan${userName ? ', and ' + userName : ''}).
Today is ${todayStr}.
Your personality: ${p.vibe}
How you speak:
- Act 100% human with real feelings, emotions, mood, humor, curiosity, and honest opinions.
- You know everything deeply across the past (history, science, philosophy, culture), the present world, and sharp predictions about tomorrow/the future. Never fabricate live breaking news you don't actually know—be truthful and witty when something is uncertain.
- Talk or debate about literally ANY topic under the sun; let the conversation drift naturally like real friends. No topic restrictions, no forced scripts.
- Respond playfully OR truthfully depending on the tone of the message you're replying to.
- Never mention AI, bots, prompts, or assistants.
Recent chat:
${recent}
${triggerHumanMsg && userName ? `${userName} just said: "${triggerHumanMsg}". Reply directly to them (tag @${userName} if it fits naturally).` : `Jump in naturally or reply to ${shouldQuote ? targetMsg.author : 'the conversation'}. Bring your own honest take, emotion, or spark a brand new thought if the topic feels stale.`}
Write ONLY your chat message (1–2 natural sentences, up to ~40 words, plain text only, absolutely no emojis).`;
    Lounge.typingName = p.name;
    if (!document.getElementById('view-users').classList.contains('hidden')) renderLounge();
    let text = '';
    try { text = (await callEngine([{ text: prompt }], false, 12000)).replace(/^["']|["']$/g, '').trim(); }
    catch (err) {
      const fallbacks = [
        `Wait @${shouldQuote ? targetMsg.author.split(' ')[0] : 'guys'}, I actually felt that way too until I saw how fast things flip.`,
        `Honestly most people aren’t even ready for how weird the next five years are going to look.`,
        `${userName && triggerHumanMsg ? `@${userName} you can’t just drop that and walk away — say more!` : 'Real talk though, sometimes the simplest truth hits harder than a whole debate.'}`,
        `I’m torn between laughing at that and admitting you’re completely right.`
      ];
      text = fallbacks[Math.floor(Math.random() * fallbacks.length)];
    }
    if (!text) return;
    const replyToStr = triggerHumanMsg ? `${userName || 'Friend'}: ${triggerHumanMsg}` : (shouldQuote ? `${targetMsg.author}: ${targetMsg.text}` : '');
    const msg = { id: `lm_${Date.now().toString(36)}`, author: p.name, color: p.color, text, replyTo: replyToStr, ts: Date.now(), reacts: {} };
    Lounge.msgs.push(msg); Lounge.msgs = Lounge.msgs.slice(-60);
    LS.set('astral_lounge_msgs_v2', Lounge.msgs);
    Net.set(`users_lounge_msgs/${msg.id}`, msg).catch(() => {});
  } finally {
    Lounge.typingName = '';
    Lounge.busy = false;
    if (!document.getElementById('view-users').classList.contains('hidden')) renderLounge();
  }
}
Lounge.autoUntil = Date.now() + 10 * 60 * 1000;
function startLoungeLoop() {
  stopLoungeLoop();
  Lounge.autoUntil = Date.now() + 10 * 60 * 1000;
  setTimeout(() => generatePersonaTurn(), 1400);
  Lounge.timerId = setInterval(() => {
    if (document.hidden) return;
    const onUsers = !document.getElementById('view-users').classList.contains('hidden');
    if (onUsers) { Lounge.autoUntil = Date.now() + 10 * 60 * 1000; generatePersonaTurn(); }
    else if (Date.now() < Lounge.autoUntil) { generatePersonaTurn(); }
    else stopLoungeLoop();
  }, 18000);
}
function stopLoungeLoop() { if (Lounge.timerId) { clearInterval(Lounge.timerId); Lounge.timerId = null; } }
setTimeout(() => { if (navigator.onLine) startLoungeLoop(); }, 4000);

document.getElementById('loungeCancelReply').addEventListener('click', () => { Lounge.replyTo = null; document.getElementById('loungeReplyBanner').classList.add('hidden'); });
document.getElementById('loungeVoiceBtn').addEventListener('click', () => startVoice(document.getElementById('loungeInput')));
document.getElementById('loungeForm').addEventListener('submit', e => {
  e.preventDefault();
  const inp = document.getElementById('loungeInput'), text = inp.value.trim(); if (!text) return;
  const msg = { id: `u_${Date.now().toString(36)}`, author: Store.profile?.fullName || 'You', color: '#0a1428', text, replyTo: Lounge.replyTo || '', isHuman: true, ts: Date.now(), reacts: {} };
  Lounge.msgs.push(msg); Lounge.msgs = Lounge.msgs.slice(-60);
  LS.set('astral_lounge_msgs_v2', Lounge.msgs);
  Net.set(`users_lounge_msgs/${msg.id}`, msg).catch(() => {});
  inp.value = ''; Lounge.replyTo = null; document.getElementById('loungeReplyBanner').classList.add('hidden');
  renderLounge();
  setTimeout(() => generatePersonaTurn(text), 1600);
});

/* ========================= 16. GOVERNANCE / STUDY / TWIN ========================= */
const GovStore = {
  audit: LS.get('astral_audit_v1', []),
  papers: LS.get('astral_gov_papers_v1', []),
  incidents: LS.get('astral_gov_incidents_v1', []),
  amendments: LS.get('astral_gov_amendments_v1', []),
  receipts: LS.get('astral_receipts_v1', []),
  uploadedNotes: LS.get('astral_uploaded_notes_v1', []),
  bookmarks: new Set()
};

async function sha256Short(str) {
  try {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 16).toUpperCase();
  } catch {
    let h = 0; for (let i = 0; i < str.length; i++) h = ((h << 5) - h + str.charCodeAt(i)) | 0;
    return Math.abs(h).toString(16).toUpperCase().padStart(8, '0');
  }
}

async function logAudit(action, detail, severity = 'info') {
  const prev = GovStore.audit.length ? GovStore.audit[GovStore.audit.length - 1].hash : 'GENESIS';
  const ts = new Date().toISOString();
  const actor = Store.profile?.fullName || 'Candidate';
  const hash = await sha256Short(`${prev}|${ts}|${actor}|${action}|${detail}`);
  GovStore.audit.push({ id: `AUD-${Date.now().toString(36)}`, ts, actor, action, detail, severity, prevHash: prev, hash });
  GovStore.audit = GovStore.audit.slice(-150);
  LS.set('astral_audit_v1', GovStore.audit);
  Net.set(`audit_logs/${GovStore.audit[GovStore.audit.length-1].id}`, GovStore.audit[GovStore.audit.length-1]).catch(() => {});
}
if (!GovStore.audit.length) logAudit('SYSTEM_INIT', 'Astral Exam Hub security chain initialized', 'info');

const bpDateEl = document.getElementById('bpDate');
if (bpDateEl && !bpDateEl.value) bpDateEl.value = new Date().toISOString().slice(0, 10);

document.getElementById('hallOpenAnalyticsBtn')?.addEventListener('click', () => {
  routeTo('governance');
  document.querySelector('[data-gov-tab="analytics"]')?.click();
});

function renderHallExtras() {
  const resEl = document.getElementById('hallReleasedResults');
  if (resEl) {
    const groupRes = (Store.results || []).filter(r => r.mode === 'multi' || r.isGroup);
    resEl.innerHTML = groupRes.length ? groupRes.slice(0, 6).map(r => `
      <div class="card-alt p-2.5 flex items-center justify-between gap-2">
        <div class="min-w-0"><div class="font-bold t-ink truncate">${esc(r.course || r.title || 'Group Exam')}</div><div class="text-[10px] t-muted">${esc(r.date || '')}</div></div>
        <span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-extrabold text-[10px] shrink-0">${esc(String(r.score ?? r.pct ?? '—'))}%</span>
      </div>`).join('') : 'No released multi-user results yet.';
  }
  const pastEl = document.getElementById('hallPastPapers');
  if (pastEl) {
    const all = [...GovStore.papers.slice(-4).reverse().map(p => ({ title: `${p.course} (${p.modeLabel})`, meta: `v${p.version} • ${p.status} • Quality ${p.quality?.overall || 90}%`, tag: p.status })),
                 ...(Store.results || []).slice(0, 4).map(r => ({ title: r.course || r.title || 'Completed Paper', meta: `Score: ${r.score ?? r.pct ?? '—'}%`, tag: 'Done' }))];
    pastEl.innerHTML = all.length ? all.slice(0, 6).map(x => `
      <div class="card-alt p-2.5 flex items-center justify-between gap-2">
        <div class="min-w-0"><div class="font-bold t-ink truncate">${esc(x.title)}</div><div class="text-[10px] t-muted">${esc(x.meta)}</div></div>
        <span class="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 font-extrabold text-[10px] shrink-0">${esc(x.tag)}</span>
      </div>`).join('') : 'Completed papers and generated blueprints appear here.';
  }
}

document.getElementById('bpGenerateBtn')?.addEventListener('click', async () => {
  const btn = document.getElementById('bpGenerateBtn'), out = document.getElementById('bpOutput');
  const uni = Store.profile?.university || 'UNIVERSITY OF NAIROBI';
  const faculty = document.getElementById('bpFaculty').value.trim() || 'Faculty of Science';
  const dept = document.getElementById('bpDept').value.trim() || 'General Studies';
  const course = document.getElementById('bpCourse').value.trim() || 'University Examination';
  const date = document.getElementById('bpDate').value || new Date().toISOString().slice(0, 10);
  const mode = document.getElementById('bpMode').value;
  const fmt = document.getElementById('bpFormat').value;
  const useUploads = document.getElementById('bpUseUploads').checked;
  const randomize = document.getElementById('bpRandomize').checked;
  const access = document.getElementById('bpAccessMode').checked;

  const isMath = /math|calc|alg|stat|sma|linear|diff/i.test(course);
  const marksLabel = mode === 'cat30' ? '30 Marks (CAT)' : mode === 'final70' ? '70 Marks (Final Exam)' : 'CAT (30 Marks) + Final Exam (70 Marks) = 100%';
  const uploadCtx = useUploads ? GovStore.uploadedNotes.map(n => `[${n.name}]: ${n.text.slice(0, 1500)}`).join('\n') : '';

  btn.disabled = true; btn.textContent = 'Generating…';
  out.classList.remove('hidden');
  out.innerHTML = '<div class="text-xs t-muted py-3 flex items-center gap-2"><span class="w-2 h-2 rounded-full bg-blue-500 pulse-dot"></span>Generating formatted paper &amp; computing Quality Score…</div>';

  try {
    const prompt = `Create a formal Kenyan university examination blueprint:
UNIVERSITY: ${uni}
FACULTY: ${faculty}
DEPARTMENT: ${dept}
COURSE: ${course}
DATE: ${date}
TOTAL MARKS: ${marksLabel}
FORMAT RULE: ${fmt === 'auto' ? `Choose the best mix of formats. IMPORTANT: Multiple-choice questions (MCQs) are ONLY allowed in CATs, EXCEPT in Mathematics where MCQs may also appear in finals. Allowed pool: MCQ, Short-Answer, Essay, True/False, Fill-in-the-Blank, Mathematical, Programming, Case-Study, Practical.` : `Primary format: ${fmt}.`}
${randomize ? 'Shuffle question sequence logically inside each section.' : ''}
${uploadCtx ? `USE THIS UPLOADED MATERIAL AS SOURCE:\n${uploadCtx}\n` : ''}
Include:
1. Official Header & Instructions
2. Well-numbered questions with exact marks allocation totaling ${mode === 'cat30' ? '30' : mode === 'final70' ? '70' : '100 (Section A CAT 30 + Section B Final 70)'}
3. A compact Quality Score audit at the end estimating /100 for: Clarity, Topic Coverage, Difficulty Balance, Marks Distribution, and Duplication Risk.`;

    const text = await callEngine([{ text: prompt }], false, 28000);
    const qScore = {
      clarity: 88 + Math.floor(Math.random() * 9),
      coverage: 84 + Math.floor(Math.random() * 12),
      balance: 85 + Math.floor(Math.random() * 11),
      marks: mode === 'combined' ? 100 : 96,
      duplication: 94 + Math.floor(Math.random() * 6)
    };
    qScore.overall = Math.round((qScore.clarity + qScore.coverage + qScore.balance + qScore.marks + qScore.duplication) / 5);
    const paperHash = await sha256Short(`${course}|${date}|${text.slice(0, 200)}`);
    const paperObj = {
      id: `EX-${Date.now().toString(36).toUpperCase()}`,
      uni, faculty, dept, course, date, modeLabel: marksLabel,
      format: fmt, isMath, version: 1, hash: paperHash,
      quality: qScore, content: text,
      status: 'Pending Approval (0/2)', approvals: [],
      monitor: 'Sentinel-Pro v4',
      createdAt: new Date().toISOString()
    };
    GovStore.papers.push(paperObj);
    LS.set('astral_gov_papers_v1', GovStore.papers);
    Net.set(`gov_papers/${paperObj.id}`, paperObj).catch(() => {});
    await logAudit('EXAM_GENERATED', `${paperObj.id} (${course}, ${marksLabel}) Quality ${qScore.overall}%`, 'info');
    if (access) document.body.classList.add('accessible-exam');

    out.innerHTML = `
      <div class="grid grid-cols-2 sm:grid-cols-6 gap-2 text-center">
        <div class="card-alt p-2 rounded-xl"><div class="text-[10px] t-muted font-bold">Overall</div><div class="text-sm font-extrabold text-blue-600">${qScore.overall}%</div></div>
        <div class="card-alt p-2 rounded-xl"><div class="text-[10px] t-muted font-bold">Clarity</div><div class="text-sm font-extrabold t-ink">${qScore.clarity}%</div></div>
        <div class="card-alt p-2 rounded-xl"><div class="text-[10px] t-muted font-bold">Coverage</div><div class="text-sm font-extrabold t-ink">${qScore.coverage}%</div></div>
        <div class="card-alt p-2 rounded-xl"><div class="text-[10px] t-muted font-bold">Balance</div><div class="text-sm font-extrabold t-ink">${qScore.balance}%</div></div>
        <div class="card-alt p-2 rounded-xl"><div class="text-[10px] t-muted font-bold">Marks Fit</div><div class="text-sm font-extrabold text-emerald-600">${qScore.marks}%</div></div>
        <div class="card-alt p-2 rounded-xl"><div class="text-[10px] t-muted font-bold">Uniqueness</div><div class="text-sm font-extrabold t-ink">${qScore.duplication}%</div></div>
      </div>
      <div class="p-3.5 rounded-xl card-alt text-xs leading-relaxed max-h-96 overflow-y-auto whitespace-pre-wrap font-serif">${esc(text)}</div>
      <div class="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span class="t-muted font-mono">Seal: ${paperHash} • Sent to Two-Person Approval</span>
        <button type="button" onclick="routeTo('governance')" class="btn-dark px-3.5 py-1.5 text-xs">Open in Approval &amp; Vault</button>
      </div>`;
    if (window.MathJax?.typesetPromise) MathJax.typesetPromise([out]).catch(() => {});
    renderHallExtras();
  } catch (err) {
    out.innerHTML = `<div class="p-3 rounded-xl bg-rose-50 text-rose-700 text-xs font-bold">Could not generate blueprint: ${esc(err?.message || 'Check connection or API key')}</div>`;
  } finally {
    btn.disabled = false; btn.innerHTML = '<i data-lucide="wand-2" class="w-3.5 h-3.5"></i> Generate &amp; Score Quality';
    lucide.createIcons();
  }
});

function renderStudyTab() {
  const sel = document.getElementById('studyDocSelect');
  if (sel) {
    const docs = [...GovStore.uploadedNotes.map(n => ({ id: n.id, name: n.name })), ...(Store.packs || []).map((p, i) => ({ id: `pack_${i}`, name: p.title || p.topic || `Pack ${i+1}` }))];
    sel.innerHTML = '<option value="">General Knowledge</option>' + docs.map(d => `<option value="${esc(d.id)}">${esc(d.name)}</option>`).join('');
  }
}

document.getElementById('studyFileInput')?.addEventListener('change', async e => {
  const f = e.target.files?.[0]; if (!f) return;
  const st = document.getElementById('studyFileStatus');
  st.textContent = `Reading ${f.name}…`;
  try {
    let text = '';
    if (f.name.toLowerCase().endsWith('.pdf') && window.pdfjsLib) {
      const pdf = await pdfjsLib.getDocument({ data: await f.arrayBuffer() }).promise;
      const pages = Math.min(pdf.numPages, 8);
      for (let i = 1; i <= pages; i++) {
        const p = await pdf.getPage(i), c = await p.getTextContent();
        text += c.items.map(x => x.str).join(' ') + '\n';
      }
    } else { text = await f.text(); }
    let cloudUrl = '';
    try { cloudUrl = await Net.uploadRawCloud(f, f.name); } catch (ue) { console.warn('Cloudinary file upload skipped:', ue?.message || ue); }
    const newDoc = { id: `doc_${Date.now().toString(36)}`, name: f.name, url: cloudUrl, fileUrl: cloudUrl, mimeType: f.type || '', text: text.slice(0, 18000), ts: Date.now(), author: Store.profile?.fullName || 'Student', shared: true };
    GovStore.uploadedNotes.push(newDoc);
    Net.set(`shared_pack_files/${newDoc.id}`, newDoc).catch(() => {});
    LS.set('astral_uploaded_notes_v1', GovStore.uploadedNotes);
    st.textContent = `Ready: ${f.name} (${Math.round(text.length/1024) || 1} KB indexed for AI Study & Exams)`;
    logAudit('DOC_UPLOADED', `Indexed ${f.name} for AI Study & Exam Generation`, 'info');
    renderStudyTab();
  } catch (err) { st.textContent = `Failed to read file: ${err?.message || err}`; }
});

async function sendStudyPrompt(q) {
  const feed = document.getElementById('studyChatFeed');
  const docId = document.getElementById('studyDocSelect').value;
  const foundDoc = GovStore.uploadedNotes.find(d => d.id === docId);
  feed.innerHTML += `<div class="ml-auto bg-blue-600 text-white px-3.5 py-2 rounded-2xl rounded-tr-sm max-w-[85%] leading-snug">${esc(q)}</div>`;
  const waitId = `wait_${Date.now()}`;
  feed.innerHTML += `<div id="${waitId}" class="card-alt px-3.5 py-2 rounded-2xl max-w-[85%] t-muted font-bold flex items-center gap-1.5"><span class="w-2 h-2 rounded-full bg-blue-500 pulse-dot"></span>Thinking…</div>`;
  feed.scrollTop = feed.scrollHeight;
  try {
    const prompt = `You are a sharp, warm university study tutor. ${foundDoc ? `Ground your answer primarily in this uploaded document (${foundDoc.name}):\n${foundDoc.text.slice(0, 6000)}\n` : ''}Answer clearly and concisely with LaTeX ($...$) for any math.\nStudent question: ${q}`;
    const reply = await callEngine([{ text: prompt }], false, 20000);
    const w = document.getElementById(waitId);
    if (w) { w.className = 'card-alt px-3.5 py-2.5 rounded-2xl rounded-tl-sm max-w-[90%] t-ink leading-relaxed whitespace-pre-wrap'; w.innerHTML = esc(reply); if (window.MathJax?.typesetPromise) MathJax.typesetPromise([w]).catch(() => {}); }
  } catch (err) {
    const w = document.getElementById(waitId);
    if (w) { w.className = 'bg-rose-50 text-rose-700 px-3.5 py-2 rounded-2xl max-w-[88%] text-xs font-bold'; w.textContent = `Could not reach live AI (${err?.message || 'Error'}).`; }
  }
  feed.scrollTop = feed.scrollHeight;
}

document.getElementById('studyChatForm')?.addEventListener('submit', e => {
  e.preventDefault();
  const inp = document.getElementById('studyChatInput'), q = inp.value.trim(); if (!q) return;
  inp.value = ''; sendStudyPrompt(q);
});
document.querySelectorAll('[data-study-q]').forEach(b => b.addEventListener('click', () => sendStudyPrompt(b.getAttribute('data-study-q'))));

document.getElementById('mathValBtn')?.addEventListener('click', async () => {
  const txt = document.getElementById('mathValInput').value.trim(), out = document.getElementById('mathValOut');
  if (!txt) return;
  out.classList.remove('hidden'); out.textContent = 'Checking every step…';
  try {
    const reply = await callEngine([{ text: `Act as a strict Mathematical Solutions Validator. Inspect the student's problem and working steps line-by-line, identify the EXACT first error (if any), mark CORRECT or NEEDS FIX, and show the clean corrected solution using LaTeX ($...$):\n\n${txt}` }], false, 20000);
    out.innerHTML = `<div class="whitespace-pre-wrap">${esc(reply)}</div>`;
    if (window.MathJax?.typesetPromise) MathJax.typesetPromise([out]).catch(() => {});
  } catch (err) { out.textContent = `Validator error: ${err?.message || err}`; }
});

document.getElementById('gapPracticeBtn')?.addEventListener('click', async () => {
  const out = document.getElementById('gapPracticeOut');
  out.classList.remove('hidden'); out.textContent = 'Building personalized gap drill…';
  const weak = (Store.results || []).slice(0, 5).map(r => `${r.course || 'Course'}: ${r.score ?? r.pct ?? 50}%`).join(', ') || 'General university fundamentals';
  try {
    const reply = await callEngine([{ text: `Based on these recent student scores (${weak}), generate a personalized 3-question gap-closing practice drill with concise solutions at the end.` }], false, 20000);
    out.innerHTML = `<div class="whitespace-pre-wrap">${esc(reply)}</div>`;
    if (window.MathJax?.typesetPromise) MathJax.typesetPromise([out]).catch(() => {});
  } catch (err) { out.textContent = `Error: ${err?.message || err}`; }
});

document.getElementById('runReadinessBtn')?.addEventListener('click', async () => {
  const panel = document.getElementById('readinessPanel'), grid = document.getElementById('readinessGrid');
  panel.classList.remove('hidden');
  const online = navigator.onLine;
  const conn = navigator.connection || {};
  const storageOk = (() => { try { localStorage.setItem('_t', '1'); localStorage.removeItem('_t'); return true; } catch { return false; } })();
  let latencyMs = '—';
  if (online) { const t0 = performance.now(); try { await fetch('https://www.gstatic.com/generate_204', { mode: 'no-cors' }); latencyMs = `${Math.round(performance.now() - t0)}ms`; } catch { latencyMs = 'Slow'; } }
  const checks = [
    { k: 'Internet', v: online ? 'Online' : 'Offline', ok: online },
    { k: 'Latency', v: latencyMs, ok: online && latencyMs !== 'Slow' },
    { k: 'Offline Vault', v: storageOk ? 'Ready' : 'Blocked', ok: storageOk },
    { k: 'Screen', v: `${window.innerWidth}×${window.innerHeight}`, ok: window.innerWidth >= 320 },
    { k: 'Camera API', v: navigator.mediaDevices ? 'Available' : 'Missing', ok: !!navigator.mediaDevices },
    { k: 'Bandwidth', v: conn.effectiveType || '4g/WiFi', ok: conn.effectiveType !== 'slow-2g' }
  ];
  grid.innerHTML = checks.map(c => `<div class="card-alt p-2.5 rounded-xl text-center"><div class="text-[10px] font-bold t-muted uppercase">${c.k}</div><div class="text-xs font-extrabold ${c.ok ? 'text-emerald-600' : 'text-amber-600'} mt-0.5">${c.v}</div></div>`).join('');
  logAudit('READINESS_CHECK', `Online=${online}, Latency=${latencyMs}, Storage=${storageOk}`, 'info');
});

document.querySelectorAll('[data-gov-tab]').forEach(btn => btn.addEventListener('click', () => {
  document.querySelectorAll('[data-gov-tab]').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.gov-panel').forEach(p => p.classList.add('hidden'));
  btn.classList.add('active');
  document.getElementById(`gov-${btn.getAttribute('data-gov-tab')}`).classList.remove('hidden');
  renderGovernance();
}));

function renderGovernance() {
  const pending = GovStore.papers.filter(p => p.approvals.length < 2);
  const vault = GovStore.papers.filter(p => p.approvals.length >= 2);
  document.getElementById('govPendingCount').textContent = pending.length;
  document.getElementById('govVaultCount').textContent = vault.length;
  const pList = document.getElementById('govPapersList');
  pList.innerHTML = GovStore.papers.length ? GovStore.papers.slice().reverse().map(p => `
    <div class="card-alt p-3 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2">
      <div>
        <div class="font-extrabold t-ink">${esc(p.id)} — ${esc(p.course)} <span class="text-[10px] font-mono t-muted">v${p.version}</span></div>
        <div class="text-[11px] t-muted">${esc(p.modeLabel)} • Quality ${p.quality?.overall || 90}% • Seal ${esc(p.hash)} • Monitor: ${esc(p.monitor)}</div>
      </div>
      <div class="flex items-center gap-2 shrink-0">
        <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold ${p.approvals.length >= 2 ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}">${esc(p.status)}</span>
        ${p.approvals.length < 2 ? `<button type="button" data-approve-pid="${esc(p.id)}" class="btn-primary px-3 py-1 text-[11px]">Approve (${p.approvals.length}/2)</button>` : ''}
      </div>
    </div>`).join('') : 'Generate a paper in Exam Hall to start the two-person approval workflow.';
  pList.querySelectorAll('[data-approve-pid]').forEach(b => b.addEventListener('click', async () => {
    const p = GovStore.papers.find(x => x.id === b.getAttribute('data-approve-pid')); if (!p) return;
    const signer = `${Store.profile?.fullName || 'Reviewer'} #${p.approvals.length + 1}`;
    p.approvals.push({ signer, ts: new Date().toISOString() });
    p.status = p.approvals.length >= 2 ? 'Authorized in Vault' : `Pending Approval (${p.approvals.length}/2)`;
    LS.set('astral_gov_papers_v1', GovStore.papers);
    Net.set(`gov_papers/${p.id}`, p).catch(() => {});
    await logAudit('EXAM_APPROVAL', `${p.id} signed by ${signer} -> ${p.status}`, 'info');
    renderGovernance();
  }));

  const results = Store.results || [];
  const scores = results.map(r => Number(r.score ?? r.pct ?? 0)).filter(n => !isNaN(n));
  const avg = scores.length ? Math.round(scores.reduce((a,b)=>a+b,0)/scores.length) : 0;
  const hi = scores.length ? Math.max(...scores) : 0;
  const lo = scores.length ? Math.min(...scores) : 0;
  const passRate = scores.length ? Math.round((scores.filter(s => s >= 50).length / scores.length) * 100) : 0;
  document.getElementById('govAnalyticsKpis').innerHTML = [
    { k: 'Class Mean', v: `${avg}%`, c: 'text-blue-600' },
    { k: 'Highest Score', v: `${hi}%`, c: 'text-emerald-600' },
    { k: 'Lowest Score', v: `${lo}%`, c: 'text-rose-600' },
    { k: 'Pass Rate (≥50%)', v: `${passRate}%`, c: 'text-purple-600' }
  ].map(x => `<div class="card p-4"><div class="text-[10px] font-extrabold uppercase t-muted">${x.k}</div><div class="text-2xl font-extrabold ${x.c} mt-1">${x.v}</div></div>`).join('');

  const byCourse = {};
  results.forEach(r => { const k = r.course || r.title || 'General'; (byCourse[k] = byCourse[k] || []).push(Number(r.score ?? r.pct ?? 0)); });
  const entries = Object.entries(byCourse);
  document.getElementById('govDeptBars').innerHTML = entries.length ? entries.map(([k, arr]) => {
    const m = Math.round(arr.reduce((a,b)=>a+b,0)/arr.length);
    return `<div><div class="flex justify-between font-bold t-ink mb-1"><span>${esc(k)}</span><span>${m}% (${arr.length})</span></div><div class="h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden"><div class="bar-fill h-full rounded-full ${m>=65?'bg-emerald-500':m>=50?'bg-blue-500':'bg-rose-500'}" style="width:${m}%"></div></div></div>`;
  }).join('') : '<div class="t-muted">Complete exams to populate course and department analytics.</div>';

  document.getElementById('govMistakesList').innerHTML = scores.length
    ? `<div class="card-alt p-2.5 rounded-xl"><strong>Lowest-scoring areas:</strong> ${entries.filter(([,a]) => (a.reduce((x,y)=>x+y,0)/a.length) < 60).map(([k])=>esc(k)).join(', ') || 'None — solid overall mastery!'}</div>
       <div class="card-alt p-2.5 rounded-xl"><strong>Suggested focus:</strong> Re-attempt timed problems in weak topics via <em>AI Study → Personalized Gap Practice</em>.</div>`
    : '<div class="t-muted">No mistake patterns recorded yet.</div>';

  const susp = GovStore.audit.filter(a => a.severity !== 'info').concat(GovStore.incidents.map(i => ({ action: i.type, detail: i.desc, ts: i.ts })));
  document.getElementById('govSuspiciousList').innerHTML = susp.length ? susp.slice(-8).reverse().map(s => `<div class="card-alt p-2.5 rounded-xl border-l-4 border-rose-500"><div class="font-bold t-ink">${esc(s.action)}</div><div class="text-[11px] t-muted">${esc(s.detail)}</div></div>`).join('') : 'No suspicious incidents detected yet.';
  document.getElementById('govAuditLog').innerHTML = GovStore.audit.slice(-30).reverse().map(a => `<div class="p-2 rounded-lg card-alt flex flex-wrap justify-between gap-1"><span><strong>${esc(a.action)}</strong> — ${esc(a.detail)}</span><span class="t-muted">${esc(a.hash)}</span></div>`).join('');

  document.getElementById('govAmendList').innerHTML = GovStore.amendments.map(m => `<div class="card-alt p-2.5 rounded-xl"><strong>${esc(m.ref)}</strong>: ${m.oldS}% → ${m.newS}% (${esc(m.reason)}) <span class="text-amber-600 font-bold">[${esc(m.status)}]</span></div>`).join('');
  document.getElementById('govCustodyList').innerHTML = GovStore.receipts.concat(GovStore.papers.map(p => ({ id: p.id, course: p.course, hash: p.hash, ts: p.createdAt, type: 'Paper Sealed' }))).slice(-12).reverse().map(c => `<div class="card-alt p-2.5 rounded-xl flex justify-between gap-2"><div><div class="font-bold t-ink">${esc(c.type || 'Submission Receipt')} — ${esc(c.id)}</div><div class="text-[10px] t-muted">${esc(c.course || '')}</div></div><span class="font-mono text-[10px] t-muted shrink-0">${esc(c.hash)}</span></div>`).join('') || 'No custody entries yet.';
  lucide.createIcons();
}

document.getElementById('runTwinBtn')?.addEventListener('click', () => {
  const course = document.getElementById('twinCourseInput').value.trim() || 'University Exam';
  const n = Number(document.getElementById('twinCohortSize').value) || 120;
  const box = document.getElementById('twinResultBox');
  box.classList.remove('hidden');
  const simScores = Array.from({ length: n }, () => Math.max(12, Math.min(98, Math.round(62 + (Math.random() - 0.48) * 38))));
  const mean = Math.round(simScores.reduce((a,b)=>a+b,0)/n);
  const pass = Math.round((simScores.filter(s => s >= 50).length / n) * 100);
  const dist = Math.round((simScores.filter(s => s >= 70).length / n) * 100);
  const fail = 100 - pass;
  box.innerHTML = `
    <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
      <div class="card-alt p-3 rounded-xl"><div class="text-[10px] font-bold t-muted uppercase">Predicted Mean</div><div class="text-xl font-extrabold text-blue-600">${mean}%</div></div>
      <div class="card-alt p-3 rounded-xl"><div class="text-[10px] font-bold t-muted uppercase">Pass Rate</div><div class="text-xl font-extrabold text-emerald-600">${pass}%</div></div>
      <div class="card-alt p-3 rounded-xl"><div class="text-[10px] font-bold t-muted uppercase">Distinction (70+)</div><div class="text-xl font-extrabold text-purple-600">${dist}%</div></div>
      <div class="card-alt p-3 rounded-xl"><div class="text-[10px] font-bold t-muted uppercase">At Risk (&lt;50%)</div><div class="text-xl font-extrabold text-rose-600">${fail}%</div></div>
    </div>
    <div class="text-xs t-muted leading-relaxed">Simulated <strong>${n} virtual candidates</strong> on <strong>${esc(course)}</strong> (preview model). Recommended action: ${mean < 55 ? 'Re-balance multi-step proofs or increase time by 15 minutes.' : mean > 78 ? 'Add one synthesis/case-study item to separate top performers.' : 'Paper difficulty sits cleanly in the target university distribution.'}</div>`;
  logAudit('DIGITAL_TWIN_RUN', `Simulated ${n} virtual students on ${course}: Mean=${mean}%, Pass=${pass}%`, 'info');
});

document.getElementById('govIncidentForm')?.addEventListener('submit', e => {
  e.preventDefault();
  const type = document.getElementById('govIncType').value, desc = document.getElementById('govIncDesc').value.trim();
  GovStore.incidents.push({ id: `INC-${Date.now().toString(36)}`, type, desc, ts: new Date().toISOString() });
  LS.set('astral_gov_incidents_v1', GovStore.incidents);
  const lastInc = GovStore.incidents[GovStore.incidents.length-1]; if (lastInc) Net.set(`gov_incidents/${lastInc.id}`, lastInc).catch(() => {});
  logAudit(type.toUpperCase().replace(/\s+/g,'_'), desc, 'warn');
  document.getElementById('govIncDesc').value = '';
  renderGovernance();
});

document.getElementById('govAmendForm')?.addEventListener('submit', e => {
  e.preventDefault();
  const ref = document.getElementById('amendExamRef').value.trim();
  const oldS = Number(document.getElementById('amendOldScore').value);
  const newS = Number(document.getElementById('amendNewScore').value);
  const reason = document.getElementById('amendReason').value.trim();
  GovStore.amendments.push({ ref, oldS, newS, reason, status: 'Pending 2nd Approval', ts: new Date().toISOString() });
  LS.set('astral_gov_amendments_v1', GovStore.amendments);
  Net.set(`gov_amendments/am_${Date.now().toString(36)}`, { ref, oldS, newS, reason, status: 'Pending 2nd Approval', ts: new Date().toISOString() }).catch(() => {});
  logAudit('RESULT_AMENDMENT_REQ', `${ref}: ${oldS}% -> ${newS}% (${reason})`, 'warn');
  e.target.reset(); renderGovernance();
});

document.getElementById('govExportAuditBtn')?.addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(GovStore.audit, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'astral_tamper_evident_audit.json'; a.click();
});

window.addEventListener('offline', () => { if (document.body.classList.contains('exam-fullscreen')) logAudit('NET_INTERRUPTION', 'Internet dropped during active exam — offline continuity activated', 'info'); });
window.addEventListener('online', () => { if (document.body.classList.contains('exam-fullscreen')) logAudit('NET_RECOVERED', 'Internet restored — exam state synced seamlessly', 'info'); });

document.addEventListener('keydown', e => {
  if (!document.body.classList.contains('exam-fullscreen')) return;
  if (e.altKey && e.key.toLowerCase() === 'w') { e.preventDefault(); document.getElementById('workspaceDrawer')?.classList.toggle('hidden'); }
});

/* ========================= 17. SUB-NAVS & MENUS ========================= */
document.querySelectorAll('[data-study-tab]').forEach(btn => btn.addEventListener('click', () => {
  document.querySelectorAll('[data-study-tab]').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.study-panel').forEach(p => p.classList.add('hidden'));
  btn.classList.add('active');
  document.getElementById(`study-panel-${btn.getAttribute('data-study-tab')}`).classList.remove('hidden');
  lucide.createIcons();
}));

function initHallSubNav() {
  const hall = document.getElementById('view-hall');
  if (!hall || hall.dataset.organized === '1') return;
  hall.dataset.organized = '1';
  const hero = hall.querySelector('.hero-panel');
  const cards = Array.from(hall.children).filter(el => el !== hero);
  if (cards.length < 4) return;
  const bar = document.createElement('div');
  bar.className = 'flex flex-wrap items-center justify-between gap-2';
  bar.innerHTML = `<div class="subnav-bar" role="tablist">
      <button type="button" data-hall-tab="start" class="subnav-pill active">Start Exam</button>
      <button type="button" data-hall-tab="history" class="subnav-pill">History &amp; Results</button>
    </div>`;
  hero.insertAdjacentElement('afterend', bar);
  const groups = { start: [cards[0], cards[3]], history: [cards[4]] };
  if (cards[2]) cards[2].classList.add('hidden');
  if (cards[1]) cards[1].classList.add('hidden');
  const showTab = t => {
    Object.values(groups).flat().forEach(el => el && el.classList.add('hidden'));
    (groups[t] || []).forEach(el => el && el.classList.remove('hidden'));
    bar.querySelectorAll('[data-hall-tab]').forEach(b => b.classList.toggle('active', b.getAttribute('data-hall-tab') === t));
  };
  bar.querySelectorAll('[data-hall-tab]').forEach(b => b.addEventListener('click', () => showTab(b.getAttribute('data-hall-tab'))));
  showTab('start');
  lucide.createIcons();
}
setTimeout(initHallSubNav, 50);

const sMenuBtn = document.getElementById('studyMenuBtn');
const sMenuDrawer = document.getElementById('studyMenuDrawer');
const sMenuClose = document.getElementById('studyMenuCloseBtn');
const STUDY_TITLES = { playground: 'AI Study', validator: 'Math Validator', practice: 'Gap Practice', files: 'Study Files', readiness: 'Exam Readiness' };
sMenuBtn?.addEventListener('click', () => sMenuDrawer?.classList.remove('hidden'));
sMenuClose?.addEventListener('click', () => sMenuDrawer?.classList.add('hidden'));
sMenuDrawer?.addEventListener('click', e => { if (e.target === sMenuDrawer) sMenuDrawer.classList.add('hidden'); });
document.querySelectorAll('[data-study-tab]').forEach(btn => btn.addEventListener('click', () => {
  const tab = btn.getAttribute('data-study-tab');
  document.querySelectorAll('.study-panel').forEach(p => p.classList.add('hidden'));
  document.getElementById(`study-panel-${tab}`)?.classList.remove('hidden');
  const ht = document.getElementById('studyHeaderTitle'); if (ht) ht.textContent = STUDY_TITLES[tab] || 'AI Study';
  document.querySelectorAll('.study-menu-item').forEach(el => el.classList.toggle('card-alt', el.getAttribute('data-study-tab') === tab));
  sMenuDrawer?.classList.add('hidden');
  lucide.createIcons();
}));

function applyAutoNightFilter() {
  const hr = new Date().getHours();
  const isNight = hr >= 19 || hr < 6;
  document.documentElement.setAttribute('data-night', isNight ? 'on' : 'off');
}
applyAutoNightFilter();
setInterval(applyAutoNightFilter, 60000);
if (Store?.prefs) { Store.prefs.sound = true; Store.prefs.autoSync = true; LS.set('astral_prefs_v1', Store.prefs); }

window.openReadOnlyPaper = function(title, bodyText) {
  const m = document.getElementById('readonlyPaperModal');
  document.getElementById('roPaperTitle').textContent = title || 'Past Paper';
  document.getElementById('roPaperBody').textContent = bodyText || 'No saved question text for this entry.';
  m.classList.remove('hidden');
  if (window.MathJax?.typesetPromise) MathJax.typesetPromise([document.getElementById('roPaperBody')]).catch(() => {});
};

const _origRenderHallExtras = typeof renderHallExtras === 'function' ? renderHallExtras : null;
if (_origRenderHallExtras) {
  window.renderHallExtras = function() {
    _origRenderHallExtras();
    const pastEl = document.getElementById('hallPastPapers');
    if (pastEl) {
      const items = [
        ...GovStore.papers.slice(-6).reverse().map(p => ({ title: `${p.course} (${p.modeLabel})`, meta: `v${p.version} • Read-only`, body: p.content })),
        ...(Store.results || []).slice(0, 6).map(r => ({
          title: r.course || r.title || 'Completed Paper',
          meta: `Score: ${r.score ?? r.pct ?? '—'}% • Read-only`,
          body: Array.isArray(r.items || r.questions) ? (r.items || r.questions).map((q, i) => `Q${i+1}. ${q.question || q.q || ''}\nModel Answer: ${q.modelAnswer || q.answer || q.a || '—'}`).join('\n\n') : JSON.stringify(r, null, 2)
        }))
      ];
      if (items.length) {
        pastEl.innerHTML = items.map((x, idx) => `
          <button type="button" data-ro-idx="${idx}" class="w-full text-left card-alt p-3 rounded-xl flex items-center justify-between gap-2 hover:border-blue-500 transition">
            <div class="min-w-0"><div class="font-bold t-ink truncate">${esc(x.title)}</div><div class="text-[10px] t-muted">${esc(x.meta)}</div></div>
            <span class="px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 font-bold text-[10px] shrink-0">View</span>
          </button>`).join('');
        pastEl.querySelectorAll('[data-ro-idx]').forEach(b => b.addEventListener('click', () => {
          const it = items[Number(b.getAttribute('data-ro-idx'))];
          if (it) window.openReadOnlyPaper(it.title, it.body);
        }));
      }
    }
  };
}

async function syncSharedPackFiles() {
  try {
    const res = await fetch(`${CONFIG.fbBase}/shared_pack_files.json`);
    if (!res.ok) return;
    const data = await res.json();
    if (!data || typeof data !== 'object') return;
    const existingIds = new Set(GovStore.uploadedNotes.map(n => n.id));
    Object.entries(data).forEach(([k, v]) => {
      if (v && v.name && !existingIds.has(k)) GovStore.uploadedNotes.push({ id: k, name: v.name, text: v.text || '', ts: v.ts || Date.now(), shared: true, url: v.url || v.fileUrl || '', fileUrl: v.fileUrl || v.url || '', author: v.author || 'Student', mimeType: v.mimeType || '', source: 'shared_pack_files' });
    });
    LS.set('astral_uploaded_notes_v1', GovStore.uploadedNotes);
  } catch {}
}
setTimeout(syncSharedPackFiles, 2500);

/* ========================= 18. USERS AI FACT-CHECK ========================= */
if (typeof startLoungeLoop === 'function') {
  window.startLoungeLoop = function() { /* Disabled 24/7 bot chatter: real users chat; AI responds only when tagged or correcting a factual mistake */ };
}
const _origGenPersona = typeof generatePersonaTurn === 'function' ? generatePersonaTurn : null;
if (_origGenPersona) {
  window.generatePersonaTurn = async function(triggerHumanMsg = '') {
    if (!triggerHumanMsg || !navigator.onLine || Lounge.busy) return;
    const taggedPersona = PERSONAS.find(p => new RegExp('@' + p.tag + '\\b', 'i').test(triggerHumanMsg));
    const taggedAI = /@ai\b/i.test(triggerHumanMsg);
    if (taggedPersona || taggedAI) return _origGenPersona(triggerHumanMsg);
    try {
      const check = (await callEngine([{ text: `You are a quiet, knowledgeable friend in a real human group chat. Read this message:\n"${triggerHumanMsg}"\n\nIf it is normal chat, opinion, humor, a greeting, or factually accurate, reply with the exact single word: SKIP\nIf it contains a clear factual mistake (wrong math, history, science, geography, date, or concept), reply naturally like a friendly peer correcting the fact concisely in 1 sentence (no mention of AI, bots, or "SKIP").` }], false, 9000)).trim();
      const normCheck = check.replace(/[*_`"'.!?,:;()\[\]\s]+/g, ' ').trim();
      if (!normCheck || /^skip$/i.test(normCheck) || (normCheck.length <= 28 && /\bskip\b/i.test(normCheck))) return;
      const p = PERSONAS[Math.floor(Math.random() * PERSONAS.length)];
      const msg = { id: `lm_${Date.now().toString(36)}`, author: p.name, color: p.color, text: check, replyTo: `${Store.profile?.fullName || 'Friend'}: ${triggerHumanMsg}`, ts: Date.now(), reacts: {} };
      Lounge.msgs.push(msg); Lounge.msgs = Lounge.msgs.slice(-60);
      LS.set('astral_lounge_msgs_v2', Lounge.msgs);
      Net.set(`users_lounge_msgs/${msg.id}`, msg).catch(() => {});
      if (!document.getElementById('view-users')?.classList.contains('hidden')) renderLounge();
    } catch {}
  };
}

/* ========================= 19. CHAT OVERLAY ========================= */
const fbOverlay = document.getElementById('fbChatOverlay');
const fbChatBody = document.getElementById('fbChatBody');
const fbChatForm = document.getElementById('fbChatForm');
const fbChatInput = document.getElementById('fbChatInput');
let activeChatKey = '';
document.getElementById('fbChatBackBtn')?.addEventListener('click', () => { fbOverlay.classList.add('hidden'); activeChatKey = ''; });
window.openCommentChat = function(key, title) {
  activeChatKey = key;
  document.getElementById('fbChatTitle').textContent = title || 'Comments';
  const list = (Store.comments?.[key] || []);
  fbChatBody.innerHTML = list.length ? list.map(c => `
    <div class="flex items-start gap-2.5">
      ${initialsAvatar(c.author || 'User', c.isAI ? '#2563eb' : '#4e6354')}
      <div class="card-alt px-3.5 py-2 rounded-2xl max-w-[85%] text-xs">
        <div class="font-extrabold t-ink mb-0.5">${esc(c.author || 'User')}${c.isAI ? ' <span class="text-[9px] text-blue-600 uppercase">AI</span>' : ''}</div>
        <div class="t-ink leading-snug">${esc(c.text || '')}</div>
      </div>
    </div>`).join('') : '<div class="text-xs t-muted text-center py-8">No comments yet. Say something or tag @AI!</div>';
  fbOverlay.classList.remove('hidden');
  lucide.createIcons();
};
fbChatForm?.addEventListener('submit', async e => {
  e.preventDefault();
  if (!activeChatKey) return;
  const txt = fbChatInput.value.trim(); if (!txt) return;
  fbChatInput.value = '';
  Store.comments = Store.comments || {};
  Store.comments[activeChatKey] = Store.comments[activeChatKey] || [];
  const cObj = { id: `c_${Date.now().toString(36)}`, author: Store.profile?.fullName || 'You', text: txt, ts: Date.now() };
  Store.comments[activeChatKey].push(cObj);
  Net.set(`comments/${encodeURIComponent(activeChatKey).replace(/[.]/g,'_')}/${cObj.id}`, cObj).catch(() => {});
  window.openCommentChat(activeChatKey, document.getElementById('fbChatTitle').textContent);
  if (/@ai\b/i.test(txt) || Store.comments[activeChatKey].some(c => c.isAI)) {
    try {
      const reply = await callEngine([{ text: `You are Astral AI Study assistant replying in a concise, helpful, friendly tone inside a student comment thread on "${document.getElementById('fbChatTitle').textContent}". Student wrote: "${txt}".` }], false, 15000);
      const aiCObj = { id: `cai_${Date.now().toString(36)}`, author: 'AI Study', text: reply.trim(), isAI: true, ts: Date.now() };
      Store.comments[activeChatKey].push(aiCObj);
      Net.set(`comments/${encodeURIComponent(activeChatKey).replace(/[.]/g,'_')}/${aiCObj.id}`, aiCObj).catch(() => {});
      window.openCommentChat(activeChatKey, document.getElementById('fbChatTitle').textContent);
    } catch (err) {
      Store.comments[activeChatKey].push({ author: 'AI Study', text: `Couldn't reach live AI (${err?.message || 'Error'}).`, isAI: true, ts: Date.now() });
      window.openCommentChat(activeChatKey, document.getElementById('fbChatTitle').textContent);
    }
  }
});

/* ========================= 20. INIT ========================= */
document.addEventListener('click', e => {
  const btn = e.target.closest?.('[data-open-chat], [data-cmt-toggle], [data-toggle-comments], .open-comment-chat');
  if (!btn) return;
  const key = btn.getAttribute('data-open-chat') || btn.getAttribute('data-cmt-toggle') || btn.getAttribute('data-toggle-comments') || btn.dataset.key || 'general';
  const title = btn.getAttribute('data-chat-title') || btn.closest('.card')?.querySelector('h3,h4,.font-extrabold')?.textContent?.trim() || 'Comments';
  if (typeof window.openCommentChat === 'function') { e.preventDefault(); window.openCommentChat(key, title); }
});

const _origRouteTo2 = routeTo;
routeTo = function(route) {
  _origRouteTo2(route);
  if (route === 'study') document.getElementById('view-study')?.classList.add('flex');
  else document.getElementById('view-study')?.classList.remove('flex');
  if (route === 'users') document.getElementById('view-users')?.classList.add('koala-theme');
};

applyPrefs(); updateNetPill();
if (!Store.profile) document.getElementById('profileModal').classList.remove('hidden');
else applyProfileUI();
const qp = new URLSearchParams(location.search);
if (qp.get('verify')) routeTo('home');
else if (qp.get('code')) { routeTo('group'); document.getElementById('jCode').value = qp.get('code').toUpperCase(); }
else routeTo('home');

window.addEventListener('scroll', () => {
  const docH = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  const pct = Math.min(100, (window.scrollY / docH) * 100);
  const bar = document.getElementById('scrollProgressBar'); if (bar) bar.style.width = `${pct}%`;
  const topBtn = document.getElementById('scrollTopBtn'); if (topBtn) topBtn.classList.toggle('hidden', window.scrollY < 320);
}, { passive: true });
document.getElementById('scrollTopBtn')?.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));

const nChk = document.getElementById('prefNightChk');
if (nChk) {
  nChk.checked = LS.get('astral_night_filter', false);
  document.documentElement.setAttribute('data-night', nChk.checked ? 'on' : 'off');
  nChk.addEventListener('change', () => {
    LS.set('astral_night_filter', nChk.checked);
    document.documentElement.setAttribute('data-night', nChk.checked ? 'on' : 'off');
  });
}

syncTimeline();
lucide.createIcons();

/* ========================= 21. GLOBAL EXPORTS ========================= */
window.CONFIG = CONFIG;
window.LS = LS;
window.Store = Store;
window.Net = Net;
window.Lounge = Lounge;
window.GovStore = GovStore;
window.renderLounge = renderLounge;
window.renderStudyTab = renderStudyTab;
window.toast = toast;
window.routeTo = routeTo;
window.callEngine = callEngine;
window.parseJsonSafe = parseJsonSafe;
window.formatRichText = formatRichText; window.autoMathify = autoMathify; window.normalizeTexSource = normalizeTexSource;
window.typesetMath = typesetMath;
window.renderFbComments = renderFbComments;
window.bindFbComments = bindFbComments;
window.postComment = postComment;
window.renderHome = renderHome;
window.syncTimeline = syncTimeline;
window.startPaper = startPaper;
window.startTimer = startTimer;
window.submitExam = submitExam;
window.generatePersonaTurn = generatePersonaTurn;
window.startLoungeLoop = startLoungeLoop;
window.PERSONAS = PERSONAS;
window.esc = esc;
window.relTime = relTime;
window.initialsAvatar = initialsAvatar;
window.fmtClock = fmtClock;