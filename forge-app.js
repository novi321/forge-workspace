
const LONG_PASTE_LIMIT = 200;
    let attachments = [];
    let docxCount = 1;
    let enhanceLevel = 'Fast';
    let activeAgent = null;
    let callType = 'audio';
    let callStream = null;
    let ehState = { theme: 'light', font: 15, certs: 3, units: ['SMA 2101 · Calculus II', 'SCS 2104 · Data Structures'], hallTab: 'start', studyTab: 'playground' };

    function toggleSidebar(open) {
      document.getElementById('sidebar').classList.toggle('open', open);
      document.getElementById('drawerBackdrop').classList.toggle('open', open);
    }

    function toggleOverflow(e) {
      e.stopPropagation();
      document.getElementById('overflowMenu').classList.toggle('hidden');
    }

    function hideOverflow() { document.getElementById('overflowMenu').classList.add('hidden'); }
    function toggleEnhanceMenu(e) { e.stopPropagation(); document.getElementById('enhanceMenu').classList.toggle('hidden'); }

    document.addEventListener('click', (e) => {
      const m = document.getElementById('overflowMenu');
      const em = document.getElementById('enhanceMenu');
      if (!m.classList.contains('hidden') && !m.contains(e.target)) hideOverflow();
      if (!em.classList.contains('hidden') && !em.contains(e.target)) em.classList.add('hidden');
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

    function openSheet(id) { document.getElementById(id).classList.add('open'); }
    function closeSheet(id) { document.getElementById(id).classList.remove('open'); }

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
        document.getElementById('overflowMenu')?.classList.add('hidden');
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
      if (!activeAgent) {
        row.classList.add('hidden');
        row.innerHTML = '';
        return;
      }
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

    function runPrompt(text) {
      switchNav('home');
      document.getElementById('promptInput').value = text;
      submitPrompt();
    }

    function toggleActivityCard(btn) {
      const card = btn.closest('.activity-card');
      const collapsed = card.classList.toggle('collapsed');
      btn.querySelector('.act-chevron').textContent = collapsed ? '>' : '^';
    }

    const FORGE_API_BASE = 'https://forge-proxy.onrender.com';

    function formatCleanMarkdown(raw) {
      if (!raw) return '';
      const mathSlots = [];
      const stash = (expr, display) => {
        const idx = mathSlots.length;
        mathSlots.push({ expr: expr.trim(), display });
        return `@@MATH_${idx}@@`;
      };
      let t = String(raw);
      t = t.replace(/\$\$([\s\S]+?)\$\$/g, (_, m) => stash(m, true));
      t = t.replace(/\\\[([\s\S]+?)\\\]/g, (_, m) => stash(m, true));
      t = t.replace(/\\\((.+?)\\\)/g, (_, m) => stash(m, false));
      t = t.replace(/(?<!\\)\$([^$\n]{1,180}?)(?<!\\)\$/g, (_, m) => stash(m, false));
      const codeSlots = [];
      t = t.replace(/```(\w+)?\n?([\s\S]*?)```/g, (_, lang = '', code = '') => {
        const idx = codeSlots.length;
        codeSlots.push({ lang: lang || 'code', code: code.trim() });
        return `@@CODE_${idx}@@`;
      });
      t = escapeHtml(t);
      t = t.replace(/^#{1,6}\s+(.+)$/gm, '<h4 style="margin:10px 0 4px;font-weight:600;">$1</h4>');
      t = t.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
      t = t.replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
      t = t.replace(/`([^`\n]+)`/g, '<code style="font-family:var(--font-mono);font-size:12px;background:#202026;padding:1px 5px;border-radius:4px;">$1</code>');
      t = t.replace(/^\s*[-*]\s+(.+)$/gm, '<li>$1</li>');
      t = t.replace(/(<li>[\s\S]*?<\/li>)/g, '<ul style="margin:6px 0 6px 18px;display:flex;flex-direction:column;gap:4px;">$1</ul>');
      t = t.replace(/^\s*#{1,6}\s*$/gm, '');
      t = t.replace(/(^|\s)\$(\s|$)/g, '$1$2');
      t = t.replace(/\n{2,}/g, '<br><br>').replace(/\n/g, '<br>');
      t = t.replace(/@@CODE_(\d+)@@/g, (_, i) => {
        const { lang, code } = codeSlots[Number(i)];
        const cid = 'cb_' + Math.random().toString(36).slice(2, 9);
        return `<div class="code-shell"><div class="code-shell-head"><span>${escapeHtml(lang)}</span><button class="msg-icon-btn" title="Copy code" onclick="navigator.clipboard?.writeText(document.getElementById('${cid}').textContent).then(()=>toast('Copied code'))"><svg viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg></button></div><pre id="${cid}">${escapeHtml(code)}</pre></div>`;
      });
      t = t.replace(/@@MATH_(\d+)@@/g, (_, i) => {
        const { expr, display } = mathSlots[Number(i)];
        return display ? `\\[${expr}\\]` : `\\(${expr}\\)`;
      });
      return t;
    }

    async function typesetNode(el) {
      if (el && window.MathJax && typeof window.MathJax.typesetPromise === 'function') {
        try { await window.MathJax.typesetPromise([el]); } catch {}
      }
    }

    const builtPreviews = new Map();
    const generatedImages = new Map();
    const turnRegistry = new Map();
    let previewSeq = 1;
    let imgSeq = 1;
    let turnSeq = 1;

    /* ─── ACTIVE STREAM STOP CONTROL (Arrow ↔ Square) ─── */
    let activeAbort = null;
    let isGenerating = false;

    function setGeneratingState(running) {
      isGenerating = running;
      const btn = document.getElementById('sendStopBtn');
      if (!btn) return;
      if (running) {
        btn.classList.add('stop-mode');
        btn.title = 'Stop';
        btn.innerHTML = `<svg class="icon" viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" stroke="none"/></svg>`;
      } else {
        btn.classList.remove('stop-mode');
        btn.title = 'Send';
        btn.innerHTML = `<svg class="icon" viewBox="0 0 24 24" style="stroke-width:2.2;"><line x1="12" y1="19" x2="12" y2="5"/><polyline points="5 12 12 5 19 12"/></svg>`;
      }
    }

    function onSendOrStop() {
      if (isGenerating && activeAbort) {
        activeAbort.abort();
        activeAbort = null;
        setGeneratingState(false);
        toast('Stopped');
        return;
      }
      submitPrompt();
    }

    /* ─── COMPOSER + ATTACH MENU (Files & Photos, multi-select) ─── */
    function toggleAttachMenu(e) {
      e.stopPropagation();
      document.getElementById('enhanceMenu')?.classList.add('hidden');
      document.getElementById('attachMenu')?.classList.toggle('hidden');
    }
    function hideAttachMenu() {
      document.getElementById('attachMenu')?.classList.add('hidden');
    }
    document.addEventListener('click', () => hideAttachMenu());

    async function handlePickedFiles(fileList, kind) {
      const arr = Array.from(fileList || []);
      for (const f of arr) {
        const isImg = kind === 'photo' || (f.type && f.type.startsWith('image/'));
        const lowerName = String(f.name || '').toLowerCase();
        const ext = (f.name.includes('.') ? f.name.split('.').pop() : (isImg ? 'IMG' : 'FILE')).toUpperCase().slice(0, 4);
        const item = {
          id: Date.now() + Math.floor(Math.random() * 10000),
          name: f.name,
          kind: isImg ? 'IMG' : ext,
          mimeType: f.type || (isImg ? 'image/jpeg' : 'text/plain'),
          size: f.size,
          lines: Math.max(1, Math.round(f.size / 1024)) + ' KB',
          thumbUrl: isImg ? URL.createObjectURL(f) : null,
          content: '',
          imageBase64: ''
        };
        try {
          if (isImg) {
            let b64 = '';
            let mime = f.type || 'image/jpeg';
            if (f.size > 280 * 1024 && typeof createImageBitmap === 'function') {
              try {
                const bmp = await createImageBitmap(f);
                const maxSide = 1280;
                const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
                const cw = Math.max(1, Math.round(bmp.width * scale));
                const ch = Math.max(1, Math.round(bmp.height * scale));
                const cv = document.createElement('canvas');
                cv.width = cw;
                cv.height = ch;
                cv.getContext('2d').drawImage(bmp, 0, 0, cw, ch);
                const dataUrl = cv.toDataURL('image/jpeg', 0.78);
                mime = 'image/jpeg';
                b64 = dataUrl.split(',')[1] || '';
                bmp.close?.();
              } catch {}
            }
            if (!b64) {
              const dataUrl = await new Promise((res, rej) => {
                const r = new FileReader();
                r.onload = () => res(r.result);
                r.onerror = rej;
                r.readAsDataURL(f);
              });
              b64 = String(dataUrl).split(',')[1] || '';
            }
            item.mimeType = mime;
            item.imageBase64 = b64;
          } else if (lowerName.endsWith('.pdf') && f.size <= 8 * 1024 * 1024) {
            const dataUrl = await new Promise((res, rej) => {
              const r = new FileReader();
              r.onload = () => res(r.result);
              r.onerror = rej;
              r.readAsDataURL(f);
            });
            const b64 = String(dataUrl).split(',')[1] || '';
            if (b64) {
              item.mimeType = 'application/pdf';
              item.imageBase64 = b64;
            }
          } else if (lowerName.endsWith('.docx') && window.JSZip) {
            const zip = await window.JSZip.loadAsync(f);
            const docXml = await zip.file('word/document.xml')?.async('string');
            if (docXml) {
              const parsed = docXml
                .replace(/<\/w:p>/g, '\n')
                .replace(/<w:tab\/>/g, ' ')
                .replace(/<[^>]+>/g, '')
                .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
                .replace(/\n{3,}/g, '\n\n')
                .trim();
              item.content = parsed.slice(0, 20000);
            }
          } else if ((lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls')) && window.XLSX) {
            const buf = await f.arrayBuffer();
            const wb = window.XLSX.read(buf, { type: 'array' });
            let out = '';
            for (const name of wb.SheetNames.slice(0, 4)) {
              const csv = window.XLSX.utils.sheet_to_csv(wb.Sheets[name]);
              out += '\n--- Sheet: ' + name + ' ---\n' + csv.slice(0, 5000) + '\n';
            }
            item.content = out.trim().slice(0, 20000);
          } else if (lowerName.endsWith('.zip') && window.JSZip) {
            const zip = await window.JSZip.loadAsync(f);
            const names = Object.keys(zip.files).filter(n => !zip.files[n].dir);
            let out = 'ZIP Archive: ' + f.name + ' (' + names.length + ' files)\nFiles: ' + names.join(', ') + '\n';
            for (const n of names.slice(0, 12)) {
              if (/\.(png|jpe?g|gif|webp|pdf|zip|woff2?|ttf|ico|mp4|mp3)$/i.test(n)) continue;
              const txt = await zip.files[n].async('string');
              out += '\n--- ' + n + ' ---\n' + txt.slice(0, 3500) + '\n';
            }
            item.content = out.slice(0, 20000);
          } else if (
            /^text\//i.test(f.type || '') ||
            /\.(txt|md|csv|json|js|mjs|cjs|ts|tsx|jsx|html|htm|css|py|php|sql|xml|yaml|yml|env|sh|vue|java|c|cpp|go|rs)$/i.test(lowerName)
          ) {
            item.content = (await f.text()).slice(0, 18000);
          }
        } catch (err) {
          console.warn('Could not read file', f.name, err);
        }
        attachments.push(item);
      }
      renderTray();
      if (arr.length) toast(`Attached ${arr.length} ${kind}${arr.length > 1 ? 's' : ''}`);
    }

    /* ─── REAL SITES & FILES STORAGE (no fake placeholders) ─── */
    const SITES_KEY = 'forge_sites_v1';
    let savedSites = [];
    const runtimeDownloaders = new Map();
    try { savedSites = JSON.parse(localStorage.getItem(SITES_KEY) || '[]'); } catch { savedSites = []; }

    function addFileRecord(name, ext, downloadFn, htmlContent = null) {
      const id = 'site_' + Date.now() + '_' + Math.floor(Math.random() * 1000);
      runtimeDownloaders.set(id, downloadFn);
      if (htmlContent) builtPreviews.set(id, { title: name, html: htmlContent });
      savedSites.unshift({ id, name, ext, created: Date.now(), hasHtml: Boolean(htmlContent), html: htmlContent || '' });
      savedSites = savedSites.slice(0, 30);
      try { localStorage.setItem(SITES_KEY, JSON.stringify(savedSites)); } catch {}
      renderSitesList();
    }

    function deleteSavedSite(id) {
      savedSites = savedSites.filter(s => s.id !== id);
      try { localStorage.setItem(SITES_KEY, JSON.stringify(savedSites)); } catch {}
      renderSitesList();
      toast('Removed');
    }

    function openSavedSite(id) {
      const s = savedSites.find(x => x.id === id);
      if (!s || !s.html) return;
      openCleanPreviewModal(s.name, s.html);
    }

    function downloadSavedSite(id) {
      const fn = runtimeDownloaders.get(id);
      if (fn) { fn(); return; }
      const s = savedSites.find(x => x.id === id);
      if (s?.html) {
        triggerBlobDownload(new Blob([s.html], { type: 'text/html;charset=utf-8' }), safeFileSlug(s.name) + '.html');
        toast('Downloaded HTML');
      } else {
        toast('Re-open chat to regenerate this file');
      }
    }

    function renderSitesList() {
      const el = document.getElementById('sitesList');
      if (!el) return;
      if (!savedSites.length) {
        el.innerHTML = `<div class="section-card" style="justify-content:center;color:var(--fg-3);font-size:13px;">No sites or files created yet.</div>`;
        return;
      }
      el.innerHTML = savedSites.map(s => `
        <div class="section-card">
          <div style="min-width:0;">
            <div style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(s.name)}</div>
            <div style="font-size:11.5px;color:var(--fg-3);">${escapeHtml(s.ext)} · ${new Date(s.created).toLocaleDateString()}</div>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            ${s.hasHtml ? `<button class="pill-btn white" onclick="openSavedSite('${s.id}')">Open</button>` : ''}
            <button class="pill-btn" onclick="downloadSavedSite('${s.id}')">Download</button>
            <button class="pill-btn" style="color:#f87171;" onclick="deleteSavedSite('${s.id}')">Delete</button>
          </div>
        </div>
      `).join('');
    }

    /* ─── CLEAN FULLSCREEN PREVIEW MODAL (no Exam Hub chrome, no APK button) ─── */
    function ensurePreviewModal() {
      let m = document.getElementById('forgePreviewModal');
      if (m) return m;
      m = document.createElement('div');
      m.id = 'forgePreviewModal';
      m.className = 'hidden';
      m.style.cssText = 'position:fixed;inset:0;z-index:110;background:#0c0c0f;display:flex;flex-direction:column;';
      m.innerHTML = `
        <header style="height:50px;padding:0 12px;background:#141418;border-bottom:1px solid rgba(255,255,255,0.08);display:flex;align-items:center;justify-content:space-between;gap:10px;flex-shrink:0;">
          <button class="pill-btn" onclick="closeCleanPreviewModal()">← Back</button>
          <span id="fpmTitle" style="font-weight:600;font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">Preview</span>
          <button class="pill-btn" id="fpmDlBtn">Download</button>
        </header>
        <iframe id="fpmFrame" sandbox="allow-scripts allow-forms allow-modals" style="flex:1;width:100%;border:none;background:#fff;"></iframe>
      `;
      document.body.appendChild(m);
      return m;
    }

    function openCleanPreviewModal(title, htmlContent) {
      const m = ensurePreviewModal();
      m.classList.remove('hidden');
      m.querySelector('#fpmTitle').textContent = title || 'Preview';
      m.querySelector('#fpmFrame').srcdoc = htmlContent || '';
      const dlBtn = m.querySelector('#fpmDlBtn');
      dlBtn.onclick = () => triggerBlobDownload(new Blob([htmlContent], { type: 'text/html;charset=utf-8' }), safeFileSlug(title) + '.html');
    }

    function closeCleanPreviewModal() {
      const m = document.getElementById('forgePreviewModal');
      if (m) m.classList.add('hidden');
    }

    /* ─── PER-CHAT PERSISTENT MEMORY & HISTORY ─── */
    const CHATS_KEY = 'forge_chats_v2';
    let chats = loadChats();
    let activeChatId = chats[0]?.id || createChatObject().id;
    let chatSelectMode = false;
    const selectedChatIds = new Set();

    function createChatObject(title = 'New chat') {
      return { id: 'chat_' + Date.now() + '_' + Math.floor(Math.random() * 1000), title, updatedAt: Date.now(), messages: [] };
    }

    function loadChats() {
      try {
        const raw = JSON.parse(localStorage.getItem(CHATS_KEY) || '[]');
        if (Array.isArray(raw) && raw.length) return raw;
      } catch {}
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
      selectedChatIds.clear();
      chatSelectMode = false;
      document.getElementById('feed').innerHTML = '';
      document.body.classList.add('empty-home');
      const btn = document.getElementById('chatSelectToggle');
      const delBtn = document.getElementById('chatDeleteSelectedBtn');
      if (btn) btn.textContent = 'Select';
      if (delBtn) delBtn.classList.add('hidden');
      saveChats();
      toast('All chats cleared');
    }

    function openSavedChat(id) {
      const c = chats.find(x => x.id === id);
      if (!c) return;
      activeChatId = c.id;
      const feed = document.getElementById('feed');
      feed.innerHTML = '';
      if (!c.messages.length) {
        document.body.classList.add('empty-home');
      } else {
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

    function toggleChatSelectMode() {
      chatSelectMode = !chatSelectMode;
      selectedChatIds.clear();
      const btn = document.getElementById('chatSelectToggle');
      const delBtn = document.getElementById('chatDeleteSelectedBtn');
      if (btn) btn.textContent = chatSelectMode ? 'Cancel' : 'Select';
      if (delBtn) delBtn.classList.toggle('hidden', !chatSelectMode);
      updateDeleteBtnCount();
      renderChatsList();
    }

    function toggleChatSelection(id, checked) {
      if (checked) selectedChatIds.add(id); else selectedChatIds.delete(id);
      updateDeleteBtnCount();
    }

    function updateDeleteBtnCount() {
      const delBtn = document.getElementById('chatDeleteSelectedBtn');
      if (delBtn) delBtn.textContent = `Delete (${selectedChatIds.size})`;
    }

    function deleteSingleChat(id, ev) {
      if (ev) ev.stopPropagation();
      chats = chats.filter(c => c.id !== id);
      if (!chats.length) chats.push(createChatObject('New chat'));
      if (activeChatId === id) {
        activeChatId = chats[0].id;
        document.getElementById('feed').innerHTML = '';
        document.body.classList.add('empty-home');
      }
      saveChats();
      toast('Deleted');
    }

    function deleteSelectedChats() {
      if (!selectedChatIds.size) return;
      const count = selectedChatIds.size;
      chats = chats.filter(c => !selectedChatIds.has(c.id));
      if (!chats.length) chats.push(createChatObject('New chat'));
      if (selectedChatIds.has(activeChatId)) {
        activeChatId = chats[0].id;
        document.getElementById('feed').innerHTML = '';
        document.body.classList.add('empty-home');
      }
      selectedChatIds.clear();
      chatSelectMode = false;
      const btn = document.getElementById('chatSelectToggle');
      const delBtn = document.getElementById('chatDeleteSelectedBtn');
      if (btn) btn.textContent = 'Select';
      if (delBtn) delBtn.classList.add('hidden');
      saveChats();
      toast(`Deleted ${count}`);
    }

    function renderChatsList() {
      const el = document.getElementById('chatsList');
      if (!el) return;
      if (!chats.length) {
        el.innerHTML = `<div class="section-card" style="justify-content:center;color:var(--fg-3);">No chats yet.</div>`;
        return;
      }
      el.innerHTML = chats.map(c => {
        const dt = new Date(c.updatedAt || Date.now()).toLocaleDateString();
        const msgCount = (c.messages || []).length;
        const checked = selectedChatIds.has(c.id) ? 'checked' : '';
        return `
          <div class="section-card" style="cursor:pointer;" onclick="${chatSelectMode ? `const box=this.querySelector('input'); box.checked=!box.checked; toggleChatSelection('${c.id}', box.checked);` : `openSavedChat('${c.id}')`}">
            <div style="display:flex;align-items:center;gap:10px;min-width:0;flex:1;">
              ${chatSelectMode ? `<input type="checkbox" class="chat-row-chk" ${checked} onclick="event.stopPropagation(); toggleChatSelection('${c.id}', this.checked);" />` : ''}
              <div style="min-width:0;">
                <div style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(c.title || 'New chat')}</div>
                <div style="font-size:11.5px;color:var(--fg-3);">${msgCount} msgs · ${dt}</div>
              </div>
            </div>
            ${!chatSelectMode ? `<button class="msg-icon-btn" style="color:#f87171;" onclick="deleteSingleChat('${c.id}', event)" title="Delete"><svg viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/></svg></button>` : ''}
          </div>
        `;
      }).join('');
    }

    function needsPriorContext(text, history) {
      if (!history || !history.length) return false;
      const t = text.toLowerCase();
      if (/\b(it|that|this|those|them|above|previous|earlier|again|continue|expand|fix|change|update|make it|add more|improve|same)\b/.test(t)) return true;
      return text.length < 48;
    }

    /* ─── COMPACT THINKING PANEL ─── */
    function createThinkingPanel({ container, label, body, sites }) {
      const el = typeof container === 'string' ? document.querySelector(container) : container;
      const lbl = typeof label === 'string' ? document.querySelector(label) : label;
      const bod = typeof body === 'string' ? document.querySelector(body) : body;
      const sitesEl = typeof sites === 'string' ? document.querySelector(sites) : sites;

      let userToggled = false;
      let streaming = false;
      let started = Date.now();
      let timer = null;

      el.addEventListener('toggle', () => { if (!streaming) userToggled = true; });

      return {
        start(initialLabel = 'Thinking…') {
          userToggled = false;
          streaming = true;
          started = Date.now();
          bod.textContent = '';
          el.hidden = false;
          el.open = false;
          el.classList.add('streaming', 'pagoda-mode');
          const stages = ['Thinking…', 'Refining…', 'Organizing…'];
          lbl.innerHTML = `<span class="pagoda-loader"><span class="pagoda-ring"></span><svg class="pagoda-svg" viewBox="0 0 32 32" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 4v3"/><path d="M7 11l9-4 9 4"/><path d="M10 11v4h12v-4"/><path d="M6 19l10-4 10 4"/><path d="M9 19v8h14v-8"/><path d="M14 27v-4h4v4"/></svg></span><span class="pagoda-txt">${stages[0]}</span>`;
          let si = 0;
          timer = setInterval(() => {
            if (!streaming) return;
            const elapsedSec = (Date.now() - started) / 1000;
            const nextIdx = Math.min(stages.length - 1, Math.floor(elapsedSec / 2.2));
            if (nextIdx !== si) si = nextIdx;
            const txtEl = lbl.querySelector('.pagoda-txt');
            if (txtEl) txtEl.textContent = `${stages[si]} ${elapsedSec.toFixed(1)}s`;
          }, 200);
        },
        append(text) {
          if (!text) return;
          el.hidden = false;
          bod.textContent += text;
          bod.scrollTop = bod.scrollHeight;
        },
        setSites(queries = [], sources = []) {
          if (!sitesEl || (!queries.length && !sources.length)) return;
          sitesEl.classList.remove('hidden');
          const sHtml = sources.slice(0, 6).map(s => `<a class="src-pill" href="${escapeHtml(s.url)}" target="_blank" rel="noopener">${escapeHtml(s.domain || s.title || s.url)}</a>`).join('');
          sitesEl.innerHTML = sHtml;
        },
        end(doneLabel) {
          streaming = false;
          clearInterval(timer);
          const s = ((Date.now() - started) / 1000).toFixed(1) + 's';
          el.classList.remove('streaming');
          if (!userToggled) el.open = false;
          if (doneLabel && doneLabel !== 'Thought') {
            lbl.textContent = `${doneLabel} · ${s}`;
          } else {
            el.hidden = true;
          }
          return s;
        }
      };
    }

    function extractGeneratedHtml(text, allowPartial = false) {
      if (!text) return null;
      const closed = text.match(/```(?:html|htm)?\s*([\s\S]*?)```/i);
      if (closed) {
        const cand = closed[1].trim();
        if (/<!doctype html|<html|<body|<div|<main|<section|<style/i.test(cand) && cand.length > 40) return cand;
      }
      if (allowPartial) {
        const open = text.match(/```(?:html|htm)?\s*([\s\S]*)$/i);
        if (open) {
          const cand = open[1].trim();
          if (/<!doctype html|<html|<body|<div|<style/i.test(cand) && cand.length > 40) return cand;
        }
        const rawStart = text.search(/<!doctype html|<html/i);
        if (rawStart >= 0) return text.slice(rawStart).trim();
      }
      return null;
    }

    function validateHtml(html) {
      const errors = [];
      if (!/<\/html>/i.test(html)) errors.push('Unclosed </html>');
      if (!/<\/body>/i.test(html)) errors.push('Unclosed </body>');
      const divOpen = (html.match(/<div\b/gi) || []).length;
      const divClose = (html.match(/<\/div>/gi) || []).length;
      if (divOpen !== divClose) errors.push(`Mismatched <div> (${divOpen}/${divClose})`);
      const inlineScripts = [...html.matchAll(/<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/gi)];
      for (const m of inlineScripts) {
        try { new Function(m[1]); } catch (e) { errors.push(`JS error: ${e.message}`); }
      }
      return errors;
    }

    /* ─── REAL FILE DOWNLOADERS ─── */
    function safeFileSlug(title) {
      return String(title || 'forge-output').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'forge-output';
    }

    function triggerBlobDownload(blob, filename) {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    async function downloadImageUrl(url, name = 'forge-image') {
      try {
        const res = await fetch(url);
        const blob = await res.blob();
        const ext = (blob.type.includes('png') ? 'png' : blob.type.includes('webp') ? 'webp' : 'jpg');
        triggerBlobDownload(blob, `${safeFileSlug(name)}.${ext}`);
        toast('Image downloaded');
      } catch {
        window.open(url, '_blank', 'noopener');
      }
    }

    async function downloadDocxFile(title, markdownText) {
      const filename = safeFileSlug(title) + '.docx';
      if (window.docx && window.docx.Document && window.docx.Packer) {
        try {
          const { Document, Packer, Paragraph, TextRun, HeadingLevel } = window.docx;
          const lines = String(markdownText || '').split('\n');
          const children = [new Paragraph({ text: title || 'Forge Document', heading: HeadingLevel.TITLE }), new Paragraph({ text: '' })];
          for (const raw of lines) {
            const line = raw.trim();
            if (!line) { children.push(new Paragraph({ text: '' })); continue; }
            if (/^#{1,3}\s+/.test(line)) {
              const lvl = (line.match(/^#+/) || ['#'])[0].length;
              children.push(new Paragraph({ text: line.replace(/^#{1,3}\s+/, '').replace(/\*\*/g, ''), heading: lvl === 1 ? HeadingLevel.HEADING_1 : lvl === 2 ? HeadingLevel.HEADING_2 : HeadingLevel.HEADING_3 }));
            } else {
              children.push(new Paragraph({ children: [new TextRun(line.replace(/\*\*/g, '').replace(/^[-*]\s+/, '• '))] }));
            }
          }
          const doc = new Document({ sections: [{ properties: {}, children }] });
          triggerBlobDownload(await Packer.toBlob(doc), filename);
          toast(`Downloaded ${filename}`);
          return;
        } catch {}
      }
      const wordHtml = `<html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title></head><body><h1>${escapeHtml(title)}</h1><div>${formatCleanMarkdown(markdownText)}</div></body></html>`;
      triggerBlobDownload(new Blob([wordHtml], { type: 'application/msword' }), safeFileSlug(title) + '.doc');
      toast('Downloaded Word file');
    }

    async function downloadPptxFile(title, slidesData) {
      const filename = safeFileSlug(title) + '.pptx';
      if (window.PptxGenJS && Array.isArray(slidesData) && slidesData.length) {
        try {
          const pptx = new window.PptxGenJS();
          pptx.layout = 'LAYOUT_16x9';
          pptx.title = title || 'Presentation';
          for (const sl of slidesData) {
            const slide = pptx.addSlide();
            slide.background = { color: '111318' };
            slide.addText(String(sl.title || 'Slide'), { x: 0.6, y: 0.5, w: 8.8, h: 0.8, fontSize: 28, bold: true, color: 'FFFFFF' });
            const bullets = Array.isArray(sl.bullets) ? sl.bullets : [];
            if (bullets.length) slide.addText(bullets.map(b => ({ text: String(b), options: { bullet: true, breakLine: true } })), { x: 0.7, y: 1.5, w: 8.6, h: 3.6, fontSize: 16, color: 'D4D4D8' });
          }
          await pptx.writeFile({ fileName: filename });
          toast(`Downloaded ${filename}`);
          return;
        } catch {}
      }
      triggerBlobDownload(new Blob([JSON.stringify({ title, slides: slidesData }, null, 2)], { type: 'application/json' }), safeFileSlug(title) + '.json');
    }

    function downloadXlsxFile(title, rows) {
      const filename = safeFileSlug(title) + '.xlsx';
      if (window.XLSX && Array.isArray(rows) && rows.length) {
        const ws = window.XLSX.utils.aoa_to_sheet(rows);
        const wb = window.XLSX.utils.book_new();
        window.XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
        window.XLSX.writeFile(wb, filename);
        toast(`Downloaded ${filename}`);
        return;
      }
      const csv = (rows || []).map(r => r.map(c => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
      triggerBlobDownload(new Blob([csv], { type: 'text/csv' }), safeFileSlug(title) + '.csv');
    }

    /* ─── SRC VIEWBOX ICON ACTIONS (Copy, Retry, Export, Share, Data) ─── */
    function renderMessageActions(tid) {
      return `
        <div class="msg-actions">
          <button class="msg-icon-btn" onclick="copyTurn('${tid}')" title="Copy"><svg viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg></button>
          <button class="msg-icon-btn" onclick="retryTurn('${tid}')" title="Retry"><svg viewBox="0 0 24 24"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg></button>
          <button class="msg-icon-btn" onclick="exportTurn('${tid}')" title="Export"><svg viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg></button>
          <button class="msg-icon-btn" onclick="shareTurn('${tid}')" title="Share"><svg viewBox="0 0 24 24"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg></button>
          <button class="msg-icon-btn" onclick="toggleSrcBox('${tid}')" title="Sources & Data"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg></button>
        </div>
        <div class="src-viewbox hidden" id="src_${tid}"></div>
      `;
    }

    function copyTurn(tid) {
      const t = turnRegistry.get(tid);
      if (!t) return;
      navigator.clipboard?.writeText(t.rawText || t.prompt || '').then(() => toast('Copied')).catch(() => toast('Copy unavailable'));
    }
    function retryTurn(tid) {
      const t = turnRegistry.get(tid);
      if (!t) return;
      document.getElementById('promptInput').value = t.prompt;
      submitPrompt();
    }
    function exportTurn(tid) {
      const t = turnRegistry.get(tid);
      if (!t) return;
      if (t.html) { triggerBlobDownload(new Blob([t.html], { type: 'text/html;charset=utf-8' }), safeFileSlug(t.prompt) + '.html'); toast('Exported HTML'); }
      else { downloadDocxFile(t.prompt.slice(0, 48), t.rawText || ''); }
    }
    async function shareTurn(tid) {
      const t = turnRegistry.get(tid);
      if (!t) return;
      const text = t.rawText || t.prompt || '';
      if (navigator.share) { try { await navigator.share({ title: 'Forge AI', text }); return; } catch {} }
      navigator.clipboard?.writeText(text).then(() => toast('Copied for sharing'));
    }
    function toggleSrcBox(tid) {
      const t = turnRegistry.get(tid);
      const box = document.getElementById('src_' + tid);
      if (!t || !box) return;
      if (!box.classList.contains('hidden')) { box.classList.add('hidden'); return; }
      const usage = t.usage || {};
      const estTokens = usage.totalTokenCount || Math.max(1, Math.round(((t.prompt || '').length + (t.rawText || '').length) / 4));
      const sourcesHtml = (t.sources || []).length
        ? `<div>${t.sources.map(s => `<a class="src-pill" style="margin:2px 4px 0 0;" href="${escapeHtml(s.url)}" target="_blank" rel="noopener">${escapeHtml(s.domain || s.title || s.url)}</a>`).join('')}</div>`
        : '';
      box.innerHTML = `
        <span class="src-tag">FORGE AI</span>
        <div>${escapeHtml(t.elapsed || '-')} · ${estTokens} tokens · ${(t.rawText || '').length} chars</div>
        ${sourcesHtml}
      `;
      box.classList.remove('hidden');
    }

    function openGeneratedPreview(id) {
      const item = builtPreviews.get(id);
      if (!item) return;
      openCleanPreviewModal(item.title, item.html);
    }

    function downloadGeneratedHtml(id) {
      const item = builtPreviews.get(id);
      if (!item) return;
      triggerBlobDownload(new Blob([item.html], { type: 'text/html;charset=utf-8' }), safeFileSlug(item.title) + '.html');
      toast('Downloaded HTML');
    }

    async function downloadAppZip(id) {
      const item = builtPreviews.get(id);
      if (!item || !item.html) { toast('No app ready to zip'); return; }
      const slug = safeFileSlug(item.title);
      if (!window.JSZip) {
        downloadGeneratedHtml(id);
        return;
      }
      try {
        const zip = new window.JSZip();
        zip.file('index.html', item.html);
        zip.file('README.md', `# ${item.title}\n\nGenerated by Forge AI.\nOpen \`index.html\` in any browser or deploy directly to Render/Netlify/GitHub Pages.\n`);
        zip.file('manifest.json', JSON.stringify({
          name: item.title,
          short_name: slug.slice(0, 12),
          start_url: './index.html',
          display: 'standalone',
          background_color: '#101012',
          theme_color: '#101012'
        }, null, 2));
        const blob = await zip.generateAsync({ type: 'blob' });
        triggerBlobDownload(blob, `${slug}.zip`);
        toast(`Downloaded ${slug}.zip`);
      } catch (err) {
        toast('ZIP failed — downloaded HTML instead');
        downloadGeneratedHtml(id);
      }
    }

    function togglePreviewPane(pid, mode) {
      const card = document.querySelector(`[data-pid="${pid}"]`);
      if (!card) return;
      card.querySelector('iframe').classList.toggle('hidden', mode === 'code');
      card.querySelector('.live-code-pane').classList.toggle('hidden', mode !== 'code');
      card.querySelectorAll('.pv-tab').forEach(b => b.classList.toggle('active', b.dataset.mode === mode));
    }

    function openImageFullscreen(imgUrl, titleText) {
      const m = ensurePreviewModal();
      m.classList.remove('hidden');
      m.querySelector('#fpmTitle').textContent = titleText || 'Image';
      m.querySelector('#fpmFrame').srcdoc = `<!DOCTYPE html><html><body style="margin:0;background:#09090b;display:grid;place-items:center;min-height:100vh;"><img src="${imgUrl}" style="max-width:100%;max-height:100vh;object-fit:contain;" /></body></html>`;
      m.querySelector('#fpmDlBtn').onclick = () => downloadImageUrl(imgUrl, titleText || 'forge-image');
    }

    /* ─── SSE STREAM CLIENT (with AbortController stop support) ─── */
    async function streamForgeAI({ prompt, history = [], images = [], mode = 'Fast', thinking = true, enableSearch = false, signal }, handlers = {}) {
      // 1. Primary: zero-buffer NDJSON /api/chat
      try {
        const res = await fetch(`${FORGE_API_BASE}/api/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal,
          body: JSON.stringify({ message: prompt, history, images, mode, thinking, enableSearch })
        });
        if (!res.ok || !res.body) throw new Error('ndjson_unavailable');
        const ctype = res.headers.get('content-type') || '';
        if (!ctype.includes('ndjson')) throw new Error('not_ndjson');

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let answerText = '';
        let thinkText = '';
        let usage = null;
        let queries = [];
        let sources = [];
        let streamErr = null;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';
          for (const line of lines) {
            if (!line.trim()) continue;
            let msg;
            try { msg = JSON.parse(line); } catch { continue; }
            if (msg.type === 'thinking' && msg.text) {
              thinkText += msg.text;
              handlers.onThink?.(msg.text, thinkText);
            } else if (msg.type === 'answer' && msg.text) {
              answerText += msg.text;
              handlers.onAnswer?.(msg.text, answerText);
            } else if (msg.type === 'search') {
              queries = msg.queries || queries;
              sources = msg.sources || sources;
              handlers.onSearch?.(queries, sources);
            } else if (msg.type === 'done') {
              if (msg.usage) usage = msg.usage;
              if (msg.queries) queries = msg.queries;
              if (msg.sources) sources = msg.sources;
            } else if (msg.type === 'error') {
              streamErr = msg.text || msg.error || 'Stream error';
            }
          }
        }
        if (streamErr && !answerText) throw new Error(streamErr);
        if (answerText) return { text: answerText, thoughts: thinkText, usage, queries, sources };
        throw new Error('empty_ndjson');
      } catch (err) {
        if (err?.name === 'AbortError') throw err;
        // 2. Fallback: JSON /api/ai
        const res = await fetch(`${FORGE_API_BASE}/api/ai`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal,
          body: JSON.stringify({ prompt, history, images, mode, enableSearch, timeoutMs: 12000 })
        });
        const data = await res.json();
        if (!res.ok || !data.text) throw new Error(data.error || err?.message || 'Request failed');
        if (data.thoughts) handlers.onThink?.(data.thoughts, data.thoughts);
        if (data.grounding?.sources?.length) handlers.onSearch?.(data.grounding.queries || [], data.grounding.sources || []);
        handlers.onAnswer?.(data.text, data.text);
        return { text: data.text, thoughts: data.thoughts || '', usage: data.usage || null, queries: data.grounding?.queries || [], sources: data.grounding?.sources || [] };
      }
    }

    async function requestSmartImages(userText, signal) {
      const res = await fetch(`${FORGE_API_BASE}/api/image/smart`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal,
        body: JSON.stringify({ prompt: userText, preferStock: true })
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.json();
    }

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

    async function submitPrompt() {
      const inp = document.getElementById('promptInput');
      const text = inp.value.trim();
      document.getElementById('slashMenu').classList.add('hidden');
      if (!text && !attachments.length) return;

      const low = text.toLowerCase();
      if (low.startsWith('/exam')) { inp.value = ''; openExamHub(); return; }

      document.body.classList.remove('empty-home');
      const chat = getActiveChat();
      const useContext = needsPriorContext(text, chat.messages);
      const historyForCall = useContext ? chat.messages.slice(-12) : [];

      const chosenAgent = activeAgent;
      const agentChipHtml = chosenAgent ? `<div class="agent-chip" style="margin-bottom:2px;"><span>${chosenAgent}</span></div>` : '';
      const attachedHtml = attachments.map(a => `<div class="attached-chip"><span class="docx-badge">${escapeHtml(a.kind || 'DOCX')}</span><span>${escapeHtml(a.name)}</span></div>`).join('');
      const modeUsed = enhanceLevel;
      const pendingAttachments = [...attachments];
      const attachedImages = pendingAttachments
        .filter(a => a.imageBase64)
        .slice(0, 3)
        .map(a => ({ mimeType: a.mimeType || 'image/jpeg', data: a.imageBase64, name: a.name }));
      const attachmentContext = pendingAttachments.map(a => {
        if (a.content && typeof a.content === 'string') {
          return `\n\n--- Attached file: ${a.name} (${a.kind || 'FILE'}) ---\n${a.content.slice(0, 18000)}\n--- End of ${a.name} ---`;
        }
        if (a.imageBase64) return `\n\n[Attached image: ${a.name}]`;
        return `\n\n[Attached file: ${a.name} (${a.kind || 'FILE'})]`;
      }).join('');
      const userText = text || 'Analyze attached files';
      const promptWithFiles = attachmentContext ? (userText + attachmentContext) : userText;
      const scroller = document.getElementById('scrollArea');
      const tid = 't_' + (turnSeq++);

      if (chat.title === 'New chat') chat.title = userText.slice(0, 38);
      chat.messages.push({ role: 'user', text: userText });
      chat.updatedAt = Date.now();
      saveChats();

      const isImage = !/\b(website|site|app|page|clone|dashboard|game|html|css|code|analyze|attached)\b/.test(low) && (
        /\b(image|images|photo|photos|picture|pictures|pic|pics|wallpaper|illustration|logo|portrait|sketch|artwork|poster|banner|avatar|drawing)\b/.test(low)
      );

      const wantsZip = /\bzip\b/.test(low);
      const isBuild = !isImage && (
        /\b(build|create|make|design|clone|generate|develop|code|write)\b/.test(low) &&
        /\b(app|website|site|page|clone|dashboard|game|portfolio|store|shop|chat|todo|calculator|form|ui|landing|tool|html|interface|zip|bundle|project)\b/.test(low)
      );

      const isResearch = chosenAgent === 'Research' || /\b(research|essay|deep dive|latest news|search the web)\b/.test(low);
      const isDocs = chosenAgent === 'Docs';
      const isSlides = chosenAgent === 'Slides';
      const isSheets = chosenAgent === 'AI Sheets';

      inp.value = '';
      inp.blur();
      attachments = [];
      clearAgent();
      renderTray();

      const turn = createTurnDom(agentChipHtml, attachedHtml, userText, tid);
      document.getElementById('feed').appendChild(turn);
      const bodyEl = turn.querySelector('.turn-body');
      const footerEl = turn.querySelector('.turn-footer');
      const think = createThinkingPanel({
        container: `#think_${tid}`,
        label: `#thinkLbl_${tid}`,
        body: `#thinkBody_${tid}`,
        sites: `#thinkSites_${tid}`
      });

      activeAbort = new AbortController();
      const signal = activeAbort.signal;
      setGeneratingState(true);

      turnRegistry.set(tid, { prompt: promptWithFiles, mode: modeUsed, usedContext: useContext, rawText: '', sources: [] });

      try {
        // ─── 1. IMAGES ONLY (clean 2x2 grid of top 4 best + download icons, zero clutter) ───
        if (isImage) {
          think.start('Thinking…');
          scroller.scrollTo({ top: scroller.scrollHeight, behavior: 'smooth' });
          const result = await requestSmartImages(userText, signal);
          const list = [];
          if (result.url) list.push({ url: result.url, best: true });
          for (const c of (result.candidates || [])) {
            if (c.url && !list.some(x => x.url === c.url)) list.push({ url: c.url, best: false });
          }
          // Guarantee 4 images for generated prompts via varied seeds
          while (list.length < 4 && result.source !== 'pixabay') {
            const seed = Math.floor(Math.random() * 999999);
            list.push({ url: `https://image.pollinations.ai/prompt/${encodeURIComponent(userText)}?width=768&height=768&seed=${seed}&nologo=true`, best: false });
          }
          const top4 = list.slice(0, 4);
          bodyEl.innerHTML = `<div class="img-carousel ${top4.length === 1 ? 'single' : ''}">${top4.map((im, idx) => `
            <div class="img-tile">
              ${idx === 0 ? `<span class="img-best-dot" title="Best">★</span>` : ''}
              <img src="${escapeHtml(im.url)}" alt="" loading="lazy" onclick="openImageFullscreen('${escapeHtml(im.url)}', '${escapeHtml(userText).replace(/'/g, '')}')" />
              <button class="img-dl-fab" title="Download" onclick="downloadImageUrl('${escapeHtml(im.url)}', '${escapeHtml(userText).replace(/'/g, '')}-${idx + 1}')">
                <svg class="icon" style="width:14px;height:14px;" viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
              </button>
            </div>
          `).join('')}</div>`;
          const elapsed = think.end('Thought');
          turnRegistry.set(tid, { prompt: promptWithFiles, rawText: top4.map(x => x.url).join('\n'), elapsed, mode: modeUsed, sources: result.pageURL ? [{ title: 'Source', url: result.pageURL, domain: 'source' }] : [] });
          footerEl.innerHTML = renderMessageActions(tid);
          footerEl.classList.remove('hidden');
          chat.messages.push({ role: 'assistant', text: `[Images ready]` });
          saveChats();
          return;
        }

        // ─── 2. CLEAN LIVE BUILD PREVIEW ───
        if (isBuild) {
          const titleGuess = userText.replace(/^(can you|please|could you)\s+/i, '').slice(0, 42);
          const pid = 'prev_' + (previewSeq++);
          builtPreviews.set(pid, { title: titleGuess, html: '' });
          think.start('Thinking…');

          bodyEl.innerHTML = `
            <div class="inline-preview-card" data-pid="${pid}">
              <div class="ip-head">
                <div style="font-weight:600;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:52%;">${escapeHtml(titleGuess)}</div>
                <div style="display:flex;gap:5px;align-items:center;">
                  <button class="pill-btn pv-tab active" data-mode="preview" onclick="togglePreviewPane('${pid}','preview')">Preview</button>
                  <button class="pill-btn pv-tab" data-mode="code" onclick="togglePreviewPane('${pid}','code')">Code</button>
                  <button class="pill-btn" onclick="downloadAppZip('${pid}')" title="Download app as ZIP">ZIP</button>
                  <button class="msg-icon-btn" title="Download HTML" onclick="downloadGeneratedHtml('${pid}')"><svg viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg></button>
                  <button class="pill-btn white" onclick="openGeneratedPreview('${pid}')">Open</button>
                </div>
              </div>
              <iframe sandbox="allow-scripts allow-forms allow-modals" style="width:100%;height:340px;border:none;background:#0f172a;display:block;"></iframe>
              <pre class="live-code-pane hidden"></pre>
            </div>
          `;
          const iframe = bodyEl.querySelector('iframe');
          const codePane = bodyEl.querySelector('.live-code-pane');
          scroller.scrollTo({ top: scroller.scrollHeight, behavior: 'smooth' });

          const buildPrompt = `${chosenAgent ? '[Agent: ' + chosenAgent + ']\n' : ''}Build a production-level, polished, mobile-first, responsive single-file HTML/CSS/JS application for: "${userText}".
Engineering & LaTeX standards:
- Use semantic HTML5, clean CSS custom properties, smooth transitions, accessible contrast, and clean vanilla JS state with zero placeholders or dead buttons.
- Whenever any math, science, or formula appears, include MathJax 3 (https://cdn.jsdelivr.net/npm/mathjax@3/es5/tex-svg.js) with proper $...$, $$...$$, \\(...\\), \\[...\\] delimiters and auto-typeset dynamic DOM updates via MathJax.typesetPromise(). Never leave raw LaTeX or orphan $ signs.
- Return ONE complete self-contained HTML document inside a single \`\`\`html code block.`;

          let lastPaint = 0;
          let lastLen = 0;
          const result = await streamForgeAI({ prompt: buildPrompt, history: historyForCall, mode: modeUsed, thinking: true, signal }, {
            onThink: (d) => think.append(d),
            onAnswer: (_d, full) => {
              const partial = extractGeneratedHtml(full, true);
              if (!partial) return;
              codePane.textContent = partial;
              codePane.scrollTop = codePane.scrollHeight;
              const now = Date.now();
              if (now - lastPaint > 700 && partial.length - lastLen > 60) {
                lastPaint = now;
                lastLen = partial.length;
                builtPreviews.set(pid, { title: titleGuess, html: partial });
                iframe.srcdoc = partial;
              }
            }
          });

          let finalHtml = extractGeneratedHtml(result.text, true) || '';
          if (finalHtml) {
            const errors = validateHtml(finalHtml);
            if (errors.length) {
              think.append(`\nFixing ${errors.length} issue(s)…`);
              try {
                const fixRes = await streamForgeAI({
                  prompt: `Fix these HTML/JS errors and return ONLY the fixed HTML inside one \`\`\`html code block:\n${errors.join('; ')}\n\n${finalHtml}`,
                  mode: 'Fast',
                  thinking: false,
                  signal
                });
                finalHtml = extractGeneratedHtml(fixRes.text, false) || finalHtml;
              } catch {}
            }
            builtPreviews.set(pid, { title: titleGuess, html: finalHtml });
            codePane.textContent = finalHtml;
            iframe.srcdoc = finalHtml;
            addFileRecord(titleGuess, wantsZip ? 'ZIP' : 'HTML', () => wantsZip ? downloadAppZip(pid) : downloadGeneratedHtml(pid), finalHtml);
            if (wantsZip) {
              bodyEl.insertAdjacentHTML('beforeend', `<div class="file-card"><div style="display:flex;align-items:center;gap:10px;"><span class="file-badge" style="background:rgba(168,85,247,0.16);color:#d8b4fe;">ZIP</span><span style="font-weight:600;font-size:13px;">${escapeHtml(safeFileSlug(titleGuess))}.zip</span></div><button class="pill-btn white" onclick="downloadAppZip('${pid}')">Download ZIP</button></div>`);
            }
          } else {
            bodyEl.innerHTML = `<div class="forge-reply">${formatCleanMarkdown(result.text)}</div>`;
            await typesetNode(bodyEl);
          }
          const elapsed = think.end('Thought');
          turnRegistry.set(tid, { prompt: promptWithFiles, rawText: finalHtml || result.text, html: finalHtml || null, elapsed, mode: modeUsed, usage: result.usage, sources: result.sources || [] });
          footerEl.innerHTML = renderMessageActions(tid);
          footerEl.classList.remove('hidden');
          chat.messages.push({ role: 'assistant', text: finalHtml ? `Built "${titleGuess}"` : result.text });
          saveChats();
          return;
        }

        // ─── 3. SLIDES / SHEETS / DOCS / RESEARCH / CHAT ───
        think.start('Thinking…');
        bodyEl.innerHTML = `<div class="forge-reply" style="color:var(--fg-3);">…</div>`;
        const replyEl = bodyEl.querySelector('.forge-reply');

        let finalPrompt = userText;
        if (isSlides) finalPrompt = `Create a complete presentation for: "${userText}". Respond ONLY with valid JSON: {"title":"...","slides":[{"title":"...","bullets":["...","...","..."]}]} (5-7 slides).`;
        else if (isSheets) finalPrompt = `Create a structured spreadsheet for: "${userText}". Respond ONLY with valid JSON: {"title":"...","rows":[["Col1","Col2",...],["v1","v2",...]]} (6-12 rows).`;
        else if (isResearch) finalPrompt = `Write a thorough, complete long-form research essay on: "${userText}" with headings, evidence, and conclusion.`;
        else if (isDocs) finalPrompt = `Write a complete, polished document for: "${userText}" with clean headings and full detail.`;

        scroller.scrollTo({ top: scroller.scrollHeight, behavior: 'smooth' });

        const result = await streamForgeAI({
          prompt: finalPrompt,
          history: historyForCall,
          mode: isResearch || isDocs ? 'Enhanced' : modeUsed,
          thinking: true,
          enableSearch: isResearch,
          signal
        }, {
          onThink: (d) => think.append(d),
          onSearch: (q, s) => think.setSites(q, s),
          onAnswer: (_d, full) => {
            if (!isSlides && !isSheets) {
              replyEl.style.color = '#e4e4e7';
              replyEl.innerHTML = formatCleanMarkdown(full);
            }
          }
        });

        let extraFileHtml = '';
        if (isSlides) {
          const m = result.text.match(/\{[\s\S]*\}/);
          let parsed = null; try { if (m) parsed = JSON.parse(m[0]); } catch {}
          if (parsed?.slides?.length) {
            const stitle = parsed.title || userText.slice(0, 42);
            const sid = 'sl_' + Date.now();
            window[sid] = parsed.slides;
            addFileRecord(stitle, 'PPTX', () => downloadPptxFile(stitle, parsed.slides));
            replyEl.style.color = '#e4e4e7';
            replyEl.innerHTML = `<strong>${escapeHtml(stitle)}</strong>` + parsed.slides.map((s, i) => `<div class="step-block" style="margin-top:6px;"><div class="step-top"><span class="step-tag tag-tool">Slide ${i + 1}</span></div><strong>${escapeHtml(s.title)}</strong><div style="font-size:12.5px;color:#d4d4d8;">${(s.bullets || []).map(b => '• ' + escapeHtml(b)).join('<br>')}</div></div>`).join('');
            extraFileHtml = `<div class="file-card"><div style="display:flex;align-items:center;gap:10px;"><span class="file-badge pptx">PPTX</span><span style="font-weight:600;font-size:13px;">${escapeHtml(safeFileSlug(stitle))}.pptx</span></div><button class="pill-btn white" onclick="downloadPptxFile('${escapeHtml(stitle).replace(/'/g, '')}', window.${sid})">Download</button></div>`;
          } else { replyEl.style.color = '#e4e4e7'; replyEl.innerHTML = formatCleanMarkdown(result.text); }
        } else if (isSheets) {
          const m = result.text.match(/\{[\s\S]*\}/);
          let parsed = null; try { if (m) parsed = JSON.parse(m[0]); } catch {}
          if (parsed?.rows?.length) {
            const shTitle = parsed.title || userText.slice(0, 42);
            const shId = 'sh_' + Date.now();
            window[shId] = parsed.rows;
            addFileRecord(shTitle, 'XLSX', () => downloadXlsxFile(shTitle, parsed.rows));
            const head = parsed.rows[0].map(h => `<th>${escapeHtml(h)}</th>`).join('');
            const bodyRows = parsed.rows.slice(1).map(r => `<tr>${r.map(c => `<td>${escapeHtml(c)}</td>`).join('')}</tr>`).join('');
            replyEl.style.color = '#e4e4e7';
            replyEl.innerHTML = `<strong>${escapeHtml(shTitle)}</strong><div class="sheet-table-wrap"><table class="sheet-table"><thead><tr>${head}</tr></thead><tbody>${bodyRows}</tbody></table></div>`;
            extraFileHtml = `<div class="file-card"><div style="display:flex;align-items:center;gap:10px;"><span class="file-badge xlsx">XLSX</span><span style="font-weight:600;font-size:13px;">${escapeHtml(safeFileSlug(shTitle))}.xlsx</span></div><button class="pill-btn white" onclick="downloadXlsxFile('${escapeHtml(shTitle).replace(/'/g, '')}', window.${shId})">Download</button></div>`;
          } else { replyEl.style.color = '#e4e4e7'; replyEl.innerHTML = formatCleanMarkdown(result.text); }
        } else {
          replyEl.style.color = '#e4e4e7';
          replyEl.innerHTML = formatCleanMarkdown(result.text);
          await typesetNode(replyEl);
          if (isResearch || isDocs) {
            const docTitle = userText.slice(0, 52);
            addFileRecord(docTitle, 'DOCX', () => downloadDocxFile(docTitle, result.text));
            extraFileHtml = `<div class="file-card"><div style="display:flex;align-items:center;gap:10px;"><span class="file-badge">DOCX</span><span style="font-weight:600;font-size:13px;">${escapeHtml(safeFileSlug(docTitle))}.docx</span></div><button class="pill-btn white" onclick="downloadDocxFile('${escapeHtml(docTitle).replace(/'/g, '')}', turnRegistry.get('${tid}').rawText)">Download</button></div>`;
          }
        }

        if (extraFileHtml) bodyEl.insertAdjacentHTML('beforeend', extraFileHtml);
        const elapsed = think.end('Thought');
        turnRegistry.set(tid, { prompt: promptWithFiles, rawText: result.text, elapsed, mode: modeUsed, usage: result.usage, sources: result.sources || [] });
        footerEl.innerHTML = renderMessageActions(tid);
        footerEl.classList.remove('hidden');
        chat.messages.push({ role: 'assistant', text: result.text.slice(0, 4000) });
        chat.updatedAt = Date.now();
        saveChats();
      } catch (err) {
        if (err?.name === 'AbortError') {
          think.end('Stopped');
        } else if (isNetworkError(err)) {
          queuePendingPrompt({ text: userText, mode: modeUsed, agent: chosenAgent });
          bodyEl.innerHTML = `<div class="forge-reply"><span class="offline-retry-badge">Waiting for connection… will resend automatically.</span></div>`;
          think.end('Waiting');
        } else {
          bodyEl.innerHTML = `<div class="forge-reply" style="color:#fca5a5;">Failed, try again.</div>`;
          think.end('Failed');
        }
      } finally {
        activeAbort = null;
        setGeneratingState(false);
        scroller.scrollTo({ top: scroller.scrollHeight, behavior: 'smooth' });
      }
    }

    setTimeout(() => { renderChatsList(); renderSitesList(); }, 0);

    /* AUDIO & VIDEO CALL */
    async function startCall(type) {
      callType = type;
      document.getElementById('callOverlay').classList.remove('hidden');
      document.getElementById('callModeLabel').textContent = type === 'video' ? 'Video Call · Forge' : 'Audio Call · Forge';
      document.getElementById('voiceOrb').classList.toggle('hidden', type === 'video');
      document.getElementById('videoBox').classList.toggle('hidden', type !== 'video');
      if (type === 'video' && navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        try {
          callStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
          document.getElementById('callVideo').srcObject = callStream;
          document.getElementById('videoFallback').classList.add('hidden');
        } catch {
          document.getElementById('videoFallback').classList.remove('hidden');
        }
      }
    }

    function switchCallType() { startCall(callType === 'audio' ? 'video' : 'audio'); }

    function forgeVoiceReply(text) {
      document.getElementById('callCaption').textContent = `"${text}"`;
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
      }
    }

    function endCall() {
      document.getElementById('callOverlay').classList.add('hidden');
      if (callStream) { callStream.getTracks().forEach(t => t.stop()); callStream = null; }
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    }

    /* APK DOWNLOAD */
    function downloadExamHubApk() {
      toast('APK requires Android build — cannot compile signed APK in browser');
    }

    /* EXAM HUB PANEL LOADER (clean Forge-only build; opens ./exam-hub.html immediately) */
    function openExamHub(tab) {
      document.getElementById('examHubOverlay').classList.remove('hidden');
      const frame = document.getElementById('examHubFrame');
      if (!examHubLoaded && frame) {
        frame.removeAttribute('srcdoc');
        frame.src = './exam-hub.html';
        examHubLoaded = true;
      }
      if (tab) toast(`Exam Hub · ${tab}`);
    }

    function closeExamHub() {
      document.getElementById('examHubOverlay').classList.add('hidden');
    }

    function escapeHtml(s) { return s.replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m])); }
    let toastTimer;
    function toast(msg) { const el = document.getElementById('toast'); el.textContent = msg; el.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 2100); }

