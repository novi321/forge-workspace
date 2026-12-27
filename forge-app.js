/* Forge Agent — Main UI Logic (clean, no call/ZIP/APK) */
const LONG_PASTE_LIMIT = 200;
let attachments = [];
let docxCount = 1;
let enhanceLevel = 'Standard';
let activeAgent = null;

function toggleSidebar(open) {
  document.getElementById('sidebar').classList.toggle('open', open);
  document.getElementById('drawerBackdrop').classList.toggle('open', open);
}
function hideAttachMenu() { document.getElementById('attachMenu')?.classList.add('hidden'); }
function toggleAttachMenu(e) {
  e.stopPropagation();
  document.getElementById('enhanceMenu')?.classList.add('hidden');
  document.getElementById('attachMenu')?.classList.toggle('hidden');
}
function toggleEnhanceMenu(e) { e.stopPropagation(); document.getElementById('enhanceMenu')?.classList.toggle('hidden'); }

document.addEventListener('click', (e) => {
  const em = document.getElementById('enhanceMenu');
  if (em && !em.classList.contains('hidden') && !em.contains(e.target)) em.classList.add('hidden');
});

function setEnhanceLevel(level) {
  enhanceLevel = level;
  document.getElementById('enhanceLabel').textContent = level;
  const btn = document.getElementById('enhanceBtn');
  btn.classList.toggle('fast', level === 'Fast');
  btn.classList.toggle('enhanced', level === 'Enhanced');
  document.getElementById('enhCheckFast').classList.toggle('hidden', level !== 'Fast');
  document.getElementById('enhCheckStd').classList.toggle('hidden', level !== 'Standard');
  document.getElementById('enhCheckEnh').classList.toggle('hidden', level !== 'Enhanced');
  document.getElementById('enhanceMenu').classList.add('hidden');
  toast(`Mode: ${level}`);
}

function switchNav(tab) {
  document.querySelectorAll('.bn-item').forEach(b => b.classList.toggle('active', b.dataset.bnav === tab));
  document.getElementById('homeHero').classList.toggle('hidden', tab !== 'home');
  document.getElementById('feed').classList.toggle('hidden', tab !== 'home');
  document.getElementById('chatsView').classList.toggle('hidden', tab !== 'chats');
  document.getElementById('sitesView').classList.toggle('hidden', tab !== 'sites');
  document.getElementById('composerDock').classList.toggle('hidden', tab === 'sites');
}

function resetHome() {
  switchNav('home');
  document.body.classList.add('empty-home');
  document.getElementById('feed').innerHTML = '';
  attachments = [];
  clearAgent();
  renderTray();
}

function onComposerInput() {
  const inp = document.getElementById('promptInput');
  inp.style.height = 'auto';
  inp.style.height = Math.min(120, Math.max(26, inp.scrollHeight)) + 'px';
  document.getElementById('slashMenu').classList.toggle('hidden', !inp.value.startsWith('/'));
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closeCleanPreviewModal();
    hideAttachMenu();
    document.getElementById('enhanceMenu')?.classList.add('hidden');
    toggleSidebar(false);
  }
});

function applySlash(cmd) {
  const inp = document.getElementById('promptInput');
  inp.value = cmd;
  document.getElementById('slashMenu').classList.add('hidden');
  inp.focus();
}

function selectAgent(name) {
  activeAgent = name;
  renderActiveAgent();
  const inp = document.getElementById('promptInput');
  inp.placeholder = `Ask ${name}...`;
  inp.focus();
  toast(`${name} selected`);
}
function clearAgent() {
  activeAgent = null;
  renderActiveAgent();
  document.getElementById('promptInput').placeholder = 'Message Forge...';
}
function renderActiveAgent() {
  const row = document.getElementById('activeAgentRow');
  if (!activeAgent) { row.classList.add('hidden'); row.innerHTML = ''; return; }
  row.classList.remove('hidden');
  row.innerHTML = `<div class="agent-chip"><span>${activeAgent}</span><button onclick="clearAgent()" title="Remove">×</button></div>`;
}

