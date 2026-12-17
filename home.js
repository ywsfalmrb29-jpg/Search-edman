/* ============================================================
   Edman — محرّك البحث العام (كتب · مقالات · فيديو تعليمي · صوتيات)
   كل المصادر مفتوحة وبتشتغل من المتصفح مباشرة (CORS) — من غير سيرفر
   ============================================================ */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* فلتر: ممنوع أي محتوى للبالغين يظهر في الواجهة العامة */
  var ADULT = /(porn|porno|xxx|xnxx|xvideos|pornhub|xhamster|brazzers|onlyfans|hentai|nsfw|nude|naked|erotic|milf|anal|orgasm|fuck|blowjob|escort|strip ?club|سكس|سيكس|إباحي|اباحي|عاهره|عاهرة|شرموط|نيك|جنس صريح|عاري|عريانه|مومس)/i;
  function clean(t) { return !ADULT.test(String(t || '')); }

  /* ---------------- جلب بـ timeout ---------------- */
  function getJSON(url, ms) {
    ms = ms || 14000;
    var ctl = ('AbortController' in window) ? new AbortController() : null;
    var t = setTimeout(function () { if (ctl) ctl.abort(); }, ms);
    return fetch(url, ctl ? { signal: ctl.signal, credentials: 'omit' } : {})
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (d) { clearTimeout(t); return d; }, function (e) { clearTimeout(t); throw e; });
  }

  var state = { q: '', type: 'all', loading: false, items: {} };

  /* ================= المصادر ================= */

  /* ويكيبيديا */
  function wiki(lang, q, n) {
    var u = 'https://' + lang + '.wikipedia.org/w/api.php?action=query&generator=search'
      + '&gsrsearch=' + encodeURIComponent(q) + '&gsrlimit=' + (n || 5)
      + '&prop=extracts|pageimages&exintro=1&explaintext=1&exchars=230'
      + '&piprop=thumbnail&pithumbsize=320&format=json&origin=*';
    return getJSON(u).then(function (d) {
      var pages = (d && d.query && d.query.pages) ? d.query.pages : {};
      return Object.keys(pages).map(function (k) { return pages[k]; })
        .sort(function (a, b) { return (a.index || 0) - (b.index || 0); })
        .map(function (p) {
          return {
            type: 'article',
            title: p.title,
            text: (p.extract || '').replace(/\s+/g, ' ').trim(),
            img: p.thumbnail && p.thumbnail.source ? p.thumbnail.source : '',
            url: 'https://' + lang + '.wikipedia.org/wiki/' + encodeURIComponent(String(p.title).replace(/ /g, '_')),
            src: lang === 'ar' ? 'ويكيبيديا العربية' : 'Wikipedia (EN)'
          };
        }).filter(function (x) { return clean(x.title + ' ' + x.text); });
    });
  }

  /* كتب: Open Library */
  function books(q) {
    var u = 'https://openlibrary.org/search.json?q=' + encodeURIComponent(q)
      + '&limit=12&fields=key,title,author_name,first_publish_year,cover_i,edition_count';
    return getJSON(u).then(function (d) {
      return (d.docs || []).map(function (b) {
        return {
          type: 'book',
          title: b.title,
          author: (b.author_name || []).slice(0, 2).join(' · '),
          year: b.first_publish_year || '',
          img: b.cover_i ? 'https://covers.openlibrary.org/b/id/' + b.cover_i + '-M.jpg' : '',
          url: 'https://openlibrary.org' + (b.key || ''),
          src: 'Open Library'
        };
      }).filter(function (x) { return clean(x.title + ' ' + x.author); });
    });
  }

  /* أرشيف الإنترنت (كتب/صوت/فيديو) */
  function archive(q, media, n) {
    var u = 'https://archive.org/advancedsearch.php?q=' + encodeURIComponent(q)
      + '+AND+mediatype%3A(' + media + ')'
      + '&fl%5B%5D=identifier&fl%5B%5D=title&fl%5B%5D=creator&fl%5B%5D=year&fl%5B%5D=mediatype'
      + '&rows=' + (n || 10) + '&page=1&output=json&sort%5B%5D=downloads+desc';
    return getJSON(u).then(function (d) {
      var docs = (d && d.response && d.response.docs) ? d.response.docs : [];
      return docs.map(function (x) {
        return {
          type: media === 'audio' ? 'audio' : (media === 'movies' ? 'video' : 'book'),
          title: x.title || x.identifier,
          author: (x.creator && (Array.isArray(x.creator) ? x.creator[0] : x.creator)) || '',
          year: x.year || '',
          img: 'https://archive.org/services/img/' + x.identifier,
          url: 'https://archive.org/details/' + x.identifier,
          src: 'أرشيف الإنترنت'
        };
      }).filter(function (x) { return clean(x.title + ' ' + x.author); });
    });
  }

  /* فيديو تعليمي: يوتيوب عبر Piped */
  var PIPED = ['https://api.piped.private.coffee', 'https://pipedapi.ducks.party'];
  function videos(q) {
    function one(base) {
      return getJSON(base + '/search?q=' + encodeURIComponent(q) + '&filter=videos', 16000).then(function (d) {
        return (d.items || []).filter(function (i) { return i.type === 'stream' && i.url; }).slice(0, 12).map(function (i) {
          var id = String(i.url).split('v=')[1];
          return {
            type: 'video',
            id: id,
            title: i.title,
            img: i.thumbnail || ('https://i.ytimg.com/vi/' + id + '/hqdefault.jpg'),
            dur: i.duration ? fmtDur(i.duration) : '',
            author: i.uploaderName || '',
            url: 'https://www.youtube.com/watch?v=' + id,
            src: 'YouTube'
          };
        }).filter(function (x) { return x.id && clean(x.title + ' ' + x.author); });
      });
    }
    return one(PIPED[0]).catch(function () { return one(PIPED[1]); });
  }

  function fmtDur(s) {
    s = Number(s) || 0;
    var m = Math.floor(s / 60), ss = s % 60;
    return m + ':' + (ss < 10 ? '0' : '') + ss;
  }

  /* ================= الرسم ================= */

  function status(on, txt, chips) {
    var bar = $('#statusBar');
    if (!bar) return;
    bar.hidden = !on;
    if (txt) $('#statusText').textContent = txt;
    if (chips) {
      $('#srcChips').innerHTML = chips.map(function (c) {
        return '<span class="src-chip ' + (c.ok ? 'ok' : 'bad') + '">' + esc(c.n) + (c.ok ? ' ✓' : ' ✕') + '</span>';
      }).join('');
    }
  }

  function renderAll() {
    var box = $('#results');
    if (!box) return;
    var it = state.items;
    var html = '';

    var vids = it.video || [];
    if (vids.length) {
      html += block('🎬 فيديو تعليمي', vids.length,
        '<div class="vgrid">' + vids.map(vCard).join('') + '</div>',
        'اضغط على أي مقطع يتشغّل جوّه الصفحة · من يوتيوب');
    }

    var arts = it.article || [];
    if (arts.length) {
      html += block('📄 مقالات ومراجع', arts.length,
        '<div class="bgrid">' + arts.map(aCard).join('') + '</div>', '');
    }

    var bks = it.book || [];
    if (bks.length) {
      html += block('📚 كتب', bks.length,
        '<div class="bgrid">' + bks.map(bCard).join('') + '</div>', '');
    }

    var aud = it.audio || [];
    if (aud.length) {
      html += block('🎧 صوتيات ومحاضرات', aud.length,
        '<div class="bgrid">' + aud.map(bCard).join('') + '</div>', '');
    }

    if (!html) {
      html = '<div class="empty"><b>مفيش نتايج للكلمة دي</b><span>جرّب كلمة أبسط أو بالإنجليزي</span></div>';
    }
    box.innerHTML = html;

    $$('.vcard', box).forEach(function (el) {
      el.addEventListener('click', function () { openVideo(el.dataset.id, el.dataset.title); });
    });
  }

  function block(title, n, inner, note) {
    return '<section class="rblock"><div class="rblock-head"><h2>' + title + '</h2>'
      + '<span>' + n + ' نتيجة</span></div>'
      + (note ? '<p class="note">' + note + '</p>' : '') + inner + '</section>';
  }

  function vCard(v) {
    return '<button class="vcard" type="button" data-id="' + esc(v.id) + '" data-title="' + esc(v.title) + '">'
      + '<div class="vthumb"><img loading="lazy" src="' + esc(v.img) + '" alt="" referrerpolicy="no-referrer">'
      + '<span class="vplay">▶</span></div>'
      + '<div class="vbody"><div class="vtitle">' + esc(v.title) + '</div>'
      + '<div class="vsrc">' + esc(v.src) + (v.author ? ' · ' + esc(v.author) : '') + (v.dur ? ' · ' + esc(v.dur) : '') + '</div>'
      + '</div></button>';
  }

  function aCard(a) {
    return '<a class="acard" href="' + esc(a.url) + '" target="_blank" rel="noopener">'
      + '<div class="at">' + esc(a.title) + '</div>'
      + (a.text ? '<div class="ax">' + esc(a.text) + '</div>' : '')
      + '<div class="as">' + esc(a.src) + '</div></a>';
  }

  function bCard(b) {
    return '<a class="bcard" href="' + esc(b.url) + '" target="_blank" rel="noopener">'
      + (b.img ? '<img class="cov" loading="lazy" src="' + esc(b.img) + '" alt="" referrerpolicy="no-referrer">' : '<div class="cov"></div>')
      + '<div class="bmeta"><div class="bt">' + esc(b.title) + '</div>'
      + (b.author ? '<div class="ba">' + esc(b.author) + '</div>' : '')
      + '<div class="bs">' + esc(b.src) + (b.year ? ' · ' + esc(b.year) : '') + '</div></div></a>';
  }

  /* ================= تشغيل فيديو ================= */
  function openVideo(id, title) {
    if (!id) return;
    var m = $('#videoModal');
    $('#modalTitle').textContent = title || '';
    $('#modalFrame').src = 'https://www.youtube.com/embed/' + id + '?autoplay=1&rel=0&modestbranding=1&playsinline=1';
    m.hidden = false;
    document.body.style.overflow = 'hidden';
  }
  function closeVideo() {
    var m = $('#videoModal');
    if (!m || m.hidden) return;
    $('#modalFrame').src = 'about:blank';
    m.hidden = true;
    document.body.style.overflow = '';
  }

  /* ================= البحث ================= */
  function runSearch(q, type) {
    q = String(q || '').trim();
    if (!q) { toast('اكتب حاجة الأول 🙂'); return; }
    state.q = q; state.type = type || state.type || 'all';
    state.items = {};
    syncHash();
    $('#q').value = q;
    $$('#tabs .tab').forEach(function (t) { t.classList.toggle('active', t.dataset.type === state.type); });

    if (state.type === 'platforms') { showPlatforms(); return; }
    $('#platformsPanel').hidden = true;

    status(true, 'بدوّر على «' + q + '»…', []);
    var want = state.type;
    var tasks = [];
    var chips = [];

    function add(name, fn) {
      chips.push({ n: name, ok: false });
      var i = chips.length - 1;
      var p = fn().then(function (list) {
        chips[i].ok = true;
        return { key: name, list: list || [] };
      }, function () { return { key: name, list: [] }; });
      tasks.push(p);
      return p;
    }

    if (want === 'all' || want === 'articles') {
      add('ويكيبيديا', function () { return wiki('ar', q, 6); });
      add('Wikipedia', function () { return wiki('en', q, 5); });
    }
    if (want === 'all' || want === 'books') {
      add('Open Library', function () { return books(q); });
      add('أرشيف', function () { return archive(q, 'texts', 8); });
    }
    if (want === 'all' || want === 'video') {
      add('YouTube', function () { return videos(q); });
      add('أرشيف فيديو', function () { return archive(q, 'movies', 8); });
    }
    if (want === 'audio') {
      add('أرشيف صوت', function () { return archive(q, 'audio', 10); });
    }

    var done = 0;
    tasks.forEach(function (p) {
      p.then(function (res) {
        done++;
        (res.list || []).forEach(function (x) {
          (state.items[x.type] = state.items[x.type] || []).push(x);
        });
        renderAll();
        status(true, 'بدوّر… (' + done + '/' + tasks.length + ')', chips);
      });
    });

    Promise.all(tasks).then(function () {
      var total = Object.keys(state.items).reduce(function (n, k) { return n + state.items[k].length; }, 0);
      status(true, total ? ('خلصنا — ' + total + ' نتيجة لـ «' + q + '»') : 'مفيش نتايج', chips);
      if (!total) renderAll();
    });
  }

  /* ================= المنصات ================= */
  var PLATFORMS = [
    { n: 'YouTube', i: '▶️', u: function (q) { return 'https://www.youtube.com/results?search_query=' + q; } },
    { n: 'YouTube Shorts', i: '⚡', u: function (q) { return 'https://www.youtube.com/results?search_query=' + q + '+%23shorts'; } },
    { n: 'TikTok', i: '🎵', u: function (q) { return 'https://www.tiktok.com/search?q=' + q; } },
    { n: 'Kwai', i: '📱', u: function (q) { return 'https://www.kwai.com/search?searchKey=' + q; } },
    { n: 'Likee', i: '✨', u: function (q) { return 'https://likee.video/search?query=' + q; } },
    { n: 'Dailymotion', i: '🎥', u: function (q) { return 'https://www.dailymotion.com/search/' + q + '/videos'; } },
    { n: 'Vimeo', i: '🎞️', u: function (q) { return 'https://vimeo.com/search?q=' + q; } },
    { n: 'خان أكاديمي', i: '🎓', u: function (q) { return 'https://ar.khanacademy.org/search?page_search_query=' + q; } },
    { n: 'Coursera', i: '📘', u: function (q) { return 'https://www.coursera.org/search?query=' + q; } },
    { n: 'edX', i: '🏫', u: function (q) { return 'https://www.edx.org/search?q=' + q; } },
    { n: 'Udemy', i: '🧑‍🏫', u: function (q) { return 'https://www.udemy.com/courses/search/?q=' + q; } },
    { n: 'MIT OpenCourseWare', i: '🧪', u: function (q) { return 'https://ocw.mit.edu/search/?q=' + q; } },
    { n: 'Open Library', i: '📚', u: function (q) { return 'https://openlibrary.org/search?q=' + q; } },
    { n: 'Google Books', i: '📗', u: function (q) { return 'https://www.google.com/search?tbm=bks&q=' + q; } },
    { n: 'Gutenberg', i: '📖', u: function (q) { return 'https://www.gutenberg.org/ebooks/search/?query=' + q; } },
    { n: 'أرشيف الإنترنت', i: '🏛️', u: function (q) { return 'https://archive.org/search?query=' + q; } },
    { n: 'ويكيبيديا', i: '🌍', u: function (q) { return 'https://ar.wikipedia.org/w/index.php?search=' + q; } },
    { n: 'ويكي كتب', i: '📕', u: function (q) { return 'https://ar.wikibooks.org/w/index.php?search=' + q; } },
    { n: 'ويكي مصدر', i: '📜', u: function (q) { return 'https://ar.wikisource.org/w/index.php?search=' + q; } },
    { n: 'arXiv', i: '🔬', u: function (q) { return 'https://arxiv.org/search/?query=' + q + '&searchtype=all'; } },
    { n: 'PubMed', i: '🧬', u: function (q) { return 'https://pubmed.ncbi.nlm.nih.gov/?term=' + q; } },
    { n: 'Goodreads', i: '⭐', u: function (q) { return 'https://www.goodreads.com/search?q=' + q; } },
    { n: 'TED', i: '🎤', u: function (q) { return 'https://www.ted.com/search?q=' + q; } },
    { n: 'Google Scholar', i: '🔬', u: function (q) { return 'https://scholar.google.com/scholar?q=' + q; } },
    { n: 'freeCodeCamp', i: '💻', u: function (q) { return 'https://www.freecodecamp.org/news/search/?query=' + q; } },
    { n: 'NASA', i: '🚀', u: function (q) { return 'https://science.nasa.gov/?s=' + q; } },
    { n: 'National Geographic', i: '🌿', u: function (q) { return 'https://www.nationalgeographic.com/search?q=' + q; } },
    { n: 'BBC Learning', i: '📻', u: function (q) { return 'https://www.bbc.co.uk/learningenglish/search?q=' + q; } },
    { n: 'دوولينجو', i: '🦉', u: function (q) { return 'https://www.duolingo.com/learn'; } },
    { n: 'PDF Drive', i: '📄', u: function (q) { return 'https://www.pdfdrive.com/search?q=' + q; } },
    { n: 'Wikiversity', i: '🎒', u: function (q) { return 'https://en.wikiversity.org/w/index.php?search=' + q; } }
  ];

  function showPlatforms() {
    var panel = $('#platformsPanel');
    var grid = $('#platformGrid');
    panel.hidden = false;
    $('#results').innerHTML = '';
    status(false);
    var q = encodeURIComponent(state.q || '');
    grid.innerHTML = PLATFORMS.map(function (p) {
      return '<a class="pcard" href="' + esc(p.u(q)) + '" target="_blank" rel="noopener">'
        + '<span class="pico">' + p.i + '</span><span class="pname">' + esc(p.n) + '</span>'
        + '<span class="pgo">↗</span></a>';
    }).join('');
    panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /* ================= hash ================= */
  function syncHash() {
    var h = '#q=' + encodeURIComponent(state.q) + '&t=' + state.type;
    if (history.replaceState) history.replaceState(null, '', h);
  }
  function readHash() {
    var h = location.hash.replace(/^#/, '');
    if (!h) return;
    var p = new URLSearchParams(h);
    var q = p.get('q') || '';
    var t = p.get('t') || 'all';
    if (q) runSearch(q, t);
  }

  /* ================= toast ================= */
  var toastT = null;
  function toast(txt) {
    var t = $('#toast');
    if (!t) return;
    t.textContent = txt;
    t.hidden = false;
    clearTimeout(toastT);
    toastT = setTimeout(function () { t.hidden = true; }, 2600);
  }

  /* ================= ربط ================= */
  function init() {
    var form = $('#searchForm');
    var q = $('#q');
    if (form) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        runSearch(q.value, state.type);
      });
    }
    if (q) {
      q.addEventListener('input', function () {
        var c = $('#clearBtn');
        if (c) c.hidden = !q.value;
      });
    }
    var clear = $('#clearBtn');
    if (clear) clear.addEventListener('click', function () { q.value = ''; clear.hidden = true; q.focus(); });

    $$('#tabs .tab').forEach(function (t) {
      t.addEventListener('click', function () {
        state.type = t.dataset.type;
        $$('#tabs .tab').forEach(function (x) { x.classList.toggle('active', x === t); });
        if (state.type === 'platforms') { showPlatforms(); return; }
        $('#platformsPanel').hidden = true;
        if (state.q) runSearch(state.q, state.type);
        else if (state.type !== 'all') toast('اكتب كلمة في البحث الأول');
      });
    });

    $$('.chip').forEach(function (c) {
      c.addEventListener('click', function () { runSearch(c.dataset.q, 'all'); });
    });

    $$('.topic').forEach(function (t) {
      t.addEventListener('click', function () { runSearch(t.dataset.q, 'all'); window.scrollTo({ top: 0, behavior: 'smooth' }); });
    });

    document.addEventListener('click', function (e) {
      if (e.target.closest('[data-close]')) closeVideo();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeVideo();
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (q) q.focus(); }
    });

    readHash();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
