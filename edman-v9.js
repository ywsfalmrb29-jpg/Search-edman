/* ============================================================
   Edman v9 — الطبقة الذكية للبحث الخاص
   - فلتر المدة · كلمات مساعدة ديناميكية
   - تنزيل بنفس جودة العرض
   - بحث بالوصف (ترجمة + ترتيب بالتطابق)
   - تبويب GitHub (ترجمة → بحث → README)
   - مساعد ذكي في حدود الموقع
   - رمز قفل قسم الكبار
   ============================================================ */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const LS = window.localStorage;

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const v9 = {
    dur: LS.getItem('ed_dur') || 'any',
    descQuery: '',
    descTokens: [],
    lastQ: '',
    sorting: false
  };

  let toastTimer;
  function toast(m) {
    const t = $('#toast');
    if (!t) return;
    t.textContent = m;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (t.hidden = true), 2800);
  }

  /* ══════════════════════════════════════════════════════════
     ① الترجمة (عربي → إنجليزي) مع بدائل
     ══════════════════════════════════════════════════════════ */
  const TR_KEY = 'ed_tr_cache_v9';
  function trCache() { try { return JSON.parse(LS.getItem(TR_KEY) || '{}'); } catch (_) { return {}; } }
  function trSave(map) { try { LS.setItem(TR_KEY, JSON.stringify(map)); } catch (_) { } }

  const isArabic = (s) => /[\u0600-\u06FF]/.test(String(s || ''));

  async function fetchWithTimeout(url, ms, opts) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), ms);
    try { return await fetch(url, Object.assign({ signal: ctl.signal }, opts || {})); }
    finally { clearTimeout(t); }
  }

  async function translateToEn(text) {
    const src = String(text || '').trim();
    if (!src || !isArabic(src)) return src;
    const cache = trCache();
    if (cache[src]) return cache[src];
    let out = '';

    /* 1) جوجل (بيشتغل غالبًا من المتصفح) */
    try {
      const r = await fetchWithTimeout('https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=en&dt=t&q=' + encodeURIComponent(src), 7000);
      if (r.ok) {
        const j = await r.json();
        if (Array.isArray(j) && Array.isArray(j[0])) out = j[0].map(x => x && x[0] ? x[0] : '').join('').trim();
      }
    } catch (_) { }

    /* 2) MyMemory */
    if (!out) {
      try {
        const r = await fetchWithTimeout('https://api.mymemory.translated.net/get?q=' + encodeURIComponent(src) + '&langpair=ar|en', 8000);
        if (r.ok) {
          const j = await r.json();
          if (j && j.responseData && j.responseData.translatedText) out = String(j.responseData.translatedText).trim();
        }
      } catch (_) { }
    }

    /* 3) Lingva */
    if (!out) {
      try {
        const r = await fetchWithTimeout('https://lingva.ml/api/v1/auto/en/' + encodeURIComponent(src), 7000);
        if (r.ok) {
          const j = await r.json();
          if (j && j.translation) out = String(j.translation).trim();
        }
      } catch (_) { }
    }

    /* 4) قاموس محلي (احتياطي أخير) */
    if (!out && window.Edman && window.Edman.translateQuery) {
      try { out = window.Edman.translateQuery(src) || ''; } catch (_) { }
    }

    if (out && out.toLowerCase() !== src.toLowerCase()) {
      cache[src] = out;
      trSave(cache);
      return out;
    }
    return src;
  }

  /* ══════════════════════════════════════════════════════════
     ② فلتر المدة
     ══════════════════════════════════════════════════════════ */
  function durSeconds(v) {
    const s = String(v && v.dur || '').trim();
    if (!s) return 0;
    const m = s.match(/(\d+):(\d{2})(?::(\d{2}))?/);
    if (!m) return 0;
    if (m[3] != null) return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
    return Number(m[1]) * 60 + Number(m[2]);
  }

  function matchDuration(v) {
    if (v9.dur === 'any') return true;
    const sec = durSeconds(v);
    if (!sec) return true; /* مدة مش معروفة → منستبعدهاش */
    if (v9.dur === 'short') return sec < 240;
    if (v9.dur === 'mid') return sec >= 240 && sec <= 1200;
    if (v9.dur === 'long') return sec > 1200;
    return true;
  }

  function injectDurSelect() {
    const opts = $('.opts');
    if (!opts || $('#durSel')) return;
    const label = document.createElement('label');
    label.className = 'opt';
    label.title = 'فلتر مدة الفيديو';
    label.innerHTML = '<span class="opt-lbl">المدة</span>'
      + '<select id="durSel" class="sel">'
      + '<option value="any">أي مدة</option>'
      + '<option value="short">قصير · أقل من 4 دقايق</option>'
      + '<option value="mid">متوسط · 4 – 20 دقيقة</option>'
      + '<option value="long">طويل · أكبر من 20 دقيقة</option>'
      + '</select>';
    const qsel = $('#qualitySel');
    const wrap = qsel && qsel.closest('.opt');
    if (wrap) wrap.insertAdjacentElement('afterend', label);
    else opts.insertBefore(label, opts.firstChild);
    const sel = $('#durSel');
    sel.value = v9.dur;
    sel.onchange = () => {
      v9.dur = sel.value;
      LS.setItem('ed_dur', v9.dur);
      if (window.Edman && window.Edman.rerenderVideos) window.Edman.rerenderVideos();
      toast(v9.dur === 'any' ? 'فلتر المدة: أي مدة' : 'فلتر المدة مفعّل');
    };
  }

  /* ══════════════════════════════════════════════════════════
     ③ الكلمات المساعدة الديناميكية (على حسب بحث المستخدم)
     ══════════════════════════════════════════════════════════ */
  function cleanBase(q) {
    return String(q || '')
      .replace(/^(هاتلي|هات|جيبلي|جيب|دورلي|دور|عايز|عاوز|ابحث|ابحثلي|فرجني|وريني|شغل)\s+/g, '')
      .trim();
  }

  const TYPE_WORDS = {
    video: /(فيديو|فديو|مقطع|مقاطع|فيلم|افلام|أفلام|video|clip)/i,
    images: /(صور|صورة|صوره|صوره|image|photo|pic)/i,
    text: /(مقال|مقالات|كلام|شرح|تعريف|معلومة|article|wiki)/i,
    files: /(ملف|ملفات|pdf|zip|apk|كتاب|كتب|download)/i
  };

  function renderSmartChips(q) {
    const box = $('#smartChips');
    if (!box) return;
    const base = cleanBase(q);
    if (!base) { box.innerHTML = ''; return; }
    const hasType = Object.keys(TYPE_WORDS).some(k => TYPE_WORDS[k].test(base));
    const topic = base
      .replace(/(فيديو|فديو|مقطع|مقاطع|فيلم|افلام|أفلام|صور|صورة|صوره|مقال|مقالات|كلام|ملف|ملفات|pdf|zip|apk|كتاب|كتب|video|clip|image|photo)/ig, '')
      .trim();
    const t = topic || base;
    const chips = [];
    const add = (label, ic, qq) => { if (qq && qq !== q) chips.push({ label, ic, q: qq }); };

    if (!hasType) {
      add('فيديو', '🎬', t + ' فيديو');
      add('صور', '🖼', t + ' صور');
      add('مقالات', '📄', t + ' مقالات');
    } else {
      if (TYPE_WORDS.video.test(base)) {
        add('صور', '🖼', t + ' صور');
        add('مقالات', '📄', t + ' مقالات');
        add('1080p', '🎚', base + ' 1080p');
        add('720p', '🎚', base + ' 720p');
        add('قصير', '⏱', base + ' قصير');
      } else if (TYPE_WORDS.images.test(base)) {
        add('فيديو', '🎬', t + ' فيديو');
        add('خلفيات', '🖼', t + ' خلفيات');
        add('صور HD', '✨', t + ' HD');
      } else if (TYPE_WORDS.files.test(base)) {
        add('PDF', '📕', t + ' pdf');
        add('ZIP', '🗜', t + ' zip');
      } else {
        add('فيديو', '🎬', t + ' فيديو');
        add('صور', '🖼', t + ' صور');
      }
    }
    add('جديد', '🆕', base + ' جديد');
    if (window.Edman && window.Edman.state && window.Edman.state.adult) {
      add('عربي', '🌍', base + ' عربي');
    }

    box.innerHTML = chips.slice(0, 8).map(c =>
      '<button type="button" class="schip" data-smart="' + esc(c.q) + '"><span class="ic">' + c.ic + '</span>' + esc(c.label) + '</button>'
    ).join('');
  }

  /* ══════════════════════════════════════════════════════════
     ④ البحث بالوصف (ترتيب بالتطابق)
     ══════════════════════════════════════════════════════════ */
  const STOP_EN = new Set(['the', 'a', 'an', 'and', 'or', 'of', 'in', 'on', 'at', 'to', 'with', 'for', 'is', 'are', 'was', 'were', 'it', 'this', 'that', 'from', 'by', 'as', 'be', 'has', 'have', 'her', 'his', 'she', 'he', 'they', 'you', 'i']);

  function tokensOf(s) {
    return String(s || '').toLowerCase()
      .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
      .split(/\s+/)
      .filter(w => w.length > 1 && !STOP_EN.has(w));
  }

  function looksLikeDescription(q) {
    const s = String(q || '').trim();
    if (!s) return false;
    if (/(وصف|المشهد|مشهد فيه|شبه|زي الفيديو|عبارة عن)/.test(s)) return true;
    const words = s.split(/\s+/).filter(Boolean);
    return words.length >= 4 && !/^(https?:)/i.test(s);
  }

  function applyDescRanking() {
    if (!v9.descTokens.length) return;
    const st = window.Edman && window.Edman.state;
    if (!st || !st.results || !st.results.video) return;
    const list = st.results.video;
    list.forEach(v => {
      const hay = tokensOf((v.title || '') + ' ' + (v.uploader || '') + ' ' + (v.tags || ''));
      const set = new Set(hay);
      let hit = 0;
      v9.descTokens.forEach(t => { if (set.has(t) || hay.some(h => h.indexOf(t) === 0 && t.length > 3)) hit++; });
      const pct = Math.round(Math.min(0.97, hit / Math.max(1, v9.descTokens.length)) * 100);
      v.matchPct = pct >= 25 ? pct : 0;
      v._score = pct;
    });
    list.sort((a, b) => (b._score || 0) - (a._score || 0));
    if (window.Edman && window.Edman.rerenderVideos) window.Edman.rerenderVideos();
  }

  /* ══════════════════════════════════════════════════════════
     ⑤ تنزيل بنفس جودة العرض
     ══════════════════════════════════════════════════════════ */
  function syncDlLabel() {
    const btn = $('#modalDl');
    if (!btn || !window.Edman || !window.Edman.getPlayer) return;
    const pl = window.Edman.getPlayer();
    const modal = $('#videoModal');
    if (!modal || modal.hidden) return;
    if (pl.kind === 'native' && pl.q) {
      btn.textContent = '⬇ تنزيل (' + pl.q + 'p)';
      btn.title = 'التنزيل بنفس جودة العرض الحالية (' + pl.q + 'p)';
    } else {
      btn.textContent = '⬇ تنزيل';
      btn.title = 'تنزيل الفيديو';
    }
  }

  /* ══════════════════════════════════════════════════════════
     ⑥ تبويب GitHub
     ══════════════════════════════════════════════════════════ */
  let ghBusy = false;

  function buildGithubPanel() {
    if ($('#githubPanel')) return;
    const main = $('main.wrap');
    if (!main) return;
    const sec = document.createElement('section');
    sec.id = 'githubPanel';
    sec.className = 'panel gh-panel';
    sec.hidden = true;
    sec.innerHTML = ''
      + '<div class="panel-head"><h2>🐙 بحث GitHub</h2>'
      + '<p>اكتب أي حاجة بالعربي أو الإنجليزي — هنترجمها للإنجليزي وندوّر في وصف المشاريع على GitHub ونجيبلك الـ README كامل.</p></div>'
      + '<div class="gh-searchbox">'
      + '  <input id="ghQ" type="search" placeholder="مثال: بوت واتساب، chat app flutter، نظام إدارة عيادات" autocomplete="off">'
      + '  <button id="ghGo" type="button">دوّر</button>'
      + '</div>'
      + '<p class="gh-hint" id="ghHint"></p>'
      + '<div id="ghChips" class="smart-chips"></div>'
      + '<div id="ghResults" class="gh-list"></div>';
    const results = $('#results');
    if (results) results.insertAdjacentElement('beforebegin', sec);
    else main.appendChild(sec);

    $('#ghGo', sec).onclick = () => githubSearch($('#ghQ', sec).value);
    $('#ghQ', sec).addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); githubSearch(e.target.value); }
    });
  }

  function ghChips(q) {
    const box = $('#ghChips');
    if (!box) return;
    const base = cleanBase(q || '');
    if (!base) { box.innerHTML = ''; return; }
    const items = [
      { l: 'أكواد جاهزة', q: base + ' source code' },
      { l: 'بوت تيليجرام', q: base + ' telegram bot' },
      { l: 'واجهة ويب', q: base + ' web app' },
      { l: 'أندرويد', q: base + ' android app' },
      { l: 'Python', q: base + ' python' },
      { l: 'JavaScript', q: base + ' javascript' }
    ];
    box.innerHTML = items.map(c =>
      '<button type="button" class="schip" data-ghq="' + esc(c.q) + '">' + esc(c.l) + '</button>'
    ).join('');
  }

  async function githubSearch(raw) {
    const q = String(raw || '').trim();
    if (!q) { toast('اكتب حاجة تدوّر عليها في GitHub'); return; }
    if (ghBusy) return;
    ghBusy = true;
    const box = $('#ghResults');
    const hint = $('#ghHint');
    box.innerHTML = '<div class="gh-empty"><b>بدوّر…</b>لحظة</div>';
    hint.textContent = 'بترجم الطلب للإنجليزي وبدوّر في GitHub…';
    ghChips(q);
    try {
      const en = await translateToEn(q);
      hint.textContent = isArabic(q) && en !== q ? ('الترجمة: ' + en) : '';
      const url = 'https://api.github.com/search/repositories?q=' + encodeURIComponent(en) + '&sort=stars&order=desc&per_page=20';
      const r = await fetchWithTimeout(url, 20000, { headers: { 'Accept': 'application/vnd.github+json' } });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      const items = j.items || [];
      if (!items.length) {
        box.innerHTML = '<div class="gh-empty"><b>مفيش نتايج</b>جرّب كلمات إنجليزية أبسط أو وصف مختلف.</div>';
        return;
      }
      box.innerHTML = items.map((it) => {
        const desc = it.description ? esc(it.description) : '';
        const stars = it.stargazers_count >= 1000 ? (it.stargazers_count / 1000).toFixed(1) + 'k' : String(it.stargazers_count || 0);
        const upd = (it.updated_at || '').slice(0, 10);
        return '<article class="gh-repo">'
          + (it.owner && it.owner.avatar_url ? '<img class="gh-av" loading="lazy" src="' + esc(it.owner.avatar_url) + '" alt="">' : '')
          + '<div class="gh-body">'
          + '  <div class="gh-name"><a href="' + esc(it.html_url) + '" target="_blank" rel="noopener">' + esc(it.full_name) + '</a></div>'
          + (desc ? '<p class="gh-desc">' + desc + '</p>' : '')
          + '  <div class="gh-meta">'
          + '    <span>⭐ ' + esc(stars) + '</span>'
          + (it.language ? '<span>💻 ' + esc(it.language) + '</span>' : '')
          + (it.forks_count ? '<span>🍴 ' + esc(it.forks_count) + '</span>' : '')
          + (upd ? '<span>🗓 ' + esc(upd) + '</span>' : '')
          + '  </div>'
          + '  <div class="gh-btns">'
          + '    <button type="button" data-gh-readme="' + esc(it.full_name) + '" data-gh-branch="' + esc(it.default_branch || 'main') + '">📖 اقرأ README</button>'
          + '    <a href="' + esc(it.html_url) + '" target="_blank" rel="noopener">فتح المشروع ↗</a>'
          + (it.homepage ? '<a href="' + esc(it.homepage) + '" target="_blank" rel="noopener">الموقع ↗</a>' : '')
          + '  </div>'
          + '</div></article>';
      }).join('');
    } catch (e) {
      box.innerHTML = '<div class="gh-empty"><b>GitHub مش راضي يرد دلوقتي</b>'
        + (String(e.message || '').indexOf('403') > -1 ? 'عدد الطلبات في الساعة خلص — استنى شوية وجرّب تاني.' : 'جرّب تاني بعد لحظة.')
        + '</div>';
    } finally {
      ghBusy = false;
    }
  }

  async function ghReadme(full, branch) {
    const m = buildGhReadmeModal();
    m.hidden = false;
    const body = $('#ghReadmeBody');
    body.innerHTML = '<div class="rd-loading"><span class="spinner"></span> بجيب الـ README…</div>';
    const enc = String(full).split('/').map(encodeURIComponent).join('/');
    const tries = [
      'https://raw.githubusercontent.com/' + enc + '/' + encodeURIComponent(branch || 'main') + '/README.md',
      'https://raw.githubusercontent.com/' + enc + '/HEAD/README.md'
    ];
    let txt = '';
    for (const u of tries) {
      try {
        const r = await fetchWithTimeout(u, 12000);
        if (r.ok) { const t = await r.text(); if (t && t.length > 10) { txt = t; break; } }
      } catch (_) { }
    }
    if (!txt) {
      body.innerHTML = '<div class="gh-empty"><b>مفيش README</b>المشروع ده مش فيه ملف README، أو مش متاح دلوقتي.</div>';
      return;
    }
    body.innerHTML = '<div class="gh-md">' + mdLite(txt.slice(0, 24000)) + '</div>';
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

  function injectGithubTab() {
    const tabs = $('#tabs');
    if (!tabs || tabs.querySelector('.tab[data-type="github"]')) return;
    const btn = document.createElement('button');
    btn.className = 'tab';
    btn.dataset.type = 'github';
    btn.type = 'button';
    btn.textContent = '🐙 GitHub';
    const br = tabs.querySelector('.tab[data-type="browser"]');
    if (br) tabs.insertBefore(btn, br); else tabs.appendChild(btn);
    btn.addEventListener('click', (e) => {
      e.stopImmediatePropagation();
      $$('#tabs .tab').forEach(t => t.classList.remove('active'));
      btn.classList.add('active');
      ['#reversePanel', '#platformsPanel', '#browserPanel', '#filmsPanel'].forEach(sel => { const p = $(sel); if (p) p.hidden = true; });
      const res = $('#results'); if (res) res.innerHTML = '';
      const sb = $('#statusBar'); if (sb) sb.hidden = true;
      if (window.Edman) window.Edman.state.type = 'github';
      buildGithubPanel();
      const gp = $('#githubPanel');
      gp.hidden = false;
      gp.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setTimeout(() => { const i = $('#ghQ'); if (i) i.focus(); }, 150);
    });
  }

  /* ══════════════════════════════════════════════════════════
     ⑦ المساعد الذكي — في حدود الموقع
     ══════════════════════════════════════════════════════════ */
  const KB = [
    { k: /(انزل|تنزيل|تحميل|احمل|نزل|download)/i, a: 'زرار <b>⬇ تنزيل</b> موجود على كل مقطع وفي شريط المشغّل. بينزّل <b>بنفس الجودة اللي بتتفرّج بيها</b> دلوقتي. لو المصدر مش بيسمح بالتنزيل المباشر، هيفتحلك صفحة المصدر تختار منها.' },
    { k: /(جوده|جودة|quality|1080|720|480|360|240)/i, a: 'اختار الجودة من فوق (تلقائي · 1080p · 720p · 480p · 360p · 240p)، وجوّه المشغّل تقدر تبدّل الجودة وانت شغّال. لو النت بطيء شغّل وضع «خفيف» أو خلّيها تلقائي.' },
    { k: /(18\+|قسم الكبار|الكبار|اباحي|إباحي|سكس|رمز|باس|قفل)/i, a: 'قسم الكبار محمي بحاجتين: <b>بوابة عمر 18+</b> أول مرة، وكمان <b>رمز قفل</b> تقدر تفعّله من حسابك (زرار اسمك فوق ← تفعيل الرمز). أما زر 18+ في الشريط.' },
    { k: /(حساب|تسجيل|دخول|اسجل|سجل|login|register|كلمه السر|كلمة السر)/i, a: 'الحساب بيتعمل من أول ما تفتح الموقع (اسم مستخدم + كلمة سر). حسابك محفوظ <b>على جهازك</b> بس، ومفيش بيانات بتتبعت لأي مكان.' },
    { k: /(جيت هاب|جيتهاب|github|ريبو|repo)/i, a: 'تبويب <b>🐙 GitHub</b> فوق: اكتب طلبك بالعربي وهو يترجمه للإنجليزي ويدوّر في وصف المشاريع على GitHub، وتفتح الـ README كامل بضغطة.' },
    { k: /(مطور|المطور|مين عمل|صاحب الموقع|قناتك|قناتي|قناه|قناة)/i, a: 'الموقع من تطوير <b>Edman</b> — قناته على يوتيوب: <a href="https://www.youtube.com/@Edman_haking-i4f" target="_blank" rel="noopener">@Edman_haking-i4f ↗</a>' },
    { k: /(مده|مدة|قصير|طويل|فلتر)/i, a: 'فيه <b>فلتر المدة</b> جنب الجودة فوق: أي مدة · قصير (أقل من 4 دقايق) · متوسط (4–20 دقيقة) · طويل (أكتر من 20 دقيقة).' },
    { k: /(وصف|مشهد|مش عارف|نسيت|شبه)/i, a: 'اكتب <b>وصف المشهد</b> بالعربي اللي فاكره (مثلاً: «بنت بتجري في الشارع والمطر بينزل») والموقع يحوّله إنجليزي ويدوّر عليه ويرتّب النتايج على حسب التطابق.' },
    { k: /(فيلم|أفلام|افلام|سينما|film|movie)/i, a: 'تبويب <b>🍿 أفلام</b> فيه أفلام كاملة بأنواعها (كوميدي · أكشن · رعب · جريمة · وثائقيات…) وتتفرّج عليها جوّه الموقع.' },
    { k: /(صوره|صورة|صور|image|reverse|عكس)/i, a: 'فيه تبويب <b>🖼 صور</b> للبحث بالكلام، وتبويب <b>📷 بالصورة</b> للبحث العكسي: ترفع صورة أو تحط لينكها.' },
    { k: /(متصفح|لينك|رابط|موقع|browser)/i, a: 'تبويب <b>🧭 متصفح</b> يفتحلك أي لينك جوه الموقع ويقرأ الصفحة لك — أو الصق اللينك في خانة البحث.' },
    { k: /(بحث|ابحث|دور|كيف ابحث|ازاي ابحث)/i, a: 'اكتب طلبك في خانة البحث (عربي عادي) واختار النوع من التابات: كل حاجة · فيديو · أفلام · صور · كلام · ملفات · منصات · GitHub · متصفح · بالصورة.' },
    { k: /(يوتيوب|youtube)/i, a: 'يوتيوب له زر ON/OFF في شريط الخيارات — مش بيدوّر فيه غير لما تفعّله بنفسك.' },
    { k: /(نت بطيء|بطيء|بطي|نت ضعيف|وضع خفيف|خفيف)/i, a: 'شغّل <b>وضع خفيف 🪶</b> — جودة أقل ونتايج أخف، والفيديو بيبدأ أسرع على النت الضعيف.' }
  ];

  function normAr(t) {
    return String(t || '')
      .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
      .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
      .replace(/\s+/g, ' ').trim();
  }

  function isQuestion(t) {
    const s = normAr(t);
    if (!s) return false;
    if (/[?؟]/.test(s)) return true;
    return /^(ازاي|كيف|ليه|لماذا|مين|من هو|من هي|ايه|شنو|وش|هل|متى|فين|اين|كم|قد ايه|اي)\b/.test(s)
      || /(يعني ايه|معني|بتعمل ايه|بيعمل ايه|ازاي استخدم)/.test(s);
  }

  function kbAnswer(t) {
    const n = normAr(t);
    for (const e of KB) if (e.k.test(t) || e.k.test(n)) return e.a;
    return null;
  }

  function scopeReply() {
    const msg = 'أنا مساعد <b>Edman</b> — بجاوب على أسئلة الموقع واستخدامه بس 🙂 '
      + 'اسألني عن: البحث · التنزيل · الجودة · المدة · قسم الكبار والرمز · GitHub · المتصفح · الأفلام · المطور.';
    if (window.EdmanPlus && window.EdmanPlus.addMsg) window.EdmanPlus.addMsg('bot', msg);
  }

  function handleQuestion(raw) {
    const t = String(raw || '').trim();
    if (!t || !isQuestion(t)) return false;
    const ans = kbAnswer(t);
    if (ans) {
      /* لو فيه مفتاح AI متظبط، سيب الذكاء الاصطناعي يرد */
      const cfgRaw = LS.getItem('ed_ai_cfg');
      if (cfgRaw) { try { const c = JSON.parse(cfgRaw); if (c && c.key) return false; } catch (_) { } }
      if (window.EdmanPlus && window.EdmanPlus.addMsg) {
        window.EdmanPlus.addMsg('me', esc(t));
        window.EdmanPlus.addMsg('bot', '<b>Edman:</b> ' + ans);
      }
      return true;
    }
    /* سؤال بره نطاق الموقع */
    if (window.EdmanPlus && window.EdmanPlus.addMsg) window.EdmanPlus.addMsg('me', esc(t));
    scopeReply();
    return true;
  }

  function patchAssistant() {
    if (!window.EdmanPlus || !window.EdmanPlus.respond || window.EdmanPlus.__v9wrapped) return;
    const orig = window.EdmanPlus.respond;
    window.EdmanPlus.respond = function (text, silent) {
      if (handleQuestion(text)) return;
      return orig.apply(this, arguments);
    };
    window.EdmanPlus.__v9wrapped = true;
  }

  /* ══════════════════════════════════════════════════════════
     ⑧ رمز قفل قسم الكبار
     ══════════════════════════════════════════════════════════ */
  let pinUnlocked = (() => { try { return sessionStorage.getItem('ed_pin_ok') === '1'; } catch (_) { return false; } })();

  function bindPinGate() {
    document.addEventListener('click', async (e) => {
      const at = e.target.closest && e.target.closest('#adultToggle');
      if (!at) return;
      const turningOn = at.getAttribute('aria-checked') !== 'true';
      if (!turningOn) return;
      if (!window.EdmanAuth || !window.EdmanAuth.hasPin()) return;
      if (pinUnlocked) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      const ok = await window.EdmanAuth.askPin({ title: 'قسم الكبار مقفول برمز', sub: 'اكتب الرمز اللي فعّلته من إعدادات حسابك.' });
      if (ok) {
        pinUnlocked = true;
        try { sessionStorage.setItem('ed_pin_ok', '1'); } catch (_) { }
        at.click();
      } else {
        toast('الرمز غلط أو اتلغى — القسم فضل مقفول');
      }
    }, true);
  }

  /* ══════════════════════════════════════════════════════════
     ⑨ ربط الفورم: وصف المشهد + GitHub + الكلمات الديناميكية
     ══════════════════════════════════════════════════════════ */
  function patchForm() {
    const form = $('#searchForm');
    const input = $('#q');
    if (!form || !input || form.__v9) return;
    const orig = form.onsubmit;
    form.onsubmit = async function (e) {
      e.preventDefault();
      const q = input.value.trim();
      if (!q) return;
      const st = window.Edman ? window.Edman.state : null;
      if (st && st.type === 'github') { githubSearch(q); return; }
      if (st && st.type === 'reverse') {
        if (orig) return orig.call(form, e);
        return;
      }
      if (looksLikeDescription(q)) {
        v9.descQuery = q;
        v9.lastQ = q;
        toast('بفهم الوصف وبحوّله لإنجليزي… 🔎');
        const en = await translateToEn(q);
        v9.descTokens = tokensOf(en).slice(0, 10);
        if (en && en !== q) {
          toast('الترجمة: ' + en);
          input.value = en;
        }
        renderSmartChips(q);
        return orig ? orig.call(form, e) : null;
      }
      v9.descQuery = '';
      v9.descTokens = [];
      v9.lastQ = q;
      renderSmartChips(q);
      return orig ? orig.call(form, e) : null;
    };
    form.__v9 = true;
  }

  /* ══════════════════════════════════════════════════════════
     ⑩ الهوكس
     ══════════════════════════════════════════════════════════ */
  function onResults() {
    if (v9.descTokens.length && !v9.sorting) {
      v9.sorting = true;
      setTimeout(() => {
        try { applyDescRanking(); } catch (_) { }
        v9.sorting = false;
      }, 60);
    }
    const q = (window.Edman && window.Edman.state && window.Edman.state.q) || v9.lastQ;
    if (q) renderSmartChips(q);
  }

  /* ══════════════════════════════════════════════════════════
     Init
     ══════════════════════════════════════════════════════════ */
  function init() {
    injectDurSelect();
    injectGithubTab();
    buildGithubPanel();
    patchForm();
    patchAssistant();
    bindPinGate();

    /* الكلمات الذكية */
    let chips = $('#smartChips');
    if (!chips) {
      chips = document.createElement('div');
      chips.id = 'smartChips';
      chips.className = 'smart-chips';
      const searchbox = $('#searchForm');
      if (searchbox && searchbox.parentNode) searchbox.insertAdjacentElement('afterend', chips);
    }
    chips.addEventListener('click', (e) => {
      const b = e.target.closest('[data-smart]');
      if (!b) return;
      const qq = b.dataset.smart;
      const input = $('#q');
      if (input) input.value = qq;
      const auto = $('#tabs .tab[data-type="auto"]');
      if (auto) auto.click();
      if (window.Edman) window.Edman.runSearch(qq, null);
    });

    /* شرائح GitHub */
    const ghChipsEl = $('#ghChips');
    if (ghChipsEl) ghChipsEl.addEventListener('click', (e) => {
      const b = e.target.closest('[data-ghq]');
      if (!b) return;
      const i = $('#ghQ');
      if (i) i.value = b.dataset.ghq;
      githubSearch(b.dataset.ghq);
    });

    /* README */
    document.addEventListener('click', (e) => {
      const b = e.target.closest('[data-gh-readme]');
      if (!b) return;
      const title = $('#ghReadmeTitle');
      if (title) title.textContent = b.dataset.ghReadme;
      ghReadme(b.dataset.ghReadme, b.dataset.ghBranch);
    });

    /* تنزيل بجودة العرض: تحديث اللابل */
    document.addEventListener('change', (e) => {
      if (e.target && e.target.id === 'qualitySwitch') setTimeout(syncDlLabel, 250);
    });
    document.addEventListener('click', (e) => {
      if (e.target.closest && e.target.closest('.vcard')) setTimeout(syncDlLabel, 500);
    });
    setInterval(syncDlLabel, 1200);

    /* إعادة الرسم بعد تسجيل الدخول لو فيه بحث */
    document.addEventListener('edman:auth', () => { renderSmartChips(v9.lastQ); });
  }

  window.EdmanV9 = {
    matchDuration,
    onResults,
    translateToEn,
    githubSearch,
    v9
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
