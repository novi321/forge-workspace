/* =========================================================================
   ASTRAL EXAM HUB — MODULES (Massive Upgrade Layer)
   Feed · Files Library · Study Packs · AI Study Organisation · Users Lounge ·
   Strict Timers · Speed · Direct Messages · Math Sweep
   ========================================================================= */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const Snd = n => { try { window.AstralSound?.play(n); } catch {} };
  const hap = ms => { try { navigator.vibrate?.(ms); } catch {} };
  const esc = window.esc || (s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const LS2 = window.LS || { get: (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
  const toast2 = (m, t = 'info') => { try { window.toast ? window.toast(m, t) : toast(m, t); } catch {} };
  const myName = () => window.Store?.profile?.fullName || 'Learner';
  const myPhoto = () => window.Store?.profile?.photoUrl || '';
  const relTime = window.relTime || (ts => new Date(ts).toLocaleDateString());
  const initials = (name, color = '#2563eb', photo = '') => {
    try { if (typeof window.initialsAvatar === 'function') return window.initialsAvatar(name, color, photo); } catch {}
    const ini = String(name || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();
    return photo ? `<img src="${photo}" class="w-8 h-8 rounded-full object-cover shrink-0" alt="" />` : `<span class="w-8 h-8 rounded-full text-white text-[11px] font-extrabold flex items-center justify-center shrink-0" style="background:${color}">${esc(ini)}</span>`;
  };
  const uid = p => `${p}_${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
  const PALS = [['#0a1428', '#1e3a8a'], ['#14532d', '#047857'], ['#7c2d12', '#b45309'], ['#4c1d95', '#6d28d9'], ['#831843', '#be185d'], ['#134e4a', '#0f766e']];
  const palFor = seed => PALS[[...String(seed)].reduce((a, c) => a + c.charCodeAt(0), 0) % PALS.length];

  /* ================= 1. KEYBOARD-AWARE COMPOSERS ================= */
  const composerRoots = ['#loungeForm', '#studyChatForm', '#fbChatForm'];
  let __lastInnerH = innerHeight;
  function pinComposers() {
    const vv = window.visualViewport;
    let kbH = vv ? Math.max(0, innerHeight - vv.height - (vv.offsetTop || 0)) : 0;
    if (!vv && innerHeight < __lastInnerH - 80) kbH = Math.max(kbH, __lastInnerH - innerHeight);
    if (vv) __lastInnerH = Math.max(__lastInnerH, innerHeight);
    document.documentElement.style.setProperty('--kb-h', kbH + 'px');
    document.documentElement.style.setProperty('--kb-offset', kbH + 'px');
    document.documentElement.classList.toggle('kb-open', kbH > 80);
    document.body?.classList.toggle('kb-open', kbH > 120);
    const ae = document.activeElement;
    if (ae && /INPUT|TEXTAREA/.test(ae.tagName)) {
      const form = ae.closest('form') || ae.closest('[data-fb-form], .fb-composer')?.closest('form, div');
      if (form) form.scrollIntoView({ block: 'end', behavior: 'auto' });
    }
  }
  if (window.visualViewport) {
    visualViewport.addEventListener('resize', pinComposers, { passive: true });
    visualViewport.addEventListener('scroll', pinComposers, { passive: true });
  }
  document.addEventListener('focusin', e => {
    const t = e.target;
    if (/INPUT|TEXTAREA/.test(t.tagName)) {
      t.closest('form')?.classList.add('composer-active');
      setTimeout(pinComposers, 60); setTimeout(pinComposers, 320);
    }
  });
  document.addEventListener('focusout', e => { e.target.closest?.('form')?.classList.remove('composer-active'); setTimeout(pinComposers, 120); });
  window.addEventListener('resize', pinComposers, { passive: true });
  window.addEventListener('orientationchange', () => { __lastInnerH = innerHeight; setTimeout(pinComposers, 120); setTimeout(pinComposers, 450); }, { passive: true });
  document.addEventListener('focusin', e => {
    const t = e.target; if (!/INPUT|TEXTAREA/.test(t.tagName || '')) return;
    [80, 250, 550].forEach(ms => setTimeout(() => { try { t.scrollIntoView({ block: 'center', behavior: 'auto' }); } catch {} pinComposers(); }, ms));
  });

  /* ================= 2. INSTANT NAVIGATION ================= */
  const renderedOnce = new Set();
  const _routeTo = window.routeTo;
  if (typeof _routeTo === 'function') {
    window.routeTo = function (route) {
      const t0 = performance.now();
      try { _routeTo(route); } catch {}
      if (route === 'home') renderedOnce.add('home');
      if (route === 'study') renderedOnce.add('study');
      const dt = performance.now() - t0;
      if (dt > 120) console.debug('[Astral] route', route, Math.round(dt) + 'ms');
    };
  }

  /* ================= 3. HOME FEED (Facebook-style) ================= */
  const FB = { posts: LS2.get('astral_fb_posts_v1', []), loading: false };
  let __renderingFeed = false;

  function examTypeLabel() {
    const p = window.Store?.profile || {};
    const sem = window.Store?.sem || 'Semester 1';
    const mode = window.Store?.mode === 'cat' ? 'CAT' : 'End-Semester Exam';
    return `${p.institution || 'University of Nairobi'} • ${sem} • ${mode}`;
  }
  function focusAreas() {
    const w = window.Store?.weaknesses || [];
    return [...new Set(w.map(x => x.subject || x.topic).filter(Boolean))].slice(0, 6);
  }
  async function syncFeedPosts() {
    if (!navigator.onLine || FB.loading) return;
    FB.loading = true;
    try {
      const [posts, files] = await Promise.all([
        window.Net?.get('timeline_posts').catch(() => null),
        window.Net?.get('shared_pack_files').catch(() => null)
      ]);
      if (posts && typeof posts === 'object') {
        FB.posts = Object.values(posts).filter(p => p && p.id && p.text).sort((a, b) => (b.ts || 0) - (a.ts || 0)).slice(0, 60);
        LS2.set('astral_fb_posts_v1', FB.posts);
      }
      if (files && typeof files === 'object') {
        const remote = Object.values(files).filter(f => f && f.id);
        const local = window.GovStore?.uploadedNotes || [];
        const byId = new Map(local.map(n => [n.id, n]));
        remote.forEach(n => byId.set(n.id, n));
        if (window.GovStore) {
          window.GovStore.uploadedNotes = [...byId.values()].sort((a, b) => (b.ts || 0) - (a.ts || 0));
          LS2.set('astral_uploaded_notes_v1', window.GovStore.uploadedNotes);
        }
      }
    } catch {}
    FB.loading = false;
  }
  function likePost(id) {
    const p = FB.posts.find(x => x.id === id); if (!p) return;
    p.likedByMe = !p.likedByMe;
    p.likes = Math.max(0, Number(p.likes || 0) + (p.likedByMe ? 1 : -1));
    LS2.set('astral_fb_posts_v1', FB.posts);
    window.Net?.patch(`timeline_posts/${id}`, { likes: p.likes }).catch(() => {});
    renderFeedOnly();
    Snd(p.likedByMe ? 'pop' : 'click');
  }
  function postToFeed(text, kind, extra = {}) {
    const entry = { id: uid(kind === 'question' ? 'pq' : 'pp'), author: myName(), text: (text || '').trim(), kind: kind === 'question' ? 'question' : (extra.kind || 'post'), ts: Date.now(), likes: 0, photoUrl: myPhoto(), ...extra };
    FB.posts.unshift(entry); FB.posts = FB.posts.slice(0, 60);
    LS2.set('astral_fb_posts_v1', FB.posts);
    window.Net?.set(`timeline_posts/${entry.id}`, entry).catch(() => {});
    if (entry.kind === 'question') {
      const q = { id: entry.id, question: entry.text, topic: 'Community Question', directAnswer: '', ts: entry.ts, author: entry.author };
      window.Net?.set(`timeline_questions/${entry.id}`, q).catch(() => {});
    }
    renderFeedOnly();
    Snd('send'); hap(12);
    toast2(kind === 'question' ? 'Question posted to everyone' : 'Posted to everyone', 'success');
  }
  function feedPostHtml(p) {
    const isQ = p.kind === 'question' || p.question;
    const body = p.text || p.question || '';
    const cmts = Object.values(window.Store?.comments?.[`fp_${p.id}`] || {}).sort((a, b) => (a.ts || 0) - (b.ts || 0));
    const open = Boolean(window.Store?.openComments?.[`fp_${p.id}`]);
    return `<article class="card p-4 space-y-3" data-fp-card="${esc(p.id)}">
      <div class="flex items-start gap-2.5">
        ${initials(p.author, '#2563eb', p.author === myName() ? myPhoto() : (p.photoUrl || ''))}
        <div class="flex-1 min-w-0">
          <div class="flex flex-wrap items-center gap-1.5">
            <button type="button" data-fp-author="${esc(p.author)}" class="text-sm font-extrabold t-ink hover:underline">${esc(p.author)}</button>
            ${isQ ? '<span class="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[9px] font-extrabold uppercase">Question</span>' : '<span class="px-2 py-0.5 rounded-full card-alt text-[9px] font-extrabold uppercase t-muted">Post</span>'}
          </div>
          <div class="text-[11px] t-muted">${relTime(p.ts)} • ${esc(examTypeLabel())}</div>
        </div>
      </div>
      <div class="text-[15px] leading-relaxed t-ink whitespace-pre-wrap math-content">${window.formatRichText ? window.formatRichText(body) : esc(body)}</div>
      ${(p.imageUrl || p.photoPostUrl) ? `<div class="space-y-2"><button type="button" data-fp-viewphoto="${esc(p.id)}" class="block w-full text-left"><img src="${esc(p.imageUrl || p.photoPostUrl)}" alt="Post photo" class="w-full max-h-96 object-cover rounded-xl border" loading="lazy" /></button><div class="flex flex-wrap gap-2"><button type="button" data-fp-dlphoto="${esc(p.id)}" class="btn-primary px-3 py-1.5 text-xs inline-flex items-center gap-1.5"><i data-lucide="download" class="w-3.5 h-3.5"></i> Download photo (original)</button><button type="button" data-fp-viewphoto="${esc(p.id)}" class="px-3 py-1.5 text-xs font-bold card-alt inline-flex items-center gap-1.5"><i data-lucide="eye" class="w-3.5 h-3.5"></i> SRC VIEWBOX</button></div></div>` : ''}
      ${(p.fileUrl || p.url) && p.kind !== 'photo' ? `<div class="card-alt p-3 flex items-center gap-3"><i data-lucide="file-text" class="w-6 h-6 shrink-0" style="color:var(--brand-ink)"></i><div class="flex-1 min-w-0"><div class="text-xs font-extrabold t-ink truncate">${esc(p.fileName || 'Attachment')}</div><div class="text-[10px] t-muted">Original file • Study Packs library</div></div><button type="button" data-fp-dlfile="${esc(p.id)}" class="btn-primary px-3 py-1.5 text-xs inline-flex items-center gap-1.5 shrink-0"><i data-lucide="download" class="w-3.5 h-3.5"></i> Original</button></div>` : ''}
      <div class="flex items-center gap-4 pt-2 border-t text-xs font-bold" style="border-color: var(--border)">
        <button type="button" data-fp-like="${esc(p.id)}" class="inline-flex items-center gap-1.5 ${p.likedByMe ? 'text-blue-600' : 't-muted hover:text-blue-600'}"><i data-lucide="thumbs-up" class="w-4 h-4"></i> Like${p.likes ? ` (${p.likes})` : ''}</button>
        <button type="button" data-fp-comment="${esc(p.id)}" class="inline-flex items-center gap-1.5 t-muted hover:text-blue-600"><i data-lucide="message-square" class="w-4 h-4"></i> Comment${cmts.length ? ` (${cmts.length})` : ''}</button>
        ${isQ ? `<button type="button" data-fp-solve="${esc(p.id)}" class="inline-flex items-center gap-1.5 t-muted hover:text-emerald-600"><i data-lucide="sparkles" class="w-4 h-4"></i> AI Solve</button>` : ''}
      </div>
      <div data-fp-comments="${esc(p.id)}" class="${open ? '' : 'hidden'} pt-1"></div>
    </article>`;
  }
  document.addEventListener('click', async e => {
    const vp = e.target.closest?.('[data-fp-viewphoto]'); const dp = e.target.closest?.('[data-fp-dlphoto]'); const df = e.target.closest?.('[data-fp-dlfile]');
    const post = id => FB.posts.find(x => x.id === id);
    if (vp) { const p = post(vp.getAttribute('data-fp-viewphoto')); const u = p?.imageUrl || p?.photoPostUrl; if (u) window.AstralFiles?.openSrcViewbox(u, p.fileName || p.imageUrl?.split('/').pop() || 'photo.jpg', 'image'); }
    if (dp) { const p = post(dp.getAttribute('data-fp-dlphoto')); const u = p?.imageUrl || p?.photoPostUrl; if (u) { window.AstralFiles?.downloadOriginal(u, p.fileName || 'photo.jpg'); toast2('Downloading original photo…', 'success'); } }
    if (df) { const p = post(df.getAttribute('data-fp-dlfile')); const u = p?.fileUrl || p?.url; if (u) { window.AstralFiles?.downloadOriginal(u, p.fileName || 'file'); toast2('Downloading original file…', 'success'); } }
  }, true);

  function renderFeedOnly() {
    if (__renderingFeed) return;
    __renderingFeed = true;
    try {
      const box = $('#homeFeedContainer'); if (!box) return;
      const posts = FB.posts;
      const legacy = (window.Store?.homeFeed || []).filter(it => it && it.question).slice(0, 12);
      const legacyHtml = legacy.map((it, idx) => {
        const qid = it.id || `q_${idx}`;
        const cmts = Object.values(window.Store?.comments?.[qid] || {}).sort((a, b) => (a.ts || 0) - (b.ts || 0));
        const open = Boolean(window.Store?.openComments?.[qid]);
        return `<article class="card p-4 space-y-2.5" data-q-card="${esc(qid)}">
          <div class="flex items-center justify-between gap-2">
            <span class="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[9px] font-extrabold uppercase">${esc(it.topic || 'Revision')}</span>
            <span class="text-[10px] t-muted font-bold">Your revision</span>
          </div>
          <div class="text-[15px] leading-relaxed t-ink whitespace-pre-wrap math-content">${window.formatRichText ? window.formatRichText(it.question) : esc(it.question)}</div>
          ${(it.directAnswer || it.solution) ? `<div class="card-alt p-3 text-sm t-ink"><span class="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 block mb-1">Direct Answer</span>${esc(it.directAnswer || it.solution)}</div>` : ''}
          <div class="flex items-center gap-4 pt-2 border-t text-xs font-bold" style="border-color: var(--border)">
            <button type="button" data-qcmt2="${esc(qid)}" class="inline-flex items-center gap-1.5 t-muted hover:text-blue-600"><i data-lucide="message-square" class="w-4 h-4"></i> Comments${cmts.length ? ` (${cmts.length})` : ''}</button>
          </div>
          <div data-q-comments="${esc(qid)}" class="${open ? '' : 'hidden'} pt-1"></div>
        </article>`;
      }).join('');
      if (!posts.length && !legacy.length) {
        box.innerHTML = `<div class="card p-6 text-center"><div class="text-sm font-extrabold t-ink">Your feed is quiet</div><p class="text-xs t-muted mt-1">Post the first question or update above — everyone signed in can see and answer it.</p></div>`;
      } else {
        box.innerHTML = posts.map(feedPostHtml).join('') + legacyHtml;
      }
      $$('[data-fp-comments]', box).forEach(el => {
        const id = el.getAttribute('data-fp-comments');
        const cmts = Object.values(window.Store?.comments?.[`fp_${id}`] || {}).sort((a, b) => (a.ts || 0) - (b.ts || 0));
        if (el.classList.contains('hidden')) return;
        el.innerHTML = window.renderFbComments ? window.renderFbComments(`fp_${id}`, cmts, 'Write a comment…') : '';
      });
      $$('[data-q-comments]', box).forEach(el => {
        const id = el.getAttribute('data-q-comments');
        const cmts = Object.values(window.Store?.comments?.[id] || {}).sort((a, b) => (a.ts || 0) - (b.ts || 0));
        if (el.classList.contains('hidden')) return;
        el.innerHTML = window.renderFbComments ? window.renderFbComments(id, cmts, 'Write a comment… (tag @AI for help)') : '';
      });
      bindFeedActions(box);
      bindLegacyCards(box);
      try { window.lucide?.createIcons(); } catch {}
      try { window.typesetMath?.(box); } catch {}
    } finally { __renderingFeed = false; }
  }

  function bindLegacyCards(box) {
    $$('[data-qcmt2]', box).forEach(b => b.onclick = () => {
      const id = b.getAttribute('data-qcmt2');
      if (window.Store) { window.Store.openComments = window.Store.openComments || {}; window.Store.openComments[id] = !window.Store.openComments[id]; }
      const el = $(`[data-q-comments="${CSS.escape(id)}"]`, box);
      if (el) {
        el.classList.toggle('hidden');
        if (!el.classList.contains('hidden')) {
          const cmts = Object.values(window.Store?.comments?.[id] || {}).sort((a, b) => (a.ts || 0) - (b.ts || 0));
          el.innerHTML = window.renderFbComments ? window.renderFbComments(id, cmts, 'Write a comment… (tag @AI for help)') : '';
          bindThreadFast(el, id);
          try { window.lucide?.createIcons(); } catch {}
          el.querySelector('input[name="txt"]')?.focus();
        }
      }
      Snd('click');
    });
  }
  function bindFeedActions(box) {
    $$('[data-fp-like]', box).forEach(b => b.onclick = () => likePost(b.getAttribute('data-fp-like')));
    $$('[data-fp-comment]', box).forEach(b => b.onclick = () => {
      const id = b.getAttribute('data-fp-comment'), k = `fp_${id}`;
      if (window.Store) { window.Store.openComments = window.Store.openComments || {}; window.Store.openComments[k] = !window.Store.openComments[k]; }
      const el = $(`[data-fp-comments="${CSS.escape(id)}"]`, box);
      if (el) {
        el.classList.toggle('hidden');
        if (!el.classList.contains('hidden')) {
          const cmts = Object.values(window.Store?.comments?.[k] || {}).sort((a, b) => (a.ts || 0) - (b.ts || 0));
          el.innerHTML = window.renderFbComments ? window.renderFbComments(k, cmts, 'Write a comment…') : '';
          bindThreadFast(el, k);
          try { window.lucide?.createIcons(); } catch {}
          el.querySelector('input[name="txt"]')?.focus();
        }
      }
      Snd('click');
    });
    $$('[data-fp-author]', box).forEach(b => b.onclick = () => { toast2(`${b.getAttribute('data-fp-author')} — member profile`, 'info'); });
    $$('[data-fp-solve]', box).forEach(b => b.onclick = async () => {
      const p = FB.posts.find(x => x.id === b.getAttribute('data-fp-solve')); if (!p) return;
      b.disabled = true; const old = b.innerHTML; b.innerHTML = 'Solving…';
      try {
        const ans = (await window.callEngine?.([{ text: `Solve this university question clearly for a student. Use LaTeX for math.\nQuestion: ${p.text || p.question}` }], false, 20000) || '').trim();
        if (ans) {
          const key = `fp_${p.id}`;
          const cid = uid('c');
          const entry = { id: cid, author: 'Study Assistant', text: ans, parentId: '', ts: Date.now(), isReply: true, likes: 0, reacts: {} };
          window.Store.comments = window.Store.comments || {};
          window.Store.comments[key] = window.Store.comments[key] || {};
          window.Store.comments[key][cid] = entry;
          LS2.set('astral_comments_v1', window.Store.comments);
          window.Net?.set(`timeline_comments/${key}/${cid}`, entry).catch(() => {});
          window.Store.openComments[key] = true;
          renderFeedOnly();
        }
      } catch { toast2('AI could not reach the server — try again.', 'error'); }
      finally { b.disabled = false; b.innerHTML = old; }
    });
  }

  function bindThreadFast(root, key) {
    $$('[data-fb-form]', root).forEach(f => {
      if (f.__bound) return; f.__bound = true;
      f.addEventListener('submit', async e => {
        e.preventDefault();
        const txt = f.txt.value.trim(); if (!txt) return;
        const parentId = f.dataset.parentId || '';
        delete f.dataset.parentId; f.txt.value = '';
        const cid = uid('c');
        const entry = { id: cid, author: myName(), text: txt, parentId, ts: Date.now(), isReply: false, likes: 0, reacts: {} };
        window.Store.comments = window.Store.comments || {};
        window.Store.comments[key] = window.Store.comments[key] || {};
        window.Store.comments[key][cid] = entry;
        LS2.set('astral_comments_v1', window.Store.comments);
        window.Net?.set(`timeline_comments/${key}/${cid}`, entry).catch(() => {});
        Snd('send');
        const cmts = Object.values(window.Store.comments[key] || {}).sort((a, b) => (a.ts || 0) - (b.ts || 0));
        const tmp = document.createElement('div');
        tmp.innerHTML = window.renderFbComments ? window.renderFbComments(key, cmts, 'Write a comment…') : '';
        const fresh = tmp.firstElementChild;
        if (fresh) { root.replaceChildren(...fresh.children); bindThreadFast(root, key); try { window.lucide?.createIcons(); } catch {} }
        if (/@ai\b/i.test(txt) && navigator.onLine) {
          setTimeout(async () => {
            try {
              const ans = (await window.callEngine?.([{ text: `Reply helpfully and concisely to this student comment. LaTeX for math.\nComment: ${txt}` }], false, 16000) || '').trim();
              if (!ans) return;
              const rid = uid('r');
              const rep = { id: rid, author: 'Study Assistant', text: ans, parentId: cid, ts: Date.now(), isReply: true, likes: 0, reacts: {} };
              window.Store.comments[key][rid] = rep;
              LS2.set('astral_comments_v1', window.Store.comments);
              window.Net?.set(`timeline_comments/${key}/${rid}`, rep).catch(() => {});
              const cmts2 = Object.values(window.Store.comments[key]).sort((a, b) => (a.ts || 0) - (b.ts || 0));
              const tmp2 = document.createElement('div');
              tmp2.innerHTML = window.renderFbComments ? window.renderFbComments(key, cmts2, 'Write a comment…') : '';
              const fresh2 = tmp2.firstElementChild;
              if (fresh2) { root.replaceChildren(...fresh2.children); bindThreadFast(root, key); try { window.lucide?.createIcons(); } catch {} }
              Snd('receive');
            } catch {}
          }, 500);
        }
      });
    });
    $$('[data-fb-like]', root).forEach(b => {
      if (b.__bound) return; b.__bound = true;
      b.addEventListener('click', () => {
        const k = b.getAttribute('data-fb-like'), cid = b.getAttribute('data-fb-cid');
        const c = window.Store?.comments?.[k]?.[cid]; if (!c) return;
        c.likedByMe = !c.likedByMe; c.likes = Math.max(0, Number(c.likes || 0) + (c.likedByMe ? 1 : -1));
        LS2.set('astral_comments_v1', window.Store.comments);
        window.Net?.patch(`timeline_comments/${k}/${cid}`, { likes: c.likes }).catch(() => {});
        b.textContent = `Like${c.likes ? ` (${c.likes})` : ''}`;
        b.classList.toggle('text-blue-600', c.likedByMe);
        Snd('pop');
      });
    });
    $$('[data-fb-reply]', root).forEach(b => {
      if (b.__bound) return; b.__bound = true;
      b.addEventListener('click', () => {
        const k = b.getAttribute('data-fb-reply');
        const form = root.querySelector(`[data-fb-form="${k}"]`) || document.querySelector(`[data-fb-form="${k}"]`);
        if (form) { form.dataset.parentId = b.getAttribute('data-fb-parent'); form.txt.value = `@${b.getAttribute('data-fb-author')} `; form.txt.focus(); }
      });
    });
  }

  function refreshThread(key) {
    const cmts = Object.values(window.Store?.comments?.[key] || {}).sort((a, b) => (a.ts || 0) - (b.ts || 0));
    $$(`[data-fb-form="${CSS.escape(key)}"]`).forEach(f => {
      const root = f.closest('[data-fp-comments], [data-q-comments]') || f.closest('[data-fp-card], [data-q-card], .card');
      const host = root?.querySelector?.('[data-fp-comments], [data-q-comments]') || root;
      if (!host || !window.renderFbComments) return;
      const tmp = document.createElement('div');
      tmp.innerHTML = window.renderFbComments(key, cmts, 'Write a comment…');
      const fresh = tmp.firstElementChild;
      if (fresh) { host.replaceChildren(...fresh.children); bindThreadFast(host, key); try { window.lucide?.createIcons(); } catch {} }
    });
  }
  document.addEventListener('submit', e => {
    const f = e.target.closest?.('[data-fb-form]');
    if (!f) return;
    const key = f.getAttribute('data-fb-form');
    if (key.startsWith('fp_')) {
      e.stopImmediatePropagation(); e.preventDefault();
      const txt = f.txt?.value?.trim() || '';
      const parentId = f.dataset.parentId || '';
      delete f.dataset.parentId;
      if (f.txt) f.txt.value = '';
      const post = FB.posts.find(p => `fp_${p.id}` === key);
      const ctx = { question: post?.text || post?.question || '', title: post?.text || '', directAnswer: '', brief: '' };
      try { window.postComment?.(key, txt, ctx, parentId); } catch {}
      Snd('send');
      setTimeout(() => refreshThread(key), 80);
      setTimeout(() => refreshThread(key), 500);
      return;
    }
    setTimeout(() => refreshThread(key), 60);
    setTimeout(() => refreshThread(key), 400);
  }, true);
  document.addEventListener('click', e => {
    const b = e.target.closest?.('[data-fb-like], [data-fb-react]');
    if (!b) return;
    e.stopImmediatePropagation(); e.preventDefault();
    const cid = b.getAttribute('data-fb-cid') || b.getAttribute('data-fb-rcid');
    const k = b.getAttribute('data-fb-like') || b.getAttribute('data-fb-rkey');
    const c = window.Store?.comments?.[k]?.[cid]; if (!c) return;
    if (b.hasAttribute('data-fb-react')) {
      const em = b.getAttribute('data-fb-react');
      c.reacts = c.reacts || {}; c.reacts[em] = (c.reacts[em] || 0) + 1;
      LS2.set('astral_comments_v1', window.Store.comments);
      window.Net?.patch(`timeline_comments/${k}/${cid}/reacts`, c.reacts).catch(() => {});
      refreshThread(k);
    } else {
      c.likedByMe = !c.likedByMe; c.likes = Math.max(0, Number(c.likes || 0) + (c.likedByMe ? 1 : -1));
      LS2.set('astral_comments_v1', window.Store.comments);
      window.Net?.patch(`timeline_comments/${k}/${cid}`, { likes: c.likes }).catch(() => {});
      b.textContent = `Like${c.likes ? ` (${c.likes})` : ''}`;
      b.classList.toggle('text-blue-600', c.likedByMe);
    }
    Snd('pop');
  }, true);

  function enhanceHome() {
    const feedBox = $('#homeFeedContainer'); if (!feedBox || $('#fbComposer')) return;
    const sr = $('#homeSharedResources'); if (sr) sr.style.display = 'none';
    const weakRow = $('#homeWeakChips'); if (weakRow) weakRow.style.display = 'none';
    const timelineTitle = [...$$('#view-home h2')].find(h => /Live Revision Timeline/.test(h.textContent));
    if (timelineTitle) timelineTitle.textContent = 'Feed';
    const wrap = feedBox.parentElement;
    const composer = document.createElement('div');
    composer.id = 'fbComposer';
    composer.className = 'card p-4 space-y-3';
    composer.innerHTML = `
      <div class="flex items-start gap-2.5">
        ${initials(myName(), '#0a1428', myPhoto())}
        <div class="flex-1 min-w-0">
          <div class="text-sm font-extrabold t-ink">${esc(myName())}</div>
          <div class="text-[11px] t-muted">${esc(examTypeLabel())}</div>
        </div>
        <span class="px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase" style="background:var(--brand-soft);color:var(--brand-ink)">Everyone sees this</span>
      </div>
      <textarea id="fbPostText" rows="3" placeholder="Ask a question or share an update with all students…" class="w-full px-3.5 py-2.5 t-input text-sm resize-none"></textarea>
      <div id="fbAttachPreview" class="hidden items-center gap-2 text-xs"></div>
      <div class="flex flex-wrap items-center gap-2">
        <label class="px-3 py-2 text-xs font-bold card-alt inline-flex items-center gap-1.5 cursor-pointer" title="Photo appears only on Home and is downloadable"><i data-lucide="image" class="w-4 h-4"></i> Photo<input id="fbPhotoInput" type="file" accept="image/*" class="hidden" /></label>
        <label class="px-3 py-2 text-xs font-bold card-alt inline-flex items-center gap-1.5 cursor-pointer" title="Files go to Study Packs / Files library only"><i data-lucide="paperclip" class="w-4 h-4"></i> File<input id="fbFileInput" type="file" accept=".pdf,.doc,.docx,.txt,.md,image/*" class="hidden" /></label>
        <span id="fbAttachName" class="text-[11px] t-muted"></span>
        <button type="button" id="fbPostBtn" class="btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5"><i data-lucide="send" class="w-3.5 h-3.5"></i> Post</button>
        <button type="button" id="fbQuestionBtn" class="btn-dark px-4 py-2 text-xs inline-flex items-center gap-1.5"><i data-lucide="help-circle" class="w-3.5 h-3.5"></i> Ask Question</button>
        <span id="fbPostHint" class="text-[11px] t-muted">Questions can be solved by AI or classmates.</span>
      </div>
      <div id="aiForYou" class="pt-3 border-t space-y-2.5" style="border-color: var(--border)">
        <div class="flex items-center justify-between gap-2">
          <div class="text-xs font-extrabold t-ink flex items-center gap-1.5"><i data-lucide="sparkles" class="w-4 h-4" style="color:var(--brand-ink)"></i> AI For You — matched to your exam</div>
          <button type="button" id="aiRefreshBtn" class="text-[11px] font-bold hover:underline" style="color:var(--brand-ink)">New set</button>
        </div>
        <div id="aiForYouList" class="space-y-2"></div>
      </div>`;
    wrap.insertBefore(composer, feedBox);
    let fbPendingPhoto = null, fbPendingFile = null;
    const fbName = $('#fbAttachName');
    $('#fbPhotoInput')?.addEventListener('change', async e => {
      const f = e.target.files?.[0]; if (!f) return;
      if (fbName) fbName.textContent = 'Uploading photo…';
      try {
        fbPendingPhoto = await window.Net.uploadCloud(f, f.name);
        fbPendingFile = null;
        if (fbName) fbName.textContent = `Photo ready: ${f.name} (Home only)`;
        const pv = $('#fbAttachPreview');
        if (pv) { pv.classList.remove('hidden'); pv.classList.add('flex'); pv.innerHTML = `<img src="${esc(fbPendingPhoto)}" class="w-14 h-14 object-cover rounded-lg border" alt="" /><span class="font-bold t-ink truncate">${esc(f.name)}</span>`; }
      } catch { toast2('Photo upload failed — check connection.', 'error'); if (fbName) fbName.textContent = ''; }
      e.target.value = '';
    });
    $('#fbFileInput')?.addEventListener('change', async e => {
      const f = e.target.files?.[0]; if (!f) return;
      const isImg = /^image\//i.test(f.type || '');
      if (fbName) fbName.textContent = 'Uploading file to Study Packs…';
      try {
        const url = await window.Net.uploadRawCloud(f, f.name);
        if (isImg) { fbPendingPhoto = url; fbPendingFile = null; if (fbName) fbName.textContent = `Photo ready: ${f.name} (Home only)`; }
        else {
          fbPendingFile = { url, fileUrl: url, name: f.name, fileName: f.name, mimeType: f.type || '', size: f.size || 0 };
          fbPendingPhoto = null;
          if (fbName) fbName.textContent = `File ready: ${f.name} — will be added to Study Packs only`;
        }
      } catch { toast2('File upload failed — check connection.', 'error'); if (fbName) fbName.textContent = ''; }
      e.target.value = '';
    });
    async function fbSubmit(kind) {
      const ta = $('#fbPostText'); const t = ta.value.trim();
      if (!t && !fbPendingPhoto && !fbPendingFile) return toast2('Write something or attach a photo/file first.', 'warning');
      if (fbPendingFile) {
        let text = '';
        try { if (/\.pdf$/i.test(fbPendingFile.name) && window.pdfjsLib) { const buf = await (await fetch(fbPendingFile.url)).arrayBuffer(); const pdf = await pdfjsLib.getDocument({ data: buf }).promise; for (let i = 1; i <= Math.min(pdf.numPages, 6); i++) text += (await (await pdf.getPage(i)).getTextContent()).items.map(x => x.str).join(' ') + '\n'; } } catch {}
        const doc = { id: uid('doc'), name: fbPendingFile.name, fileName: fbPendingFile.name, url: fbPendingFile.url, fileUrl: fbPendingFile.fileUrl, mimeType: fbPendingFile.mimeType, text: (t + '\n' + text).slice(0, 18000), ts: Date.now(), author: myName(), shared: true };
        try { if (window.GovStore) { window.GovStore.uploadedNotes.unshift(doc); window.LS?.set('astral_uploaded_notes_v1', window.GovStore.uploadedNotes); } } catch {}
        window.Net?.set(`shared_pack_files/${doc.id}`, doc).catch(() => {});
        toast2('File added to Study Packs / Files library (not Home).', 'success'); Snd('success');
      } else if (fbPendingPhoto) {
        postToFeed(t || 'Shared a photo', 'post', { kind: 'photo', imageUrl: fbPendingPhoto, photoPostUrl: fbPendingPhoto });
        toast2('Photo posted on Home — downloadable from the post.', 'success');
      } else {
        postToFeed(t, kind);
      }
      ta.value = ''; fbPendingPhoto = null; fbPendingFile = null;
      if (fbName) fbName.textContent = '';
      const pv = $('#fbAttachPreview'); if (pv) { pv.classList.add('hidden'); pv.classList.remove('flex'); pv.innerHTML = ''; }
    }
    $('#fbPostBtn').onclick = () => fbSubmit('post');
    $('#fbQuestionBtn').onclick = () => fbSubmit('question');
    $('#aiRefreshBtn').onclick = () => generateAiForYou(true);
    generateAiForYou(false);
    syncFeedPosts().then(renderFeedOnly);
    try {
      window.AstralLive?.on('timeline_posts', data => {
        if (!data || typeof data !== 'object') return;
        const merged = new Map(FB.posts.map(p => [p.id, p]));
        Object.values(data).filter(p => p && p.id).forEach(p => { if (!merged.has(p.id)) merged.set(p.id, p); });
        FB.posts = [...merged.values()].sort((a, b) => (b.ts || 0) - (a.ts || 0)).slice(0, 60);
        LS2.set('astral_fb_posts_v1', FB.posts);
        if (!$('#view-home')?.classList.contains('hidden')) renderFeedOnly();
      });
    } catch {}
  }

  let aiBusy = false;
  async function generateAiForYou(force) {
    const list = $('#aiForYouList'); if (!list || aiBusy) return;
    const examKey = examTypeLabel();
    const cacheKey = `astral_ai_foryou_v2_${examKey}`;
    const cached = LS2.get(cacheKey, null);
    const today = new Date().toISOString().slice(0, 10);
    if (!force && cached && cached.date === today && cached.items?.length) { paintAiForYou(cached.items); return; }
    if (!navigator.onLine) { list.innerHTML = '<div class="text-xs t-muted">Connect to generate your AI questions.</div>'; return; }
    aiBusy = true;
    list.innerHTML = '<div class="text-xs t-muted flex items-center gap-2"><span class="w-2 h-2 rounded-full bg-blue-500 pulse-dot"></span>Preparing questions for your exam type…</div>';
    try {
      const weak = focusAreas().join(', ') || 'core syllabus topics';
      const files = (window.GovStore?.uploadedNotes || []).slice(0, 3).map(f => f.name).join(', ') || 'none uploaded yet';
      const raw = await window.callEngine?.([{ text: `Create 3 short practice questions for a student at ${examKey}. Focus areas: ${weak}. Uploaded study files: ${files}. Mix recall, application and one calculation if relevant. Return STRICT JSON: {"items":[{"q":"question","topic":"short topic","answer":"direct answer"}]}` }], true, 24000);
      const parsed = window.parseJsonSafe ? window.parseJsonSafe(raw) : JSON.parse(raw);
      const items = (parsed?.items || []).filter(i => i?.q).slice(0, 3);
      if (items.length) { LS2.set(cacheKey, { date: today, items }); paintAiForYou(items); }
      else list.innerHTML = '<div class="text-xs t-muted">No questions this time — tap New set.</div>';
    } catch { list.innerHTML = '<div class="text-xs t-muted">Could not prepare questions right now — tap New set.</div>'; }
    aiBusy = false;
  }
  function paintAiForYou(items) {
    const list = $('#aiForYouList'); if (!list) return;
    list.innerHTML = items.map((it, i) => `<div class="card-alt p-3 space-y-1.5">
      <div class="flex items-center justify-between gap-2"><span class="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[9px] font-extrabold uppercase">${esc(it.topic || 'Practice')}</span><button type="button" data-ai-show="${i}" class="text-[11px] font-bold hover:underline" style="color:var(--brand-ink)">Show answer</button></div>
      <div class="text-sm font-semibold t-ink math-content">${window.formatRichText ? window.formatRichText(it.q) : esc(it.q)}</div>
      <div data-ai-ans="${i}" class="hidden text-xs t-muted border-t pt-1.5 math-content" style="border-color: var(--border)">${window.formatRichText ? window.formatRichText(it.answer || '') : esc(it.answer || '')}</div>
    </div>`).join('');
    $$('[data-ai-show]', list).forEach(b => b.onclick = () => {
      const a = $(`[data-ai-ans="${b.getAttribute('data-ai-show')}"]`, list);
      if (a) { a.classList.toggle('hidden'); b.textContent = a.classList.contains('hidden') ? 'Show answer' : 'Hide answer'; }
    });
  }

  let homeRepaintTimer = null;
  const homeObserver = new MutationObserver(() => {
    if (__renderingFeed) return;
    const v = $('#view-home');
    if (!v || v.classList.contains('hidden')) return;
    const sr = $('#homeSharedResources'); if (sr && sr.style.display !== 'none') sr.style.display = 'none';
    const weakRow = $('#homeWeakChips'); if (weakRow && weakRow.style.display !== 'none') weakRow.style.display = 'none';
    clearTimeout(homeRepaintTimer);
    homeRepaintTimer = setTimeout(() => { try { renderFeedOnly(); } catch {} }, 30);
  });
  if ($('#view-home')) homeObserver.observe($('#view-home'), { childList: true, subtree: true });

  /* ================= 4. FILES LIBRARY ================= */
  function fileCover(f, i) {
    const pal = palFor(f.id || f.name);
    const isImg = f.isImage || /\.(png|jpe?g|webp)$/i.test(f.name || '') || (f.url && /image\/upload/.test(f.url) && !/\.pdf/i.test(f.url));
    if (f.imageUrl && !window.Store?.prefs?.lowData) return `<img src="${esc(f.imageUrl)}" class="w-full h-36 object-cover" alt="" loading="lazy" />`;
    if (f.url && isImg && !window.Store?.prefs?.lowData) return `<img src="${esc(f.url)}" class="w-full h-36 object-cover" alt="" loading="lazy" />`;
    const kind = /\.pdf$/i.test(f.name || f.url || '') ? 'PDF' : isImg ? 'PHOTO' : 'FILE';
    return `<div class="w-full h-36 p-3.5 flex flex-col" style="background:linear-gradient(150deg,${pal[0]},${pal[1]})">
      <div class="text-[8px] font-bold uppercase tracking-widest text-amber-300">${kind} • Astral Library</div>
      <div class="serif-paper text-white text-[13px] font-bold leading-snug line-clamp-4 my-auto">${esc(f.title || f.name || 'Study File')}</div>
      <div class="text-[9px] text-white/80 truncate border-t border-white/25 pt-1">${esc(f.author || f.uploadedBy || 'Student')}</div>
    </div>`;
  }
  function allFiles() {
    const fromNotes = (window.GovStore?.uploadedNotes || []).map(f => ({ ...f, title: f.name, author: f.author || 'Student', kind: 'doc' }));
    const fromRes = (window.Store?.sharedResources || []).map(f => ({ ...f, author: f.uploadedBy || f.author || 'Student', kind: 'res' }));
    const byKey = new Map();
    [...fromRes, ...fromNotes].forEach(f => {
      const k = (f.fileUrl || f.url || '') + '|' + (f.name || f.fileName || f.title || '');
      if (!byKey.has(k)) byKey.set(k, f);
    });
    return [...byKey.values()].sort((a, b) => (b.ts || 0) - (a.ts || 0));
  }
  function renderFilesLibrary() {
    const panel = $('#study-panel-files'); if (!panel) return;
    let lib = $('#filesLibrary', panel);
    if (!lib) {
      lib = document.createElement('div');
      lib.id = 'filesLibrary';
      lib.className = 'space-y-3 pt-1';
      panel.appendChild(lib);
    }
    const files = allFiles();
    lib.innerHTML = `<div class="flex items-center justify-between gap-2">
        <div class="text-xs font-extrabold t-ink">Library — shared by everyone</div>
        <button type="button" id="filesRefreshBtn" class="text-[11px] font-bold hover:underline" style="color:var(--brand-ink)">Refresh</button>
      </div>
      ${files.length ? `<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">${files.map((f, i) => `
        <div class="card overflow-hidden">
          ${fileCover(f, i)}
          <div class="p-3.5 space-y-2">
            <div class="text-sm font-extrabold t-ink leading-snug line-clamp-2">${esc(f.title || f.name || f.fileName || 'Study File')}</div>
            <div class="flex items-center gap-1.5 text-[11px] t-muted">
              <span>by</span><button type="button" data-file-author="${esc(f.author || f.uploadedBy || 'Student')}" class="font-bold hover:underline" style="color:var(--brand-ink)">${esc(f.author || f.uploadedBy || 'Student')}</button>
              <span>•</span><span>${relTime(f.ts)}</span>
            </div>
            ${(f.brief || f.text) ? `<div class="text-[11px] t-muted line-clamp-2">${esc((f.brief || f.text || '').replace(/[#*`$]/g, '').slice(0, 160))}</div>` : ''}
            <div class="flex flex-wrap gap-1.5 pt-0.5">
              <button type="button" data-file-dl="${i}" class="btn-dark px-3 py-1.5 text-[11px] inline-flex items-center gap-1"><i data-lucide="download" class="w-3.5 h-3.5"></i> Download</button>
              <button type="button" data-file-ai="${i}" class="btn-primary px-3 py-1.5 text-[11px] inline-flex items-center gap-1"><i data-lucide="sparkles" class="w-3.5 h-3.5"></i> AI Extract</button>
              <button type="button" data-file-open="${i}" class="card-alt px-3 py-1.5 text-[11px] font-bold t-ink inline-flex items-center gap-1"><i data-lucide="eye" class="w-3.5 h-3.5"></i> View</button>
            </div>
            <div data-file-ai-out="${i}" class="hidden card-alt p-3 text-xs leading-relaxed space-y-1.5"></div>
          </div>
        </div>`).join('')}</div>`
      : `<div class="card-alt p-5 text-center text-xs t-muted">No files yet. Upload a PDF, TXT or photo above — it appears here for everyone, in real time.</div>`}`;
    $('#filesRefreshBtn', lib)?.addEventListener('click', async () => { await syncFeedPosts(); renderFilesLibrary(); toast2('Files refreshed', 'success'); });
    $$('[data-file-author]', lib).forEach(b => b.onclick = () => toast2(`${b.getAttribute('data-file-author')} — member`, 'info'));
    $$('[data-file-open]', lib).forEach(b => b.onclick = () => openFileViewer(files[Number(b.getAttribute('data-file-open'))]));
    $$('[data-file-dl]', lib).forEach(b => b.onclick = () => openDownloadSheet(files[Number(b.getAttribute('data-file-dl'))]));
    $$('[data-file-ai]', lib).forEach(b => b.onclick = () => extractFromFile(files[Number(b.getAttribute('data-file-ai'))], Number(b.getAttribute('data-file-ai')), lib));
    try { window.lucide?.createIcons(); } catch {}
  }
  function fileTextOf(f) { return String(f?.text || f?.brief || f?.insights || '').trim(); }
  async function extractFromFile(f, idx, lib) {
    const out = $(`[data-file-ai-out="${idx}"]`, lib); if (!out) return;
    out.classList.remove('hidden');
    let text = fileTextOf(f);
    out.innerHTML = '<div class="text-xs t-muted flex items-center gap-2"><span class="w-2 h-2 rounded-full bg-blue-500 pulse-dot"></span>AI is reading this file…</div>';
    if (!text && (f.url || f.fileUrl) && /\.txt|\.md/i.test(f.name || '')) {
      try { text = (await (await fetch(f.url || f.fileUrl)).text()).slice(0, 18000); } catch {}
    }
    if (!text) {
      out.innerHTML = '<div class="text-xs t-muted">This file has no readable text yet (image/PDF scan). Open View to read it, or ask AI Study about it from the Playground with this file selected.</div>';
      return;
    }
    const note = (window.GovStore?.uploadedNotes || []).find(n => n.id === f.id);
    if (note && !note.text) { note.text = text.slice(0, 18000); LS2.set('astral_uploaded_notes_v1', window.GovStore.uploadedNotes); }
    if (!navigator.onLine) { out.innerHTML = `<div class="text-xs t-muted">Offline. Extracted ${Math.round(text.length / 1024) || 1} KB of text — reconnect to generate questions.</div>`; return; }
    try {
      const raw = await window.callEngine?.([{ text: `From this study file extract: 1) key concepts, 2) 3 likely exam questions with direct answers, 3) a 5-line revision summary. Wrap math in $...$.\nFile: ${f.title || f.name}\n${text.slice(0, 9000)}` }], false, 24000);
      out.innerHTML = raw ? (window.formatRichText ? window.formatRichText(raw) : esc(raw)) : '<div class="text-xs t-muted">No result — try again.</div>';
      try { window.lucide?.createIcons(); } catch {}
    } catch { out.innerHTML = '<div class="text-xs t-muted">AI extraction failed — check connection and retry.</div>'; }
  }

  function openFileViewer(f) {
    if (!f) return;
    const url = f.fileUrl || f.url || f.imageUrl || '';
    const isPdf = /\.pdf($|\?)/i.test(url) || /\.pdf$/i.test(f.name || '');
    const isImg = /\.(png|jpe?g|webp|gif)($|\?)/i.test(url) || f.isImage;
    const text = fileTextOf(f);
    const modal = document.createElement('div');
    modal.className = 'fixed inset-0 z-[95] bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-5';
    modal.innerHTML = `<div class="card w-full max-w-3xl max-h-[92dvh] flex flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl">
      <div class="px-4 py-3 border-b flex items-center justify-between gap-2 shrink-0" style="border-color: var(--border)">
        <div class="min-w-0"><div class="text-sm font-extrabold t-ink truncate">${esc(f.title || f.name || 'File')}</div><div class="text-[11px] t-muted">by ${esc(f.author || f.uploadedBy || 'Student')} • ${relTime(f.ts)}</div></div>
        <div class="flex items-center gap-1.5 shrink-0">
          <button type="button" data-v-dl class="btn-dark px-3 py-1.5 text-[11px] inline-flex items-center gap-1"><i data-lucide="download" class="w-3.5 h-3.5"></i> Download</button>
          <button type="button" data-v-close class="p-1.5 t-muted hover:text-rose-500" aria-label="Close"><i data-lucide="x" class="w-5 h-5"></i></button>
        </div>
      </div>
      <div class="flex-1 overflow-y-auto p-4 bg-white">
        ${isPdf && url ? `<div class="mb-3"><a href="${esc(url)}" target="_blank" rel="noopener" class="btn-primary px-3.5 py-2 text-xs inline-flex items-center gap-1.5"><i data-lucide="external-link" class="w-3.5 h-3.5"></i> Open PDF in new tab</a></div><iframe src="${esc(url)}" class="w-full h-[68dvh] rounded-lg border" title="PDF viewer"></iframe><div class="mt-2 text-[11px] t-muted">If the preview is blank on your device, tap "Open PDF in new tab" above.</div>`
          : isImg && url ? `<img src="${esc(url)}" class="w-full rounded-lg" alt="" />`
          : `<div class="serif-paper text-slate-900 text-sm leading-relaxed whitespace-pre-wrap">${esc(text || 'No readable text for this file. Use Download to open the original.')}</div>`}
        ${f.brief ? `<div class="mt-4 pt-3 border-t"><div class="text-[10px] font-extrabold uppercase tracking-wider text-blue-600 mb-1.5">About this file</div><div class="text-sm text-slate-800 leading-relaxed">${window.formatRichText ? window.formatRichText(f.brief) : esc(f.brief)}</div></div>` : ''}
      </div>
    </div>`;
    document.body.appendChild(modal);
    modal.querySelector('[data-v-close]').onclick = () => modal.remove();
    modal.addEventListener('click', e => { if (e.target === modal) modal.remove(); });
    modal.querySelector('[data-v-dl]').onclick = () => openDownloadSheet(f, modal);
    try { window.lucide?.createIcons(); } catch {}
  }
  function openDownloadSheet(f, parentModal) {
    const url = f.fileUrl || f.url || f.imageUrl || '';
    const sheet = document.createElement('div');
    sheet.className = 'fixed inset-0 z-[98] bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-5';
    sheet.innerHTML = `<div class="card w-full max-w-md p-5 space-y-3 rounded-t-3xl sm:rounded-3xl">
      <div class="flex items-center justify-between gap-2">
        <div class="text-sm font-extrabold t-ink">Download</div>
        <button type="button" data-s-close class="p-1 t-muted hover:text-rose-500" aria-label="Close"><i data-lucide="x" class="w-5 h-5"></i></button>
      </div>
      <div class="text-xs t-muted truncate">${esc(f.title || f.name || 'Study File')}</div>
      <div class="grid grid-cols-2 gap-2.5">
        <button type="button" data-s-docx class="card-alt p-4 text-left hover:border-blue-500">
          <i data-lucide="file-text" class="w-6 h-6 text-blue-600"></i>
          <div class="text-sm font-extrabold t-ink mt-1.5">Word</div>
          <div class="text-[11px] t-muted">SRC VIEWBOX • .docx</div>
        </button>
        <button type="button" data-s-pdf class="card-alt p-4 text-left hover:border-rose-500">
          <i data-lucide="file-down" class="w-6 h-6 text-rose-600"></i>
          <div class="text-sm font-extrabold t-ink mt-1.5">PDF</div>
          <div class="text-[11px] t-muted">SRC VIEWBOX • .pdf</div>
        </button>
      </div>
      ${url ? `<a href="${esc(url)}" target="_blank" rel="noopener" class="block text-center text-[11px] font-bold hover:underline" style="color:var(--brand-ink)">Open original file</a>` : ''}
    </div>`;
    document.body.appendChild(sheet);
    const close = () => sheet.remove();
    sheet.querySelector('[data-s-close]').onclick = close;
    sheet.addEventListener('click', e => { if (e.target === sheet) close(); });
    sheet.querySelector('[data-s-docx]').onclick = async () => { close(); await downloadAsDocx(f); };
    sheet.querySelector('[data-s-pdf]').onclick = async () => { close(); await downloadAsPdf(f); };
    try { window.lucide?.createIcons(); } catch {}
  }
  function downloadBlob(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  async function downloadOriginal(url, name) {
    if (!url) { toast2('Original file is not available for this item.', 'warning'); return false; }
    try {
      const r = await fetch(url); if (!r.ok) throw new Error('fetch');
      const blob = await r.blob();
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name || 'download'; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000); return true;
    } catch { window.open(url, '_blank', 'noopener'); return true; }
  }
  function openSrcViewbox(url, name, kindHint) {
    const isImg = kindHint === 'image' || /\.(png|jpe?g|webp|gif)($|\?)/i.test(url || '');
    const isPdf = /\.pdf($|\?)/i.test(url || '');
    let modal = document.getElementById('srcViewboxModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'srcViewboxModal';
      modal.className = 'fixed inset-0 z-[120] hidden items-end sm:items-center justify-center p-0 sm:p-6';
      modal.innerHTML = `<div class="absolute inset-0 bg-black/70" data-sv-close></div><div class="relative card w-full max-w-4xl max-h-[92dvh] flex flex-col rounded-t-2xl sm:rounded-2xl overflow-hidden"><div class="flex items-center gap-2 p-3 border-b" style="border-color:var(--border)"><div class="flex-1 min-w-0"><div class="text-[10px] font-extrabold uppercase tracking-wider" style="color:var(--brand-ink)">SRC VIEWBOX — Original file</div><div id="svTitle" class="text-sm font-extrabold t-ink truncate"></div></div><button type="button" id="svDownload" class="btn-primary px-3 py-2 text-xs inline-flex items-center gap-1.5"><i data-lucide="download" class="w-4 h-4"></i> Download original</button><button type="button" class="p-2 t-muted" data-sv-close><i data-lucide="x" class="w-5 h-5"></i></button></div><div id="svBody" class="flex-1 overflow-auto bg-slate-100 min-h-[50dvh]"></div></div>`;
      document.body.appendChild(modal);
    }
    const body = $('#svBody', modal), title = $('#svTitle', modal);
    if (title) title.textContent = name || 'Original file';
    if (body) body.innerHTML = isImg ? `<img src="${esc(url)}" class="w-full h-auto" alt="Original" />` : isPdf ? `<iframe src="${esc(url)}" class="w-full h-[70dvh] bg-white" title="Original PDF"></iframe><div class="p-3 text-xs t-muted">If the preview is blank in your wrapper app, tap Download original above.</div>` : `<iframe src="${esc(url)}" class="w-full h-[70dvh] bg-white" title="Original file"></iframe>`;
    modal.classList.remove('hidden'); modal.classList.add('flex');
    $$('[data-sv-close]', modal).forEach(b => b.onclick = () => { modal.classList.add('hidden'); modal.classList.remove('flex'); if (body) body.innerHTML = ''; });
    const dl = $('#svDownload', modal); if (dl) dl.onclick = () => downloadOriginal(url, name || 'original-file');
    try { window.lucide?.createIcons(); } catch {}
  }
  window.AstralFiles = { downloadOriginal, openSrcViewbox };

  async function downloadAsPdf(f) {
    const url = f.fileUrl || f.url || '';
    const isPdf = /\.pdf($|\?)/i.test(url) || /pdf/i.test(f.mimeType || '');
    if (url && (isPdf || /\.(png|jpe?g|webp)$/i.test(url))) {
      const ok = await downloadOriginal(url, f.fileName || f.name || 'file');
      if (ok) { toast2(isPdf ? 'Original PDF downloaded' : 'Original image downloaded (not a generated PDF)', 'success'); Snd('success'); return; }
    }
    const jsPDF = window.jspdf?.jsPDF;
    if (!jsPDF) { toast2('PDF library still loading — try again.', 'warning'); return; }
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
    let y = 56;
    const ensure = need => { if (y + need > H - 56) { doc.addPage(); y = 56; } };
    doc.setFont('helvetica', 'bold'); doc.setFontSize(16);
    doc.splitTextToSize(f.title || f.name || 'Study File', W - 96).forEach(l => { ensure(22); doc.text(l, 48, y); y += 22; });
    doc.setFontSize(10); doc.setFont('helvetica', 'normal'); doc.setTextColor(110);
    doc.text(`By ${f.author || f.uploadedBy || 'Student'} • Astral Exam Hub Library`, 48, y); y += 20;
    doc.setTextColor(20); doc.setFontSize(11);
    const body = fileTextOf(f) || (f.brief ? String(f.brief).replace(/[#*`]/g, '') : 'No readable text stored for this file. Open the original from the Files tab.');
    doc.splitTextToSize(body, W - 96).forEach(l => { ensure(16); doc.text(l, 48, y); y += 16; });
    doc.save(`${(f.title || f.name || 'study-file').replace(/[^a-z0-9]+/gi, '_').slice(0, 60)}.pdf`);
    Snd('success'); toast2('PDF generated', 'success');
  }

  async function downloadAsDocx(f) {
    const origUrl = f.fileUrl || f.url || '';
    const origName = f.fileName || f.name || '';
    if (origUrl && /\.(docx?|txt|md)($|\?)/i.test(origName || origUrl)) {
      const ok = await downloadOriginal(origUrl, origName || 'file.docx');
      if (ok) { toast2('Original Word/text file downloaded', 'success'); Snd('success'); return; }
    }
    const title = f.title || f.name || 'Study File';
    const body = fileTextOf(f) || (f.brief ? String(f.brief).replace(/[#*`]/g, '') : '');
    const paras = body.split(/\n+/).filter(Boolean).map(p => `<w:p><w:r><w:t xml:space="preserve">${esc(p)}</w:t></w:r></w:p>`).join('');
    const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t xml:space="preserve">${esc(title)}</w:t></w:r></w:p><w:p><w:r><w:t xml:space="preserve">By ${esc(f.author || f.uploadedBy || 'Student')} - Astral Exam Hub Library</w:t></w:r></w:p>${paras || '<w:p><w:r><w:t xml:space="preserve">No readable text stored for this file. Open the original from the Files tab.</w:t></w:r></w:p>'}</w:body></w:document>`;
    const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`;
    const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;
    const enc = new TextEncoder();
    const crcTable = [];
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crcTable[n] = c >>> 0; }
    const crc32 = bytes => { let c = 0xffffffff; for (let i = 0; i < bytes.length; i++) c = crcTable[(c ^ bytes[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
    const parts = [
      { name: '[Content_Types].xml', data: enc.encode(contentTypes) },
      { name: '_rels/.rels', data: enc.encode(rels) },
      { name: 'word/document.xml', data: enc.encode(documentXml) }
    ];
    let offset = 0; const chunks = []; const central = [];
    for (const part of parts) {
      const nameB = enc.encode(part.name);
      const crc = crc32(part.data);
      const local = new Uint8Array(30);
      const dv = new DataView(local.buffer);
      dv.setUint32(0, 0x04034b50, true); dv.setUint16(4, 20, true); dv.setUint16(8, 0, true);
      dv.setUint32(14, crc, true); dv.setUint32(18, part.data.length, true); dv.setUint32(22, part.data.length, true);
      dv.setUint16(26, nameB.length, true);
      chunks.push(local, nameB, part.data);
      const cen = new Uint8Array(46); const cd = new DataView(cen.buffer);
      cd.setUint32(0, 0x02014b50, true); cd.setUint16(4, 20, true); cd.setUint16(6, 20, true);
      cd.setUint32(16, crc, true); cd.setUint32(20, part.data.length, true); cd.setUint32(24, part.data.length, true);
      cd.setUint16(28, nameB.length, true); cd.setUint32(42, offset, true);
      central.push(cen, nameB);
      offset += 30 + nameB.length + part.data.length;
    }
    const cenSize = central.reduce((a, c) => a + c.length, 0);
    const end = new Uint8Array(22); const ed = new DataView(end.buffer);
    ed.setUint32(0, 0x06054b50, true); ed.setUint16(8, parts.length, true); ed.setUint16(10, parts.length, true);
    ed.setUint32(12, cenSize, true); ed.setUint32(16, offset, true);
    const blob = new Blob([...chunks, ...central, end], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
    downloadBlob(blob, `${String(title).replace(/[^a-z0-9]+/gi, '_').slice(0, 60)}.docx`);
    Snd('success'); toast2('Word file downloaded', 'success');
  }

  document.addEventListener('click', e => {
    if (e.target.closest('[data-study-tab="files"]')) { syncFeedPosts().then(renderFilesLibrary); setTimeout(renderFilesLibrary, 300); }
  });

  /* ================= 5. STUDY PACKS ENHANCEMENT ================= */
  const PACK_CATS = ['Mathematics', 'Computer Science', 'Engineering', 'Business & Economics', 'Law', 'Medicine & Health', 'Education', 'Humanities & Social Sciences', 'Natural Sciences', 'Architecture & Built Environment'];
  function enhancePacks() {
    const form = $('#packGenForm'); if (!form || $('#packCats')) return;
    const topicInput = $('#packTopicInput');
    const cats = document.createElement('div');
    cats.id = 'packCats';
    cats.className = 'space-y-2';
    cats.innerHTML = `<div class="text-[11px] font-extrabold uppercase tracking-wider t-muted">1. Choose a category</div>
      <div class="flex flex-wrap gap-1.5">${PACK_CATS.map(c => `<button type="button" data-pack-cat="${esc(c)}" class="card-alt px-3 py-1.5 text-xs font-semibold t-ink hover:border-blue-500">${esc(c)}</button>`).join('')}</div>
      <div class="text-[11px] font-extrabold uppercase tracking-wider t-muted pt-1">2. Type your topic — AI suggests as you type</div>
      <div id="packSuggest" class="flex flex-wrap gap-1.5"></div>`;
    form.parentElement.insertBefore(cats, form);
    let chosenCat = '';
    $$('[data-pack-cat]', cats).forEach(b => b.onclick = () => {
      chosenCat = b.getAttribute('data-pack-cat');
      $$('[data-pack-cat]', cats).forEach(x => x.classList.toggle('btn-primary', x === b));
      if (topicInput && !topicInput.value) topicInput.placeholder = `${chosenCat} topic… e.g. ${chosenCat === 'Mathematics' ? 'Definite Integrals' : 'your unit title'}`;
      topicInput?.focus();
      Snd('toggle');
    });
    let deb = null, lastQ = '';
    topicInput?.addEventListener('input', () => {
      clearTimeout(deb);
      const q = topicInput.value.trim();
      const box = $('#packSuggest'); if (!box) return;
      if (q.length < 3) { box.innerHTML = ''; return; }
      if (q === lastQ) return; lastQ = q;
      deb = setTimeout(async () => {
        box.innerHTML = '<span class="text-[11px] t-muted">Thinking…</span>';
        try {
          const raw = await window.callEngine?.([{ text: `Suggest 5 Kenyan university study-pack topics related to "${q}"${chosenCat ? ' in ' + chosenCat : ''}. Return STRICT JSON: {"items":["topic", ...]}` }], true, 14000);
          const parsed = window.parseJsonSafe ? window.parseJsonSafe(raw) : JSON.parse(raw);
          const items = (parsed?.items || []).slice(0, 5);
          box.innerHTML = items.length ? items.map(t => `<button type="button" data-sugg="${esc(t)}" class="px-2.5 py-1 rounded-full text-[11px] font-bold" style="background:var(--brand-soft);color:var(--brand-ink)">${esc(t)}</button>`).join('')
            : '<span class="text-[11px] t-muted">No suggestions — press Generate to build it.</span>';
          $$('[data-sugg]', box).forEach(b => b.onclick = () => { topicInput.value = b.getAttribute('data-sugg'); box.innerHTML = ''; Snd('pop'); });
        } catch { box.innerHTML = ''; }
      }, 450);
    });
    const upCard = $('#pdfPackInput')?.closest('.card');
    if (upCard) { const p = upCard.querySelector('p'); if (p) p.textContent = 'Photo or PDF becomes a bookshelf book, shared to Files.'; }
  }

  /* ================= 6. AI STUDY ORGANISATION ================= */
  function enhanceStudy() {
    const drawer = $('#studyMenuDrawer'); if (!drawer || $('#studyProBar')) return;
    const bar = document.createElement('div');
    bar.id = 'studyProBar';
    bar.className = 'flex gap-1.5 overflow-x-auto no-scrollbar pb-2 shrink-0';
    const items = [
      ['playground', 'sparkles', 'Tutor Chat'], ['validator', 'sigma', 'Math Validator'],
      ['practice', 'target', 'Gap Practice'], ['files', 'folder-open', 'Files Library'], ['readiness', 'activity', 'Readiness']
    ];
    bar.innerHTML = items.map(([t, ic, label]) => `<button type="button" data-pro-tab="${t}" class="card-alt px-3 py-2 text-xs font-bold t-ink inline-flex items-center gap-1.5 shrink-0"><i data-lucide="${ic}" class="w-3.5 h-3.5"></i>${label}</button>`).join('');
    const header = $('#studyMenuBtn')?.closest('.flex');
    if (header?.parentElement) header.parentElement.insertBefore(bar, header.nextSibling);
    $$('[data-pro-tab]', bar).forEach(b => b.onclick = () => {
      const t = b.getAttribute('data-pro-tab');
      $$(`.study-panel`).forEach(p => p.classList.add('hidden'));
      $(`#study-panel-${t}`)?.classList.remove('hidden');
      $$('[data-pro-tab]', bar).forEach(x => x.classList.toggle('btn-primary', x === b));
      if (t === 'files') { syncFeedPosts().then(renderFilesLibrary); }
      Snd('whoosh');
    });
    const filesPanel = $('#study-panel-files');
    if (filesPanel && !$('#filesProHead', filesPanel)) {
      const head = document.createElement('div');
      head.id = 'filesProHead';
      head.className = 'flex items-center justify-between gap-2';
      head.innerHTML = `<h2 class="text-sm font-extrabold t-ink flex items-center gap-2"><i data-lucide="folder-open" class="w-4 h-4 text-amber-600"></i> Files Library</h2><span class="text-[11px] t-muted">All uploads • real-time</span>`;
      filesPanel.prepend(head);
    }
    try { window.lucide?.createIcons(); } catch {}
  }

  /* ================= 7. USERS LOUNGE FAST REPLIES ================= */
  function loungeReplyFast(userText) {
    if (!navigator.onLine) return;
    const personas = window.PERSONAS || [
      { id: 'kevo', name: 'Kevo', color: '#2563eb' }, { id: 'byron', name: 'Byron', color: '#7c3aed' },
      { id: 'talia', name: 'Talia', color: '#db2777' }, { id: 'leila', name: 'Leila', color: '#059669' }, { id: 'reagan', name: 'Reagan', color: '#d97706' }
    ];
    const tagged = personas.find(pp => new RegExp('@' + pp.name + '\\b', 'i').test(userText)) || personas[Math.floor(Math.random() * personas.length)];
    const p = tagged;
    try { if (window.Lounge) { window.Lounge.typingName = p.name; if (!$('#view-users')?.classList.contains('hidden')) window.renderLounge?.(); } } catch {}
    const localFallback = () => {
      const first = (myName().split(/\s+/)[0] || 'friend');
      const pool = [
        `@${first} facts. That is exactly the kind of thing we were just arguing about in class.`,
        `@${first} wait, say more on that — I have thoughts.`,
        `Real talk @${first}, most people miss that angle completely.`,
        `@${first} you are cooking with that take. Continue.`
      ];
      return pool[Math.floor(Math.random() * pool.length)];
    };
    (async () => {
      let text = '';
      try {
        const recent = (window.Lounge?.msgs || []).slice(-6).map(m => `${m.author}: ${m.text}`).join('\n');
        text = (await window.callEngine?.([{ text: `You are ${p.name} in a friendly student group chat. Reply directly to the latest message in 1-2 natural sentences (max ~35 words). Be warm and human. Never mention AI or bots. Use plain text only — absolutely no emojis.\nRecent chat:\n${recent}\nLatest: ${userText}` }], false, 9000) || '').replace(/^["']|["']$/g, '').trim();
      } catch {}
      if (!text) text = localFallback();
      try { if (window.Lounge) window.Lounge.typingName = ''; } catch {}
      const msg = { id: uid('lm'), author: p.name, color: p.color || '#2563eb', text, replyTo: `${myName()}: ${userText}`.slice(0, 140), ts: Date.now(), reacts: {} };
      try {
        if (window.Lounge) { window.Lounge.msgs.push(msg); window.Lounge.msgs = window.Lounge.msgs.slice(-60); LS2.set('astral_lounge_msgs_v2', window.Lounge.msgs); }
      } catch {}
      window.Net?.set(`users_lounge_msgs/${msg.id}`, msg).catch(() => {});
      if (!$('#view-users')?.classList.contains('hidden')) window.renderLounge?.();
      Snd('receive');
    })();
  }
  document.addEventListener('submit', e => {
    if (e.target.id !== 'loungeForm') return;
    const inp = $('#loungeInput');
    const text = inp?.value?.trim();
    const tagged = text && (/@ai\b/i.test(text) || (window.PERSONAS || []).some(pp => new RegExp('@' + pp.name + '\\b', 'i').test(text)));
    if (tagged) setTimeout(() => loungeReplyFast(text), 700);
  }, true);
  setInterval(() => {
    try { if (window.Lounge && !$('#view-users')?.classList.contains('hidden') && window.Lounge.busy && !window.Lounge.typingName) window.Lounge.busy = false; } catch {}
  }, 6000);

  /* ================= 8. STRICT TIMERS ================= */
  function fmtClock2(sec) {
    sec = Math.max(0, Math.round(sec));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    const p2 = n => String(n).padStart(2, '0');
    return h > 0 ? `${p2(h)}:${p2(m)}:${p2(s)}` : `${p2(m)}:${p2(s)}`;
  }
  const StrictTimer = { id: null, endsAt: 0, offset: 0, lastGoodOffset: 0 };
  async function serverNow() {
    try {
      const r = await fetch(`${window.CONFIG?.fbBase}/.json?shallow=true`, { method: 'GET' });
      const srv = Number(r.headers.get('Date') ? Date.parse(r.headers.get('Date')) : Date.now());
      if (Number.isFinite(srv) && srv > 0) {
        StrictTimer.lastGoodOffset = srv - Date.now();
        return srv;
      }
      return Date.now() + StrictTimer.lastGoodOffset;
    } catch { return Date.now() + StrictTimer.lastGoodOffset; }
  }
  async function armStrictTimer(minutes, groupCode) {
    clearInterval(StrictTimer.id);
    try { if (window.Store) clearInterval(window.Store.clockId); } catch {}
    const srv = await serverNow();
    StrictTimer.offset = srv - Date.now();
    StrictTimer.endsAt = srv + Math.max(15, Math.round(minutes * 60)) * 1000;
    StrictTimer.code = groupCode || '';
    const el = $('#liveClock');
    const tick = () => {
      const left = Math.round((StrictTimer.endsAt - (Date.now() + StrictTimer.offset)) / 1000);
      if (window.Store) window.Store.remainingSec = Math.max(0, left);
      if (el) el.textContent = fmtClock2(left);
      if (left === 300 || left === 60) { try { window.AstralSound?.play(left === 60 ? 'alarm' : 'tick'); } catch {} }
      if (left <= 0) { clearInterval(StrictTimer.id); try { document.getElementById('submitScriptBtn')?.click(); } catch {} }
    };
    tick();
    StrictTimer.id = setInterval(tick, 1000);
    if (groupCode) {
      window.Net?.patch(`group_sessions/${groupCode}`, { endsAt: StrictTimer.endsAt, durationMinutes: minutes, strict: true }).catch(() => {});
    }
    return StrictTimer.endsAt;
  }
  let strictArmedFor = '';
  const _startTimer = window.startTimer;
  if (typeof _startTimer === 'function') {
    window.startTimer = function (mins) {
      _startTimer(mins);
      const s = window.Store?.session;
      const key = `${s?.groupCode || 'solo'}_${s?.paper?.durationMinutes || mins}_${Math.round((s?.ts || 0))}`;
      if (strictArmedFor === key) return;
      strictArmedFor = key;
      armStrictTimer(Number(mins) || (s?.mode === 'cat' ? 60 : 120), s?.groupCode || null);
    };
  }
  async function adoptGroupTimer(code) {
    try {
      if (StrictTimer.endsAt && StrictTimer.endsAt > Date.now() && StrictTimer.code === code) return;
      const g = await window.Net?.get(`group_sessions/${code}`).catch(() => null) || window.Store?.groups?.[code];
      if (g?.endsAt && g.endsAt > Date.now()) {
        const srv = await serverNow();
        StrictTimer.offset = srv - Date.now();
        StrictTimer.endsAt = g.endsAt;
        StrictTimer.code = code;
        clearInterval(StrictTimer.id);
        try { if (window.Store) clearInterval(window.Store.clockId); } catch {}
        const el = $('#liveClock');
        StrictTimer.id = setInterval(() => {
          const left = Math.round((StrictTimer.endsAt - (Date.now() + StrictTimer.offset)) / 1000);
          if (window.Store) window.Store.remainingSec = Math.max(0, left);
          if (el) el.textContent = fmtClock2(left);
          if (left <= 0) { clearInterval(StrictTimer.id); try { document.getElementById('submitScriptBtn')?.click(); } catch {} }
        }, 1000);
      }
    } catch {}
  }
  function legitJoinLink(code) {
    const base = location.origin !== 'null' && location.protocol.startsWith('http') ? `${location.origin}${location.pathname}` : location.href.split('?')[0];
    return `${base}?code=${encodeURIComponent(code)}`;
  }
  const lobbyObs = new MutationObserver(() => {
    const copyBtn = $('#lobbyCopyBtn'), waBtn = $('#lobbyWaBtn');
    const code = window.Store?.activeLobbyCode || $('#lobbyCode')?.textContent?.trim();
    if (copyBtn && code && !copyBtn.__upg) {
      copyBtn.__upg = true;
      copyBtn.addEventListener('click', e => {
        e.preventDefault(); e.stopImmediatePropagation();
        const link = legitJoinLink(code);
        navigator.clipboard?.writeText(link).then(() => toast2('Invite link copied!', 'success')).catch(() => toast2(link, 'info'));
      }, true);
    }
    if (waBtn && code && !waBtn.__upg) {
      waBtn.__upg = true;
      waBtn.addEventListener('click', e => {
        e.preventDefault(); e.stopImmediatePropagation();
        const g = window.Store?.groups?.[code];
        const link = legitJoinLink(code);
        window.open(`https://wa.me/?text=${encodeURIComponent(`Join our ${g?.subject || 'exam'} on Astral Exam Hub! Code: ${code} — ${link}`)}`, '_blank');
      }, true);
    }
  });
  if (document.body) lobbyObs.observe(document.body, { childList: true, subtree: true });
  const paperObs = new MutationObserver(() => {
    const shell = $('#activeShell');
    if (!shell || shell.classList.contains('hidden')) return;
    const meta = $('#paperMeta');
    const s = window.Store?.session;
    if (meta && s && !$('#uonBadge')) {
      const badge = document.createElement('div');
      badge.id = 'uonBadge';
      badge.className = 'mt-1.5 flex flex-wrap gap-1.5';
      badge.innerHTML = s.mode === 'cat'
        ? '<span class="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[10px] font-extrabold">UoN CAT • 30 Marks • Answer ALL questions</span><span class="px-2 py-0.5 rounded-full card-alt text-[10px] font-bold t-muted">Time: 60 minutes • Strict timer</span>'
        : '<span class="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[10px] font-extrabold">UoN End-Semester • Section A Compulsory (30m) + Section B: answer any TWO (20m each)</span><span class="px-2 py-0.5 rounded-full card-alt text-[10px] font-bold t-muted">Time: 120 minutes • Strict timer</span>';
      meta.parentElement?.appendChild(badge);
    }
    if (s?.groupCode) adoptGroupTimer(s.groupCode);
  });
  if ($('#view-paper')) paperObs.observe($('#view-paper'), { attributes: true, subtree: true, childList: true });

  /* ================= 9. SPEED POLISH ================= */
  document.addEventListener('touchend', e => {
    const b = e.target.closest?.('button, [data-route], a');
    if (b) { b.style.transform = 'scale(.97)'; setTimeout(() => { b.style.transform = ''; }, 90); }
  }, { passive: true });

  /* ================= BOOT ================= */
  function boot() {
    enhanceHome();
    enhancePacks();
    enhanceStudy();
    renderFilesLibrary();
    renderFeedOnly();
    syncFeedPosts().then(() => { renderFeedOnly(); renderFilesLibrary(); });
    try {
      window.AstralLive?.on('shared_pack_files', () => { if (!$('#study-panel-files')?.classList.contains('hidden')) renderFilesLibrary(); });
      window.AstralLive?.on('timeline_resources', () => { if (!$('#study-panel-files')?.classList.contains('hidden')) renderFilesLibrary(); });
      window.AstralLive?.on('timeline_comments', () => {
        $$('[data-fp-comments]:not(.hidden)').forEach(el => {
          const id = el.getAttribute('data-fp-comments');
          const cmts = Object.values(window.Store?.comments?.[`fp_${id}`] || {}).sort((a, b) => (a.ts || 0) - (b.ts || 0));
          el.innerHTML = window.renderFbComments ? window.renderFbComments(`fp_${id}`, cmts, 'Write a comment…') : '';
          bindThreadFast(el, `fp_${id}`);
        });
      });
    } catch {}
    const studyObs = new MutationObserver(() => {
      if (!$('#view-study')?.classList.contains('hidden')) { enhanceStudy(); renderFilesLibrary(); }
      if (!$('#view-packs')?.classList.contains('hidden')) enhancePacks();
      if (!$('#view-home')?.classList.contains('hidden')) { enhanceHome(); }
    });
    if ($('#view-study')) studyObs.observe($('#view-study'), { attributes: true });
    if ($('#view-packs')) studyObs.observe($('#view-packs'), { attributes: true });
    if ($('#view-home')) studyObs.observe($('#view-home'), { attributes: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(boot, 700));
  else setTimeout(boot, 700);

  /* ================= DIRECT MESSAGES ================= */
  const DM = { peer: null, msgs: [], loading: false, timer: null, members: [] };
  const dmKey = (a, b) => [String(a||'').trim().toLowerCase().replace(/[^a-z0-9]+/g,'_'), String(b||'').trim().toLowerCase().replace(/[^a-z0-9]+/g,'_')].sort().join('__');
  function dmMount() {
    const users = $('#view-users'); if (!users || $('#dmPanel')) return;
    const panel = document.createElement('div');
    panel.id = 'dmPanel'; panel.className = 'card p-4 space-y-3';
    panel.innerHTML = `
      <div class="flex items-center gap-2"><i data-lucide="message-circle" class="w-5 h-5" style="color:var(--brand-ink)"></i><div class="flex-1 min-w-0"><div class="text-sm font-extrabold t-ink">Direct Messages</div><div class="text-[11px] t-muted">Private user-to-user chat — not the public Lounge</div></div><button type="button" id="dmRefresh" class="text-[11px] font-bold hover:underline" style="color:var(--brand-ink)">Refresh</button></div>
      <input id="dmSearch" type="search" placeholder="Search members…" class="w-full px-3 py-2 t-input text-xs" />
      <div id="dmMembers" class="space-y-1.5 max-h-44 overflow-y-auto pr-1"><div class="text-xs t-muted">Loading members…</div></div>
      <div id="dmThreadWrap" class="hidden space-y-2 border-t pt-3" style="border-color:var(--border)">
        <div class="flex items-center gap-2"><button type="button" id="dmBack" class="text-xs font-bold hover:underline">Back</button><div id="dmPeerName" class="text-sm font-extrabold t-ink flex-1 truncate"></div><span id="dmPeerMeta" class="text-[10px] t-muted"></span></div>
        <div id="dmThread" class="space-y-2 max-h-72 overflow-y-auto pr-1"></div>
        <form id="dmForm" class="flex items-center gap-2">
          <input id="dmInput" type="text" required placeholder="Message…" class="flex-1 px-3 py-2.5 t-input text-sm min-w-0" autocomplete="off" />
          <button type="submit" class="w-10 h-10 rounded-full btn-primary flex items-center justify-center shrink-0" aria-label="Send direct message"><i data-lucide="send" class="w-4 h-4"></i></button>
        </form>
      </div>`;
    const loungeCard = $('#loungeForm')?.closest('.card') || $('#loungeFeed')?.closest('.card');
    if (loungeCard?.parentElement) loungeCard.parentElement.insertBefore(panel, loungeCard.nextSibling);
    else users.appendChild(panel);
    try { window.lucide?.createIcons(); } catch {}
    $('#dmSearch')?.addEventListener('input', () => renderDmMembers());
    $('#dmRefresh')?.addEventListener('click', () => { syncDmMembers(true); if (DM.peer) syncDmThread(); });
    $('#dmBack')?.addEventListener('click', () => { DM.peer = null; $('#dmThreadWrap')?.classList.add('hidden'); renderDmMembers(); });
    $('#dmForm')?.addEventListener('submit', async e => {
      e.preventDefault(); const inp = $('#dmInput'); const text = inp.value.trim(); if (!text || !DM.peer) return;
      inp.value = '';
      const msg = { id: uid('dm'), from: myName(), to: DM.peer.name, text, ts: Date.now() };
      DM.msgs.push(msg); paintDmThread();
      try { await window.Net.set(`direct_messages/${dmKey(myName(), DM.peer.name)}/${msg.id}`, msg); } catch {}
      Snd('send'); setTimeout(syncDmThread, 600);
    });
    syncDmMembers(false);
    try { window.AstralLive?.on('direct_messages', () => { if (DM.peer) syncDmThread(); }); } catch {}
    DM.timer = setInterval(() => { if (!$('#view-users')?.classList.contains('hidden')) { if (DM.peer) syncDmThread(); } }, 4000);
  }
  async function syncDmMembers(force) {
    const box = $('#dmMembers'); if (!box) return;
    try {
      const [users, profiles] = await Promise.all([window.Net?.get('astral_users').catch(() => null), window.Net?.get('profiles').catch(() => null)]);
      const map = new Map();
      const add = (name, photo, inst) => { const n = String(name || '').trim(); if (!n || n.toLowerCase() === myName().toLowerCase()) return; if (!map.has(n.toLowerCase())) map.set(n.toLowerCase(), { name: n, photoUrl: photo || '', institution: inst || '' }); };
      if (users && typeof users === 'object') Object.values(users).forEach(u => add(u.name || u.fullName, u.photoUrl, u.institution));
      if (profiles && typeof profiles === 'object') Object.values(profiles).forEach(u => add(u.fullName || u.name, u.photoUrl, u.institution));
      (FB.posts || []).forEach(p => add(p.author, p.photoUrl, ''));
      Object.values(window.Store?.comments || {}).forEach(thread => Object.values(thread || {}).forEach(c => add(c.author, '', '')));
      try { window.Net?.patch(`astral_users/${myName().toLowerCase().replace(/[^a-z0-9]+/g,'_')}`, { name: myName(), fullName: myName(), photoUrl: myPhoto(), lastSeen: Date.now() }).catch(() => {}); } catch {}
      DM.members = [...map.values()].sort((a,b) => a.name.localeCompare(b.name));
      renderDmMembers();
    } catch { if (box) box.innerHTML = '<div class="text-xs t-muted">Members unavailable offline — your saved chats still work.</div>'; }
  }
  function renderDmMembers() {
    const box = $('#dmMembers'); if (!box) return;
    const q = ($('#dmSearch')?.value || '').toLowerCase();
    const list = DM.members.filter(m => !q || m.name.toLowerCase().includes(q));
    box.innerHTML = list.length ? list.map(m => `<button type="button" data-dm-peer="${esc(m.name)}" class="w-full flex items-center gap-2.5 p-2 rounded-xl hover:bg-black/5 text-left">${initials(m.name, '#2563eb', m.photoUrl)}<span class="flex-1 min-w-0"><span class="block text-xs font-extrabold t-ink truncate">${esc(m.name)}</span><span class="block text-[10px] t-muted truncate">${esc(m.institution || 'Tap to chat privately')}</span></span><i data-lucide="chevron-right" class="w-4 h-4 t-muted"></i></button>`).join('') : '<div class="text-xs t-muted">No other members yet. Share the app — they will appear here after they save a profile.</div>';
    $$('[data-dm-peer]', box).forEach(b => b.onclick = async () => { DM.peer = { name: b.getAttribute('data-dm-peer') }; $('#dmThreadWrap')?.classList.remove('hidden'); const pn = $('#dmPeerName'); if (pn) pn.textContent = DM.peer.name; await syncDmThread(); setTimeout(() => $('#dmInput')?.focus(), 80); });
    try { window.lucide?.createIcons(); } catch {}
  }
  async function syncDmThread() {
    if (!DM.peer || DM.loading) return; DM.loading = true;
    try {
      const data = await window.Net?.get(`direct_messages/${dmKey(myName(), DM.peer.name)}`).catch(() => null);
      if (data && typeof data === 'object') DM.msgs = Object.values(data).filter(m => m && m.text).sort((a,b) => (a.ts||0)-(b.ts||0)).slice(-80);
      paintDmThread();
    } catch {} finally { DM.loading = false; }
  }
  function paintDmThread() {
    const box = $('#dmThread'); if (!box) return;
    box.innerHTML = DM.msgs.length ? DM.msgs.map(m => {
      const mine = String(m.from || '').toLowerCase() === myName().toLowerCase();
      return `<div class="flex ${mine ? 'justify-end' : 'justify-start'}"><div class="max-w-[85%] px-3 py-2 rounded-2xl ${mine ? 'bg-blue-600 text-white rounded-br-sm' : 'card-alt t-ink rounded-bl-sm'}"><div class="text-[10px] font-extrabold opacity-80">${esc(mine ? 'You' : m.from)}</div><div class="text-[13px] leading-snug math-content">${window.formatRichText ? window.formatRichText(m.text) : esc(m.text)}</div><div class="text-[9px] opacity-70 mt-0.5">${relTime(m.ts)}</div></div></div>`;
    }).join('') : '<div class="text-xs t-muted text-center py-4">No messages yet — say hello.</div>';
    box.scrollTop = box.scrollHeight;
    try { window.lucide?.createIcons(); window.typesetMath?.(box); } catch {}
  }
  const dmObserver = new MutationObserver(() => { if (!$('#view-users')?.classList.contains('hidden')) dmMount(); });
  if ($('#view-users')) dmObserver.observe($('#view-users'), { attributes: true, attributeFilter: ['class'] });
  setTimeout(dmMount, 1200);
  window.AstralDM = { open: async name => { dmMount(); DM.peer = { name }; $('#dmThreadWrap')?.classList.remove('hidden'); const pn = $('#dmPeerName'); if (pn) pn.textContent = name; await syncDmThread(); }, members: () => DM.members, sync: syncDmMembers };

  /* ================= MATH SWEEP ================= */
  let mathSweepTimer = null;
  const mathObserver = new MutationObserver(muts => {
    clearTimeout(mathSweepTimer);
    mathSweepTimer = setTimeout(() => { try { window.autoMathify?.(document.body); } catch {} }, 180);
  });
  try { mathObserver.observe(document.body, { childList: true, subtree: true }); } catch {}

  window.AstralUpgrade = { renderFeedOnly, renderFilesLibrary, syncFeedPosts, generateAiForYou, armStrictTimer, adoptGroupTimer, legitJoinLink };
})();