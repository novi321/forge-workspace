/* Auto-render any dynamically injected LaTeX in Practice CATs, Exams & Notes */
(function () {
  let mjTimer = null;
  let mjRunning = false;

  function looksLikeLatex(text) {
    return text && (/\$[^$]+\$|\\\(|\\\[|\\frac|\\sqrt|\\sum|\\int|\\alpha|\\beta|\\theta/.test(text));
  }

  async function runMj() {
    if (mjRunning || !window.MathJax || typeof window.MathJax.typesetPromise !== 'function') return;
    mjRunning = true;
    try {
      if (typeof window.MathJax.typesetClear === 'function') window.MathJax.typesetClear();
      await window.MathJax.typesetPromise([document.body]);
    } catch {}
    mjRunning = false;
  }

  function scheduleMj() {
    clearTimeout(mjTimer);
    mjTimer = setTimeout(runMj, 160);
  }

  const mo = new MutationObserver((mutations) => {
    for (const m of mutations) {
      for (const n of m.addedNodes) {
        if (n.nodeType === 1 && !n.classList?.contains('MathJax') && looksLikeLatex(n.textContent)) {
          scheduleMj();
          return;
        }
      }
    }
  });

  if (document.body) {
    mo.observe(document.body, { childList: true, subtree: true });
    setTimeout(runMj, 900);
    setTimeout(runMj, 2200);
  }
  window.addEventListener('load', () => setTimeout(runMj, 500));

  /* Shared Kenyan University Past-Paper Repository API (via Forge proxy) */
  window.AstralPapers = {
    base: 'https://forge-proxy.onrender.com',
    async chuka(q = '', page = 0, size = 20) {
      const r = await fetch(`${this.base}/api/papers/chuka?q=${encodeURIComponent(q)}&page=${page}&size=${size}`);
      return await r.json();
    },
    async oai(baseUrl, setSpec = '', limit = 30) {
      const r = await fetch(`${this.base}/api/papers/oai?base=${encodeURIComponent(baseUrl)}&set=${encodeURIComponent(setSpec)}&limit=${limit}`);
      return await r.json();
    },
    async strathmore(courseUrl) {
      const r = await fetch(`${this.base}/api/papers/strathmore?url=${encodeURIComponent(courseUrl)}`);
      return await r.json();
    }
  };
})();