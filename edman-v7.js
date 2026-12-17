/* ============================================================
   Edman v7
     ① متصفح داخلي: شريط عنوان + قراءة أي صفحة جوّه الموقع + رجوع/تقدّم + اختصارات
     ② مساعد ذكي: أوامر محلية أكتر (تشغيل المقاطع، الصوت، السرعة، مصغّر، متصفح…)
                  + شات AI حقيقي بمفتاح اختياري (OpenAI-compatible)
     ③ مشغّل احترافي: استكمال من حيث ما وقفت + سرعة + تشغيل مصغّر + اختصارات
     ④ «شوفت قبل كده»: قايمة آخر المقاطع اللي اتفرجت عليها
     ⑤ PWA: يتثبّت على الموبايل/الكمبيوتر ويتفتح زي التطبيق
   ============================================================ */
(() => {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const LS = localStorage;

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = (s) => String(s || '')
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[‌‍]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  function toast(m) {
    const t = $('#toast');
    if (!t) return;
    t.textContent = m;
    t.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { t.hidden = true; }, 2600);
  }

  function fmtTime(sec) {
    sec = Math.max(0, Math.round(Number(sec) || 0));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    const p = (n) => String(n).padStart(2, '0');
    return h ? h + ':' + p(m) + ':' + p(s) : m + ':' + p(s);
  }

  /* ══════════════════════════════════════════════════════════
     ① المتصفح الداخلي
     ══════════════════════════════════════════════════════════ */
  const QUICK = [
    { n: 'ويكيبيديا', u: 'https://ar.wikipedia.org/wiki/%D8%A7%D9%84%D8%B5%D9%81%D8%AD%D8%A9_%D8%A7%D9%84%D8%B1%D8%A6%D9%8A%D8%B3%D9%8A%D8%A9' },
    { n: 'أرشيف', u: 'https://archive.org/' },
    { n: 'جوجل', u: 'https://www.google.com/' },
    { n: 'يوتيوب', u: 'https://www.youtube.com/' },
    { n: 'بينج', u: 'https://www.bing.com/' },
    { n: 'جيت هاب', u: 'https://github.com/' },
    { n: 'ريديت', u: 'https://www.reddit.com/' },
    { n: 'أخبار', u: 'https://news.google.com/' }
  ];

  const brState = { stack: [], idx: -1, token: 0 };
  let brEmptyHTML = '';

  function isUrlLike(t) {
    t = String(t || '').trim();
    if (!t) return null;
    if (/^https?:\/\//i.test(t)) return t;
    if (/^[\w-]+(\.[\w-]+)+([\/?#]\S*)?$/i.test(t) && !/\s/.test(t)) return 'https://' + t;
    return null;
  }

  function hostOf(u) {
    try { return new URL(u).hostname.replace(/^www\./, ''); } catch (_) { return ''; }
  }

  const READERS = [
    u => 'https://api.allorigins.win/raw?url=' + encodeURIComponent(u),
    u => 'https://api.codetabs.com/v1/proxy?quest=' + encodeURIComponent(u),
    u => 'https://r.jina.ai/' + u,
    u => 'https://api.allorigins.win/get?url=' + encodeURIComponent(u)
  ];

  function readPageAny(url) {
    const jobs = READERS.map(async (fn) => {
      const ctl = new AbortController();
      const tm = setTimeout(() => ctl.abort(), 8000);
      try {
        const r = await fetch(fn(url), { signal: ctl.signal });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        let txt = await r.text();
        if (/^\s*\{\s*"contents"\s*:/.test(txt)) {
          try {
            const j = JSON.parse(txt);
            if (j && typeof j.contents === 'string') txt = j.contents;
          } catch (_) { }
        }
        if (!txt || txt.length < 120) throw new Error('short');
        if (/^\s*\{\s*"code"\s*:|AuthenticationRequiredError/i.test(txt)) throw new Error('blocked');
        return txt;
      } finally { clearTimeout(tm); }
    });
    return new Promise((res, rej) => {
      let pending = jobs.length, done = false;
      const timer = setTimeout(() => { if (!done) { done = true; rej(new Error('timeout')); } }, 9500);
      jobs.forEach(p => p.then(v => {
        if (!done) { done = true; clearTimeout(timer); res(v); }
      }).catch(() => {
        if (--pending === 0 && !done) { done = true; clearTimeout(timer); rej(new Error('all failed')); }
      }));
    });
  }

  /* ويكيبيديا: عرض مباشر من الـ API (سريع وبدون بروكسي) */
  async function fetchWikiPage(url) {
    const u = new URL(url);
    if (!/(^|\.)wikipedia\.org$/i.test(u.hostname)) return null;
    const m = u.pathname.match(/^\/wiki\/(.+)$/);
    if (!m) return null;
    const lang = u.hostname.split('.')[0] || 'ar';
    const title = decodeURIComponent(m[1]).replace(/_/g, ' ');
    const api = 'https://' + lang + '.wikipedia.org/w/api.php?action=query&prop=extracts|pageimages&explaintext=1&piprop=original|thumbnail&pithumbsize=640&format=json&origin=*&redirects=1&titles='
      + encodeURIComponent(title);
    const r = await fetch(api);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json();
    const p = Object.values((j.query && j.query.pages) || {})[0];
    if (!p || !p.extract) throw new Error('no extract');
    const html = String(p.extract).split(/\n+/).filter(Boolean).map(line => {
      if (/^={2,}.*={2,}$/.test(line)) return '<h3>' + esc(line.replace(/=/g, '').trim()) + '</h3>';
      return '<p>' + esc(line) + '</p>';
    }).join('');
    const images = [];
    if (p.original && p.original.source) images.push(p.original.source);
    if (p.thumbnail && p.thumbnail.source && images.indexOf(p.thumbnail.source) === -1) images.push(p.thumbnail.source);
    return { title: p.title || title, html, images };
  }

  /* ماركداون بسيط → HTML آمن (بعد الهروب) */
  function mdToHtml(md) {
    let s = esc(md);
    s = s.replace(/```([\s\S]*?)```/g, (m, c) => '<pre>' + c + '</pre>');
    s = s.replace(/^###### (.*)$/gm, '<h6>$1</h6>')
      .replace(/^##### (.*)$/gm, '<h5>$1</h5>')
      .replace(/^#### (.*)$/gm, '<h4>$1</h4>')
      .replace(/^### (.*)$/gm, '<h3>$1</h3>')
      .replace(/^## (.*)$/gm, '<h2>$1</h2>')
      .replace(/^# (.*)$/gm, '<h1>$1</h1>');
    s = s.replace(/!\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)/g, '<img loading="lazy" src="$2" alt="$1" referrerpolicy="no-referrer">');
    s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
    s = s.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
    s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<i>$2</i>');
    s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
    s = s.replace(/^&gt; (.*)$/gm, '<blockquote>$1</blockquote>');
    s = s.replace(/^(-{3,}|\*{3,})$/gm, '<hr>');
    s = s.replace(/^\s*[-*+] (.*)$/gm, '<li>$1</li>');
    s = s.replace(/^\s*\d+[.)] (.*)$/gm, '<li>$1</li>');
    s = s.replace(/(<li>[\s\S]*?<\/li>)(?!\s*<li>)/g, m => '<ul>' + m + '</ul>');
    s = s.split(/\n{2,}/).map(p => {
      const t = p.trim();
      if (!t) return '';
      if (/^<(h\d|ul|ol|pre|blockquote|hr|img|p|div)[ >]/.test(t)) return t;
      return '<p>' + t.replace(/\n/g, '<br>') + '</p>';
    }).join('');
    return s;
  }

  function extractDoc(txt, url) {
    const looksHTML = /<html[\s>]|<body[\s>]|<article[\s>]|<div[\s>]|<p[\s>]/i.test(txt);
    if (!looksHTML) return { title: '', html: mdToHtml(txt), images: [] };

    const doc = new DOMParser().parseFromString(txt, 'text/html');
    const title = (doc.title || '').trim();
    doc.querySelectorAll('script,style,noscript,svg,canvas,iframe,video,audio,form,nav,footer,header,aside,dialog,button').forEach(n => n.remove());
    const root = doc.querySelector('article') || doc.querySelector('main') || doc.body;
    if (!root) return { title, html: '', images: [] };

    const parts = [];
    const seen = new Set();
    root.querySelectorAll('h1,h2,h3,h4,p,li,blockquote,pre,figcaption').forEach(n => {
      const t = (n.textContent || '').replace(/\s+/g, ' ').trim();
      if (!t || t.length < 2 || seen.has(t)) return;
      seen.add(t);
      const tag = n.tagName.toLowerCase();
      if (tag === 'li') parts.push('<li>' + esc(t) + '</li>');
      else if (tag === 'blockquote') parts.push('<blockquote>' + esc(t) + '</blockquote>');
      else if (tag === 'pre') parts.push('<pre>' + esc(t) + '</pre>');
      else if (tag === 'figcaption') parts.push('<p class="muted">' + esc(t) + '</p>');
      else if (/^h[1-4]$/.test(tag)) parts.push('<' + tag + '>' + esc(t) + '</' + tag + '>');
      else parts.push('<p>' + esc(t) + '</p>');
    });
    let html = parts.join('').replace(/(<li>[\s\S]*?<\/li>)(?!\s*<li>)/g, m => '<ul>' + m + '</ul>');
    if (html.length < 220) {
      const bodyTxt = (root.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 4500);
      html = bodyTxt ? '<p>' + esc(bodyTxt).replace(/([.!؟?])\s+/g, '$1</p><p>') + '</p>' : '';
    }
    const images = [...doc.querySelectorAll('img')]
      .map(i => i.getAttribute('src') || '')
      .map(s => { try { return new URL(s, url).href; } catch (_) { return ''; } })
      .filter(s => /^https?:/.test(s) && !/\.(svg)(\?|$)/i.test(s))
      .slice(0, 12);
    return { title, html, images };
  }

  function brSyncNav() {
    const b = $('#brBack'), f = $('#brFwd'), x = $('#brExt');
    if (b) b.disabled = brState.idx <= 0;
    if (f) f.disabled = brState.idx >= brState.stack.length - 1;
    if (x) x.disabled = !brState.stack[brState.idx];
  }

  function brRenderDoc(url, doc) {
    const view = $('#brView');
    if (!view) return;
    view.innerHTML = '<article class="br-doc">'
      + (doc.title ? '<h2 class="br-title">' + esc(doc.title) + '</h2>' : '')
      + '<div class="br-meta"><span>🔗 ' + esc(hostOf(url)) + '</span>'
      + '<a href="' + esc(url) + '" target="_blank" rel="noopener">افتح الأصل ↗</a>'
      + '<button class="mini-btn" id="brIframeBtn" type="button">جرّب عرضها هنا</button></div>'
      + '<div class="br-body">' + (doc.html || '<p class="muted">الصفحة دي فيها نص قليل أو مفيش.</p>') + '</div>'
      + (doc.images && doc.images.length
        ? '<div class="br-imgs">' + doc.images.map(s => '<a href="' + esc(s) + '" target="_blank" rel="noopener"><img loading="lazy" src="' + esc(s) + '" alt="" referrerpolicy="no-referrer"></a>').join('') + '</div>'
        : '')
      + '</article>';
    view.scrollTop = 0;
    const ib = $('#brIframeBtn');
    if (ib) ib.onclick = () => {
      view.innerHTML = '<iframe src="' + esc(url) + '" style="width:100%;height:68vh;border:0;border-radius:12px;background:#fff" referrerpolicy="no-referrer" allowfullscreen></iframe>'
        + '<p class="muted" style="font-size:.75rem;margin:.5rem 0 0">لو الصفحة فضيت، الموقع بيمنع العرض جوّه صفحات تانية — <a href="' + esc(url) + '" target="_blank" rel="noopener">افتحها في تبويب ↗</a></p>';
    };
  }

  function brRenderFail(url) {
    const view = $('#brView');
    if (!view) return;
    view.innerHTML = '<div class="br-fail">'
      + '<b>مش قادر أقرأ الصفحة دي من هنا</b>'
      + '<p>بعض المواقع بتمنع القراءة من المتصفح (حماية أو اشتراك أو حجب). جرّب الطرق دي:</p>'
      + '<div class="br-fail-row">'
      + '<a class="mini-btn dl" href="' + esc(url) + '" target="_blank" rel="noopener">افتح في تبويب ↗</a>'
      + '<button class="mini-btn" id="brTryIframe" type="button">جرّب عرضها هنا</button>'
      + '<button class="mini-btn" id="brGoogle" type="button">دوّر عنها في جوجل</button>'
      + '</div></div>';
    const ib = $('#brTryIframe');
    if (ib) ib.onclick = () => {
      $('#brView').innerHTML = '<iframe src="' + esc(url) + '" style="width:100%;height:68vh;border:0;border-radius:12px;background:#fff" referrerpolicy="no-referrer" allowfullscreen></iframe>';
    };
    const g = $('#brGoogle');
    if (g) g.onclick = () => window.open('https://www.google.com/search?q=' + encodeURIComponent(url), '_blank', 'noopener');
  }

  async function brLoad(url) {
    const view = $('#brView');
    if (!view) return;
    const token = ++brState.token;
    view.innerHTML = '<div class="br-loading"><span class="spinner"></span> بقرأ الصفحة… <button class="mini-btn" id="brLoadIframe" type="button">عرض مباشر</button></div>';
    brSyncNav();
    const lif = $('#brLoadIframe');
    if (lif) lif.onclick = () => {
      $('#brView').innerHTML = '<iframe src="' + esc(url) + '" style="width:100%;height:68vh;border:0;border-radius:12px;background:#fff" referrerpolicy="no-referrer" allowfullscreen></iframe>'
        + '<p class="muted" style="font-size:.75rem;margin:.5rem 0 0">لو الصفحة فضيت، الموقع بيمنع العرض جوّه صفحات تانية — <a href="' + esc(url) + '" target="_blank" rel="noopener">افتحها في تبويب ↗</a></p>';
    };
    try {
      let doc = null;
      try { doc = await fetchWikiPage(url); } catch (_) { doc = null; }
      if (doc) {
        if (token !== brState.token) return;
        brRenderDoc(url, doc);
        return;
      }
      const txt = await readPageAny(url);
      if (token !== brState.token) return;
      brRenderDoc(url, extractDoc(txt, url));
    } catch (_) {
      if (token !== brState.token) return;
      brRenderFail(url);
    }
  }

  function brSearchSite(term) {
    const tab = document.querySelector('#tabs .tab[data-type="auto"]');
    const input = $('#q');
    const form = $('#searchForm');
    if (!tab || !input || !form) return;
    brHidePanel();
    input.value = '';
    tab.click();
    input.value = term;
    const cb = $('#clearBtn'); if (cb) cb.hidden = false;
    if (form.requestSubmit) form.requestSubmit();
    else form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
  }

  function brGo(input, push = true) {
    const t = String(input || '').trim();
    if (!t) return;
    const u = isUrlLike(t);
    if (!u) { brSearchSite(t); return; }
    if (push) {
      brState.stack = brState.stack.slice(0, brState.idx + 1);
      brState.stack.push(u);
      brState.idx = brState.stack.length - 1;
    }
    const inp = $('#brUrl');
    if (inp) inp.value = u;
    brLoad(u);
  }

  function brShow() {
    const p = $('#browserPanel');
    if (!p) return;
    p.hidden = false;
    const pl = $('#platformsPanel'); if (pl) pl.hidden = true;
    const rv = $('#reversePanel'); if (rv) rv.hidden = true;
    const sb = $('#statusBar'); if (sb) sb.hidden = true;
    setTimeout(() => {
      try { p.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (_) { }
      const i = $('#brUrl'); if (i) i.focus();
    }, 60);
  }

  function brHidePanel() {
    const p = $('#browserPanel');
    if (p) p.hidden = true;
  }

  function brBuild() {
    const view = $('#brView');
    if (view && !brEmptyHTML) brEmptyHTML = view.innerHTML;

    const q = $('#brQuick');
    if (q && !q.dataset.b) {
      q.dataset.b = '1';
      q.innerHTML = QUICK.map(x => '<button type="button" data-u="' + esc(x.u) + '">' + esc(x.n) + '</button>').join('');
      q.addEventListener('click', (e) => {
        const b = e.target.closest('[data-u]');
        if (b) brGo(b.dataset.u, true);
      });
    }

    const go = () => brGo($('#brUrl') ? $('#brUrl').value : '', true);
    const goBtn = $('#brGo'); if (goBtn) goBtn.onclick = go;
    const urlInp = $('#brUrl');
    if (urlInp) urlInp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    const back = $('#brBack');
    if (back) back.onclick = () => {
      if (brState.idx <= 0) return;
      brState.idx--;
      const u = brState.stack[brState.idx];
      if (urlInp) urlInp.value = u;
      brLoad(u);
    };
    const fwd = $('#brFwd');
    if (fwd) fwd.onclick = () => {
      if (brState.idx >= brState.stack.length - 1) return;
      brState.idx++;
      const u = brState.stack[brState.idx];
      if (urlInp) urlInp.value = u;
      brLoad(u);
    };
    const ext = $('#brExt');
    if (ext) ext.onclick = () => {
      const v = urlInp ? urlInp.value.trim() : '';
      const u = isUrlLike(v) || brState.stack[brState.idx] || ('https://www.google.com/search?q=' + encodeURIComponent(v));
      window.open(u, '_blank', 'noopener');
    };
    const home = $('#brHome');
    if (home) home.onclick = () => {
      brState.stack = []; brState.idx = -1;
      if (urlInp) urlInp.value = '';
      const v = $('#brView'); if (v) v.innerHTML = brEmptyHTML;
      brSyncNav();
    };
    brSyncNav();
  }

  /* تبويب «متصفح»: نمسك الكليك قبل ما التطبيق الأصلي يشتغل */
  document.addEventListener('click', (e) => {
    const tab = e.target && e.target.closest && e.target.closest('#tabs .tab');
    if (!tab) return;
    if (tab.dataset.type === 'browser') {
      e.preventDefault();
      e.stopImmediatePropagation();
      $$('#tabs .tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      const res = $('#results'); if (res) res.innerHTML = '';
      brShow();
    } else {
      brHidePanel();
    }
  }, true);

  /* البحث من الفورم/الاقتراحات يقفل لوحة المتصفح */
  document.addEventListener('submit', (e) => { if (e.target && e.target.id === 'searchForm') brHidePanel(); }, true);
  document.addEventListener('click', (e) => {
    if (e.target.closest && e.target.closest('#chips .chip')) brHidePanel();
  }, true);

  /* ══════════════════════════════════════════════════════════
     ② المساعد الذكي — أوامر محلية + شات AI بمفتاح اختياري
     ══════════════════════════════════════════════════════════ */
  const CFG_KEY = 'ed_ai_cfg';
  function aiCfg() {
    try { return JSON.parse(LS.getItem(CFG_KEY) || 'null'); } catch (_) { return null; }
  }
  function setCfg(c) {
    if (c) LS.setItem(CFG_KEY, JSON.stringify(c));
    else LS.removeItem(CFG_KEY);
  }

  function myMsg(who, html) {
    const log = $('#aiLog');
    if (!log) return null;
    const el = document.createElement('div');
    el.className = 'ai-msg ' + (who === 'me' ? 'me' : 'bot');
    el.innerHTML = html;
    log.appendChild(el);
    log.scrollTop = log.scrollHeight;
    return el;
  }

  const PLATURL = {
    'يوتيوب': 'https://www.youtube.com/results?search_query=',
    'youtube': 'https://www.youtube.com/results?search_query=',
    'تيك توك': 'https://www.tiktok.com/search?q=',
    'tiktok': 'https://www.tiktok.com/search?q=',
    'فيسبوك': 'https://www.facebook.com/search/top?q=',
    'انستجرام': 'https://www.instagram.com/explore/tags/',
    'تويتر': 'https://x.com/search?q=',
    'ريديت': 'https://www.reddit.com/search/?q=',
    'نتفليكس': 'https://www.netflix.com/search?q=',
    'شاهد': 'https://shahid.mbc.net/ar/search?q=',
    'توبي': 'https://tubitv.com/search/',
    'بلكس': 'https://watch.plex.tv/search?q=',
    'ارشيف': 'https://archive.org/search?query='
  };

  function platformUrl(name, q) {
    const n = norm(name || '').toLowerCase();
    let base = '';
    Object.keys(PLATURL).forEach(k => { if (!base && n.indexOf(norm(k).toLowerCase()) > -1) base = PLATURL[k]; });
    return (base || 'https://www.google.com/search?q=') + encodeURIComponent(q || name || '');
  }

  function runAction(act) {
    const a = String(act.action || 'none').toLowerCase();
    const q = String(act.query || '').trim();
    const p = String(act.param || '').trim();
    const site = window.EdmanPlus && window.EdmanPlus.runSiteSearch;
    if (a === 'search' || a === 'videos') { if (site) site(q || p, a === 'videos' ? 'video' : 'auto'); }
    else if (a === 'images') { if (site) site(q || p, 'images'); }
    else if (a === 'text') { if (site) site(q || p, 'text'); }
    else if (a === 'files') { if (site) site(q || p, 'files'); }
    else if (a === 'films') { if (window.EdmanPlus && window.EdmanPlus.openFilms) window.EdmanPlus.openFilms({ q: q || p }); }
    else if (a === 'platform') { window.open(platformUrl(p || q, q), '_blank', 'noopener'); }
    else if (a === 'open') { const u = isUrlLike(p || q); if (u) window.open(u, '_blank', 'noopener'); }
    else if (a === 'quality') {
      const sel = $('#qualitySel'); const v = p || q;
      if (sel && /^(auto|1080|720|480|360|240)$/.test(v)) { sel.value = v; sel.dispatchEvent(new Event('change', { bubbles: true })); }
    }
    else if (a === 'adult_on') { const at = $('#adultToggle'); if (at && at.getAttribute('aria-checked') !== 'true') at.click(); }
    else if (a === 'adult_off') { const at = $('#adultToggle'); if (at && at.getAttribute('aria-checked') === 'true') at.click(); }
    else if (a === 'lite') { const lt = $('#liteToggle'); if (lt && lt.getAttribute('aria-pressed') !== 'true') lt.click(); }
  }

  const AI_SYS = 'أنت مساعد داخل موقع بحث اسمه Edman، بتتكلم بالعربية (عامية مصرية قصيرة).\n'
    + 'المستخدم يكتب أمر أو سؤال، وأنت تحدد اللي عايزه.\n'
    + 'ردّ دايمًا بجيسون صالح بالشكل ده بالظبط (من غير أي كلام برا الجيسون):\n'
    + '{"reply":"رد قصير بالعربي","action":"search|videos|images|text|files|films|platform|open|quality|adult_on|adult_off|lite|none","query":"كلمة البحث","param":"قيمة اختيارية"}\n'
    + 'شرح action: search=بحث عام، videos=فيديو، images=صور، text=مقالات وكلام، files=ملفات بأي صيغة، films=أفلام، platform=فتح منصة (param=اسم المنصة)، open=فتح لينك (param=اللينك)، quality=تغيير الجودة (param=1080/720/480/360/240)، adult_on/adult_off=فتح أو قفل قسم 18+، lite=وضع خفيف للنت البطيء، none=رد عادي من غير تنفيذ.\n'
    + 'لو المستخدم بيسأل سؤال عادي أو بيسلم، رد في reply و action=none. خلي الـ reply قصير جدًا.';

  let bypassOnce = false;

  async function askCloud(raw, cfg) {
    myMsg('me', esc(raw));
    const think = myMsg('bot', '<span class="ai-typing">بفكّر…</span>');
    const base = String(cfg.base || 'https://api.openai.com/v1').replace(/\/+$/, '');
    const model = String(cfg.model || 'gpt-4o-mini');
    try {
      const ctl = new AbortController();
      const tm = setTimeout(() => ctl.abort(), 30000);
      const r = await fetch(base + '/chat/completions', {
        method: 'POST',
        signal: ctl.signal,
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cfg.key },
        body: JSON.stringify({
          model,
          temperature: 0.4,
          messages: [{ role: 'system', content: AI_SYS }, { role: 'user', content: raw }]
        })
      });
      clearTimeout(tm);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      const txt = (((j.choices || [])[0] || {}).message || {}).content || '';
      let act = null;
      const m = txt.match(/\{[\s\S]*\}/);
      if (m) { try { act = JSON.parse(m[0]); } catch (_) { act = null; } }
      let reply = (act && act.reply) ? act.reply : txt.replace(/\{[\s\S]*\}/, '').trim();
      if (!reply) reply = 'تمام 👌';
      if (think) think.innerHTML = esc(reply);
      if (act) runAction(act);
    } catch (_) {
      if (think) think.innerHTML = 'المساعد الذكي مش راضي يرد دلوقتي — هرجع أفهم أمرك بنفسي 🤝';
      bypassOnce = true;
      if (window.EdmanPlus && window.EdmanPlus.respond) window.EdmanPlus.respond(raw, true);
    }
  }

  function intercept(raw) {
    if (bypassOnce) { bypassOnce = false; return false; }
    const t = norm(raw);
    const low = String(raw || '').toLowerCase().trim();

    /* 1) لو في مفتاح AI متظبط → اسأل الذكاء الاصطناعي */
    const cfg = aiCfg();
    if (cfg && cfg.key) { askCloud(raw, cfg); return true; }

    /* 2) أوامر محلية إضافية */
    const modal = $('#videoModal');
    const modalOpen = modal && !modal.hidden;
    const nv = $('#nativePlayer');

    if (modalOpen && nv) {
      if (/^(التالي|اللي بعده|بعده|next)/.test(t)) {
        myMsg('me', esc(raw)); $('#modalNext').click(); myMsg('bot', 'اللي بعده ▶'); return true;
      }
      if (/^(السابق|اللي قبله|قبله|prev)/.test(t)) {
        myMsg('me', esc(raw)); $('#modalPrev').click(); myMsg('bot', 'اللي قبله ◀'); return true;
      }
      if (/(كتم|اقفل|اغلق|اخفي).{0,8}(الصوت|صوت)|^اكتم$/.test(t)) {
        myMsg('me', esc(raw)); nv.muted = true; myMsg('bot', 'قفلت الصوت 🔇'); return true;
      }
      if (/(شغل|فعل|رجع).{0,8}(الصوت|صوت)|^شغل الصوت$/.test(t)) {
        myMsg('me', esc(raw)); nv.muted = false; myMsg('bot', 'رجّعت الصوت 🔊'); return true;
      }
      if (/(سرع|اسرع|زود|ارفع).{0,10}(السرعه|السرعة|سرعه)|^اسرع$/.test(t)) {
        myMsg('me', esc(raw)); bumpSpeed(0.25); return true;
      }
      if (/(بطي|ابطي|قلل|نقص).{0,10}(السرعه|السرعة|سرعه)|^ابطي$/.test(t)) {
        myMsg('me', esc(raw)); bumpSpeed(-0.25); return true;
      }
      if (/(مصغره|مصغر|صغره|صغيره|pip|صورة داخل صورة)/.test(t)) {
        myMsg('me', esc(raw)); togglePip(); myMsg('bot', 'جرّبت التشغيل المصغّر ⧉'); return true;
      }
      if (/(اقفل|اغلق|اخرج|قفل).{0,8}(الفيديو|المشغل|المشغّل|المقطع)/.test(t)) {
        myMsg('me', esc(raw));
        const c = modal.querySelector('[data-close]'); if (c) c.click();
        myMsg('bot', 'قفلت المشغّل 👍'); return true;
      }
    }

    /* تشغيل نتيجة برقمها */
    const pick = /(شغل|فرجني|فتح|اعرض|هات).{0,12}(الاول|اول|التاني|الثاني|التالت|الثالث|الرابع|الخامس|الاخير)/.test(t);
    if (pick) {
      const cards = $$('#results .vcard');
      if (!cards.length) { myMsg('me', esc(raw)); myMsg('bot', 'مفيش نتايج دلوقتي — دوّر الأول على حاجة وبعدين أقولّي «شغّل التاني» 🎬'); return true; }
      const order = ['الاول', 'التاني', 'الثاني', 'التالت', 'الثالث', 'الرابع', 'الخامس'];
      let idx = 0;
      if (/التاني|الثاني/.test(t)) idx = 1;
      else if (/التالت|الثالث/.test(t)) idx = 2;
      else if (/الرابع/.test(t)) idx = 3;
      else if (/الخامس/.test(t)) idx = 4;
      else if (/الاخير/.test(t)) idx = cards.length - 1;
      myMsg('me', esc(raw));
      if (!cards[idx]) { myMsg('bot', 'النتايج أقل من كده — جربت «مزيد»؟'); return true; }
      cards[idx].click();
      myMsg('bot', 'شغّلت النتيجة رقم ' + (idx + 1) + ' ▶');
      return true;
    }

    if (/(مزيد|اكتر|اكثر|تانيين|المزيد)/.test(t) && !/صوره|صور|فيديو|فيلم/.test(t)) {
      const b = $('#moreVideos') || $('#moreImages') || $('#moreFiles') || $('#filmMore');
      if (b) { myMsg('me', esc(raw)); b.click(); myMsg('bot', 'بجيب نتايج أكتر… ⬇'); return true; }
    }

    if (/(وضع خفيف|النت بطيء|النت ضعيف|خفيف)/.test(t) && !/فيلم|فيديو/.test(t)) {
      const lt = $('#liteToggle');
      if (lt) {
        myMsg('me', esc(raw));
        if (lt.getAttribute('aria-pressed') !== 'true') lt.click();
        myMsg('bot', 'فعّلت الوضع الخفيف 🪶 — جودة أقل ونتايج أخف عشان النت البطيء.');
        return true;
      }
    }

    if (/(افتح|شغل|روح).{0,6}(المتصفح|متصفح)/.test(t) || low === 'متصفح') {
      myMsg('me', esc(raw));
      const tab = document.querySelector('#tabs .tab[data-type="browser"]');
      if (tab) { tab.click(); myMsg('bot', 'فتحتلك المتصفح 🧭 — اكتب أي لينك أو كلمة فوق.'); }
      return true;
    }

    if (/(فوق|اعلى|أعلى|top)/.test(t) && t.length < 12) {
      myMsg('me', esc(raw));
      window.scrollTo({ top: 0, behavior: 'smooth' });
      myMsg('bot', 'طلعت لفوق ⬆');
      return true;
    }

    return false;
  }

  /* إعدادات المساعد */
  function buildCfgModal() {
    if ($('#aiCfgModal')) return;
    const m = document.createElement('div');
    m.id = 'aiCfgModal';
    m.hidden = true;
    m.innerHTML = ''
      + '<div class="modal-backdrop" data-cfgclose></div>'
      + '<div class="cfg-shell" role="dialog" aria-modal="true">'
      + '  <h3>⚙ إعدادات المساعد الذكي</h3>'
      + '  <p>المساعد بيشتغل من غير أي مفتاح — بيفهم الأوامر وينفّذها. لو عايز شات أذكى يرد على أي كلام، حط مفتاح من OpenAI أو أي مزود متوافق. المفتاح بيتخزن على جهازك بس.</p>'
      + '  <div class="cfg-row"><label>العنوان (Base URL)</label><input id="cfgBase" class="cfg-inp" placeholder="https://api.openai.com/v1"></div>'
      + '  <div class="cfg-row"><label>الموديل</label><input id="cfgModel" class="cfg-inp" placeholder="gpt-4o-mini"></div>'
      + '  <div class="cfg-row"><label>المفتاح (API Key)</label><input id="cfgKey" class="cfg-inp" type="password" placeholder="sk-..."></div>'
      + '  <div class="cfg-acts">'
      + '    <button class="mini-btn" id="cfgClear" type="button">مسح المفتاح</button>'
      + '    <button class="mini-btn dl" id="cfgSave" type="button">حفظ</button>'
      + '  </div>'
      + '</div>';
    document.body.appendChild(m);
    m.addEventListener('click', (e) => {
      if (e.target && e.target.hasAttribute && e.target.hasAttribute('data-cfgclose')) m.hidden = true;
    });
    $('#cfgSave').onclick = () => {
      const key = $('#cfgKey').value.trim();
      const base = $('#cfgBase').value.trim() || 'https://api.openai.com/v1';
      const model = $('#cfgModel').value.trim() || 'gpt-4o-mini';
      if (!key) { toast('حط المفتاح الأول'); return; }
      setCfg({ key, base, model });
      m.hidden = true;
      paintAiCfgBtn();
      toast('اتحفظ ✅ المساعد الذكي بقى شغال');
    };
    $('#cfgClear').onclick = () => {
      setCfg(null);
      $('#cfgKey').value = '';
      m.hidden = true;
      paintAiCfgBtn();
      toast('المفتاح اتمسح — المساعد رجع يفهم الأوامر بنفسه');
    };
  }

  function openCfgModal() {
    buildCfgModal();
    const c = aiCfg() || {};
    $('#cfgBase').value = c.base || '';
    $('#cfgModel').value = c.model || '';
    $('#cfgKey').value = c.key || '';
    $('#aiCfgModal').hidden = false;
  }

  function paintAiCfgBtn() {
    const head = document.querySelector('.ai-head');
    if (!head) return;
    let b = document.getElementById('aiCfgBtn');
    if (!b) {
      b = document.createElement('button');
      b.id = 'aiCfgBtn';
      b.className = 'icon-btn';
      b.type = 'button';
      b.title = 'إعدادات المساعد الذكي';
      b.textContent = '⚙';
      b.addEventListener('click', openCfgModal);
      const close = head.querySelector('#aiClose');
      if (close) head.insertBefore(b, close); else head.appendChild(b);
    }
    const cfg = aiCfg();
    b.style.color = (cfg && cfg.key) ? '#34d399' : '';
    b.title = (cfg && cfg.key) ? 'المساعد الذكي شغال (اضغط للإعدادات)' : 'إعدادات المساعد الذكي (اختياري)';
  }

  /* ══════════════════════════════════════════════════════════
     ③ المشغّل الاحترافي: استكمال + سرعة + مصغّر + اختصارات
     ══════════════════════════════════════════════════════════ */
  const POS_KEY = 'ed_pos_v1';
  const WATCH_KEY = 'ed_watch_v1';

  function posMap() { try { return JSON.parse(LS.getItem(POS_KEY) || '{}'); } catch (_) { return {}; } }
  function posFor(k) { return k ? (posMap()[k] || null) : null; }
  function savePos(k, t, d) {
    if (!k) return;
    try {
      const m = posMap();
      m[k] = { t: Math.round(t), d: Math.round(d || 0), ts: Date.now() };
      const keys = Object.keys(m);
      if (keys.length > 120) {
        keys.sort((a, b) => (m[a].ts || 0) - (m[b].ts || 0));
        keys.slice(0, keys.length - 100).forEach(x => delete m[x]);
      }
      LS.setItem(POS_KEY, JSON.stringify(m));
    } catch (_) { }
  }

  function speedVal() {
    const v = Number(LS.getItem('ed_speed'));
    return (v && v > 0) ? v : 1;
  }

  function bumpSpeed(delta) {
    const nv = $('#nativePlayer');
    if (!nv) return;
    let v = Math.round(((nv.playbackRate || 1) + delta) * 100) / 100;
    v = Math.min(2, Math.max(0.5, v));
    nv.playbackRate = v;
    const sel = $('#speedSel');
    if (sel) {
      if ([...sel.options].some(o => Number(o.value) === v)) sel.value = String(v);
      else { const o = document.createElement('option'); o.value = String(v); o.textContent = v + '×'; sel.appendChild(o); sel.value = String(v); }
    }
    LS.setItem('ed_speed', String(v));
    toast('السرعة: ' + v + '×');
  }

  async function togglePip() {
    const nv = $('#nativePlayer');
    if (!nv || nv.hidden || !nv.currentSrc) { toast('شغّل فيديو مباشر الأول'); return; }
    try {
      if (document.pictureInPictureElement) { await document.exitPictureInPicture(); return; }
      if (nv.requestPictureInPicture) await nv.requestPictureInPicture();
      else toast('المتصفح ده مش بيدعم التشغيل المصغّر');
    } catch (_) { toast('مش قادر أشغّله مصغّر'); }
  }

  function injectPlayerControls() {
    const acts = document.querySelector('.pb-actions');
    if (!acts || acts.dataset.v7) return;
    acts.dataset.v7 = '1';
    const dl = acts.querySelector('#modalDl');
    const sp = document.createElement('label');
    sp.className = 'qwrap';
    sp.innerHTML = 'السرعة <select id="speedSel" class="sel sel-sm">'
      + '<option value="0.75">0.75×</option><option value="1">1×</option><option value="1.25">1.25×</option><option value="1.5">1.5×</option><option value="2">2×</option></select>';
    acts.insertBefore(sp, dl || acts.firstChild);
    const pip = document.createElement('button');
    pip.id = 'pipBtn';
    pip.type = 'button';
    pip.className = 'mini-btn';
    pip.textContent = '⧉ مصغّرة';
    acts.insertBefore(pip, dl || acts.firstChild);

    const sel = $('#speedSel');
    if (sel) {
      sel.value = String(speedVal());
      sel.addEventListener('change', () => {
        LS.setItem('ed_speed', sel.value);
        const nv = $('#nativePlayer');
        if (nv) nv.playbackRate = Number(sel.value) || 1;
      });
    }
    pip.addEventListener('click', togglePip);
  }

  function bindPlayer() {
    const nv = $('#nativePlayer');
    if (!nv || nv.dataset.v7) return;
    nv.dataset.v7 = '1';

    let last = 0;
    nv.addEventListener('timeupdate', () => {
      const now = Date.now();
      if (now - last < 4000) return;
      last = now;
      const src = (nv.currentSrc || nv.src || '').split('#')[0];
      if (!src || !isFinite(nv.duration) || nv.duration < 12) return;
      if (nv.currentTime < 4) return;
      savePos(src, nv.currentTime, nv.duration);
      saveWatchEntry();
    });

    nv.addEventListener('ended', () => { saveWatchEntry(); });

    nv.addEventListener('loadedmetadata', () => {
      const modal = $('#videoModal');
      if (!modal || modal.hidden) return;
      const src = (nv.currentSrc || nv.src || '').split('#')[0];
      const p = posFor(src);
      const d = nv.duration || 0;
      if (p && p.t > 6 && p.t < d - 5) {
        try {
          nv.currentTime = p.t;
          toast('كمّلنا من ' + fmtTime(p.t) + ' ⏱');
        } catch (_) { }
      }
      if (nv.playbackRate !== 1) nv.playbackRate = speedVal();
    });
  }

  function bindKeys() {
    document.addEventListener('keydown', (e) => {
      if (e.defaultPrevented) return;
      const tg = e.target;
      if (tg && /^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName)) return;
      const modal = $('#videoModal');
      if (!modal || modal.hidden) return;
      const nv = $('#nativePlayer');
      const k = String(e.key).toLowerCase();
      if (k === 'k' || k === ' ') {
        if (!nv || nv.hidden) return;
        e.preventDefault();
        if (nv.paused) { const p = nv.play(); if (p && p.catch) p.catch(() => { }); }
        else nv.pause();
      } else if (k === 'j') {
        if (nv && !nv.hidden) nv.currentTime = Math.max(0, nv.currentTime - 5);
      } else if (k === 'l') {
        if (nv && !nv.hidden) nv.currentTime = Math.min(nv.duration || 1e9, nv.currentTime + 5);
      } else if (k === 'm') {
        if (nv && !nv.hidden) { nv.muted = !nv.muted; toast(nv.muted ? 'الصوت مقفول 🔇' : 'الصوت شغال 🔊'); }
      } else if (k === 'f') {
        const el = $('#playerFrameWrap');
        if (el && el.requestFullscreen) el.requestFullscreen().catch(() => { });
      } else if (k === 'p') {
        togglePip();
      }
    });
  }

  /* ══════════════════════════════════════════════════════════
     ④ «شوفت قبل كده»
     ══════════════════════════════════════════════════════════ */
  function getWatch() { try { return JSON.parse(LS.getItem(WATCH_KEY) || '[]'); } catch (_) { return []; } }

  function saveWatchEntry() {
    const nv = $('#nativePlayer');
    if (!nv) return;
    const direct = (nv.currentSrc || '').split('#')[0];
    if (!direct) return;
    const d = nv.duration || 0;
    if (!isFinite(d) || d < 12) return;
    const t = nv.currentTime || 0;
    if (t < 4) return;
    const title = (($('#modalTitle') || {}).textContent || '').trim();
    const page = (($('#modalOpen') || {}).href) || '';
    const thumb = (($('#playerPoster') || {}).src) || '';
    let list = getWatch();
    list = [{ title, direct, page, thumb, t: Math.round(t), d: Math.round(d), ts: Date.now() }]
      .concat(list.filter(x => x.direct !== direct)).slice(0, 24);
    try { LS.setItem(WATCH_KEY, JSON.stringify(list)); } catch (_) { }
    renderWatch();
  }

  function renderWatch() {
    const ul = $('#watchList');
    if (!ul) return;
    const list = getWatch();
    if (!list.length) { ul.innerHTML = '<li><span class="muted" style="font-size:.78rem">لسه مشاهدتش حاجة</span></li>'; return; }
    ul.innerHTML = list.map((w, i) => {
      const pct = w.d ? Math.min(100, Math.round(w.t / w.d * 100)) : 0;
      return '<li class="watch-item" data-w="' + i + '">'
        + (w.thumb ? '<img class="watch-thumb" loading="lazy" src="' + esc(w.thumb) + '" referrerpolicy="no-referrer" alt="">' : '<span class="watch-thumb"></span>')
        + '<span class="watch-b"><span class="watch-t">' + esc(w.title || 'فيديو') + '</span>'
        + '<span class="watch-bar"><i style="width:' + pct + '%"></i></span>'
        + '<span class="watch-p">' + fmtTime(w.t) + ' / ' + fmtTime(w.d) + '</span></span></li>';
    }).join('');
  }

  function injectWatchUI() {
    const ul = $('#historyList');
    if (!ul || $('#watchList')) return;
    ul.insertAdjacentHTML('afterend', '<div class="watch-wrap"><h4>▶ شوفت قبل كده</h4><ul id="watchList" class="watch-list"></ul></div>');
    renderWatch();
  }

  function bindWatch() {
    const ul = $('#watchList');
    if (ul) {
      ul.addEventListener('click', (e) => {
        const li = e.target.closest('[data-w]');
        if (!li) return;
        const w = getWatch()[Number(li.dataset.w)];
        if (!w) return;
        const dr = $('#historyDrawer'); if (dr) dr.hidden = true;
        if (w.direct && window.Edman && window.Edman.state) {
          const v = {
            title: w.title || 'فيديو',
            url: w.page || w.direct,
            src: 'شوفت قبل كده',
            thumb: w.thumb,
            dur: fmtTime(w.d),
            kind: 'ia',
            qLabel: '',
            files: [{ url: w.direct, q: 720, label: '720p', size: 0, type: 'video/mp4' }]
          };
          const arr = window.Edman.state.results.video;
          arr.push(v);
          window.Edman.openPlayer(arr.length - 1);
        } else if (w.page) {
          window.open(w.page, '_blank', 'noopener');
        }
      });
    }
    const hb = $('#historyBtn');
    if (hb) hb.addEventListener('click', () => renderWatch());
  }

  /* ══════════════════════════════════════════════════════════
     ⑤ PWA — تثبيت التطبيق
     ══════════════════════════════════════════════════════════ */
  let deferredPrompt = null;

  function initPwa() {
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('sw.js').catch(() => { });
      });
    }
    const b = $('#installBtn');
    try {
      if (window.matchMedia('(display-mode: standalone)').matches && b) b.hidden = true;
    } catch (_) { }

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredPrompt = e;
      if (b) b.hidden = false;
    });
    window.addEventListener('appinstalled', () => { if (b) b.hidden = true; });

    if (b) b.addEventListener('click', async () => {
      if (!deferredPrompt) {
        toast('من قايمة المتصفح اختار «إضافة إلى الشاشة الرئيسية» وأنا أتثبّت 📲');
        return;
      }
      try {
        deferredPrompt.prompt();
        await deferredPrompt.userChoice;
      } catch (_) { }
      deferredPrompt = null;
      b.hidden = true;
    });
  }

  /* ══════════════════════════════════════════════════════════
     التشغيل
     ══════════════════════════════════════════════════════════ */
  function init() {
    brBuild();
    buildCfgModal();
    paintAiCfgBtn();
    injectPlayerControls();
    bindPlayer();
    bindKeys();
    injectWatchUI();
    bindWatch();
    initPwa();

    /* لو لوحة المساعد اتبنت بعدنا */
    const obs = new MutationObserver(() => paintAiCfgBtn());
    obs.observe(document.body, { childList: true, subtree: false });

    /* لو قسم الأفلام اتفتح، اقفل لوحة المتصفح */
    const fp = $('#filmsPanel');
    if (fp) {
      new MutationObserver(() => { if (!fp.hidden) brHidePanel(); })
        .observe(fp, { attributes: true, attributeFilter: ['hidden'] });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.EdmanV7 = { intercept, brGo };
})();