function handlePaste(e) {
  const text = (e.clipboardData || window.clipboardData).getData('text');
  const lines = text.split('\n').length;
  if (text.length >= LONG_PASTE_LIMIT && lines >= 5) {
    e.preventDefault();
    const name = `pasted-${docxCount++}.txt`;
    const kb = (new Blob([text]).size / 1024).toFixed(1);
    attachments.push({ id: Date.now() + Math.random(), name, kind: 'TXT', lines: `${lines} lines`, kb, content: text });
    renderTray();
    toast(`Saved as ${name}`);
  }
}

function removeAttachment(id) { attachments = attachments.filter(a => a.id !== id); renderTray(); }
function renderTray() {
  const tray = document.getElementById('attachmentTray');
  if (!attachments.length) { tray.classList.add('hidden'); tray.innerHTML = ''; return; }
  tray.classList.remove('hidden');
  tray.innerHTML = attachments.map(a => {
    const badge = a.thumbUrl
      ? `<img src="${a.thumbUrl}" alt="" style="width:22px;height:22px;border-radius:5px;object-fit:cover;flex-shrink:0;" />`
      : `<span class="docx-badge" style="${a.kind === 'TXT' ? 'background:#52525b;' : a.kind === 'PDF' ? 'background:#dc2626;' : a.kind === 'XLSX' || a.kind === 'CSV' ? 'background:#16a34a;' : ''}">${escapeHtml(a.kind || 'FILE')}</span>`;
    return `<div class="tray-chip">${badge}<span style="max-width:150px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(a.name)}</span><span style="opacity:.7;font-size:11px;">${escapeHtml(String(a.lines || a.kb || ''))}</span><button onclick="removeAttachment(${a.id})">×</button></div>`;
  }).join('');
}

function handleComposerKey(e) {
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submitPrompt(); }
}

function handlePickedFiles(fileList, kind) {
  const arr = Array.from(fileList || []);
  for (const f of arr) {
    const isImg = kind === 'photo' || (f.type && f.type.startsWith('image/'));
    const ext = (f.name.includes('.') ? f.name.split('.').pop() : (isImg ? 'IMG' : 'FILE')).toUpperCase().slice(0, 4);
    const item = {
      id: Date.now() + Math.floor(Math.random() * 10000),
      name: f.name, kind: isImg ? 'IMG' : ext, size: f.size,
      lines: Math.max(1, Math.round(f.size / 1024)) + ' KB',
      thumbUrl: isImg ? URL.createObjectURL(f) : null
    };
    attachments.push(item);
  }
  renderTray();
  if (arr.length) toast(`Attached ${arr.length} ${kind}${arr.length > 1 ? 's' : ''}`);
}

const FORGE_API_BASE = 'https://forge-proxy.onrender.com';

