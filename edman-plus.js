/* ============================================================
   Edman Plus v6
   ① بوابة 18+ حقيقية (مفيش محتوى للبالغين قبل التأكيد)
   ② قسم أفلام كامل — أرشيف + منصات أفلام + مشغّل بجودات
   ③ مساعد أوامر ذكي جوّه الموقع (تفهم الأمر وتنفّذه)
   ④ منصات إضافية (فيديو/صور/صوت/أفلام)
   ⑤ تحسينات تشغيل: معاينة أخف على النت البطيء + تشغيل أسرع
   ============================================================ */
(() => {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const LS = localStorage;

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ageOK = () => LS.getItem('ed_age') === '1';
  const adultOn = () => ($('#adultToggle') || {}).getAttribute && $('#adultToggle').getAttribute('aria-checked') === 'true';

  let toastTimer;
  function toast(m) {
    const t = $('#toast'); if (!t) return;
    t.textContent = m; t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (t.hidden = true), 2800);
  }

  const fmtNum = (n) => {
    n = Number(n) || 0;
    if (n >= 1e6) return (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return (n / 1e3).toFixed(0) + 'K';
    return String(n);
  };
  const fmtSize = (b) => {
    b = Number(b) || 0;
    if (!b) return '';
    const u = ['B', 'KB', 'MB', 'GB'];
    let i = 0; while (b >= 1024 && i < u.length - 1) { b /= 1024; i++; }
    return b.toFixed(b >= 10 || i === 0 ? 0 : 1) + ' ' + u[i];
  };

  async function getJSON(url, ms = 20000) {
    const c = new AbortController();
    const t = setTimeout(() => c.abort(), ms);
    try {
      const r = await fetch(url, { signal: c.signal, headers: { Accept: 'application/json' } });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.json();
    } finally { clearTimeout(t); }
  }

  /* ══════════════════════════════════════════════════════════
     ① بوابة العمر 18+
     ══════════════════════════════════════════════════════════ */
  let gateReason = 'first';

  function buildGate() {
    if ($('#ageGate')) return;
    const el = document.createElement('div');
    el.id = 'ageGate';
    el.className = 'agegate';
    el.hidden = true;
    el.innerHTML = ''
      + '<div class="ag-card" role="dialog" aria-modal="true" aria-labelledby="agTitle">'
      + '  <div class="ag-badge">18+</div>'
      + '  <h2 id="agTitle">قبل ما تكمّل… إنت فوق ١٨؟</h2>'
      + '  <p class="ag-p">إحنا بنعرض نتايج من كل المواقع، وفيه قسم مخصوص للبالغين. '
      + 'القسم ده مش بيتفتح غير لما تأكّد عمرك بنفسك.</p>'
      + '  <div class="ag-btns">'
      + '    <button type="button" class="ag-yes" data-age="yes">أيوه، عندي ١٨ سنة أو أكتر</button>'
      + '    <button type="button" class="ag-no" data-age="no">لأ، أنا أصغر من كده</button>'
      + '  </div>'
      + '  <p class="ag-note">لو اخترت «لأ» هتفضل تتصفّح الأخبار والأفلام العادية والصور والملفات — من غير أي محتوى للبالغين.</p>'
      + '  <button type="button" class="ag-close" data-age="later">بعدين</button>'
      + '</div>';
    document.body.appendChild(el);

    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-age]');
      if (!b) return;
      const v = b.dataset.age;
      if (v === 'yes') {
        LS.setItem('ed_age', '1');
        hideGate();
        enableAdult();
        toast('اتفتح قسم 18+ ✅ — زر 18+ بقى شغّال');
      } else if (v === 'no') {
        LS.setItem('ed_age', '0');
        hideGate();
        disableAdult();
        toast('تمام — بنعرضلك محتوى عام بس');
      } else {
        hideGate();
        disableAdult();
      }
    });
  }

  function showGate(reason) {
    buildGate();
    gateReason = reason || 'first';
    const g = $('#ageGate');
    g.hidden = false;
    document.body.style.overflow = 'hidden';
    const yes = $('.ag-yes', g);
    if (yes) setTimeout(() => yes.focus(), 80);
  }

  function hideGate() {
    const g = $('#ageGate');
    if (g) g.hidden = true;
    document.body.style.overflow = '';
  }

  function enableAdult() {
    const at = $('#adultToggle');
    if (at && at.getAttribute('aria-checked') !== 'true') at.click();
  }

  function disableAdult() {
    const at = $('#adultToggle');
    if (at && at.getAttribute('aria-checked') === 'true') at.click();
  }

  /* أي محاولة تشغيل لزر 18+ من غير تأكيد عمر → البوابة */
  document.addEventListener('click', (e) => {
    const at = e.target.closest && e.target.closest('#adultToggle');
    if (!at) return;
    const turningOn = at.getAttribute('aria-checked') !== 'true';
    if (turningOn && !ageOK()) {
      e.preventDefault();
      e.stopImmediatePropagation();
      showGate('switch');
    }
  }, true);

  /* ══════════════════════════════════════════════════════════
     ② قسم الأفلام
     ══════════════════════════════════════════════════════════ */
  const GENRES = [
    { k: 'all', n: 'كل الأنواع', i: '🎬', q: 'collection:feature_films' },
    { k: 'comedy', n: 'كوميدي', i: '😂', q: 'subject:comedy' },
    { k: 'action', n: 'أكشن', i: '💥', q: 'subject:action' },
    { k: 'drama', n: 'دراما', i: '🎭', q: 'subject:drama' },
    { k: 'horror', n: 'رعب', i: '👻', q: 'subject:horror' },
    { k: 'scifi', n: 'خيال علمي', i: '🚀', q: 'subject:science-fiction' },
    { k: 'animation', n: 'أنيميشن', i: '🧸', q: 'subject:animation' },
    { k: 'crime', n: 'جريمة', i: '🕵️', q: 'subject:crime' },
    { k: 'romance', n: 'رومانسي', i: '💗', q: 'subject:romance' },
    { k: 'documentary', n: 'وثائقيات', i: '📽️', q: 'subject:documentary' },
    { k: 'arabic', n: 'عربي', i: '🌍', q: 'language:(Arabic)' },
    { k: 'kids', n: 'أطفال', i: '🧒', q: 'subject:children' },
    { k: 'silent', n: 'كلاسيك صامت', i: '🎞️', q: 'collection:silent_films' }
  ];

  const filmState = { q: '', genre: 'all', page: 1, items: [], busy: false };

  const FILM_PLATFORMS = [
    { n: 'YouTube أفلام مجانية', i: '▶️', u: (q) => 'https://www.youtube.com/results?search_query=' + q + '+full+movie' },
    { n: 'Tubi', i: '📺', u: (q) => 'https://tubitv.com/search/' + q },
    { n: 'Plex مجاني', i: '🎬', u: (q) => 'https://watch.plex.tv/search?q=' + q },
    { n: 'Pluto TV', i: '🛰️', u: (q) => 'https://pluto.tv/en/search?q=' + q },
    { n: 'Rakuten TV', i: '🎟️', u: (q) => 'https://rakuten.tv/search?query=' + q },
    { n: 'Netflix', i: '🍿', u: (q) => 'https://www.netflix.com/search?q=' + q },
    { n: 'شاهد', i: '🇸🇦', u: (q) => 'https://shahid.mbc.net/ar/search?q=' + q },
    { n: 'Prime Video', i: '🔵', u: (q) => 'https://www.primevideo.com/search?phrase=' + q },
    { n: 'Disney+', i: '🏰', u: (q) => 'https://www.disneyplus.com/search?q=' + q },
    { n: 'Crunchyroll', i: '🍥', u: (q) => 'https://www.crunchyroll.com/search?q=' + q },
    { n: 'JustWatch', i: '🧭', u: (q) => 'https://www.justwatch.com/us/search?q=' + q },
    { n: 'IMDb', i: '⭐', u: (q) => 'https://www.imdb.com/find/?q=' + q },
    { n: 'أرشيف الأفلام', i: '🏛️', u: (q) => 'https://archive.org/search?query=' + q + '&and[]=mediatype%3A%22movies%22' }
  ];

  function buildFilmsPanel() {
    if ($('#filmsPanel')) return;
    const sec = document.createElement('section');
    sec.id = 'filmsPanel';
    sec.className = 'panel films-panel';
    sec.hidden = true;
    sec.innerHTML = ''
      + '<div class="panel-head films-head">'
      + '  <div><h2>السينما — اتفرّج من جوّه الموقع</h2>'
      + '  <p>أفلام كاملة بتشتغل هنا على طول (مش لينكات لموقع تاني)، + كل منصات الأفلام بضغطة.</p></div>'
      + '  <span class="films-free">مجاني · بدون تسجيل</span>'
      + '</div>'
      + '<div class="film-bar">'
      + '  <input id="filmQ" class="film-input" type="search" placeholder="اسم فيلم، ممثل، أو نوع… مثال: Chaplin / كوميدي مصري">'
      + '  <button id="filmGo" class="film-go" type="button">دوّر</button>'
      + '</div>'
      + '<div class="genre-row" id="genreRow"></div>'
      + '<div id="filmGrid" class="fgrid"></div>'
      + '<div class="film-more-wrap"><button id="filmMore" class="film-more" type="button" hidden>مزيد من الأفلام ↓</button></div>'
      + '<h3 class="films-sub">منصات أفلام — تفتح نتايج الفيلم عندها</h3>'
      + '<div class="film-plats" id="filmPlats"></div>';

    const anchor = $('#platformsPanel');
    if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(sec, anchor.nextSibling);
    else document.querySelector('main').appendChild(sec);

    $('#genreRow').innerHTML = GENRES.map(g =>
      '<button type="button" class="genre' + (g.k === filmState.genre ? ' active' : '') + '" data-g="' + g.k + '">' + g.i + ' ' + g.n + '</button>'
    ).join('');

    $('#filmPlats').innerHTML = FILM_PLATFORMS.map((p, i) =>
      '<button type="button" class="pcard filmplat" data-fp="' + i + '">'
      + '<span class="pico">' + p.i + '</span><span class="pname">' + esc(p.n) + '</span><span class="pgo">↗</span></button>'
    ).join('');

    $('#genreRow').addEventListener('click', (e) => {
      const b = e.target.closest('.genre');
      if (!b) return;
      $$('#genreRow .genre').forEach(x => x.classList.remove('active'));
      b.classList.add('active');
      filmState.genre = b.dataset.g;
      filmState.page = 1;
      filmState.items = [];
      loadFilms();
    });

    $('#filmGo').addEventListener('click', () => {
      filmState.q = ($('#filmQ').value || '').trim();
      filmState.page = 1; filmState.items = [];
      loadFilms();
    });
    $('#filmQ').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); $('#filmGo').click(); }
    });
    $('#filmMore').addEventListener('click', () => { filmState.page++; loadFilms(true); });

    $('#filmPlats').addEventListener('click', (e) => {
      const b = e.target.closest('[data-fp]');
      if (!b) return;
      const p = FILM_PLATFORMS[Number(b.dataset.fp)];
      const q = filmState.q || ($('#q') && $('#q').value.trim()) || '';
      window.open(p.u(encodeURIComponent(q)), '_blank', 'noopener');
    });

    $('#filmGrid').addEventListener('click', (e) => {
      const card = e.target.closest('.fcard');
      if (!card) return;
      const it = filmState.items[Number(card.dataset.i)];
      if (!it) return;
      if (e.target.closest('[data-fdl]')) { e.preventDefault(); downloadFilm(it); return; }
      playFilm(it);
    });

    buildFilmModal();
  }

  function buildFilmModal() {
    if ($('#filmModal')) return;
    const m = document.createElement('div');
    m.id = 'filmModal';
    m.className = 'modal filmmodal';
    m.hidden = true;
    m.innerHTML = ''
      + '<div class="modal-backdrop" data-fclose></div>'
      + '<div class="film-shell" role="dialog" aria-modal="true">'
      + '  <div class="film-top"><h3 id="filmTitle">فيلم</h3><button class="icon-btn" data-fclose type="button">✕</button></div>'
      + '  <div class="film-stage">'
      + '    <img id="filmPoster" alt="" referrerpolicy="no-referrer">'
      + '    <video id="filmPlayer" controls playsinline preload="metadata" hidden></video>'
      + '    <iframe id="filmFrame" allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowfullscreen hidden></iframe>'
      + '    <div class="film-load" id="filmLoad"><span class="spinner"></span> بجهّز الفيلم…</div>'
      + '  </div>'
      + '  <div class="film-bottom">'
      + '    <div class="film-meta" id="filmMeta"></div>'
      + '    <div class="film-acts">'
      + '      <a id="filmDl" class="mini-btn dl" target="_blank" rel="noopener">⬇ تنزيل</a>'
      + '      <a id="filmSrc" class="mini-btn" target="_blank" rel="noopener">المصدر ↗</a>'
      + '    </div>'
      + '  </div>'
      + '</div>';
    document.body.appendChild(m);
    m.addEventListener('click', (e) => {
      if (e.target.closest('[data-fclose]')) closeFilm();
    });
  }

  function closeFilm() {
    const m = $('#filmModal');
    if (!m) return;
    m.hidden = true;
    const v = $('#filmPlayer');
    try { v.pause(); } catch (_) { }
    v.removeAttribute('src'); v.hidden = true;
    const f = $('#filmFrame');
    f.src = 'about:blank'; f.hidden = true;
    document.body.style.overflow = '';
  }

  function filmQuery() {
    const g = GENRES.find(x => x.k === filmState.genre) || GENRES[0];
    let q = 'mediatype:movies AND format:(MPEG4)';
    if (g.q) q += ' AND ' + g.q;
    const term = (filmState.q || '').replace(/["()]/g, ' ').trim();
    if (term) q += ' AND (title:(' + term + ') OR subject:(' + term + '))';
    return q;
  }

  function filmCard(it, i) {
    const poster = it.poster;
    return '<article class="fcard" data-i="' + i + '">'
      + '<div class="fthumb">'
      + (poster ? '<img loading="lazy" src="' + esc(poster) + '" alt="' + esc(it.title) + '" referrerpolicy="no-referrer">' : '')
      + '<span class="fsrc">🏛️ أرشيف</span>'
      + (it.year ? '<span class="fyear">' + esc(it.year) + '</span>' : '')
      + '<span class="fplay">▶</span>'
      + '<button class="fdl" type="button" data-fdl="' + i + '" title="تنزيل">⬇</button>'
      + '</div>'
      + '<div class="fbody"><h3>' + esc(it.title) + '</h3>'
      + '<div class="fsub">' + (it.year ? it.year + ' · ' : '') + (it.downloads ? '👁 ' + fmtNum(it.downloads) : '') + '</div>'
      + '</div></article>';
  }

  async function loadFilms(more) {
    buildFilmsPanel();
    if (filmState.busy) return;
    filmState.busy = true;
    const grid = $('#filmGrid');
    const btn = $('#filmMore');
    if (!more) {
      grid.innerHTML = '<div class="fskel"></div>'.repeat(8);
      btn.hidden = true;
    } else {
      btn.textContent = 'بحمّل…';
    }
    const url = 'https://archive.org/advancedsearch.php?q=' + encodeURIComponent(filmQuery())
      + '&fl[]=identifier&fl[]=title&fl[]=year&fl[]=downloads&fl[]=description'
      + '&sort[]=downloads+desc&rows=24&page=' + filmState.page + '&output=json';
    try {
      const d = await getJSON(url, 25000);
      const docs = (d.response && d.response.docs) || [];
      const items = docs.map(x => ({
        id: x.identifier,
        title: (Array.isArray(x.title) ? x.title[0] : x.title) || x.identifier,
        year: x.year || '',
        downloads: x.downloads || 0,
        poster: 'https://archive.org/services/img/' + encodeURIComponent(x.identifier)
      }));
      if (!more) filmState.items = [];
      const start = filmState.items.length;
      filmState.items = filmState.items.concat(items);
      if (!more) {
        grid.innerHTML = items.length
          ? items.map((it, i) => filmCard(it, i)).join('')
          : '<div class="empty"><b>مفيش أفلام بالوصف ده</b>جرّب نوع تاني من فوق، أو اكتب اسم فيلم إنجليزي.</div>';
      } else {
        grid.insertAdjacentHTML('beforeend', items.map((it, i) => filmCard(it, start + i)).join(''));
      }
      const total = (d.response && d.response.numFound) || 0;
      btn.hidden = items.length < 24;
      btn.textContent = 'مزيد من الأفلام ↓ (' + fmtNum(Math.max(0, total - filmState.items.length)) + ' كمان)';
    } catch (_) {
      grid.innerHTML = '<div class="empty"><b>الأرشيف م ردّش دلوقتي</b>جرّب تاني بعد لحظة.</div>';
      btn.hidden = true;
    } finally {
      filmState.busy = false;
    }
  }

  function openFilms(opts) {
    opts = opts || {};
    buildFilmsPanel();
    const tab = $('#tabs .tab[data-type="films"]');
    $$('#tabs .tab').forEach(t => t.classList.remove('active'));
    if (tab) tab.classList.add('active');
    $('#reversePanel').hidden = true;
    $('#platformsPanel').hidden = true;
    $('#results').innerHTML = '';
    const sb = $('#statusBar'); if (sb) sb.hidden = true;
    $('#filmsPanel').hidden = false;
    if (opts.genre) {
      filmState.genre = opts.genre;
      $$('#genreRow .genre').forEach(x => x.classList.toggle('active', x.dataset.g === opts.genre));
    }
    if (opts.q !== undefined) {
      filmState.q = opts.q;
      const fi = $('#filmQ'); if (fi) fi.value = opts.q;
    }
    filmState.page = 1;
    filmState.items = [];
    loadFilms();
    $('#filmsPanel').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function playFilm(it) {
    const m = $('#filmModal');
    if (!m) return;
    m.hidden = false;
    document.body.style.overflow = 'hidden';
    $('#filmTitle').textContent = it.title || 'فيلم';
    $('#filmSrc').href = 'https://archive.org/details/' + encodeURIComponent(it.id);
    $('#filmDl').href = 'https://archive.org/download/' + encodeURIComponent(it.id);
    $('#filmMeta').textContent = [it.year, it.downloads ? fmtNum(it.downloads) + ' مشاهدة' : '', 'أرشيف الإنترنت'].filter(Boolean).join(' · ');
    const p = $('#filmPoster');
    p.src = it.poster; p.hidden = false;
    const v = $('#filmPlayer'); v.hidden = true; v.removeAttribute('src');
    const fr = $('#filmFrame'); fr.hidden = true; fr.src = 'about:blank';
    $('#filmLoad').hidden = false;
    $('#filmLoad').innerHTML = '<span class="spinner"></span> بجهّز الفيلم…';

    try {
      const meta = await getJSON('https://archive.org/metadata/' + encodeURIComponent(it.id), 22000);
      const files = (meta.files || []).filter(f => /\.(mp4|m4v|webm|ogv)$/i.test(f.name || ''));
      if (!files.length) throw new Error('nofile');
      const url = (f) => 'https://archive.org/download/' + encodeURIComponent(it.id) + '/' + String(f.name).split('/').map(encodeURIComponent).join('/');
      const score = (f) => (Number(f.height) || 0) * 1000 + Math.min(Number(f.size) || 0, 900 * 1024 * 1024) / 1024;
      files.sort((a, b) => score(b) - score(a));
      const best = files[0];
      $('#filmDl').href = url(best);
      $('#filmMeta').textContent = [it.year, best.height ? best.height + 'p' : '', fmtSize(best.size), 'أرشيف الإنترنت'].filter(Boolean).join(' · ');
      v.hidden = false;
      v.preload = 'metadata';
      v.poster = it.poster;
      v.src = url(best);
      const done = () => { $('#filmLoad').hidden = true; p.hidden = true; };
      v.addEventListener('loadeddata', done, { once: true });
      v.addEventListener('canplay', done, { once: true });
      v.addEventListener('error', () => {
        v.hidden = true; p.hidden = false;
        fr.hidden = false;
        fr.src = 'https://archive.org/embed/' + encodeURIComponent(it.id) + '?autoplay=1';
        $('#filmLoad').hidden = true;
      }, { once: true });
      setTimeout(done, 9000);
      const pl = v.play(); if (pl && pl.catch) pl.catch(() => { });
    } catch (_) {
      $('#filmMeta').textContent = 'بفتحه من أرشيف الإنترنت';
      fr.hidden = false;
      fr.src = 'https://archive.org/embed/' + encodeURIComponent(it.id) + '?autoplay=1';
      $('#filmLoad').hidden = false;
      $('#filmLoad').innerHTML = '<span class="spinner"></span> بفتح نسخة الويب…';
      fr.onload = () => { $('#filmLoad').hidden = true; p.hidden = true; };
      setTimeout(() => { $('#filmLoad').hidden = true; }, 6000);
    }
  }

  async function downloadFilm(it) {
    toast('بجهّز التنزيل…');
    try {
      const meta = await getJSON('https://archive.org/metadata/' + encodeURIComponent(it.id), 20000);
      const files = (meta.files || []).filter(f => /\.(mp4|m4v|webm|ogv)$/i.test(f.name || ''));
      if (!files.length) throw new Error('nofile');
      files.sort((a, b) => (Number(b.height) || 0) - (Number(a.height) || 0));
      const f = files[0];
      const url = 'https://archive.org/download/' + encodeURIComponent(it.id) + '/' + String(f.name).split('/').map(encodeURIComponent).join('/');
      window.open(url, '_blank', 'noopener');
      toast('فتحت الملف — احفظه من التبويب');
    } catch (_) {
      window.open('https://archive.org/download/' + encodeURIComponent(it.id), '_blank', 'noopener');
    }
  }

  /* تاب الأفلام: نمسك الكليك قبل ما التطبيق الأصلي يشتغل */
  document.addEventListener('click', (e) => {
    const t = e.target.closest && e.target.closest('#tabs .tab[data-type="films"]');
    if (!t) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    openFilms({});
  }, true);

  /* البحث الرئيسي: لو المستخدم حط لينك، بنفتحه — وبنخفي لوحة الأفلام لو ظاهرة */
  document.addEventListener('submit', (e) => {
    if (!e.target || e.target.id !== 'searchForm') return;
    const inp = $('#q');
    const v = inp ? inp.value.trim() : '';
    if (/^https?:\/\/\S+$/i.test(v)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      window.open(v, '_blank', 'noopener');
      toast('فتحت اللينك في تبويب جديد ↗');
      return;
    }
    const fp = $('#filmsPanel');
    if (fp && !fp.hidden) fp.hidden = true;
  }, true);

  /* ══════════════════════════════════════════════════════════
     ③ المساعد — يفهم الأمر وينفّذه جوّه الموقع
     ══════════════════════════════════════════════════════════ */
  const norm = (s) => String(s || '')
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[‌‍]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  const PLAT = [
    { k: ['يوتيوب', 'youtube', 'يو تيوب'], n: 'YouTube', u: (q) => 'https://www.youtube.com/results?search_query=' + q },
    { k: ['تيك توك', 'تيكتوك', 'tiktok'], n: 'TikTok', u: (q) => 'https://www.tiktok.com/search?q=' + q },
    { k: ['فيسبوك', 'فيس', 'facebook'], n: 'فيسبوك', u: (q) => 'https://www.facebook.com/search/top?q=' + q },
    { k: ['انستجرام', 'انستقرام', 'instagram', 'انستا'], n: 'انستجرام', u: (q) => 'https://www.instagram.com/explore/tags/' + q },
    { k: ['تويتر', 'twitter', 'x '], n: 'X', u: (q) => 'https://x.com/search?q=' + q },
    { k: ['ريديت', 'reddit'], n: 'Reddit', u: (q) => 'https://www.reddit.com/search/?q=' + q },
    { k: ['تلجرام', 'تليجرام', 'telegram'], n: 'Telegram', u: (q) => 'https://www.google.com/search?q=site%3At.me+' + q },
    { k: ['ارشيف', 'archive'], n: 'Archive', u: (q) => 'https://archive.org/search?query=' + q },
    { k: ['ساوند', 'soundcloud'], n: 'SoundCloud', u: (q) => 'https://soundcloud.com/search?q=' + q },
    { k: ['فيميو', 'vimeo'], n: 'Vimeo', u: (q) => 'https://vimeo.com/search?q=' + q },
    { k: ['رامبل', 'rumble'], n: 'Rumble', u: (q) => 'https://rumble.com/search/video?q=' + q },
    { k: ['اوديسي', 'odysee'], n: 'Odysee', u: (q) => 'https://odysee.com/$/search?q=' + q },
    { k: ['بيليبيلي', 'bilibili'], n: 'Bilibili', u: (q) => 'https://search.bilibili.com/all?keyword=' + q },
    { k: ['نتفليكس', 'netflix'], n: 'Netflix', u: (q) => 'https://www.netflix.com/search?q=' + q },
    { k: ['شاهد', 'shahid'], n: 'شاهد', u: (q) => 'https://shahid.mbc.net/ar/search?q=' + q },
    { k: ['توبي', 'tubi'], n: 'Tubi', u: (q) => 'https://tubitv.com/search/' + q },
    { k: ['بلكس', 'plex'], n: 'Plex', u: (q) => 'https://watch.plex.tv/search?q=' + q }
  ];

  const GENRE_WORDS = [
    { k: ['كوميدي', 'كوميديا', 'مضحك', 'ضحك'], g: 'comedy' },
    { k: ['اكشن', 'حركه', 'حركة'], g: 'action' },
    { k: ['دراما', 'درامي'], g: 'drama' },
    { k: ['رعب', 'مرعب', 'فزع'], g: 'horror' },
    { k: ['خيال علمي', 'فضاء', 'sci fi', 'scifi'], g: 'scifi' },
    { k: ['انيميشن', 'كرتون', 'انيمي'], g: 'animation' },
    { k: ['جريمه', 'جريمة'], g: 'crime' },
    { k: ['رومانسي', 'رومانسيه', 'حب'], g: 'romance' },
    { k: ['وثائقي', 'وثائقيات'], g: 'documentary' },
    { k: ['عربي', 'مصري', 'عربيه'], g: 'arabic' },
    { k: ['اطفال', 'كير'], g: 'kids' },
    { k: ['صامت', 'كلاسيك'], g: 'silent' }
  ];

  const CLEAN = /^(?:(?:يا\s*)?(?:بص|شوف|اسمع|لو سمحت|من فضلك)\s*)?/;
  const LEAD = /^(?:(?:هات|هاتلي|هتلي|جيب|جيبلي|عايز|عاوز|محتاج|اريد|أريد|ابحث|ابحثلي|دور|دورلي|فرجني|وريني|عرض|افتح)\s+)?/;
  const FILLER = /\b(علي|على|عن|في|من|لي|لى|لو سمحت|من فضلك|بسرعة|دلوقتي|الحين|كمان|بقى|بأه|باه|يا زاكي|يا صاحبي|please|for me)\b/g;

  function cleanTerm(t) {
    return norm(t)
      .replace(CLEAN, '')
      .replace(/\b(هات|هاتلي|هتلي|جيب|جيبلي|عايز|عاوز|محتاج|اريد|ابحث|ابحثلي|دور|دورلي|فرجني|وريني)\b/g, ' ')
      .replace(FILLER, ' ')
      .replace(/\b(فيديو|فديو|مقطع|فيديوهات|clip|video)\b/g, ' ')
      .replace(/\b(صوره|صور|image|images|picture)\b/g, ' ')
      .replace(/\b(فيلم|افلام|film|movie|movies)\b/g, ' ')
      .replace(/\b(جوده|جودة|\d{3,4}p)\b/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function detectQuality(t) {
    const m = norm(t).match(/(\d{3,4})\s*p?/);
    if (!m) return null;
    const q = Number(m[1]);
    return [240, 360, 480, 720, 1080].indexOf(q) > -1 ? q : null;
  }

  function runSiteSearch(term, type) {
    const form = $('#searchForm');
    const input = $('#q');
    if (!form || !input) return false;
    input.value = '';
    const tab = $('#tabs .tab[data-type="' + (type || 'auto') + '"]');
    if (tab) tab.click();
    input.value = term;
    if (typeof form.requestSubmit === 'function') form.requestSubmit();
    else form.dispatchEvent(new Event('submit', { cancelable: true }));
    return true;
  }

  function setQuality(q) {
    const sel = $('#qualitySel');
    if (!sel) return;
    sel.value = String(q);
    sel.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function platformOpen(term, q) {
    const p = PLAT.find(x => x.k.some(k => term.indexOf(k) > -1));
    if (!p) return false;
    const query = (q || '').trim();
    window.open(p.u(encodeURIComponent(query || term)), '_blank', 'noopener');
    return p.n;
  }

  function genreFrom(term) {
    const n = norm(term);
    const hit = GENRE_WORDS.find(g => g.k.some(k => n.indexOf(k) > -1));
    return hit ? hit.g : null;
  }

  const chatLog = [];

  function addMsg(who, html) {
    chatLog.push({ who, html });
    const log = $('#aiLog');
    if (!log) return;
    const el = document.createElement('div');
    el.className = 'ai-msg ' + (who === 'me' ? 'me' : 'bot');
    el.innerHTML = html;
    log.appendChild(el);
    log.scrollTop = log.scrollHeight;
  }

  const HELP = ''
    + '<b>أنا مساعد Edman</b> — اكتب أمرك بالعربي وأنا أنفّذه جوّه الموقع. جرّب:'
    + '<div class="ai-cmds">'
    + '<span>«هات فيديو بحر 720»</span>'
    + '<span>«فيلم كوميدي»</span>'
    + '<span>«صور سيارات»</span>'
    + '<span>«مقالات عن الذكاء الاصطناعي»</span>'
    + '<span>«افتح يوتيوب»</span>'
    + '<span>«نزّل أول فيديو»</span>'
    + '<span>«جودة 1080»</span>'
    + '<span>«اقفل 18»</span>'
    + '</div>';

  function respond(text, silent) {
    const raw = String(text || '').trim();
    if (!raw) return;
    if (window.EdmanV7 && window.EdmanV7.intercept && window.EdmanV7.intercept(raw)) return;
    if (!silent) addMsg('me', esc(raw));
    const t = norm(raw);
    const low = raw.toLowerCase();

    /* تحية */
    if (/^(اهلا|هلا|السلام|سلام|هاي|hi|hello|ازيك|اخبارك|صباح|مساء)/.test(t)) {
      addMsg('bot', 'أهلاً بيك 👋 ' + HELP);
      return;
    }
    if (/^(مساعده|مساعدة|help|بتعمل ايه|تعمل ايه|تقدر تعمل ايه)/.test(t)) {
      addMsg('bot', HELP);
      return;
    }

    /* 18+ */
    if (/(اقفل|قفل|اطفي|شيل|اخفي).{0,8}(18|الاباحي|اباحي|بورن)/.test(t) || /^قفل 18/.test(t)) {
      disableAdult();
      addMsg('bot', 'تمام — قسم 18+ اتقفل. هتفضل شايف الأفلام والصور والملفات والمحتوى العام بس 🔒');
      return;
    }
    if (/(افتح|فعل|شغل|اظهر).{0,10}(18|الاباحي|اباحي|بورن)/.test(t)) {
      if (!ageOK()) {
        addMsg('bot', 'محتاج تأكّد عمرك الأول قبل ما أفتح القسم ده — طلعتلك خانة التأكيد، دوس «أيوه ١٨+» وأنا أكمّل 👆');
        showGate('chat');
        return;
      }
      enableAdult();
      addMsg('bot', 'اتفتح قسم 18+ ✅ — المصادر زادت (Eporner · XVIDEOS · XNXX · Pornhub وغيرها). اكتب بحثك وأنا أنفّذه.');
      return;
    }

    /* جودة */
    const q = detectQuality(t);
    if (/^(جوده|جودة|خلي|خلى|غير)\b/.test(t) && q) {
      setQuality(q);
      addMsg('bot', 'تمام — الجودة اتظبطت على <b>' + q + 'p</b> ✅. أول تشغيل جديد هيشتغل بالجودة دي، وتقدر تغيّرها من المشغّل وقت التشغيل.');
      return;
    }

    /* تنزيل */
    if (/(نزل|نزّل|حمل|تحميل|download)/.test(t)) {
      const dl = document.querySelector('#results .vcard [data-dl]');
      if (dl) {
        dl.click();
        addMsg('bot', 'بدأت تنزيل أول فيديو في النتايج ⬇ — شوف شريط التحميل تحت.');
      } else if ($('#filmsPanel') && !$('#filmsPanel').hidden && filmState.items[0]) {
        downloadFilm(filmState.items[0]);
        addMsg('bot', 'بجهّز تنزيل أول فيلم في القايمة ⬇');
      } else {
        addMsg('bot', 'مفيش نتايج عندي دلوقتي أنزّلها. قولّي الأول «هات …» وأنا أجيب النتايج وبعدين أنزّل.');
      }
      return;
    }

    /* أفلام */
    if (/(فيلم|افلام|سينما|اتفرج|مشاهده فيلم)/.test(t)) {
      const g = genreFrom(t);
      let term = cleanTerm(raw.replace(/فيلم|افلام|سينما|اتفرج|مشاهده/g, ' '));
      if (g && term) {
        const gw = (GENRE_WORDS.find(x => x.g === g) || { k: [] }).k;
        gw.forEach(w => { term = term.split(norm(w)).join(' '); });
        term = term.replace(/\s+/g, ' ').trim();
      }
      openFilms({ genre: g || 'all', q: term });
      addMsg('bot', 'فتحتلك السينما 🎬' + (g ? ' — قسم <b>' + (GENRES.find(x => x.k === g) || {}).n + '</b>' : '')
        + (term ? ' بدوّر على «' + esc(term) + '»' : '') + '. الأفلام بتشتغل هنا على طول، وفيه تحت منصات أفلام كمان.');
      return;
    }

    /* منصات */
    if (/(افتح|روح|وديني|خدني).{0,12}(يوتيوب|تيك|فيسبوك|انستا|تويتر|ريديت|تلجرام|نتفليكس|شاهد|توبي|بلكس|ارشيف|ساوند|فيميو|رامبل|اوديسي|بيليبيلي|youtube|tiktok|netflix|tubi|plex|rumble|vimeo)/.test(t)) {
      const name = platformOpen(t, cleanTerm(raw));
      if (name) { addMsg('bot', 'فتحتلك <b>' + name + '</b> في تبويب جديد ↗ — النتايج هناك على نفس الكلمة.'); return; }
    }

    /* صور */
    if (/(صوره|صور|image|images|picture|خلفيات)/.test(t)) {
      const term = cleanTerm(raw) || 'عشوائي';
      runSiteSearch(term, 'images');
      if (q) setQuality(q);
      addMsg('bot', 'بدوّر على صور «<b>' + esc(term) + '</b>» 🖼 — النتايج بتنزل تحت، وتقدر تفتح أي صورة بحجمها الكامل.');
      return;
    }

    /* كلام ومقالات */
    if (/(مقال|مقالات|معلومات|اشرح|شرح|يعني ايه|ايه هو|ازاي|اخبار|بحث عن)/.test(t)) {
      const term = cleanTerm(raw) || raw;
      runSiteSearch(term, 'text');
      addMsg('bot', 'بدوّر على كلام ومقالات عن «<b>' + esc(term) + '</b>» 📄 — ويتا ويكيبيديا وبينج كله بيشتغل مرة واحدة.');
      return;
    }

    /* ملفات */
    if (/(ملف|ملفات|pdf|docx|zip|rar|تحميل ملف|apk)/.test(t)) {
      const term = cleanTerm(raw) || raw;
      runSiteSearch(term, 'files');
      addMsg('bot', 'بدوّر على ملفات «<b>' + esc(term) + '</b>» 📦 — أي صيغة، من الأرشيف وبتنزيل مباشر.');
      return;
    }

    /* لينك */
    if (/^https?:\/\//i.test(raw)) {
      addMsg('bot', 'ده لينك — فتحته في تبويب جديد ↗ (بعض المواقع بتمنع تشتغل جوّه صفحة تانية).');
      window.open(raw, '_blank', 'noopener');
      return;
    }

    /* فيديو (الافتراضي) */
    const term = cleanTerm(raw) || raw;
    runSiteSearch(term, 'video');
    if (q) setQuality(q);
    addMsg('bot', 'بدوّر على فيديو «<b>' + esc(term) + '</b>» 🎬' + (q ? ' بجودة ' + q + 'p' : '')
      + ' — النتايج بتنزل تحت أول ما توصل، والماوس على أي كارت بيوريك ٥ ثواني من نص الفيديو.');
  }

  function buildChat() {
    if ($('#aiFab')) return;
    const fab = document.createElement('button');
    fab.id = 'aiFab';
    fab.className = 'ai-fab';
    fab.type = 'button';
    fab.innerHTML = '<span class="ai-fab-ico">✦</span><span class="ai-fab-txt">مساعد Edman</span>';
    document.body.appendChild(fab);

    const panel = document.createElement('section');
    panel.id = 'aiPanel';
    panel.className = 'ai-panel';
    panel.hidden = true;
    panel.innerHTML = ''
      + '<header class="ai-head">'
      + '  <div class="ai-id"><span class="ai-dot"></span><div><b>مساعد Edman</b><small>اكتب أمرك… وأنا أنفّذه</small></div></div>'
      + '  <button class="icon-btn" id="aiClose" type="button">✕</button>'
      + '</header>'
      + '<div class="ai-log" id="aiLog"></div>'
      + '<div class="ai-quick" id="aiQuick">'
      + '  <button type="button" data-c="فيلم كوميدي">😂 فيلم كوميدي</button>'
      + '  <button type="button" data-c="هات فيديو 720">🎬 فيديو 720</button>'
      + '  <button type="button" data-c="صور سيارات">🖼 صور</button>'
      + '  <button type="button" data-c="مقالات عن الذكاء الاصطناعي">📄 مقالات</button>'
      + '</div>'
      + '<form class="ai-form" id="aiForm" autocomplete="off">'
      + '  <input id="aiInput" placeholder="اكتب أمرك… مثال: هات فيلم كوميدي قديم" aria-label="أمر">'
      + '  <button type="submit" aria-label="إرسال">➤</button>'
      + '</form>';
    document.body.appendChild(panel);

    const open = () => {
      panel.hidden = false;
      fab.classList.add('on');
      if (!chatLog.length) addMsg('bot', 'أهلاً 👋 ' + HELP);
      setTimeout(() => $('#aiInput').focus(), 120);
    };
    const close = () => { panel.hidden = true; fab.classList.remove('on'); };

    fab.addEventListener('click', () => (panel.hidden ? open() : close()));
    $('#aiClose').addEventListener('click', close);
    $('#aiQuick').addEventListener('click', (e) => {
      const b = e.target.closest('[data-c]');
      if (!b) return;
      respond(b.dataset.c);
    });
    $('#aiForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const inp = $('#aiInput');
      const v = inp.value.trim();
      inp.value = '';
      respond(v);
    });
  }

  /* ══════════════════════════════════════════════════════════
     ④ منصات إضافية — بتتضاف على شبكة المنصات الأصلية
     ══════════════════════════════════════════════════════════ */
  const EXTRA = [
    { n: 'Rumble', i: '🟢', safe: true, u: q => 'https://rumble.com/search/video?q=' + q },
    { n: 'Odysee', i: '🌊', safe: true, u: q => 'https://odysee.com/$/search?q=' + q },
    { n: 'BitChute', i: '📼', safe: true, u: q => 'https://www.bitchute.com/search/?query=' + q },
    { n: 'Bilibili', i: '🎋', safe: true, u: q => 'https://search.bilibili.com/all?keyword=' + q },
    { n: 'VK فيديو', i: '🔷', safe: true, u: q => 'https://vk.com/video?q=' + q },
    { n: 'Twitch', i: '🟣', safe: true, u: q => 'https://www.twitch.tv/search?term=' + q },
    { n: 'Kick', i: '🟩', safe: true, u: q => 'https://kick.com/search?q=' + q },
    { n: 'Giphy', i: '🌀', safe: true, u: q => 'https://giphy.com/search/' + q },
    { n: 'Pixabay', i: '🎨', safe: true, u: q => 'https://pixabay.com/images/search/' + q },
    { n: 'Pexels', i: '📷', safe: true, u: q => 'https://www.pexels.com/search/' + q },
    { n: 'Unsplash', i: '🌄', safe: true, u: q => 'https://unsplash.com/s/photos/' + q },
    { n: 'Imgur', i: '🖼️', safe: true, u: q => 'https://imgur.com/search?q=' + q },
    { n: 'Bandcamp', i: '🎸', safe: true, u: q => 'https://bandcamp.com/search?q=' + q },
    { n: 'Audius', i: '🎵', safe: true, u: q => 'https://audius.co/search/' + q },
    { n: 'Mixcloud', i: '🎚️', safe: true, u: q => 'https://www.mixcloud.com/search/?q=' + q },
    { n: 'JustWatch', i: '🧭', safe: true, u: q => 'https://www.justwatch.com/us/search?q=' + q },
    { n: 'Tubi', i: '📺', safe: true, u: q => 'https://tubitv.com/search/' + q },
    { n: 'Pluto TV', i: '🛰️', safe: true, u: q => 'https://pluto.tv/en/search?q=' + q },
    { n: 'RedTube', i: '🔞', safe: false, u: q => 'https://www.redtube.com/?search=' + q },
    { n: 'YouPorn', i: '🔞', safe: false, u: q => 'https://www.youporn.com/search/?query=' + q },
    { n: 'xHamster', i: '🔞', safe: false, u: q => 'https://xhamster.com/search/' + q },
    { n: 'SpankBang', i: '🔞', safe: false, u: q => 'https://spankbang.com/s/' + q },
    { n: 'Beeg', i: '🔞', safe: false, u: q => 'https://beeg.com/search?q=' + q },
    { n: 'TXXX', i: '🔞', safe: false, u: q => 'https://txxx.com/search/?q=' + q },
    { n: 'Motherless', i: '🔞', safe: false, u: q => 'https://motherless.com/search?q=' + q },
    { n: 'EPorner', i: '🔞', safe: false, u: q => 'https://www.eporner.com/search/' + q + '/' },
    { n: 'سكس العرب', i: '🇪🇬', safe: false, u: q => 'https://www.sexarabx.com/search/videos/' + q },
    { n: 'سكس عربي (بحث)', i: '🔞', safe: false, u: q => 'https://www.xnxx.com/search/سكس+عربي+' + q },
    { n: 'HqPorner', i: '🔞', safe: false, u: q => 'https://hqporner.com/?s=' + q },
    { n: 'TNAFlix', i: '🔞', safe: false, u: q => 'https://www.tnaflix.com/search.php?what=' + q },
    /* منصات الجرائم والرعب والوثائقيات */
    { n: 'جرائم ووثائقيات', i: '🕵️', safe: true, u: q => 'https://www.youtube.com/results?search_query=' + q + '+true+crime+documentary' },
    { n: 'أفلام رعب', i: '🎃', safe: true, u: q => 'https://archive.org/search?query=' + q + '+horror&and[]=mediatype%3A%22movies%22' },
    { n: 'أفلام جرائم', i: '💀', safe: true, u: q => 'https://archive.org/search?query=' + q + '+crime&and[]=mediatype%3A%22movies%22' },
    { n: 'Tubi رعب', i: '📺', safe: true, u: q => 'https://tubitv.com/search/' + q + '%20horror' },
    { n: 'Pluto رعب', i: '🛰️', safe: true, u: q => 'https://pluto.tv/en/search?q=' + q + '%20horror' },
    { n: 'ID Investigation', i: '🔎', safe: true, u: q => 'https://www.google.com/search?q=site%3Ainvestigationdiscovery.com+' + q }
  ];

  let extraBusy = false;

  function appendExtraPlatforms(force) {
    const grid = $('#platformGrid');
    if (!grid || extraBusy) return;
    if (!force && grid.querySelector('.pcard.plus')) return;
    if (force) grid.querySelectorAll('.pcard.plus').forEach(n => n.remove());
    const q = ($('#q') && $('#q').value.trim()) || '';
    const allowAdult = ageOK() && adultOn();
    const list = EXTRA.filter(p => p.safe || allowAdult);
    extraBusy = true;
    grid.insertAdjacentHTML('beforeend', list.map((p, i) => {
      const href = p.u(encodeURIComponent(q));
      return '<a class="pcard plus' + (p.safe ? '' : ' adult') + '" data-x="' + i + '" href="' + esc(href) + '" target="_blank" rel="noopener">'
        + '<span class="pico">' + p.i + '</span><span class="pname">' + esc(p.n) + '</span><span class="pgo">↗</span></a>';
    }).join(''));
    extraBusy = false;
    if (!grid.dataset.plusBound) {
      grid.dataset.plusBound = '1';
      grid.addEventListener('click', (e) => {
        const a = e.target.closest('.pcard.plus');
        if (!a) return;
        const p = list[Number(a.dataset.x)];
        if (!p) return;
        const cur = ($('#q') && $('#q').value.trim()) || '';
        a.href = p.u(encodeURIComponent(cur));
      }, true);
    }
  }

  function watchPlatforms() {
    const grid = $('#platformGrid');
    if (!grid) return;
    new MutationObserver(() => {
      if (!extraBusy && !grid.querySelector('.pcard.plus')) setTimeout(() => appendExtraPlatforms(false), 40);
    }).observe(grid, { childList: true });
    appendExtraPlatforms(false);
    /* تغيير زر 18+ بيعيد بناء القايمة بنفس التصفية */
    document.addEventListener('click', (e) => {
      if (e.target.closest && e.target.closest('#adultToggle')) setTimeout(() => appendExtraPlatforms(true), 80);
    }, false);
  }

  /* ══════════════════════════════════════════════════════════
     ⑤ تحسينات صغيرة: شارة القسم + اختصارات
     ══════════════════════════════════════════════════════════ */
  function paintModeBadge() {
    const at = $('#adultToggle');
    if (!at) return;
    at.classList.toggle('locked', !ageOK());
    at.title = ageOK() ? 'مصادر البالغين' : 'محتاج تأكيد العمر 18+';
  }

  document.addEventListener('click', () => setTimeout(paintModeBadge, 0), true);

  /* Ctrl/Cmd + K يفتح المساعد */
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      const panel = $('#aiPanel');
      if (panel && panel.hidden) $('#aiFab').click();
      else $('#aiInput') && $('#aiInput').focus();
    }
    if (e.key === 'Escape') {
      const m = $('#filmModal');
      if (m && !m.hidden) closeFilm();
      const g = $('#ageGate');
      if (g && !g.hidden && LS.getItem('ed_age') !== null) hideGate();
    }
  });

  /* ══════════════════════════════════════════════════════════
     التشغيل
     ══════════════════════════════════════════════════════════ */
  function init() {
    buildGate();
    buildFilmsPanel();
    buildChat();
    watchPlatforms();
    paintModeBadge();

    if (!ageOK()) {
      if (LS.getItem('ed_age') === null) setTimeout(() => showGate('first'), 700);
      else setTimeout(disableAdult, 300);
    }
    window.addEventListener('edman:search', () => { /* hook */ });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  /* واجهة للاستخدام الداخلي */
  window.EdmanPlus = { openFilms, showGate, respond, ageOK, addMsg, runSiteSearch };
})();
