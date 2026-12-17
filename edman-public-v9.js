/* ============================================================
   Edman v9 — الواجهة العامة (قسم التعلّم)
   - 📖 قارئ أي رابط: يفتح أي موقع ويقرأ الوصف والمحتوى
   - 🐙 بحث GitHub (بالوصف + ترجمة + README)
   - روابط/أوصاف الفيديوهات (يوتيوب وغيره)
   ============================================================ */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const LS = window.localStorage;

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let toastTimer;
  function toast(m) {
    const t = $('#toast');
    if (!t) return;
    t.textContent = m;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (t.hidden = true), 2800);
  }

  function fetchWithTimeout(url, ms, opts) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), ms);
    return fetch(url, Object.assign({ signal: ctl.signal }, opts || {})).finally(() => clearTimeout(t));
  }

  /* ══════════════════════════════════════════════════════════
     الترجمة
     ══════════════════════════════════════════════════════════ */
  const isArabic = (s) => /[\u0600-\u06FF]/.test(String(s || ''));
  const TR_KEY = 'ed_tr_cache_v9';

  async function translateToEn(text) {
    const src = String(text || '').trim();
    if (!src || !isArabic(src)) return src;
    let cache = {};
    try { cache = JSON.parse(LS.getItem(TR_KEY) || '{}'); } catch (_) { }
    if (cache[src]) return cache[src];
    let out = '';
    try {
      const r = await fetchWithTimeout('https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=en&dt=t&q=' + encodeURIComponent(src), 7000);
      if (r.ok) {
        const j = await r.json();
        if (Array.isArray(j) && Array.isArray(j[0])) out = j[0].map(x => x && x[0] ? x[0] : '').join('').trim();
      }
    } catch (_) { }
    if (!out) {
      try {
        const r = await fetchWithTimeout('https://api.mymemory.translated.net/get?q=' + encodeURIComponent(src) + '&langpair=ar|en', 8000);
        if (r.ok) {
          const j = await r.json();
          if (j && j.responseData && j.responseData.translatedText) out = String(j.responseData.translatedText).trim();
        }
      } catch (_) { }
    }
    if (!out) {
      try {
        const r = await fetchWithTimeout('https://lingva.ml/api/v1/auto/en/' + encodeURIComponent(src), 7000);
        if (r.ok) { const j = await r.json(); if (j && j.translation) out = String(j.translation).trim(); }
      } catch (_) { }
    }
    if (out) { cache[src] = out; try { LS.setItem(TR_KEY, JSON.stringify(cache)); } catch (_) { } }
    return out || src;
  }

  /* ══════════════════════════════════════════════════════════
     قارئ الروابط
     ══════════════════════════════════════════════════════════ */
  const READERS = [
    (u, ms) => fetchWithTimeout('https://r.jina.ai/' + u, ms).then(r => r.ok ? r.text() : Promise.reject()),
    (u, ms) => fetchWithTimeout('https://api.allorigins.win/raw?url=' + encodeURIComponent(u), ms).then(r => r.ok ? r.text() : Promise.reject()),
    (u, ms) => fetchWithTimeout('https://api.codetabs.com/v1/proxy?quest=' + encodeURIComponent(u), ms).then(r => r.ok ? r.text() : Promise.reject())
  ];

  async function readAny(url) {
    /* أولاً: مصادر عندها API مباشر بيشتغل من المتصفح (CORS) */
    try {
      const direct = await directRead(url);
      if (direct) return direct;
    } catch (_) { }
    /* بعدين: بروكسي القراءة — اللي يرد الأول */
    const tries = READERS.map(fn => fn(url, 12000).then(t => {
      if (!t || t.length < 120) throw new Error('short');
      return t;
    }));
    try {
      return await Promise.any(tries);
    } catch (_) {
      throw new Error('reader down');
    }
  }

  async function directRead(url) {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, '');

    /* ويكيبيديا */
    if (/(^|\.)wikipedia\.org$/i.test(host)) {
      const lang = host.split('.')[0] || 'ar';
      const m = u.pathname.match(/^\/wiki\/(.+)$/);
      let title = m ? decodeURIComponent(m[1]).replace(/_/g, ' ') : (u.searchParams.get('title') || '');
      if (!title) return null;
      try {
        const s = await fetchWithTimeout('https://' + lang + '.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(title), 9000);
        if (s.ok) {
          const j = await s.json();
          title = j.title || title;
          const extract = j.extract || '';
          let full = '';
          try {
            const a = await fetchWithTimeout('https://' + lang + '.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=1&redirects=1&format=json&origin=*&titles=' + encodeURIComponent(title), 9000);
            if (a.ok) {
              const aj = await a.json();
              const pages = (aj.query && aj.query.pages) || {};
              const pg = Object.values(pages)[0] || {};
              full = pg.extract || '';
            }
          } catch (_) { }
          return 'Title\n' + title + '\nDesc\n' + extract + '\nBody\n' + (full || extract) + '\nThumb\n' + ((j.thumbnail && j.thumbnail.source) || '') + '\nURL\n' + url;
        }
      } catch (_) { }
      return null;
    }

    /* يوتيوب: وصف الفيديو عبر Piped */
    const yt = youtubeId(url);
    if (yt) {
      const piped = ['https://api.piped.private.coffee', 'https://pipedapi.ducks.party'];
      for (const base of piped) {
        try {
          const r = await fetchWithTimeout(base + '/streams/' + yt, 9000);
          if (!r.ok) continue;
          const j = await r.json();
          return 'Title\n' + (j.title || '') + '\nDesc\n' + (j.description || '') + '\nThumb\n' + (j.thumbnailUrl || '') + '\nURL\n' + url;
        } catch (_) { }
      }
      return null;
    }

    /* GitHub repo */
    if (/^github\.com$/i.test(host)) {
      const parts = u.pathname.split('/').filter(Boolean);
      if (parts.length >= 2) {
        try {
          const r = await fetchWithTimeout('https://api.github.com/repos/' + parts[0] + '/' + parts[1], 9000, { headers: { Accept: 'application/vnd.github+json' } });
          if (r.ok) {
            const j = await r.json();
            return 'Title\n' + j.full_name + '\nDesc\n' + (j.description || '') + '\nBody\n' + [j.description, '⭐ ' + j.stargazers_count + ' · ' + (j.language || '')].join('\n') + '\nURL\n' + url;
          }
        } catch (_) { }
      }
      return null;
    }
    return null;
  }

  function youtubeId(url) {
    const m = String(url).match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/|youtube\.com\/embed\/|m\.youtube\.com\/watch\?v=)([A-Za-z0-9_-]{6,})/);
    return m ? m[1] : null;
  }

  function hostOf(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (_) { return ''; } }
  function looksUrl(t) {
    t = String(t || '').trim();
    if (/^https?:\/\//i.test(t)) return t;
    if (/^[\w-]+\.[a-z]{2,}(\/.*)?$/i.test(t)) return 'https://' + t;
    return null;
  }

  function buildReaderPanel() {
    if ($('#readerPanel')) return;
    const sec = document.createElement('section');
    sec.id = 'readerPanel';
    sec.className = 'panel reader-panel';
    sec.hidden = true;
    sec.innerHTML = ''
      + '<div class="sec-head"><h2>📖 قارئ أي رابط</h2>'
      + '<p>الصق لينك أي موقع (أو فيديو يوتيوب) وهنقرأ الصفحة ونطلعلك العنوان والوصف والمحتوى والصور.</p></div>'
      + '<div class="rd-bar">'
      + '  <input id="rdUrl" type="text" inputmode="url" placeholder="الصق لينك أي موقع أو فيديو… مثال: https://ar.wikipedia.org/wiki/الفيزياء" autocomplete="off">'
      + '  <button id="rdGo" type="button">اقرأ الصفحة</button>'
      + '</div>'
      + '<div id="rdResult"></div>'
      + '<div class="rd-empty" id="rdEmpty"><b>اكتب أي لينك</b>عربي أو إنجليزي · مقال · فيديو يوتيوب · صفحة · كتاب — وهنقرأ الوصف كامل.</div>';
    const anchor = $('#platformsPanel') || $('#results');
    if (anchor) anchor.insertAdjacentElement('beforebegin', sec);
    else $('main.wrap').appendChild(sec);

    $('#rdGo', sec).onclick = () => readerGo($('#rdUrl', sec).value);
    $('#rdUrl', sec).addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); readerGo(e.target.value); }
    });
  }

  function readerShowPanel() {
    buildReaderPanel();
    ['#platformsPanel'].forEach(s => { const p = $(s); if (p) p.hidden = true; });
    const r = $('#results'); if (r) r.innerHTML = '';
    const sb = $('#statusBar'); if (sb) sb.hidden = true;
    $('#readerPanel').hidden = false;
    $('#readerPanel').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function readerGo(raw) {
    const url = looksUrl(raw);
    if (!url) {
      toast('ده مش لينك — اكتب كلمة عادية في خانة البحث');
      return;
    }
    const box = $('#rdResult');
    const empty = $('#rdEmpty');
    if (empty) empty.hidden = true;
    box.innerHTML = '<div class="rd-loading"><span class="spinner"></span> بقرأ الصفحة… لحظة</div>';

    let title = '', desc = '', text = '', thumb = '', images = [];

    /* يوتيوب: عنوان + قناة + صورة + وصف */
    const yt = youtubeId(url);
    if (yt) {
      try {
        const r = await fetchWithTimeout('https://noembed.com/embed?url=' + encodeURIComponent(url), 9000);
        if (r.ok) {
          const j = await r.json();
          title = j.title || '';
          desc = (j.author_name ? 'القناة: ' + j.author_name + ' · ' : '');
          thumb = j.thumbnail_url || ('https://i.ytimg.com/vi/' + yt + '/hqdefault.jpg');
        }
      } catch (_) { }
    }

    try {
      const txt = await readAny(url);
      /* صيغة القراءة المباشرة */
      if (/^Title\n/.test(txt)) {
        const lines = txt.split('\n');
        const cut = ['Title', 'Desc', 'Body', 'Thumb', 'URL'];
        const get = (k) => {
          const i = lines.findIndex(l => l.trim() === k);
          if (i < 0) return '';
          const out = [];
          for (let j = i + 1; j < lines.length; j++) {
            if (cut.includes(lines[j].trim())) break;
            out.push(lines[j]);
          }
          return out.join('\n').trim();
        };
        title = get('Title') || title;
        const dd = get('Desc');
        if (dd) desc = dd;
        const bb = get('Body');
        if (bb) text = bb.slice(0, 9000);
        const th = get('Thumb');
        if (th) thumb = th;
      } else {
      /* لو رجع HTML خام نحاول نطلّع العنوان والوصف */
      const looksHtml = /<html[\s>]|<body[\s>]|<article[\s>]/i.test(txt);
      if (looksHtml) {
        const doc = new DOMParser().parseFromString(txt, 'text/html');
        const t = doc.querySelector('title');
        if (t && !title) title = t.textContent.trim();
        const d = doc.querySelector('meta[name="description"], meta[property="og:description"]');
        if (d && !desc) desc = d.content || '';
        const ogi = doc.querySelector('meta[property="og:image"]');
        if (ogi && !thumb) thumb = ogi.content || '';
        const h1 = doc.querySelector('h1');
        if (h1 && !title) title = h1.textContent.trim();
        images = [...doc.querySelectorAll('article img, main img')].slice(0, 8).map(i => i.src).filter(Boolean);
        const art = doc.querySelector('article, main');
        const bodyTxt = (art || doc.body).innerText || (art || doc.body).textContent || '';
        text = bodyTxt.replace(/\s+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, 9000);
      } else {
        /* ماركداون من jina: أول سطر عنوان */
        const lines = txt.split('\n').map(l => l.trim());
        const h = lines.find(l => l.startsWith('# '));
        if (h && !title) title = h.replace(/^#\s+/, '');
        const withoutTitle = lines.filter(l => !l.startsWith('# ')).join('\n');
        text = withoutTitle.replace(/\n{3,}/g, '\n\n').trim().slice(0, 9000);
        const link = lines.find(l => /^URL Source:/.test(l));
        if (!desc) {
          const firstPara = lines.find(l => l.length > 60 && !l.startsWith('http') && !/^(Title|URL|Published|Markdown)/.test(l));
          if (firstPara) desc = firstPara.slice(0, 240);
        }
      }
      }
    } catch (_) {
      /* فشل البروكسي: نعرض لينك مباشر على الأقل */
    }

    if (!title) title = hostOf(url) || url;
    box.innerHTML = '<article class="rd-doc">'
      + '<h2>' + esc(title) + '</h2>'
      + '<div class="rd-url"><span class="rd-host">' + esc(hostOf(url)) + '</span> ' + esc(url) + '</div>'
      + (desc ? '<p style="color:#c7d2e5;margin:.6rem 0 0">' + esc(desc) + '</p>' : '')
      + (thumb ? '<img class="rd-thumb" src="' + esc(thumb) + '" alt="" referrerpolicy="no-referrer">' : '')
      + (text ? '<div class="rd-body">' + esc(text) + '</div>' : '<p class="muted" style="margin-top:.8rem">المحتوى مش متاح للقراءة من هنا — جرّب تفتح اللينك في تبويب.</p>')
      + (images.length ? '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:.5rem;margin-top:.8rem">'
        + images.map(s => '<img src="' + esc(s) + '" style="border-radius:10px;height:110px;object-fit:cover" loading="lazy" referrerpolicy="no-referrer">').join('') + '</div>' : '')
      + '<div class="rd-media">'
      + '  <a href="' + esc(url) + '" target="_blank" rel="noopener">فتح الموقع ↗</a>'
      + (yt ? '  <a href="https://www.youtube.com/watch?v=' + esc(yt) + '" target="_blank" rel="noopener">فتح الفيديو ↗</a>' : '')
      + '  <a href="https://www.google.com/search?q=' + encodeURIComponent(title) + '" target="_blank" rel="noopener">اقرأ عنه أكتر ↗</a>'
      + '</div>'
      + '</article>';
  }

  /* ══════════════════════════════════════════════════════════
     GitHub
     ══════════════════════════════════════════════════════════ */
  let ghBusy = false;

  function buildGithubPanel() {
    if ($('#ghPanel')) return;
    const sec = document.createElement('section');
    sec.id = 'ghPanel';
    sec.className = 'panel gh-panel';
    sec.hidden = true;
    sec.innerHTML = ''
      + '<div class="sec-head"><h2>🐙 بحث GitHub</h2>'
      + '<p>اكتب بالعربي — نترجمه للإنجليزي وندوّر في وصف المشاريع ونفتحلك الـ README كامل.</p></div>'
      + '<div class="gh-searchbox">'
      + '  <input id="ghQ" type="search" placeholder="مثال: تطبيق ملاحظات flutter، بوت واتساب، مكتبة بايثون" autocomplete="off">'
      + '  <button id="ghGo" type="button">دوّر</button>'
      + '</div>'
      + '<p class="gh-hint" id="ghHint"></p>'
      + '<div id="ghResults" class="gh-list"></div>';
    const anchor = $('#platformsPanel') || $('#results');
    if (anchor) anchor.insertAdjacentElement('beforebegin', sec);
    else $('main.wrap').appendChild(sec);

    $('#ghGo', sec).onclick = () => ghSearch($('#ghQ', sec).value);
    $('#ghQ', sec).addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); ghSearch(e.target.value); }
    });
  }

  function ghShowPanel() {
    buildGithubPanel();
    const p = $('#platformsPanel'); if (p) p.hidden = true;
    const r = $('#readerPanel'); if (r) r.hidden = true;
    const res = $('#results'); if (res) res.innerHTML = '';
    const sb = $('#statusBar'); if (sb) sb.hidden = true;
    $('#ghPanel').hidden = false;
    $('#ghPanel').scrollIntoView({ behavior: 'smooth', block: 'start' });
    setTimeout(() => { const i = $('#ghQ'); if (i) i.focus(); }, 150);
  }

  async function ghSearch(raw) {
    const q = String(raw || '').trim();
    if (!q) { toast('اكتب حاجة تدوّر عليها'); return; }
    if (ghBusy) return;
    ghBusy = true;
    const box = $('#ghResults');
    const hint = $('#ghHint');
    box.innerHTML = '<div class="gh-empty"><b>بدوّر…</b>لحظة</div>';
    try {
      const en = await translateToEn(q);
      hint.textContent = isArabic(q) && en !== q ? ('الترجمة: ' + en) : '';
      const r = await fetchWithTimeout('https://api.github.com/search/repositories?q=' + encodeURIComponent(en) + '&sort=stars&order=desc&per_page=20', 18000, { headers: { Accept: 'application/vnd.github+json' } });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      const items = j.items || [];
      if (!items.length) { box.innerHTML = '<div class="gh-empty"><b>مفيش نتايج</b>جرّب وصف أبسط.</div>'; return; }
      box.innerHTML = items.map((it) => {
        const stars = it.stargazers_count >= 1000 ? (it.stargazers_count / 1000).toFixed(1) + 'k' : String(it.stargazers_count || 0);
        return '<article class="gh-repo">'
          + (it.owner && it.owner.avatar_url ? '<img class="gh-av" loading="lazy" src="' + esc(it.owner.avatar_url) + '" alt="">' : '')
          + '<div class="gh-body">'
          + '  <div class="gh-name"><a href="' + esc(it.html_url) + '" target="_blank" rel="noopener">' + esc(it.full_name) + '</a></div>'
          + (it.description ? '<p class="gh-desc">' + esc(it.description) + '</p>' : '')
          + '  <div class="gh-meta"><span>⭐ ' + esc(stars) + '</span>'
          + (it.language ? '<span>💻 ' + esc(it.language) + '</span>' : '')
          + (it.updated_at ? '<span>🗓 ' + esc(it.updated_at.slice(0, 10)) + '</span>' : '')
          + '</div>'
          + '  <div class="gh-btns">'
          + '    <button type="button" data-gh-readme="' + esc(it.full_name) + '" data-gh-branch="' + esc(it.default_branch || 'main') + '">📖 اقرأ README</button>'
          + '    <a href="' + esc(it.html_url) + '" target="_blank" rel="noopener">فتح المشروع ↗</a>'
          + '</div></div></article>';
      }).join('');
    } catch (e) {
      box.innerHTML = '<div class="gh-empty"><b>GitHub مش راضي يرد دلوقتي</b>جرّب تاني بعد شوية.</div>';
    } finally { ghBusy = false; }
  }

  function buildGhReadmeModal() {
    let m = document.getElementById('ghReadmeModal');
    if (m) return m;
    m = document.createElement('div');
    m.id = 'ghReadmeModal';
    m.className = 'ed-modal gh-readme-modal';
    m.hidden = true;
    m.innerHTML = '<div class="ed-back"></div><div class="ed-card">'
      + '<div style="display:flex;justify-content:space-between;align-items:center;gap:.6rem;margin-bottom:.6rem">'
      + '<h3 id="ghReadmeTitle" style="margin:0;font-size:1rem;direction:ltr">README</h3>'
      + '<button type="button" class="ed-btn" id="ghReadmeClose">إغلاق</button></div>'
      + '<div id="ghReadmeBody"></div></div>';
    document.body.appendChild(m);
    m.addEventListener('click', (e) => { if (e.target.classList.contains('ed-back')) m.hidden = true; });
    $('#ghReadmeClose', m).onclick = () => { m.hidden = true; };
    return m;
  }

  function mdLite(md) {
    const parts = String(md || '').split(/(```[\s\S]*?```)/g);
    return parts.map((seg, i) => {
      if (i % 2 === 1) {
        const inner = seg.replace(/^```[^\n]*\n?/, '').replace(/```$/, '');
        return '<pre>' + esc(inner) + '</pre>';
      }
      let s = seg
        .replace(/<img[^>]*src=["']([^"']+)["'][^>]*>/gi, '\n![]($1)\n')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/(p|div|h[1-6]|li|tr)>/gi, '\n')
        .replace(/<[^>]+>/g, '');
      s = esc(s);
      s = s.replace(/^###### (.*)$/gm, '<h6>$1</h6>').replace(/^##### (.*)$/gm, '<h5>$1</h5>')
        .replace(/^#### (.*)$/gm, '<h4>$1</h4>').replace(/^### (.*)$/gm, '<h3>$1</h3>')
        .replace(/^## (.*)$/gm, '<h2>$1</h2>').replace(/^# (.*)$/gm, '<h1>$1</h1>');
      s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, '<img src="$2" alt="$1" loading="lazy">');
      s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
      s = s.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>');
      s = s.replace(/^\s*[-*] (.*)$/gm, '• $1<br>');
      s = s.replace(/\n/g, '<br>');
      return s;
    }).join('');
  }

  async function ghReadme(full, branch) {
    const m = buildGhReadmeModal();
    m.hidden = false;
    const body = $('#ghReadmeBody');
    const title = $('#ghReadmeTitle');
    if (title) title.textContent = full;
    body.innerHTML = '<div class="rd-loading"><span class="spinner"></span> بجيب الـ README…</div>';
    const enc = String(full).split('/').map(encodeURIComponent).join('/');
    const tries = [
      'https://raw.githubusercontent.com/' + enc + '/' + encodeURIComponent(branch || 'main') + '/README.md',
      'https://raw.githubusercontent.com/' + enc + '/HEAD/README.md'
    ];
    let txt = '';
    for (const u of tries) {
      try { const r = await fetchWithTimeout(u, 12000); if (r.ok) { const t = await r.text(); if (t && t.length > 10) { txt = t; break; } } } catch (_) { }
    }
    if (!txt) { body.innerHTML = '<div class="gh-empty"><b>مفيش README</b>المشروع ده مش فيه README ظاهر.</div>'; return; }
    body.innerHTML = '<div class="gh-md">' + mdLite(txt.slice(0, 24000)) + '</div>';
  }

  /* ══════════════════════════════════════════════════════════
     التابات الجديدة
     ══════════════════════════════════════════════════════════ */
  function addTabs() {
    const tabs = $('#tabs');
    if (!tabs) return;
    const mk = (type, label) => {
      if (tabs.querySelector('.tab[data-type="' + type + '"]')) return null;
      const b = document.createElement('button');
      b.className = 'tab';
      b.type = 'button';
      b.dataset.type = type;
      b.textContent = label;
      tabs.appendChild(b);
      return b;
    };
    const rd = mk('reader', '📖 قارئ الروابط');
    const gh = mk('github', '🐙 GitHub');
    const activate = (btn) => {
      $$('#tabs .tab').forEach(t => t.classList.toggle('active', t === btn));
    };
    if (rd) rd.addEventListener('click', () => {
      activate(rd);
      const p = $('#platformsPanel'); if (p) p.hidden = true;
      readerShowPanel();
    });
    if (gh) gh.addEventListener('click', () => { activate(gh); ghShowPanel(); });

    /* لما يضغط تاب قديم نخفي لوحاتنا */
    $$('#tabs .tab').forEach(t => {
      if (t === rd || t === gh) return;
      t.addEventListener('click', () => {
        const a = $('#readerPanel'); if (a) a.hidden = true;
        const b = $('#ghPanel'); if (b) b.hidden = true;
      });
    });
  }

  function init() {
    addTabs();
    buildReaderPanel();
    buildGithubPanel();
    document.addEventListener('click', (e) => {
      const b = e.target.closest('[data-gh-readme]');
      if (!b) return;
      ghReadme(b.dataset.ghReadme, b.dataset.ghBranch);
    });
  }

  window.EdmanPublicV9 = { readerGo, ghSearch, translateToEn };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