function escapeHtml(s) { return String(s ?? '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m])); }

function formatCleanMarkdown(raw) {
  if (!raw) return '';
  const mathSlots = [];
  const stash = (expr, display) => { const idx = mathSlots.length; mathSlots.push({ expr: expr.trim(), display }); return `@@MATH_${idx}@@`; };
  let t = String(raw);
  t = t.replace(/\$\$([\s\S]+?)\$\$/g, (_, m) => stash(m, true));
  t = t.replace(/\\\[([\s\S]+?)\\\]/g, (_, m) => stash(m, true));
  t = t.replace(/\\\((.+?)\\\)/g, (_, m) => stash(m, false));
  t = t.replace(/(?<!\\)\$([^$\n]{1,180}?)(?<!\\)\$/g, (_, m) => stash(m, false));
  const codeSlots = [];
  t = t.replace(/```(\w+)?\n?([\s\S]*?)```/g, (_, lang = '', code = '') => { const idx = codeSlots.length; codeSlots.push({ lang: lang || 'code', code: code.trim() }); return `@@CODE_${idx}@@`; });
  t = escapeHtml(t);
  t = t.replace(/^#{1,6}\s+(.+)$/gm, '<h4 style="margin:10px 0 4px;font-weight:600;">$1</h4>');
  t = t.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
  t = t.replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
  t = t.replace(/`([^`\n]+)`/g, '<code style="font-family:var(--font-mono);font-size:12px;background:#202026;padding:1px 5px;border-radius:4px;">$1</code>');
  t = t.replace(/^\s*[-*]\s+(.+)$/gm, '<li>$1</li>');
  t = t.replace(/(<li>[\s\S]*?<\/li>)/g, '<ul style="margin:6px 0 6px 18px;display:flex;flex-direction:column;gap:4px;">$1</ul>');
  t = t.replace(/\n{2,}/g, '<br><br>').replace(/\n/g, '<br>');
  t = t.replace(/@@CODE_(\d+)@@/g, (_, i) => { const { lang, code } = codeSlots[Number(i)]; const cid = 'cb_' + Math.random().toString(36).slice(2,9); return `<div class="code-shell"><div class="code-shell-head"><span>${escapeHtml(lang)}</span><button class="msg-icon-btn" onclick="navigator.clipboard?.writeText(document.getElementById('${cid}').textContent).then(()=>toast('Copied code'))"><svg viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg></button></div><pre id="${cid}">${escapeHtml(code)}</pre></div>`; });
  t = t.replace(/@@MATH_(\d+)@@/g, (_, i) => { const { expr, display } = mathSlots[Number(i)]; return display ? `\\[${expr}\\]` : `\\(${expr}\\)`; });
  return t;
}

async function typesetNode(el) {
  if (el && window.MathJax && typeof window.MathJax.typesetPromise === 'function') {
    try { await window.MathJax.typesetPromise([el]); } catch {}
  }
}

const turnRegistry = new Map();
let turnSeq = 1;

let activeAbort = null;
let isGenerating = false;
function setGeneratingState(running) {
  isGenerating = running;
  const btn = document.getElementById('sendStopBtn');
  if (!btn) return;
  if (running) {
    btn.classList.add('stop-mode');
    btn.innerHTML = `<svg class="icon" viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" stroke="none"/></svg>`;
  } else {
    btn.classList.remove('stop-mode');
    btn.innerHTML = `<svg class="icon" viewBox="0 0 24 24" style="stroke-width:2.2;"><line x1="12" y1="19" x2="12" y2="5"/><polyline points="5 12 12 5 19 12"/></svg>`;
  }
}
function onSendOrStop() {
  if (isGenerating && activeAbort) { activeAbort.abort(); activeAbort = null; setGeneratingState(false); toast('Stopped'); return; }
  submitPrompt();
}

const CHATS_KEY = 'forge_chats_v2';
let chats = loadChats();
let activeChatId = chats[0]?.id || createChatObject().id;

function createChatObject(title = 'New chat') {
  return { id: 'chat_' + Date.now() + '_' + Math.floor(Math.random() * 1000), title, updatedAt: Date.now(), messages: [] };
}
function loadChats() {
  try { const raw = JSON.parse(localStorage.getItem(CHATS_KEY) || '[]'); if (Array.isArray(raw) && raw.length) return raw; } catch {}
  return [createChatObject('New chat')];
}
function saveChats() {
  try { localStorage.setItem(CHATS_KEY, JSON.stringify(chats.slice(0, 40))); } catch {}
  renderChatsList();
}
function getActiveChat() {
  let c = chats.find(x => x.id === activeChatId);
  if (!c) { c = createChatObject('New chat'); chats.unshift(c); activeChatId = c.id; }
  return c;
}
function newChatTab() {
  const c = createChatObject('New chat');
  chats.unshift(c);
  activeChatId = c.id;
  document.getElementById('feed').innerHTML = '';
  document.body.classList.add('empty-home');
  switchNav('home');
  saveChats();
  toast('New chat');
}
function clearAllChats() {
  chats = [createChatObject('New chat')];
  activeChatId = chats[0].id;
  document.getElementById('feed').innerHTML = '';
  document.body.classList.add('empty-home');
  saveChats();
  toast('All chats cleared');
}
function openSavedChat(id) {
  const c = chats.find(x => x.id === id);
  if (!c) return;
  activeChatId = c.id;
  const feed = document.getElementById('feed');
  feed.innerHTML = '';
  if (!c.messages.length) { document.body.classList.add('empty-home'); }
  else {
    document.body.classList.remove('empty-home');
    for (const m of c.messages) {
      const div = document.createElement('div');
      div.className = 'turn';
      div.innerHTML = m.role === 'user'
        ? `<div class="user-bubble"><div>${escapeHtml(m.text)}</div></div>`
        : `<div class="forge-reply">${formatCleanMarkdown(m.text)}</div>`;
      feed.appendChild(div);
    }
    typesetNode(feed);
  }
  switchNav('home');
}
function renderChatsList() {
  const el = document.getElementById('chatsList');
  if (!el) return;
  if (!chats.length) { el.innerHTML = `<div class="section-card" style="justify-content:center;color:var(--fg-3);">No chats yet.</div>`; return; }
  el.innerHTML = chats.map(c => {
    const dt = new Date(c.updatedAt || Date.now()).toLocaleDateString();
    const msgCount = (c.messages || []).length;
    return `<div class="section-card" style="cursor:pointer;" onclick="openSavedChat('${c.id}')">
      <div style="min-width:0;">
        <div style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(c.title || 'New chat')}</div>
        <div style="font-size:11.5px;color:var(--fg-3);">${msgCount} msgs · ${dt}</div>
      </div>
      <button class="msg-icon-btn" style="color:#f87171;" onclick="deleteSingleChat('${c.id}', event)"><svg viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/></svg></button>
    </div>`;
  }).join('');
}
function deleteSingleChat(id, ev) {
  if (ev) ev.stopPropagation();
  chats = chats.filter(c => c.id !== id);
  if (!chats.length) chats.push(createChatObject('New chat'));
  if (activeChatId === id) { activeChatId = chats[0].id; document.getElementById('feed').innerHTML = ''; document.body.classList.add('empty-home'); }
  saveChats();
  toast('Deleted');
}
function toggleChatSelectMode() {}
function deleteSelectedChats() {}

function createTurnDom(agentChipHtml, attachedHtml, userText, tid) {
  const turn = document.createElement('div');
  turn.className = 'turn';
  turn.innerHTML = `
    <div class="user-bubble">${agentChipHtml}${attachedHtml}<div>${escapeHtml(userText)}</div></div>
    <details class="thinking" id="think_${tid}" hidden>
      <summary id="thinkLbl_${tid}">Thinking…</summary>
      <div class="thinking-body" id="thinkBody_${tid}"></div>
      <div class="search-sites-bar hidden" id="thinkSites_${tid}"></div>
    </details>
    <div class="turn-body"></div>
    <div class="turn-footer hidden"></div>
  `;
  return turn;
}

function createThinkingPanel({ container, label, body, sites }) {
  const el = document.querySelector(container), lbl = document.querySelector(label), bod = document.querySelector(body), sitesEl = document.querySelector(sites);
  let streaming = false, started = Date.now(), timer = null, userToggled = false;
  el?.addEventListener('toggle', () => { if (!streaming) userToggled = true; });
  return {
    start(initial = 'Thinking…') {
      userToggled = false; streaming = true; started = Date.now();
      if (bod) bod.textContent = '';
      if (el) { el.hidden = false; el.open = false; el.classList.add('streaming'); }
      if (lbl) lbl.textContent = initial;
      timer = setInterval(() => { if (streaming && lbl) lbl.textContent = `${initial} ${((Date.now() - started)/1000).toFixed(1)}s`; }, 200);
    },
    append(text) { if (!text) return; if (el) el.hidden = false; if (bod) { bod.textContent += text; bod.scrollTop = bod.scrollHeight; } },
    setSites(q = [], sources = []) {
      if (!sitesEl || (!q.length && !sources.length)) return;
      sitesEl.classList.remove('hidden');
      sitesEl.innerHTML = sources.slice(0, 6).map(s => `<a class="src-pill" href="${escapeHtml(s.url)}" target="_blank" rel="noopener">${escapeHtml(s.domain || s.title || s.url)}</a>`).join('');
    },
    end(done = 'Thought') { streaming = false; clearInterval(timer); const s = ((Date.now() - started)/1000).toFixed(1) + 's'; el?.classList.remove('streaming'); if (!userToggled && el) el.open = false; if (lbl) lbl.textContent = `${done} · ${s}`; return s; }
  };
}

async function streamForgeAI({ prompt, history = [], mode = 'Standard', thinking = true, enableSearch = false, signal }, handlers = {}) {
  try {
    const res = await fetch(`${FORGE_API_BASE}/api/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal, body: JSON.stringify({ message: prompt, history, mode, thinking, enableSearch }) });
    if (!res.ok || !res.body) throw new Error('ndjson_unavailable');
    const ctype = res.headers.get('content-type') || '';
    if (!ctype.includes('ndjson')) throw new Error('not_ndjson');
    const reader = res.body.getReader(), decoder = new TextDecoder();
    let buffer = '', answerText = '', thinkText = '', usage = null, queries = [], sources = [], streamErr = null;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n'); buffer = lines.pop() ?? '';
      for (const line of lines) {
        if (!line.trim()) continue;
        let msg; try { msg = JSON.parse(line); } catch { continue; }
        if (msg.type === 'thinking' && msg.text) { thinkText += msg.text; handlers.onThink?.(msg.text, thinkText); }
        else if (msg.type === 'answer' && msg.text) { answerText += msg.text; handlers.onAnswer?.(msg.text, answerText); }
        else if (msg.type === 'search') { queries = msg.queries || queries; sources = msg.sources || sources; handlers.onSearch?.(queries, sources); }
        else if (msg.type === 'done') { if (msg.usage) usage = msg.usage; if (msg.queries) queries = msg.queries; if (msg.sources) sources = msg.sources; }
        else if (msg.type === 'error') { streamErr = msg.text || msg.error || 'Stream error'; }
      }
    }
    if (answerText || thinkText) return { text: answerText, thoughts: thinkText, usage, queries, sources };
    if (streamErr) throw new Error(streamErr);
    throw new Error('empty_ndjson');
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    const res = await fetch(`${FORGE_API_BASE}/api/ai`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal, body: JSON.stringify({ prompt, history, mode, enableSearch, timeoutMs: 28000 }) });
    const data = await res.json();
    if (!res.ok || !data.text) throw new Error(data.error || err?.message || 'Request failed');
    if (data.thoughts) handlers.onThink?.(data.thoughts, data.thoughts);
    if (data.grounding?.sources?.length) handlers.onSearch?.(data.grounding.queries || [], data.grounding.sources || []);
    handlers.onAnswer?.(data.text, data.text);
    return { text: data.text, thoughts: data.thoughts || '', usage: data.usage || null, queries: data.grounding?.queries || [], sources: data.grounding?.sources || [] };
  }
}

async function requestSmartImages(userText, signal) {
  const res = await fetch(`${FORGE_API_BASE}/api/image/smart`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal, body: JSON.stringify({ prompt: userText, preferStock: true }) });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return await res.json();
}

async function submitPrompt() {
  const inp = document.getElementById('promptInput');
  const text = inp.value.trim();
  document.getElementById('slashMenu').classList.add('hidden');
  if (!text && !attachments.length) return;
  const low = text.toLowerCase();
  if (low.startsWith('/exam')) { inp.value = ''; openExamHub(); return; }

  document.body.classList.remove('empty-home');
  const chat = getActiveChat();
  const historyForCall = chat.messages.slice(-12);
  const chosenAgent = activeAgent;
  const agentChipHtml = chosenAgent ? `<div class="agent-chip" style="margin-bottom:2px;"><span>${chosenAgent}</span></div>` : '';
  const attachedHtml = attachments.map(a => `<div class="attached-chip"><span class="docx-badge">${escapeHtml(a.kind || 'FILE')}</span><span>${escapeHtml(a.name)}</span></div>`).join('');
  const modeUsed = enhanceLevel;
  const userText = text || 'Analyze attached files';
  const scroller = document.getElementById('scrollArea');
  const tid = 't_' + (turnSeq++);

  if (chat.title === 'New chat') chat.title = userText.slice(0, 38);
  chat.messages.push({ role: 'user', text: userText });
  chat.updatedAt = Date.now();
  saveChats();

  const isImage = !/\b(website|site|app|page|clone|dashboard|game|html|css|code|analyze|attached)\b/.test(low) && (/\b(image|images|photo|photos|picture|pictures|pic|pics|wallpaper|illustration|logo|portrait|sketch|artwork|poster|banner|avatar|drawing)\b/.test(low));
  const isBuild = !isImage && (/\b(build|create|make|design|clone|generate|develop|code|write)\b/.test(low) && /\b(app|website|site|page|clone|dashboard|game|portfolio|store|shop|chat|todo|calculator|form|ui|landing|tool|html|interface)\b/.test(low));
  const isResearch = chosenAgent === 'Research' || /\b(research|essay|deep dive)\b/.test(low);
  const isDocs = chosenAgent === 'Docs';
  const isSlides = chosenAgent === 'Slides';
  const isSheets = chosenAgent === 'AI Sheets';

  inp.value = ''; attachments = []; clearAgent(); renderTray();

  const turn = createTurnDom(agentChipHtml, attachedHtml, userText, tid);
  document.getElementById('feed').appendChild(turn);
  const bodyEl = turn.querySelector('.turn-body');
  const footerEl = turn.querySelector('.turn-footer');
  const think = createThinkingPanel({ container: `#think_${tid}`, label: `#thinkLbl_${tid}`, body: `#thinkBody_${tid}`, sites: `#thinkSites_${tid}` });

  activeAbort = new AbortController();
  const signal = activeAbort.signal;
  setGeneratingState(true);
  turnRegistry.set(tid, { prompt: userText, mode: modeUsed, rawText: '', sources: [] });

  try {
    if (isImage) {
      think.start('Thinking…');
      scroller.scrollTo({ top: scroller.scrollHeight, behavior: 'smooth' });
      const result = await requestSmartImages(userText, signal);
      const list = [];
      if (result.url) list.push({ url: result.url, best: true });
      for (const c of (result.candidates || [])) if (c.url && !list.some(x => x.url === c.url)) list.push({ url: c.url, best: false });
      const top4 = list.slice(0, 4);
      bodyEl.innerHTML = `<div class="img-carousel ${top4.length === 1 ? 'single' : ''}">${top4.map((im, idx) => `
        <div class="img-tile">
          ${idx === 0 ? `<span class="img-best-dot" title="Best">★</span>` : ''}
          <img src="${escapeHtml(im.url)}" alt="" loading="lazy" onclick="openImageFullscreen('${escapeHtml(im.url)}', '${escapeHtml(userText).replace(/'/g,'')}')" />
          <button class="img-dl-fab" title="Download" onclick="downloadImageUrl('${escapeHtml(im.url)}', '${escapeHtml(userText).replace(/'/g,'')}-${idx+1}')"><svg class="icon" style="width:14px;height:14px;" viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg></button>
        </div>
      `).join('')}</div>`;
      top4.forEach(im => window.ForgeStudio?.recordGalleryItem?.({ kind: 'ai-photo', name: userText.slice(0,48), prompt: userText, url: im.url, format: 'AI', isImage: true }));
      think.end('Thought');
      footerEl.innerHTML = `<div class="msg-actions"><button class="msg-icon-btn" onclick="navigator.clipboard?.writeText('${escapeHtml(userText).replace(/'/g,'')}').then(()=>toast('Copied'))"><svg viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg></button></div>`;
      footerEl.classList.remove('hidden');
      chat.messages.push({ role: 'assistant', text: `[Images ready]` });
      saveChats();
      return;
    }

    think.start('Thinking…');
    bodyEl.innerHTML = `<div class="forge-reply" style="color:var(--fg-3);">…</div>`;
    const replyEl = bodyEl.querySelector('.forge-reply');
    let finalPrompt = userText;
    if (isSlides) finalPrompt = `Create a presentation for: "${userText}". Reply ONLY with JSON: {"title":"...","slides":[{"title":"...","bullets":["...","..."]}]}`;
    else if (isSheets) finalPrompt = `Create a spreadsheet for: "${userText}". Reply ONLY with JSON: {"title":"...","rows":[["Col1","Col2"],["v1","v2"]]}`;
    else if (isResearch) finalPrompt = `Write a thorough research essay on: "${userText}" with headings, evidence, and conclusion.`;
    else if (isDocs) finalPrompt = `Write a polished document for: "${userText}" with clean headings and full detail.`;

    scroller.scrollTo({ top: scroller.scrollHeight, behavior: 'smooth' });
    const result = await streamForgeAI({ prompt: finalPrompt, history: historyForCall, mode: isResearch || isDocs ? 'Enhanced' : modeUsed, thinking: true, enableSearch: isResearch, signal }, {
      onThink: (d) => think.append(d),
      onSearch: (q, s) => { think.setSites(q, s); s.forEach(sr => window.ForgeStudio?.recordSearchResult?.({ title: sr.title || sr.domain || sr.url, snippet: sr.description || sr.snippet || '', url: sr.url || '', query: userText })); },
      onAnswer: (_d, full) => { if (!isSlides && !isSheets) replyEl.innerHTML = formatCleanMarkdown(full); }
    });

    replyEl.style.color = '#e4e4e7';
    replyEl.innerHTML = formatCleanMarkdown(result.text);
    await typesetNode(replyEl);

    const elapsed = think.end('Thought');
    turnRegistry.set(tid, { prompt: userText, rawText: result.text, elapsed, mode: modeUsed, usage: result.usage, sources: result.sources || [] });
    footerEl.innerHTML = `<div class="msg-actions"><button class="msg-icon-btn" onclick="navigator.clipboard?.writeText(turnRegistry.get('${tid}').rawText).then(()=>toast('Copied'))"><svg viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg></button></div>`;
    footerEl.classList.remove('hidden');
    chat.messages.push({ role: 'assistant', text: result.text.slice(0, 4000) });
    chat.updatedAt = Date.now();
    saveChats();
  } catch (err) {
    if (err?.name === 'AbortError') think.end('Stopped');
    else { bodyEl.innerHTML = `<div class="forge-reply" style="color:#fca5a5;">${escapeHtml(String(err?.message || err))}</div>`; think.end('Failed'); }
  } finally {
    activeAbort = null;
    setGeneratingState(false);
    scroller.scrollTo({ top: scroller.scrollHeight, behavior: 'smooth' });
  }
}

function openExamHub() {
  document.getElementById('examHubOverlay').classList.remove('hidden');
  const frame = document.getElementById('examHubFrame');
  if (frame && !frame.dataset.loaded) {
    frame.src = './exam-hub.html';
    frame.dataset.loaded = '1';
  }
}
function closeExamHub() { document.getElementById('examHubOverlay').classList.add('hidden'); }

let toastTimer;
function toast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2100);
}

// Placeholder helpers (kept so any saved chat still renders previews cleanly)
function ensurePreviewModal() {
  let m = document.getElementById('forgePreviewModal');
  if (m) return m;
  m = document.createElement('div');
  m.id = 'forgePreviewModal';
  m.className = 'hidden';
  m.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#0c0c0f;display:flex;flex-direction:column;';
  m.innerHTML = `<header style="height:50px;padding:0 12px;background:#141418;border-bottom:1px solid rgba(255,255,255,0.08);display:flex;align-items:center;justify-content:space-between;gap:10px;flex-shrink:0;"><button class="pill-btn" onclick="closeCleanPreviewModal()">← Back</button><span id="fpmTitle" style="font-weight:600;font-size:13.5px;">Preview</span><button class="pill-btn" id="fpmDlBtn">Download</button></header><iframe id="fpmFrame" sandbox="allow-scripts allow-forms allow-modals" style="flex:1;width:100%;border:none;background:#fff;"></iframe>`;
  document.body.appendChild(m);
  return m;
}
function openCleanPreviewModal(title, html) {
  const m = ensurePreviewModal();
  m.classList.remove('hidden');
  m.querySelector('#fpmTitle').textContent = title || 'Preview';
  m.querySelector('#fpmFrame').srcdoc = html || '';
  m.querySelector('#fpmDlBtn').onclick = () => triggerBlobDownload(new Blob([html], { type: 'text/html;charset=utf-8' }), safeFileSlug(title) + '.html');
}
function closeCleanPreviewModal() { document.getElementById('forgePreviewModal')?.classList.add('hidden'); }
function safeFileSlug(t) { return String(t || 'forge-output').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'forge-output'; }
function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
async function downloadImageUrl(url, name = 'forge-image') {
  try {
    const res = await fetch(url);
    const blob = await res.blob();
    const ext = blob.type.includes('png') ? 'png' : blob.type.includes('webp') ? 'webp' : 'jpg';
    triggerBlobDownload(blob, `${safeFileSlug(name)}.${ext}`);
    toast('Image downloaded');
  } catch { window.open(url, '_blank', 'noopener'); }
}
function openImageFullscreen(imgUrl, titleText) {
  const m = ensurePreviewModal();
  m.classList.remove('hidden');
  m.querySelector('#fpmTitle').textContent = titleText || 'Image';
  m.querySelector('#fpmFrame').srcdoc = `<!DOCTYPE html><html><body style="margin:0;background:#09090b;display:grid;place-items:center;min-height:100vh;"><img src="${imgUrl}" style="max-width:100%;max-height:100vh;object-fit:contain;" /></body></html>`;
  m.querySelector('#fpmDlBtn').onclick = () => downloadImageUrl(imgUrl, titleText || 'forge-image');
}

setTimeout(() => { renderChatsList(); }, 0);