(function(){
      const sa = document.getElementById('scrollArea');
      const fab = document.getElementById('scrollDownFab');
      if (sa && fab) {
        sa.addEventListener('scroll', () => {
          const dist = sa.scrollHeight - sa.scrollTop - sa.clientHeight;
          fab.classList.toggle('hidden', dist < 240);
        });
      }
    })();


    /* ─── OFFLINE AUTO-QUEUE & AUTO-RESEND ─── */
    const PENDING_LS = 'forge_pending_queue_v1';
    function isNetworkError(err) {
      if (!navigator.onLine) return true;
      const m = String(err && err.message || err || '').toLowerCase();
      return m.includes('failed to fetch') || m.includes('networkerror') || m.includes('load failed') || m.includes('network request failed');
    }
    function readPendingQueue() {
      try { return JSON.parse(localStorage.getItem(PENDING_LS) || '[]'); } catch { return []; }
    }
    function writePendingQueue(q) {
      try { localStorage.setItem(PENDING_LS, JSON.stringify(q.slice(-10))); } catch {}
    }
    function queuePendingPrompt(item) {
      const q = readPendingQueue();
      q.push({ text: item.text, mode: item.mode || 'Fast', agent: item.agent || '', ts: Date.now() });
      writePendingQueue(q);
    }
    let _flushingQueue = false;
    async function flushPendingResendQueue() {
      if (_flushingQueue || !navigator.onLine) return;
      const q = readPendingQueue();
      if (!q.length) return;
      _flushingQueue = true;
      try {
        const next = q.shift();
        writePendingQueue(q);
        const inp = document.getElementById('promptInput');
        if (inp && next && next.text) {
          toast('Back online — resending message…');
          if (next.mode && typeof setEnhanceLevel === 'function') setEnhanceLevel(next.mode);
          inp.value = next.text;
          await submitPrompt();
        }
      } finally {
        _flushingQueue = false;
        if (readPendingQueue().length && navigator.onLine) {
          setTimeout(flushPendingResendQueue, 1200);
        }
      }
    }
    window.addEventListener('online', () => { setTimeout(flushPendingResendQueue, 600); });
    setTimeout(() => { if (navigator.onLine && readPendingQueue().length) flushPendingResendQueue(); }, 2000);

    /* ─── USER BUBBLE LONG-PRESS (Touch Hold) & RIGHT-CLICK COPY / EDIT POPUP ─── */
    let _userPopEl = null;
    function dismissUserPop() {
      if (_userPopEl && _userPopEl.parentNode) _userPopEl.parentNode.removeChild(_userPopEl);
      _userPopEl = null;
    }
    function extractUserBubbleText(bubble) {
      const clone = bubble.cloneNode(true);
      clone.querySelectorAll('.user-action-pop, .agent-chip, .attached-chip').forEach(el => el.remove());
      return (clone.innerText || clone.textContent || '').trim();
    }
    function showUserBubblePop(bubble) {
      dismissUserPop();
      const raw = extractUserBubbleText(bubble);
      if (!raw) return;
      const pop = document.createElement('div');
      pop.className = 'user-action-pop';
      pop.innerHTML = `
        <button class="user-action-btn" data-uact="edit" title="Edit">
          <svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z"/></svg>
          <span>Edit</span>
        </button>
        <button class="user-action-btn" data-uact="copy" title="Copy">
          <svg viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
          <span>Copy</span>
        </button>
      `;
      pop.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const act = ev.target.closest('[data-uact]')?.dataset.uact;
        if (act === 'copy') {
          navigator.clipboard?.writeText(raw).then(() => toast('Copied')).catch(() => toast('Copy unavailable'));
        } else if (act === 'edit') {
          const inp = document.getElementById('promptInput');
          if (inp) {
            inp.value = raw;
            inp.focus();
            inp.setSelectionRange(raw.length, raw.length);
            if (typeof onComposerInput === 'function') onComposerInput();
          }
        }
        dismissUserPop();
      });
      bubble.appendChild(pop);
      _userPopEl = pop;
    }

    (function bindUserBubbleLongPress() {
      let pressTimer = null;
      let startX = 0, startY = 0;
      document.addEventListener('touchstart', (e) => {
        const bubble = e.target.closest?.('.user-bubble');
        if (!bubble || e.target.closest('.user-action-pop')) return;
        const t = e.touches && e.touches[0];
        startX = t ? t.clientX : 0;
        startY = t ? t.clientY : 0;
        clearTimeout(pressTimer);
        pressTimer = setTimeout(() => { showUserBubblePop(bubble); }, 450);
      }, { passive: true });
      document.addEventListener('touchmove', (e) => {
        const t = e.touches && e.touches[0];
        if (!t) return;
        if (Math.hypot(t.clientX - startX, t.clientY - startY) > 12) clearTimeout(pressTimer);
      }, { passive: true });
      document.addEventListener('touchend', () => clearTimeout(pressTimer), { passive: true });
      document.addEventListener('touchcancel', () => clearTimeout(pressTimer), { passive: true });
      document.addEventListener('contextmenu', (e) => {
        const bubble = e.target.closest?.('.user-bubble');
        if (!bubble) return;
        e.preventDefault();
        showUserBubblePop(bubble);
      });
      document.addEventListener('click', (e) => {
        if (_userPopEl && !e.target.closest?.('.user-action-pop')) dismissUserPop();
      });
    })();

    /* Sync composer dim/focus class cleanly on mobile & desktop */
    (function syncComposerFocus() {
      const inp = document.getElementById('promptInput');
      const box = inp?.closest('.composer-box');
      if (!inp || !box) return;
      inp.addEventListener('focus', () => box.classList.add('is-focused'));
      inp.addEventListener('blur', () => box.classList.remove('is-focused'));
    })()