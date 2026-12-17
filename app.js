/* ============================================================
   Edman v5 — محرّك بحث كامل في المتصفح (HTML + CSS + JS فقط، من غير سيرفر)
   المصادر:
     فيديو : PeerTube (سيبيا سيرش) · Internet Archive · Wikimedia · Dailymotion
             + يوتيوب (بمفتاح تشغيل) · Eporner · XVIDEOS · XNXX · Pornhub (لمّا 18+ مفتوح)
     جودات : اختيار جودة عام + جودة لكل مقطع + تبديل وقت التشغيل + نزول تلقائي لو النت بطيء
     معاينة: ٥ ثواني من نص الفيديو على الكارت (hover أو زر 👁)
     صور   : Bing Images · Openverse · Wikimedia Commons
     كلام  : ويكيبيديا · Bing Web · DuckDuckGo
     ملفات : Internet Archive (أي صيغة)
     عكسي  : Google Lens · Yandex · TinEye · Bing
   ============================================================ */
(() => {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  const state = {
    q: '',
    type: 'auto',          // auto | video | images | text | files | reverse | platforms
    adult: localStorage.getItem('ed_adult') === '1' && localStorage.getItem('ed_age') === '1',
    yt: localStorage.getItem('ed_yt') === '1',
    lite: localStorage.getItem('ed_lite') === '1',
    quality: localStorage.getItem('ed_q') || 'auto',
    page: 1,
    imgPage: 1,
    filePage: 1,
    busy: false,
    results: { video: [], images: [], text: [], files: [] },
    totals: { video: 0 }
  };

  /* ---------------- helpers ---------------- */
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let toastTimer;
  function toast(msg) {
    const t = $('#toast');
    if (!t) return;
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (t.hidden = true), 2600);
  }

  function setStatus(text) {
    const bar = $('#statusBar');
    if (!bar) return;
    if (text === null) { bar.hidden = true; return; }
    $('#statusText').textContent = text;
    bar.hidden = false;
  }

  function srcChip(name, ok) {
    const box = $('#srcChips');
    if (!box) return;
    const prev = [...box.querySelectorAll('.src-chip')].find(c => c.dataset.name === name);
    if (prev) prev.remove();
    const el = document.createElement('span');
    el.className = 'src-chip ' + (ok === true ? 'ok' : ok === false ? 'bad' : '');
    el.dataset.name = name;
    el.textContent = (ok === true ? '✓ ' : ok === false ? '✕ ' : '• ') + name;
    box.appendChild(el);
  }

  async function fetchJSON(url, ms = 20000) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), ms);
    try {
      const r = await fetch(url, { signal: ctl.signal, headers: { 'Accept': 'application/json' } });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.json();
    } finally { clearTimeout(t); }
  }

  async function fetchText(url, ms = 45000, headers = {}) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), ms);
    try {
      const r = await fetch(url, { signal: ctl.signal, headers });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.text();
    } finally { clearTimeout(t); }
  }

  /* قارئ صفحات (بيرجّع HTML أو نص) — أكتر من طريق وبنستعمل اللي يرد الأول */
  const READERS = [
    { name: 'jina', fn: (u, html, ms) => fetchText('https://r.jina.ai/' + u, ms, html ? { 'X-Return-Format': 'html' } : {}) },
    { name: 'allorigins', fn: (u, html, ms) => fetchText('https://api.allorigins.win/raw?url=' + encodeURIComponent(u), ms) },
    { name: 'codetabs', fn: (u, html, ms) => fetchText('https://api.codetabs.com/v1/proxy?quest=' + encodeURIComponent(u), ms) }
  ];

  async function readPage(url, asHTML = false, ms = 45000) {
    const caps = [18000, 12000, 12000];
    let lastErr;
    for (let i = 0; i < READERS.length; i++) {
      const rd = READERS[i];
      try {
        const txt = await rd.fn(url, asHTML, Math.min(ms, caps[i]));
        if (!txt || txt.length < 200) throw new Error('short');
        const head = (txt || '').trimStart().slice(0, 80);
        if (head.startsWith('{"data":null') || head.startsWith('{"code":') || /AuthenticationRequiredError|"code":401/.test(head)) throw new Error('blocked');
        return txt;
      } catch (e) { lastErr = e; }
    }
    throw lastErr || new Error('reader down');
  }

  /* ---------------- Arabic → English query translation ---------------- */
  const STOP = new Set(['هات','هاتلي','هتلي','جيب','جيبلي','عايز','عاوز','اريد','أريد','ابعت','ابعتلي','وريني','دور','دورلي','على','علي','عن','في','من','اللي','الى','إلى','لو','سمحت','ممكن','ياريت','بسرعة','دلوقتي','الحين','كمان','يا','بص','شوف','اعمل','اعملي','لي','واحد','واحدة','حاجة','حاجه','حبه','شوية','فقط','بس','مثل','زي','أي','اي','كل','جميع','مواقع','موقع','اباحية','إباحية','اباحي','إباحي','سكس','بورن','porn','sex','فيديو','فديو','مقطع','مقاطع','فلم','فيلم','video','videos','clip','مدة','لمدة','دقيقة','دقيقه','دقايق','ثانية','ثانيه','ثواني','ساعة','ساعه','دقائق','جودة','جوده','عالية','عالي','hd','full','كامل','كاملة','جديد','جديدة','احسن','أحسن','أفضل','افضل','قوي','بقوة','بقوه','جدا','اوي','أوي','نوع','نوعية','عايزة','عاوزة','صورة','صور','صوره','كلام','مقال','مقالات','معلومات','بحث','خبر','اخبار','أخبار','ملف','ملفات','صيغة','صيغه','بصيغة','بصيغه','حمل','تحميل','نزل','نزلي','تنزيل']);

  const DICT = {
    'عربي':'arab','عربية':'arab','عرب':'arab','مصري':'egyptian','مصر':'egyptian','سعودي':'saudi','خليجي':'gulf',
    'لبناني':'lebanese','سوري':'syrian','عراقي':'iraqi','مغربي':'moroccan','تونسي':'tunisian','جزائري':'algerian',
    'سوداني':'sudanese','تركي':'turkish','هندي':'indian','باكستاني':'pakistani','اجنبي':'western','أجنبي':'western',
    'امريكي':'american','أمريكي':'american','روسي':'russian','ياباني':'japanese','كوري':'korean','صيني':'chinese',
    'لاتيني':'latina','برازيلي':'brazilian','فرنسي':'french','الماني':'german','ألماني':'german','ايطالي':'italian',
    'إيطالي':'italian','اسباني':'spanish','إسباني':'spanish','اوكراني':'ukrainian','تشيكي':'czech','انجليزي':'british',
    'بريطاني':'british','يوناني':'greek','روماني':'romanian','بلغاري':'bulgarian',
    'بنت':'girl','بنات':'girls','ست':'woman','ستات':'women','نسوان':'women','راجل':'man','رجال':'men','شباب':'guys',
    'سمراء':'ebony','سوداء':'ebony','بيضاء':'white','شقراء':'blonde','شقرا':'blonde',
    'شعرها':'hair','احمر':'redhead','أحمر':'redhead','نحيفة':'skinny','نحيف':'skinny','سمينة':'chubby','سمين':'chubby',
    'ممتلئة':'curvy','ممتلئ':'curvy','طويلة':'tall','قصيرة':'petite','صغيرة':'petite','صغير':'petite',
    'كبيرة':'big','كبير':'big','ضخمة':'huge','ضخم':'huge','عملاقة':'giant','عملاق':'giant',
    'بزاز':'tits','بزازها':'tits','صدر':'tits','صدرها':'tits','طيز':'ass','مؤخرة':'ass','مؤخرتها':'ass','ارداف':'ass',
    'محجبة':'hijab','محجبه':'hijab','حجاب':'hijab','منقبة':'niqab','نقاب':'niqab',
    'شيميل':'shemale','سحاق':'lesbian','ليزبيان':'lesbian','سحاقية':'lesbian','ثلاثي':'threesome','ثلاثية':'threesome',
    'جماعي':'group','زوجين':'couple','زوجة':'wife','زوج':'husband','عشيقة':'mistress','جارة':'neighbor',
    'امهات':'milf','ام':'milf','أم':'milf','امه':'milf','مطلقة':'divorced','ارملة':'widow','سكرتيرة':'secretary',
    'شرموطة':'slut','شرموطه':'slut','عاهرة':'whore','عاهره':'whore','وسخة':'slut','وسخه':'slut',
    'ديوث':'cuckold','شرس':'rough','عنيف':'rough','عنيفة':'rough','بقوة':'hardcore','بقوه':'hardcore',
    'هاردكور':'hardcore','نيك':'fuck','ينيك':'fucking','بيتناك':'fucked','شرجي':'anal',
    'طيزي':'anal','فمي':'oral','لعق':'licking','مص':'blowjob','سيفون':'blowjob','مني':'cum','لبن':'cumshot',
    'صراخ':'screaming','تصرخ':'screaming','صوت عالي':'screaming orgasm','غثيان':'hardcore',
    'اغتصاب':'force','غصب':'force','تقييد':'bondage','ربط':'bondage','جلد':'spanking','ضرب':'spanking',
    'سادي':'bdsm','تعذيب':'bdsm','اماتور':'amateur','هواة':'amateur','محترف':'professional','احترافي':'professional',
    'عذراء':'virgin','بكر':'virgin','عزل':'creampie','داخل':'creampie','تصوير':'pov','بيتي':'pov',
    'ساخن':'hot','ساخنة':'hot','مثير':'sexy','مثيرة':'sexy','جنس':'sex','جنسي':'sex','اباحي':'porn','إباحي':'porn',
    'سكس':'sex','عاري':'nude','عارية':'nude','ملابس داخلية':'lingerie','لانجيري':'lingerie','بكيني':'bikini',
    'شاطئ':'beach','سبا':'spa','مساج':'massage','دش':'shower','مطبخ':'kitchen','مكتب':'office','مدرسة':'school',
    'طالبة':'student','طالب':'student','جامعة':'college','سكرتير':'secretary','طبيبة':'doctor','ممرضة':'nurse',
    'عسكرية':'army','شرطي':'police','سائق':'driver','بواب':'doorman','فلاح':'farmer','صعيدي':'saidi',
    'امريكية':'american','اوروبي':'european','أوروبي':'european','اسيوي':'asian','آسيوي':'asian'
  };

  function translateQuery(raw) {
    const src = raw.trim().toLowerCase();
    const tokens = src.split(/[\s,،.]+/).filter(Boolean);
    const out = [];
    for (const tk of tokens) {
      const clean = tk.replace(/[؟?!،,:]/g, '');
      if (!clean || STOP.has(clean)) continue;
      if (/^[a-z0-9]+$/.test(clean)) { out.push(clean); continue; }
      const map = DICT[clean] || DICT[clean.replace(/ة$/, 'ه')] || DICT[clean.replace(/ه$/, 'ة')];
      if (map) out.push(map);
    }
    const en = [...new Set(out)].join(' ').trim();
    if (en) return en;
    const rest = tokens.filter(t => !STOP.has(t)).join(' ').trim();
    return rest || raw.trim();
  }

  /* كلمات البحث الأصلية (بدون أوامر) — للمصادر العربية */
  function rawKeywords(raw) {
    return raw.trim().split(/[\s,،]+/)
      .map(t => t.replace(/[؟?!،,:]/g, ''))
      .filter(t => t && !STOP.has(t) && !FORMAT_MAP[t.toLowerCase()])
      .join(' ').trim();
  }

  const FORMAT_MAP = {
    pdf: 'pdf', doc: 'doc', docx: 'docx', xls: 'xls', xlsx: 'xlsx', ppt: 'ppt', pptx: 'pptx',
    zip: 'zip', rar: 'rar', '7z': '7z', mp3: 'mp3', mp4: 'mp4', avi: 'avi', mkv: 'mkv',
    apk: 'apk', epub: 'epub', txt: 'txt', csv: 'csv', json: 'json', wav: 'wav', m4a: 'm4a'
  };

  function detectFormat(raw) {
    const m = raw.toLowerCase().match(/\b(pdf|docx?|xlsx?|pptx?|zip|rar|7z|mp3|mp4|avi|mkv|apk|epub|txt|csv|json|wav|m4a)\b/);
    return m ? FORMAT_MAP[m[1]] : '';
  }

  function detectIntent(q) {
    const t = q.toLowerCase();
    if (/بحث بالصورة|بحث عكسي|صورة عكس|بالصورة/.test(t)) return 'reverse';
    if (/ملفات|ملف|صيغة|صيغه|بصيغة|pdf|docx?|xlsx?|pptx?|zip|rar|apk|epub|mp3|mp4/.test(t)) return 'files';
    if (/صور|صوره|صورة|image|images|photo|picture/.test(t)) return 'images';
    if (/فيديو|فديو|مقطع|مقاطع|فلم|فيلم|video|clip|افلام|أفلام/.test(t)) return 'video';
    if (/كلام|مقال|معلوم|خبر|اخبار|أخبار|شرح|معنى|نبذة|ويكي|wikipedia|ايه هو|إيه هو|من هو/.test(t)) return 'text';
    return 'auto';
  }

  function isAdultQuery(q) {
    return /سكس|اباح|إباح|بورن|porn|نيك|sex|xxx|شرموط|عاهر|شيميل|سحاق|بزاز|طيز|عارية/.test(q.toLowerCase());
  }

  function fmtDur(sec) {
    sec = Math.max(0, Math.round(Number(sec) || 0));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    const p = n => String(n).padStart(2, '0');
    return h ? `${h}:${p(m)}:${p(s)}` : `${m}:${p(s)}`;
  }

  function fmtViews(n) {
    if (n === '' || n == null) return '';
    n = Number(String(n).replace(/[^\d.]/g, '')) || 0;
    if (!n) return '';
    if (n >= 1e6) return (n / 1e6).toFixed(1).replace('.0', '') + 'M';
    if (n >= 1e3) return (n / 1e3).toFixed(1).replace('.0', '') + 'K';
    return String(n);
  }

  function fmtSize(bytes) {
    const n = Number(bytes) || 0;
    if (!n) return '';
    if (n >= 1073741824) return (n / 1073741824).toFixed(1) + ' GB';
    if (n >= 1048576) return (n / 1048576).toFixed(1) + ' MB';
    if (n >= 1024) return Math.round(n / 1024) + ' KB';
    return n + ' B';
  }

  function hostOf(u) {
    try { return new URL(u).hostname.replace(/^www\./, ''); } catch (_) { return ''; }
  }

  /* ---------------- الجودة: أدوات مشتركة ---------------- */
  function isSlowNet() {
    try {
      const c = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
      if (!c) return false;
      if (c.saveData) return true;
      const t = String(c.effectiveType || '');
      if (t === 'slow-2g' || t === '2g' || t === '3g') return true;
      if (typeof c.downlink === 'number' && c.downlink > 0 && c.downlink < 1.5) return true;
    } catch (_) { }
    return false;
  }

  function targetHeight(pref) {
    if (pref && pref !== 'auto') return Number(pref) || 720;
    if (state.lite) return 360;
    return isSlowNet() ? 480 : 720;
  }

  function normFiles(list) {
    const out = [];
    for (const f of (list || [])) {
      if (!f || !f.url) continue;
      const q = Number(f.q) || 0;
      out.push({ q, label: f.label || (q ? q + 'p' : 'جودة'), url: f.url, size: Number(f.size) || 0, type: f.type || 'video/mp4' });
    }
    // الأعلى جودة الأول، ونفس الجودة نفضّل mp4
    out.sort((a, b) => (b.q - a.q) || ((b.type === 'video/mp4') - (a.type === 'video/mp4')));
    const seenQ = new Set();
    const uniq = [];
    for (const f of out) {
      const k = String(f.q) + '|' + f.type;
      if (seenQ.has(String(f.q))) continue;
      seenQ.add(String(f.q));
      uniq.push(f);
    }
    return uniq;
  }

  function pickFile(files, pref) {
    if (!files || !files.length) return null;
    const target = targetHeight(pref);
    const asc = files.slice().sort((a, b) => (a.q || 0) - (b.q || 0));
    let pick = null;
    for (const f of asc) { if ((f.q || 0) <= target) pick = f; }
    if (!pick) pick = asc[0];
    return pick;
  }

  /* ============================================================
     فيديو — المصادر
     ============================================================ */

  /* ---------- PeerTube (SepiaSearch · CORS مفتوح · ملفات مباشرة بجودات) ---------- */
  async function fetchPeerTube(query, page = 1) {
    const start = (page - 1) * 18;
    const url = 'https://sepiasearch.org/api/v1/search/videos?search=' + encodeURIComponent(query)
      + '&count=18&start=' + start + '&sort=-match';
    const d = await fetchJSON(url, 18000);
    const out = [];
    for (const v of (d.data || [])) {
      if (v.nsfw && !state.adult) continue;
      let host = (v.account && v.account.host) || '';
      if (!host) { try { host = new URL(v.url).host; } catch (_) { } }
      const thumb = v.thumbnailUrl || (host && v.thumbnailPath ? 'https://' + host + v.thumbnailPath : '');
      out.push({
        key: 'pt:' + v.uuid,
        kind: 'pt',
        src: 'PeerTube',
        id: v.uuid,
        ptHost: host,
        title: v.name || 'فيديو',
        url: v.url,
        embed: v.embedUrl || (host ? 'https://' + host + '/videos/embed/' + v.shortUUID : ''),
        dur: fmtDur(v.duration || 0),
        durSec: Number(v.duration) || 0,
        rate: 0,
        views: v.views || 0,
        uploader: (v.channel && v.channel.displayName) || (v.account && v.account.displayName) || '',
        thumb,
        thumbs: [thumb].filter(Boolean),
        preview: '',
        qLabel: ''
      });
    }
    return out;
  }

  async function resolvePeerTube(v) {
    if (!v.ptHost) return [];
    try {
      const d = await fetchJSON('https://' + v.ptHost + '/api/v1/videos/' + encodeURIComponent(v.id), 15000);
      const okUrl = (u) => !!u && !/\.m3u8(\?|$)/i.test(u) && u.indexOf('/hls/') === -1;
      const files = (d.files || [])
        .filter(f => okUrl(f.fileUrl) && f.hasVideo !== false)
        .map(f => ({
          q: Number(f.resolution && f.resolution.id) || 0,
          label: (f.resolution && f.resolution.label) || ((f.resolution && f.resolution.id) ? f.resolution.id + 'p' : ''),
          url: f.fileUrl,
          size: f.size || 0,
          type: f.fileUrl.indexOf('.webm') > -1 ? 'video/webm' : 'video/mp4'
        }));
      return normFiles(files);
    } catch (_) { return []; }
  }

  /* ---------- Internet Archive فيديو (API مباشر · CORS مفتوح) ---------- */
  async function fetchArchiveVideos(query, page = 1) {
    const start = (page - 1) * 12;
    const q = encodeURIComponent(query + ' AND mediatype:(movies)');
    const url = 'https://archive.org/advancedsearch.php?q=' + q
      + '&fl%5B%5D=identifier&fl%5B%5D=title&fl%5B%5D=year&fl%5B%5D=downloads&fl%5B%5D=creator'
      + '&sort%5B%5D=downloads+desc&rows=12&start=' + start + '&output=json';
    const d = await fetchJSON(url, 22000);
    const docs = (d.response && d.response.docs) || [];
    return docs.map(doc => ({
      key: 'ia:' + doc.identifier,
      kind: 'ia',
      src: 'Archive',
      id: doc.identifier,
      title: doc.title || doc.identifier,
      url: 'https://archive.org/details/' + encodeURIComponent(doc.identifier),
      embed: 'https://archive.org/embed/' + encodeURIComponent(doc.identifier),
      dur: '',
      durSec: 0,
      rate: 0,
      views: doc.downloads || '',
      uploader: doc.creator || '',
      thumb: 'https://archive.org/services/img/' + encodeURIComponent(doc.identifier),
      thumbs: ['https://archive.org/services/img/' + encodeURIComponent(doc.identifier)],
      preview: '',
      qLabel: ''
    }));
  }

  async function resolveArchive(v) {
    try {
      const d = await fetchJSON('https://archive.org/metadata/' + encodeURIComponent(v.id), 18000);
      const server = d.server || 'archive.org';
      const dir = d.dir ? d.dir + '/' : '';
      const files = [];
      (d.files || []).forEach(f => {
        const name = f.name || '';
        if (!/\.(mp4|m4v|webm|ogv)$/i.test(name)) return;
        if (/\.(xml|torrent|sqlite)$/i.test(name)) return;
        let h = Number(f.height) || 0;
        if (!h) {
          const m = name.match(/(\d{3,4})p/i);
          if (m) h = Number(m[1]);
        }
        if (!h && /512kb/i.test(name)) h = 360;
        if (!h && /256kb/i.test(name)) h = 240;
        files.push({
          q: h || 0,
          label: h ? h + 'p' : (/\.webm$/i.test(name) ? 'webm' : 'MP4'),
          url: 'https://' + server + '/download/' + encodeURIComponent(v.id) + '/' + name.split('/').map(encodeURIComponent).join('/'),
          size: Number(f.size) || 0,
          type: /\.webm$/i.test(name) ? 'video/webm' : 'video/mp4'
        });
      });
      if (files.length) {
        const sorted = normFiles(files);
        if (sorted.length) v.qLabel = sorted[0].label || '';
        return sorted;
      }
    } catch (_) { }
    return [];
  }

  /* ---------- Wikimedia Commons فيديو (API مباشر · CORS) ---------- */
  async function fetchWikimediaVideos(query) {
    const url = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*'
      + '&generator=search&gsrnamespace=6&gsrlimit=10&gsrsearch=' + encodeURIComponent('filetype:video ' + query)
      + '&prop=imageinfo&iiprop=url|size|mime&iiurlwidth=640';
    const d = await fetchJSON(url, 16000);
    const pages = d.query && d.query.pages ? Object.values(d.query.pages) : [];
    const out = [];
    for (const p of pages) {
      const ii = p.imageinfo && p.imageinfo[0];
      if (!ii || !ii.url) continue;
      if (!/^video\//i.test(ii.mime || '') && !/\.(webm|ogv|mp4)$/i.test(ii.url)) continue;
      out.push({
        key: 'wm:' + p.title,
        kind: 'wm',
        src: 'Wikimedia',
        id: p.title,
        title: (p.title || '').replace(/^File:/, '').replace(/\.[a-z0-9]+$/i, ''),
        url: ii.descriptionurl || ii.url,
        embed: '',
        dur: fmtDur(ii.duration || 0),
        durSec: Number(ii.duration) || 0,
        rate: 0,
        views: 0,
        thumb: ii.thumburl || '',
        thumbs: [ii.thumburl || ''].filter(Boolean),
        preview: '',
        direct: ii.url,
        qLabel: ''
      });
    }
    return out;
  }

  async function resolveWikimedia(v) {
    if (v.direct) return normFiles([{ q: 720, label: 'الأصلي', url: v.direct, type: /\.webm$/i.test(v.direct) ? 'video/webm' : 'video/mp4' }]);
    return [];
  }

  /* ---------- YouTube عبر Piped (بيشتغل لمّا المستخدم يفعّله) ---------- */
  const PIPED = [
    'https://api.piped.private.coffee',
    'https://pipedapi.ducks.party'
  ];
  let pipedIdx = 0;

  async function pipedGet(path, ms = 16000) {
    const order = PIPED.slice(pipedIdx).concat(PIPED.slice(0, pipedIdx));
    let lastErr;
    for (const base of order) {
      try {
        const d = await fetchJSON(base + path, ms);
        pipedIdx = PIPED.indexOf(base);
        return d;
      } catch (e) { lastErr = e; }
    }
    throw lastErr || new Error('piped down');
  }

  function ytIdOf(u) {
    const m = String(u || '').match(/[?&]v=([A-Za-z0-9_-]{6,})/) || String(u || '').match(/\/([A-Za-z0-9_-]{11})$/);
    return m ? m[1] : '';
  }

  async function fetchYouTube(query) {
    const d = await pipedGet('/search?q=' + encodeURIComponent(query) + '&filter=videos');
    const items = (d.items || []).filter(it => it && it.type === 'stream' && it.url);
    const out = [];
    const seen = new Set();
    for (const it of items) {
      const id = ytIdOf(it.url);
      if (!id || seen.has(id)) continue;
      seen.add(id);
      const thumb = 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg';
      out.push({
        key: 'yt:' + id,
        kind: 'yt',
        src: 'YouTube',
        id,
        title: it.title || 'فيديو يوتيوب',
        url: 'https://www.youtube.com/watch?v=' + id,
        embed: 'https://www.youtube.com/embed/' + id,
        dur: fmtDur(it.duration || 0),
        durSec: Number(it.duration) || 0,
        rate: 0,
        views: it.views || 0,
        uploader: it.uploaderName || '',
        thumb,
        thumbs: [thumb],
        preview: '',
        dlPage: 'https://www.youtube.com/watch?v=' + id,
        qLabel: ''
      });
      if (out.length >= 20) break;
    }
    return out;
  }

  /* ---------- Dailymotion (API مفتوح · CORS) ---------- */
  async function fetchDailymotion(query, page = 1) {
    const url = 'https://api.dailymotion.com/videos?search=' + encodeURIComponent(query)
      + '&fields=id,title,thumbnail_480_url,duration,url,views_total&limit=20&page=' + page + '&sort=relevance';
    const d = await fetchJSON(url, 16000);
    return (d.list || []).map(v => ({
      key: 'dm:' + v.id,
      kind: 'dm',
      src: 'Dailymotion',
      id: v.id,
      title: v.title,
      url: v.url,
      embed: 'https://www.dailymotion.com/embed/video/' + v.id,
      dur: fmtDur(v.duration || 0),
      durSec: Number(v.duration) || 0,
      rate: 0,
      views: v.views_total || 0,
      thumb: v.thumbnail_480_url || '',
      thumbs: [v.thumbnail_480_url].filter(Boolean),
      preview: '',
      dlPage: v.url,
      qLabel: ''
    }));
  }

  /* ---------- Eporner (API مفتوح · CORS) ---------- */
  async function fetchEporner(query, page = 1) {
    const base = 'https://www.eporner.com/api/v2/video/search/?format=json&per_page=24&thumbsize=big&order=top-weekly';
    const url = base + '&page=' + page + '&query=' + encodeURIComponent(query);
    const d = await fetchJSON(url, 20000);
    return {
      total: d.total_count || 0,
      list: (d.videos || []).map(v => ({
        key: 'ep:' + v.id,
        kind: 'ep',
        src: 'Eporner',
        id: v.id,
        title: v.title,
        url: v.url,
        embed: 'https://www.eporner.com/embed/' + v.id + '/',
        dlPage: 'https://www.eporner.com/download/' + v.id + '/',
        dur: fmtDur(v.length_sec ? Number(v.length_sec) : 0),
        durSec: Number(v.length_sec) || 0,
        rate: Number(v.rate) || 0,
        views: v.views,
        thumb: (v.default_thumb && v.default_thumb.src) || '',
        thumbs: (v.thumbs || []).map(t => t.src).filter(Boolean),
        preview: '',
        qLabel: ''
      }))
    };
  }

  /* جودات Eporner: من صفحة الفيديو نفسها (روابط dload لكل جودة) */
  async function resolveEporner(v) {
    try {
      const html = await readPage(v.url, true, 30000);
      const files = [];
      const re = /\/dload\/([A-Za-z0-9]+)\/(\d+)\/[^"'\s]+?\.mp4/g;
      let m;
      while ((m = re.exec(html))) {
        const q = Number(m[2]) || 0;
        const href = m[0].replace(/^https?:\/\/[^/]+/, '');
        if (q) files.push({ q, label: q + 'p', url: 'https://www.eporner.com' + href.replace(/&amp;/g, '&'), type: 'video/mp4' });
      }
      if (!files.length) {
        const cu = html.match(/"contentUrl"\s*:\s*"([^"]+)"/);
        const qm = html.match(/class="vid-quality">([^<]+)/);
        if (cu) files.push({ q: parseInt(qm ? qm[1] : '0', 10) || 720, label: qm ? qm[1] : 'HD', url: cu[1].replace(/\\\//g, '/'), type: 'video/mp4' });
      }
      const out = normFiles(files);
      if (out.length) v.qLabel = out[0].label || '';
      return out;
    } catch (_) { return []; }
  }

  /* ---------- XVIDEOS (بنقرأ الصفحة · بدون مفتاح) ---------- */
  function parseXvideosHTML(html) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const out = [];
    const seen = new Set();
    doc.querySelectorAll('div.thumb-block, div[id^="video_"]').forEach(el => {
      const id = el.getAttribute('data-eid') || (el.id || '').replace(/^video_/, '');
      if (!id || seen.has(id)) return;
      const a = el.querySelector('a[href*="/video."]') || el.querySelector('.thumb a') || el.querySelector('a[href]');
      if (!a) return;
      let href = a.getAttribute('href') || '';
      if (href.startsWith('/')) href = 'https://www.xvideos.com' + href;
      if (!/video\./.test(href)) return;
      const img = el.querySelector('img[data-src], img[data-mzl]');
      const thumb = img ? (img.getAttribute('data-src') || img.getAttribute('data-mzl') || '') : '';
      let title = (a.getAttribute('title') || a.textContent || '').trim();
      title = title.replace(/\s+/g, ' ').replace(/\d+\s*min$/i, '').trim();
      if (!title || title.length < 3) return;
      const durEl = el.querySelector('.duration');
      const durTxt = durEl ? durEl.textContent.trim() : '';
      let durSec = 0;
      const m = durTxt.match(/(\d+)\s*min/);
      if (m) durSec = parseInt(m[1], 10) * 60;
      const meta = el.querySelector('p.metadata');
      const metaTxt = meta ? meta.textContent.replace(/\s+/g, ' ').trim() : '';
      const vm = metaTxt.match(/([\d.,]+\s*[KMB])\s*Views/i);
      const pvv = (el.querySelector('[data-pvv]') && el.querySelector('[data-pvv]').getAttribute('data-pvv')) || '';
      seen.add(id);
      out.push({
        key: 'xv:' + id,
        kind: 'xv',
        src: 'XVIDEOS',
        id,
        title,
        url: href.split('?')[0],
        dlPage: href.split('?')[0],
        embed: 'https://www.xvideos.com/embedframe/' + id,
        dur: durSec ? fmtDur(durSec) : (durTxt || ''),
        durSec,
        rate: 0,
        views: vm ? vm[1].replace(/\s+/g, '') : '',
        thumb,
        thumbs: [thumb].filter(Boolean),
        preview: pvv,
        qLabel: ''
      });
    });
    return out;
  }

  async function fetchXvideos(query, page = 0) {
    const target = 'https://www.xvideos.com/?k=' + encodeURIComponent(query) + '&p=' + page;
    const html = await readPage(target, true, 16000);
    return parseXvideosHTML(html);
  }

  async function resolveXvideos(v) {
    try {
      const html = await readPage(v.url, true, 30000);
      const files = [];
      const hi = html.match(/setVideoUrlHigh\('([^']+)'\)/);
      const lo = html.match(/setVideoUrlLow\('([^']+)'\)/);
      const hiQ = (html.match(/setVideoUrlHigh\('([^']*video_(\d{3,4})p\.mp4[^']*)'\)/) || [])[2];
      if (hi) files.push({ q: Number(hiQ) || 360, label: 'عالية ' + (Number(hiQ) || 360) + 'p', url: hi[1], type: 'video/mp4' });
      if (lo) files.push({ q: 240, label: 'خفيفة 240p', url: lo[1], type: 'video/mp4' });
      const out = normFiles(files);
      if (out.length) v.qLabel = 'HD';
      return out;
    } catch (_) { return []; }
  }

  /* ---------- XNXX (بنقرأ الصفحة · جودات 240/360) ---------- */
  function parseXnxxHTML(html) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const out = [];
    const seen = new Set();
    doc.querySelectorAll('div.thumb-block, div[id^="video_"]').forEach(el => {
      const a = el.querySelector('a[href^="/video"]');
      if (!a) return;
      const href = 'https://www.xnxx.com' + a.getAttribute('href');
      const mid = href.match(/\/video-([a-z0-9]+)/i);
      const id = mid ? mid[1] : href;
      if (seen.has(id)) return;
      const img = el.querySelector('img[data-src]');
      const thumb = img ? img.getAttribute('data-src') || '' : '';
      const titleEl = el.querySelector('.thumb-under p a, .thumb-under a');
      let title = (titleEl && (titleEl.getAttribute('title') || titleEl.textContent)) || '';
      title = title.replace(/\s+/g, ' ').trim();
      if (!title || title.length < 3) return;
      const metaTxt = (el.querySelector('p.metadata') ? el.querySelector('p.metadata').textContent : '').replace(/\s+/g, ' ');
      const vm = metaTxt.match(/([\d.,]+\s*[KMB])/i);
      const dm = metaTxt.match(/(\d+)\s*min/);
      const durSec = dm ? parseInt(dm[1], 10) * 60 : 0;
      const hd = el.querySelector('.video-hd');
      const hdTxt = hd ? hd.textContent.replace(/[^\d]/g, '') : '';
      const pvv = (el.querySelector('[data-pvv]') && el.querySelector('[data-pvv]').getAttribute('data-pvv')) || '';
      seen.add(id);
      out.push({
        key: 'xn:' + id,
        kind: 'xn',
        src: 'XNXX',
        id,
        title,
        url: href,
        dlPage: href,
        embed: 'https://www.xnxx.com/embed/' + id,
        dur: durSec ? fmtDur(durSec) : '',
        durSec,
        rate: 0,
        views: vm ? vm[1].replace(/\s+/g, '') : '',
        thumb,
        thumbs: [thumb].filter(Boolean),
        preview: pvv,
        qLabel: hdTxt ? hdTxt + 'p' : ''
      });
    });
    return out;
  }

  async function fetchXnxx(query) {
    const target = 'https://www.xnxx.com/search/' + encodeURIComponent(query) + '/0';
    const html = await readPage(target, true, 16000);
    return parseXnxxHTML(html);
  }

  async function resolveXnxx(v) {
    try {
      const html = await readPage(v.url, true, 30000);
      const files = [];
      const hi = html.match(/setVideoUrlHigh\('([^']+)'\)/);
      const lo = html.match(/setVideoUrlLow\('([^']+)'\)/);
      if (hi) files.push({ q: 360, label: 'عالية 360p', url: hi[1], type: 'video/mp4' });
      if (lo) files.push({ q: 240, label: 'خفيفة 240p', url: lo[1], type: 'video/mp4' });
      return normFiles(files);
    } catch (_) { return []; }
  }

  /* ---------- Pornhub (بنقرأ الصفحة · تشغيل عبر embed) ---------- */
  function parsePornhubHTML(html) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const out = [];
    const seen = new Set();
    doc.querySelectorAll('li[data-video-vkey], a[href*="view_video.php?viewkey="]').forEach(el => {
      const a = el.matches && el.matches('a') ? el : el.querySelector('a[href*="viewkey="]');
      if (!a) return;
      const href = a.getAttribute('href') || '';
      const vm = href.match(/viewkey=([a-z0-9]+)/i);
      if (!vm) return;
      const key = vm[1];
      if (seen.has(key)) return;
      const img = el.querySelector('img[data-mediumthumb], img[data-src], img[data-thumb_url], img');
      const thumb = img ? (img.getAttribute('data-mediumthumb') || img.getAttribute('data-src') || img.getAttribute('data-thumb_url') || img.getAttribute('src') || '') : '';
      let title = a.getAttribute('title') || (img && img.getAttribute('alt')) || '';
      title = title.replace(/\s+/g, ' ').trim();
      if (!title || title.length < 3) return;
      seen.add(key);
      out.push({
        key: 'ph:' + key,
        kind: 'ph',
        src: 'Pornhub',
        id: key,
        title,
        url: 'https://www.pornhub.com/view_video.php?viewkey=' + key,
        dlPage: 'https://www.pornhub.com/view_video.php?viewkey=' + key,
        embed: 'https://www.pornhub.com/embed/' + key,
        dur: '',
        durSec: 0,
        rate: 0,
        views: '',
        thumb,
        thumbs: [thumb].filter(Boolean),
        preview: '',
        qLabel: ''
      });
    });
    return out;
  }

  async function fetchPornhub(query) {
    const target = 'https://www.pornhub.com/video/search?search=' + encodeURIComponent(query);
    const html = await readPage(target, true, 16000);
    return parsePornhubHTML(html);
  }

  /* دمج المصادر + ترتيب */
  function mergeVideos(lists) {
    const seen = new Set(), out = [];
    // نخلط المصادر بالتبادل عشان النتايج تبقى متنوعة مش مصدر واحد بيغطي الصفحة
    const groups = (lists || []).filter(Boolean).map(l => (l || []).slice());
    let added = true;
    while (added) {
      added = false;
      for (const g of groups) {
        while (g.length) {
          const v = g.shift();
          if (!v || seen.has(v.key)) continue;
          if (!v.embed && v.kind !== 'wm') continue;
          seen.add(v.key);
          out.push(v);
          added = true;
          break;
        }
      }
    }
    return out;
  }

  /* ============================================================
     صور
     ============================================================ */
  function parseBingImages(txt) {
    const found = [], seen = new Set();
    const push = (raw) => {
      let u = raw;
      try { u = decodeURIComponent(u); } catch (_) { }
      u = u.replace(/\\u0026/g, '&').replace(/&amp;/g, '&').replace(/\\\//g, '/');
      if (!/^https?:\/\//i.test(u)) return;
      if (/bing\.com|r\.bing\.com|microsoft|msn\.com/i.test(u)) return;
      if (/\.svg(\?|$)/i.test(u)) return;
      const key = u.split('?')[0];
      if (seen.has(key)) return;
      seen.add(key);
      found.push({ src: u, page: u, host: hostOf(u) });
    };
    let m;
    const re1 = /mediaurl=([^&"')\]\s]+)/g;
    while ((m = re1.exec(txt))) { push(m[1]); if (found.length >= 80) break; }
    if (found.length < 6) {
      const re2 = /"murl":"(https?:\\?\/\\?\/[^"]+)"/g;
      while ((m = re2.exec(txt))) { push(m[1].replace(/\\\//g, '/')); if (found.length >= 80) break; }
    }
    if (found.length < 6) {
      const re3 = /https?:\/\/[^"'\s<>]+\.(?:jpe?g|png|webp|gif)(?:\?[^"'\s<>]*)?/gi;
      while ((m = re3.exec(txt))) { push(m[0]); if (found.length >= 80) break; }
    }
    return found;
  }

  async function fetchBingImages(query, page = 1) {
    const safe = state.adult ? 'off' : 'strict';
    const first = (page - 1) * 35 + 1;
    const target = 'https://www.bing.com/images/search?q=' + encodeURIComponent(query) + '&first=' + first + '&count=35&adlt=' + safe;
    const txt = await readPage(target, false, 40000);
    return parseBingImages(txt);
  }

  async function fetchCommons(query, offset = 0) {
    const url = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*'
      + '&generator=search&gsrnamespace=6&gsrlimit=18&gsroffset=' + offset + '&gsrsearch=' + encodeURIComponent(query)
      + '&prop=imageinfo&iiprop=url&iiurlwidth=600';
    const d = await fetchJSON(url, 15000);
    const pages = d.query && d.query.pages ? Object.values(d.query.pages) : [];
    const out = [];
    for (const p of pages) {
      const ii = p.imageinfo && p.imageinfo[0];
      if (!ii) continue;
      const src = ii.thumburl || ii.url;
      if (!src || /\.(svg|tif|tiff|pdf|ogv|webm|ogg|midi?|djvu)(\?|$)/i.test(src)) continue;
      out.push({ src, page: ii.url || src, host: 'Wikimedia' });
    }
    return out;
  }

  async function fetchOpenverse(query, page = 1) {
    const url = 'https://api.openverse.org/v1/images/?q=' + encodeURIComponent(query)
      + '&page_size=20&page=' + page + '&mature=false';
    const d = await fetchJSON(url, 20000);
    return (d.results || []).map(r => ({
      src: r.url || r.thumbnail,
      page: r.foreign_landing_url || r.url,
      host: r.source || 'Openverse',
      w: r.width, h: r.height
    })).filter(x => x.src);
  }

  /* ---------- Imgflip (ميمز · CORS مفتوح · بدون مفتاح) ---------- */
  let memesCache = null;
  async function fetchMemes(query) {
    try {
      if (!memesCache) {
        const d = await fetchJSON('https://api.imgflip.com/get_memes', 15000);
        memesCache = (d && d.data && d.data.memes) || [];
      }
      const q = String(query || '').toLowerCase().trim();
      const isMeme = /memes?|ميمز|ميم|نكت|كوميك/.test(q);
      const words = q.split(/\s+/).filter(w => w.length > 2);
      let list = memesCache;
      if (!isMeme && words.length) {
        list = memesCache.filter(m => words.some(w => String(m.name || '').toLowerCase().includes(w)));
      }
      if (!isMeme && !list.length) return [];
      return list.slice(0, 24).map(m => ({
        src: m.url,
        page: 'https://imgflip.com/memegenerator/' + (m.id || ''),
        host: 'Memes',
        w: m.width, h: m.height
      }));
    } catch (_) { return []; }
  }

  /* ============================================================
     كلام
     ============================================================ */
  async function fetchDDG(query) {
    const url = 'https://api.duckduckgo.com/?q=' + encodeURIComponent(query)
      + '&format=json&no_html=1&skip_disambig=1&t=edman';
    const d = await fetchJSON(url, 15000);
    const out = [];
    if (d.AbstractText) {
      out.push({
        title: d.Heading || query,
        desc: d.AbstractText,
        url: d.AbstractURL || ('https://duckduckgo.com/?q=' + encodeURIComponent(query)),
        source: d.AbstractSource || 'DuckDuckGo',
        fav: '🦆'
      });
    }
    (d.RelatedTopics || []).forEach(t => {
      if (t.Text && t.FirstURL) out.push({ title: t.Text.slice(0, 90), desc: '', url: t.FirstURL, source: 'DuckDuckGo', fav: '🦆' });
      (t.Topics || []).forEach(s => {
        if (s.Text && s.FirstURL) out.push({ title: s.Text.slice(0, 90), desc: '', url: s.FirstURL, source: 'DuckDuckGo', fav: '🦆' });
      });
    });
    return out.slice(0, 12);
  }

  async function fetchWiki(query) {
    const isAr = /[\u0600-\u06FF]/.test(query);
    const langs = isAr ? ['ar', 'en'] : ['en', 'ar'];
    const out = [];
    for (const lang of langs) {
      try {
        const url = 'https://' + lang + '.wikipedia.org/w/api.php?action=query&format=json&origin=*'
          + '&generator=search&gsrsearch=' + encodeURIComponent(query) + '&gsrlimit=4'
          + '&prop=extracts|pageimages&exintro=1&explaintext=1&exlimit=max&piprop=thumbnail&pithumbsize=400';
        const d = await fetchJSON(url, 18000);
        const pages = d.query && d.query.pages ? Object.values(d.query.pages) : [];
        pages.sort((a, b) => (a.index || 0) - (b.index || 0));
        for (const p of pages) {
          const ex = (p.extract || '').replace(/\s+/g, ' ').trim();
          if (!ex) continue;
          out.push({
            title: p.title,
            desc: ex.slice(0, 420),
            url: 'https://' + lang + '.wikipedia.org/wiki/' + encodeURIComponent(p.title.replace(/ /g, '_')),
            thumb: p.thumbnail ? p.thumbnail.source : '',
            source: lang === 'ar' ? 'ويكيبيديا العربية' : 'Wikipedia',
            fav: 'W'
          });
        }
      } catch (_) { /* تجاهل */ }
    }
    return out;
  }

  function decodeBing(u) {
    try {
      const m = u.match(/[?&]u=a1([^&]+)/);
      if (!m) return u;
      let b = m[1].replace(/-/g, '+').replace(/_/g, '/');
      while (b.length % 4) b += '=';
      const bin = atob(b);
      const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
      return new TextDecoder().decode(bytes);
    } catch (_) { return u; }
  }

  function parseBingWeb(txt) {
    const out = [], seen = new Set();
    const cleanTitle = (t) => t.replace(/[\*!]/g, '')
      .replace(/^Image \d+:?\s*/i, '')
      .replace(/^.*?›\s*/, '')
      .replace(/https?:\/\/\S+/g, '')
      .trim();

    const add = (title, url) => {
      url = decodeBing(url);
      if (!/^https?:\/\//i.test(url)) return;
      const h = hostOf(url);
      if (/bing\.com|microsoft|msn\.com|go\.microsoft/i.test(h)) return;
      const k = url.split('#')[0];
      if (seen.has(k)) return;
      seen.add(k);
      out.push({ title: title || h, url, source: h, fav: (h[0] || '•').toUpperCase(), desc: '' });
    };

    let m;
    const headRe = /^\s*(?:\d+\.\s+)?##\s*\[([^\]]{2,220})\]\((https?:\/\/[^)\s]+)\)/gm;
    while ((m = headRe.exec(txt))) add(cleanTitle(m[1]), m[2]);

    if (out.length < 3) {
      const linkRe = /\[([^\]]{3,220})\]\((https?:\/\/[^)\s]+)\)/g;
      while ((m = linkRe.exec(txt))) {
        const title = cleanTitle(m[1]);
        if (!title || /^(Skip|Accessibility|Profile|Image|Menu)/i.test(title)) continue;
        add(title, m[2]);
        if (out.length >= 22) break;
      }
    }
    return out.slice(0, 18);
  }

  async function fetchBingWeb(query) {
    const safe = state.adult ? 'off' : 'strict';
    const target = 'https://www.bing.com/search?q=' + encodeURIComponent(query) + '&count=20&adlt=' + safe;
    const txt = await readPage(target, false, 40000);
    return parseBingWeb(txt);
  }

  /* ============================================================
     ملفات — Internet Archive (أي صيغة)
     ============================================================ */
  const ARCHIVE_EXT = {
    pdf: ['pdf'], doc: ['doc', 'docx'], docx: ['docx', 'doc'], xls: ['xls', 'xlsx'], xlsx: ['xlsx', 'xls'],
    ppt: ['ppt', 'pptx'], pptx: ['pptx', 'ppt'], zip: ['zip'], rar: ['rar'], '7z': ['7z'],
    mp3: ['mp3'], mp4: ['mp4'], avi: ['avi'], mkv: ['mkv'], apk: ['apk'], epub: ['epub'],
    txt: ['txt'], csv: ['csv'], json: ['json'], wav: ['wav'], m4a: ['m4a']
  };
  const GENERIC_EXT = ['pdf', 'mp4', 'mp3', 'epub', 'zip', 'docx', 'xlsx', 'pptx', 'rar', 'apk', 'txt', 'jpg', 'png'];

  function fileExt(name) {
    const m = String(name || '').toLowerCase().match(/\.([a-z0-9]{2,5})$/);
    return m ? m[1] : '';
  }

  function pickArchiveFile(files, want) {
    const prefer = want ? (ARCHIVE_EXT[want] || [want]).concat(GENERIC_EXT) : GENERIC_EXT;
    let best = null, bestScore = -1;
    for (const f of files || []) {
      const name = f.name || '';
      if (!name) continue;
      if (/\.(xml|sqlite|torrent)$/i.test(name)) continue;
      const ext = fileExt(name);
      if (!ext) continue;
      const idx = prefer.indexOf(ext);
      if (idx === -1) continue;
      const size = Number(f.size) || 0;
      if (size && size < 8000) continue;
      const score = (prefer.length - idx) * 1000 + Math.min(size / 1e6, 400);
      if (score > bestScore) { bestScore = score; best = { name, ext, size, format: f.format || '' }; }
    }
    return best;
  }

  const MEDIATYPE_FOR = {
    pdf: 'texts', doc: 'texts', docx: 'texts', xls: 'texts', xlsx: 'texts', ppt: 'texts', pptx: 'texts',
    epub: 'texts', txt: 'texts', csv: 'texts', json: 'data',
    mp3: 'audio', wav: 'audio', m4a: 'audio',
    mp4: 'movies', avi: 'movies', mkv: 'movies',
    zip: 'software', rar: 'software', '7z': 'software', apk: 'software'
  };

  async function fetchArchive(query, page = 1, wantExt = '') {
    const start = (page - 1) * 20;
    const term = query.trim() || 'archive';
    const mt = MEDIATYPE_FOR[wantExt] || '';
    const q = encodeURIComponent(term + (mt ? ' AND mediatype:(' + mt + ')' : ''));
    const url = 'https://archive.org/advancedsearch.php?q=' + q
      + '&fl%5B%5D=identifier&fl%5B%5D=title&fl%5B%5D=creator&fl%5B%5D=mediatype&fl%5B%5D=year&fl%5B%5D=downloads'
      + '&sort%5B%5D=downloads+desc&rows=20&start=' + start + '&output=json';
    const d = await fetchJSON(url, 25000);
    const docs = (d.response && d.response.docs) || [];
    const out = [];
    await Promise.all(docs.map(async (doc) => {
      try {
        const meta = await fetchJSON('https://archive.org/metadata/' + encodeURIComponent(doc.identifier), 15000);
        const picked = pickArchiveFile(meta.files, wantExt);
        if (!picked) return;
        if (wantExt) {
          const allowed = ARCHIVE_EXT[wantExt] || [wantExt];
          if (!allowed.includes(picked.ext)) return;
        }
        out.push({
          title: doc.title || doc.identifier,
          ext: picked.ext.toUpperCase(),
          url: 'https://archive.org/download/' + encodeURIComponent(doc.identifier) + '/' + picked.name.split('/').map(encodeURIComponent).join('/'),
          page: 'https://archive.org/details/' + encodeURIComponent(doc.identifier),
          size: fmtSize(picked.size),
          host: 'archive.org',
          desc: [doc.creator, doc.year].filter(Boolean).join(' · ')
        });
      } catch (_) { /* تجاهل عنصر */ }
    }));
    return out;
  }

  /* ============================================================
     العرض
     ============================================================ */
  const resultsEl = () => $('#results');

  function blockShell(title, count, inner, note = '', id = '') {
    return '<section class="block"' + (id ? ' id="' + id + '"' : '') + '>'
      + '<div class="block-head"><h2 class="block-title"><span class="dot"></span>' + esc(title)
      + (count != null ? ' <span class="count-pill">' + count + '</span>' : '') + '</h2></div>'
      + (note ? '<p class="section-note">' + note + '</p>' : '')
      + inner
      + '</section>';
  }

  function skeletonGrid(n = 8, cls = 'vgrid') {
    let s = '';
    for (let i = 0; i < n; i++) {
      s += cls === 'vgrid'
        ? '<div><div class="skel th"></div><div class="skel line" style="width:82%"></div><div class="skel line" style="width:52%"></div></div>'
        : '<div class="skel" style="aspect-ratio:1"></div>';
    }
    return '<div class="' + cls + '">' + s + '</div>';
  }

  function videoCard(v, i) {
    const badge = v.qLabel || '';
    return '<article class="vcard" data-i="' + i + '">'
      + '<div class="vthumb">'
      + (v.thumb ? '<img loading="lazy" src="' + esc(v.thumb) + '" alt="' + esc(v.title) + '" referrerpolicy="no-referrer">' : '')
      + '<video class="vprev" muted playsinline preload="none" hidden></video>'
      + '<span class="vsrc">' + esc(v.src) + '</span>'
      + (v.dur ? '<span class="vdur">' + esc(v.dur) + '</span>' : '')
      + (badge ? '<span class="vqbadge">' + esc(badge) + '</span>' : '')
      + (v.rate ? '<span class="vrate">★ ' + esc(v.rate) + '</span>' : '')
      + (v.matchPct ? '<span class="vmatch">تطابق ' + esc(v.matchPct) + '%</span>' : '')
      + '<button class="vdl" type="button" data-dl="' + i + '" title="تنزيل الفيديو">⬇</button>'
      + '<button class="vpeek" type="button" data-peek="' + i + '" title="معاينة ٥ ثواني من نص الفيديو"><span>👁</span><span class="peek-t">معاينة</span></button>'
      + '<div class="vplay"><span>▶</span></div>'
      + '</div>'
      + '<div class="vbody">'
      + '<h3 class="vtitle">' + esc(v.title) + '</h3>'
      + '<div class="vmeta">'
      + (v.uploader ? '<span>👤 ' + esc(v.uploader) + '</span>' : '')
      + (v.views ? '<span>👁 ' + esc(fmtViews(v.views)) + '</span>' : '')
      + (v.dur ? '<span>⏱ ' + esc(v.dur) + '</span>' : '')
      + '</div></div></article>';
  }

  function imageCard(im, i) {
    return '<figure class="icard" data-i="' + i + '" data-src="' + esc(im.src) + '" data-page="' + esc(im.page || im.src) + '">'
      + '<img loading="lazy" src="' + esc(im.src) + '" alt="صورة نتيجة" referrerpolicy="no-referrer" onerror="this.closest(\'.icard\').style.display=\'none\'">'
      + '<figcaption class="ibadge">' + esc(im.host || hostOf(im.src) || 'صورة') + '</figcaption>'
      + '</figure>';
  }

  function textCard(t) {
    return '<article class="tcard">'
      + '<h3>' + esc(t.title) + '</h3>'
      + (t.desc ? '<p>' + esc(t.desc) + '</p>' : '')
      + '<div class="tsrc"><span class="fav">' + esc(t.fav || '•') + '</span><span>' + esc(t.source || '') + '</span>'
      + '<a class="more" href="' + esc(t.url) + '" target="_blank" rel="noopener">افتح ↗</a></div>'
      + '</article>';
  }

  function fileCard(f) {
    return '<a class="fcard" href="' + esc(f.url) + '" target="_blank" rel="noopener" title="' + esc(f.title) + '">'
      + '<span class="fext">' + esc(f.ext || 'FILE') + '</span>'
      + '<div class="fbody"><h3>' + esc(f.title) + '</h3>'
      + '<div class="furl">' + esc([f.host, f.size, f.desc].filter(Boolean).join(' · ')) + '</div></div>'
      + '<span class="fopen">تحميل ↗</span></a>';
  }

  function replaceBlock(node, html) {
    if (!node || !node.parentNode) { resultsEl().insertAdjacentHTML('beforeend', html); return; }
    node.insertAdjacentHTML('beforebegin', html);
    node.remove();
  }

  function videosHTML() {
    const all = state.results.video;
    const durOK = (v) => (window.EdmanV9 && window.EdmanV9.matchDuration) ? window.EdmanV9.matchDuration(v) : true;
    const list = all.map((v, i) => ({ v, i })).filter(x => durOK(x.v));
    const inner = list.length
      ? '<div class="vgrid">' + list.map(x => videoCard(x.v, x.i)).join('') + '</div>'
        + '<div class="more-wrap"><button class="btn" id="moreVideos" type="button">مزيد من الفيديوهات ↓</button></div>'
      : '<div class="empty"><b>مفيش فيديوهات هنا</b>' + (all.length ? 'فيه نتايج بس مفيش منها بالمدة اللي اخترتها — غيّر فلتر المدة من فوق.' : 'جرّب كلمة تانية أو بالإنجليزي (مثلاً: arab rough)') + '</div>';
    const bits = ['الجودة المختارة: ' + (state.quality === 'auto' ? 'تلقائي' : state.quality + 'p'), 'يوتيوب: ' + (state.yt ? 'شغال' : 'مقفول')];
    if (state.lite) bits.push('وضع خفيف');
    const note = list.length ? 'اضغط على أي مقطع يتشغّل جوّه الصفحة · 👁 معاينة ٥ ثواني من النص · ' + bits.join(' · ') : '';
    return blockShell('فيديوهات', state.totals.video || list.length, inner, note, 'videoBlock');
  }

  function imagesHTML() {
    const list = state.results.images;
    const inner = list.length
      ? '<div class="igrid">' + list.map((im, i) => imageCard(im, i)).join('') + '</div>'
        + '<div class="more-wrap"><button class="btn" id="moreImages" type="button">مزيد من الصور ↓</button></div>'
      : '<div class="empty"><b>مفيش صور ظهرت</b>جرّب وصف تاني، أو استخدم تبويب «بحث بالصورة».</div>';
    return blockShell('صور', list.length, inner, '', 'imagesBlock');
  }

  function textHTML() {
    const list = state.results.text;
    const inner = list.length
      ? '<div class="tlist">' + list.map(textCard).join('') + '</div>'
      : '<div class="empty"><b>مفيش نتايج كلام</b>جرّب صياغة تانية.</div>';
    return blockShell('كلام ومقالات', list.length, inner, '', 'textBlock');
  }

  function filesHTML() {
    const list = state.results.files;
    const inner = list.length
      ? '<div class="flist">' + list.map(fileCard).join('') + '</div>'
        + '<div class="more-wrap"><button class="btn" id="moreFiles" type="button">مزيد من الملفات ↓</button></div>'
      : '<div class="empty"><b>مفيش ملفات بالصيغة دي</b>جرّب كلمة أوسع أو من غير الصيغة.</div>';
    return blockShell('ملفات', list.length, inner,
      list.length ? 'أي صيغة: PDF · ZIP · MP3 · MP4 · EPUB · APK … والباقي عند الضغط.' : '', 'filesBlock');
  }

  /* ============================================================
     البحث
     ============================================================ */
  function pushHistory(q) {
    if (!q) return;
    let h = [];
    try { h = JSON.parse(localStorage.getItem('ed_hist') || '[]'); } catch (_) { }
    h = [q, ...h.filter(x => x !== q)].slice(0, 25);
    localStorage.setItem('ed_hist', JSON.stringify(h));
  }

  function renderHistory() {
    let h = [];
    try { h = JSON.parse(localStorage.getItem('ed_hist') || '[]'); } catch (_) { }
    const ul = $('#historyList');
    if (!ul) return;
    if (!h.length) { ul.innerHTML = '<li><span class="muted">لسه مفيش بحثات</span></li>'; return; }
    ul.innerHTML = h.map(q => '<li data-h="' + esc(q) + '"><span>' + esc(q) + '</span><button data-del="' + esc(q) + '" type="button">✕</button></li>').join('');
  }

  function updateURL(q, type) {
    const p = new URLSearchParams();
    if (q) p.set('q', q);
    if (type && type !== 'auto') p.set('t', type);
    const u = location.pathname + (p.toString() ? '?' + p.toString() : '');
    history.replaceState(null, '', u);
  }

  function resetCollections() {
    state.results = { video: [], images: [], text: [], files: [] };
    state.totals = { video: 0 };
    state.page = 1;
    state.imgPage = 1;
    state.filePage = 1;
  }

  async function runSearch(rawQ, forcedType = null) {
    const q = (rawQ || '').trim();
    if (!q) { toast('اكتب حاجة تدوّر عليها'); return; }

    const type = forcedType || state.type;
    const intent = type === 'auto' ? detectIntent(q) : type;
    if (intent === 'reverse') { openReverse(); return; }

    resetCollections();
    stopAllPreviews();
    const el = resultsEl();
    el.innerHTML = '';
    pushHistory(q);
    updateURL(q, type);
    $('#reversePanel').hidden = true;
    $('#platformsPanel').hidden = true;
    $('#srcChips').innerHTML = '';
    updateOptsNote();

    const cleaned = translateQuery(q);
    const arabic = rawKeywords(q) || q;
    const wantVideo = intent === 'video' || intent === 'auto';
    const wantImages = intent === 'images' || intent === 'auto';
    const wantText = intent === 'text' || intent === 'auto';
    const wantFiles = intent === 'files' || (intent === 'auto' && (detectFormat(q) || /ملف|ملفات|صيغة|بصيغة|download|pdf/.test(q)));

    setStatus('بدوّر على «' + q + '»…');

    const sec = {};
    if (wantVideo) {
      el.insertAdjacentHTML('beforeend',
        blockShell('فيديوهات', null, skeletonGrid(state.lite ? 4 : 8, 'vgrid'), '', 'videoBlock'));
      sec.video = $('#videoBlock');
    }
    if (wantImages) {
      el.insertAdjacentHTML('beforeend', blockShell('صور', null, skeletonGrid(state.lite ? 6 : 10, 'igrid'), '', 'imagesBlock'));
      sec.images = $('#imagesBlock');
    }
    if (wantText) {
      el.insertAdjacentHTML('beforeend',
        blockShell('كلام ومقالات', null,
          '<div class="tlist"><div class="skel" style="height:84px"></div><div class="skel" style="height:84px"></div></div>',
          '', 'textBlock'));
      sec.text = $('#textBlock');
    }
    if (wantFiles) {
      el.insertAdjacentHTML('beforeend',
        blockShell('ملفات', null,
          '<div class="flist"><div class="skel" style="height:70px"></div><div class="skel" style="height:70px"></div></div>',
          '', 'filesBlock'));
      sec.files = $('#filesBlock');
    }

    /* ---- إطلاق المصادر بالتوازي ---- */
    const pPT = wantVideo
      ? fetchPeerTube(cleaned || q, 1).then(l => { srcChip('PeerTube', !!l.length); return l; }).catch(() => { srcChip('PeerTube', false); return []; })
      : Promise.resolve([]);
    const pIA = wantVideo
      ? fetchArchiveVideos(cleaned || q, 1).then(l => { srcChip('Archive', !!l.length); return l; }).catch(() => { srcChip('Archive', false); return []; })
      : Promise.resolve([]);
    const pWM = wantVideo && !state.lite
      ? fetchWikimediaVideos(cleaned || arabic).then(l => { srcChip('Wikimedia', !!l.length); return l; }).catch(() => { srcChip('Wikimedia', false); return []; })
      : Promise.resolve([]);
    const pDM = wantVideo
      ? fetchDailymotion(cleaned || q, 1).then(l => { srcChip('Dailymotion', !!l.length); return l; }).catch(() => { srcChip('Dailymotion', false); return []; })
      : Promise.resolve([]);
    const pYT = (wantVideo && state.yt)
      ? fetchYouTube(cleaned || q).then(l => { srcChip('YouTube', !!l.length); return l; }).catch(() => { srcChip('YouTube', false); return []; })
      : Promise.resolve([]);
    const pEP = (wantVideo && state.adult)
      ? fetchEporner(cleaned || q, 1).then(r => { srcChip('Eporner', r && r.list.length > 0); return r; }).catch(() => { srcChip('Eporner', false); return null; })
      : Promise.resolve(null);
    const pXV = (wantVideo && state.adult)
      ? fetchXvideos(cleaned || q, 0).then(l => { srcChip('XVIDEOS', !!l.length); return l; }).catch(() => { srcChip('XVIDEOS', false); return []; })
      : Promise.resolve([]);
    const pXN = (wantVideo && state.adult)
      ? fetchXnxx(cleaned || q).then(l => { srcChip('XNXX', !!l.length); return l; }).catch(() => { srcChip('XNXX', false); return []; })
      : Promise.resolve([]);
    const pPH = (wantVideo && state.adult && !state.lite)
      ? fetchPornhub(cleaned || q).then(l => { srcChip('Pornhub', !!l.length); return l; }).catch(() => { srcChip('Pornhub', false); return []; })
      : Promise.resolve([]);

    const pImages = wantImages
      ? fetchBingImages(cleaned, 1).then(l => { srcChip('صور', !!l.length); return l; }).catch(() => { srcChip('صور', false); return []; })
      : Promise.resolve([]);
    const pCommons = wantImages ? fetchCommons(arabic).catch(() => []) : Promise.resolve([]);
    const pOpen = wantImages
      ? fetchOpenverse(cleaned, 1).then(l => { srcChip('Openverse', !!l.length); return l; }).catch(() => { srcChip('Openverse', false); return []; })
      : Promise.resolve([]);
    const pMemes = wantImages
      ? fetchMemes(cleaned || q).then(l => { if (l.length) srcChip('ميمز', true); return l; }).catch(() => [])
      : Promise.resolve([]);
    const pWiki = wantText ? fetchWiki(arabic).catch(() => []) : Promise.resolve([]);
    const pDDG = wantText ? fetchDDG(cleaned || arabic).catch(() => []) : Promise.resolve([]);
    const pBingW = wantText ? fetchBingWeb(cleaned).catch(() => []) : Promise.resolve([]);
    const pFiles = wantFiles
      ? fetchArchive(arabic, 1, detectFormat(q)).then(l => { srcChip('ملفات', !!l.length); return l; }).catch(() => { srcChip('ملفات', false); return []; })
      : Promise.resolve([]);

    const allDone = [];

    /* ---- فيديو: كل مصدر يظهر لوحده أول ما يوصل ---- */
    if (wantVideo) {
      const remount = () => { replaceBlock(sec.video, videosHTML()); sec.video = $('#videoBlock'); };
      const addVideos = (list) => {
        if (!list || !list.length) return;
        const before = state.results.video.length;
        state.results.video = mergeVideos([state.results.video, list]);
        if (state.results.video.length === before) return;
        state.totals.video = Math.max(state.totals.video, state.results.video.length);
        remount();
      };
      const addEp = (r) => {
        if (!r) return;
        if (r.total) state.totals.video = Math.max(state.totals.video, r.total);
        addVideos(r.list || []);
      };
      pPT.then(addVideos);
      pIA.then(addVideos);
      pWM.then(addVideos);
      pDM.then(addVideos);
      pYT.then(addVideos);
      pEP.then(addEp);
      pXV.then(addVideos);
      pXN.then(addVideos);
      pPH.then(addVideos);
      allDone.push(Promise.allSettled([pPT, pIA, pWM, pDM, pYT, pEP, pXV, pXN, pPH]).then(() => {
        if (!state.results.video.length) {
          replaceBlock(sec.video,
            blockShell('فيديوهات', null,
              '<div class="empty"><b>مفيش نتايج فيديو</b>جرّب كلمة تانية، أو فعّل يوتيوب من فوق، أو بالإنجليزي.</div>', '', 'videoBlock'));
          sec.video = $('#videoBlock');
        }
      }));
    }

    /* ---- صور ---- */
    if (wantImages) {
      const seen = new Set();
      const addImages = (list) => {
        if (!list || !list.length) return;
        const add = [];
        list.forEach(x => {
          if (!x || !x.src) return;
          const k = x.src.split('?')[0];
          if (seen.has(k)) return;
          seen.add(k);
          add.push(x);
        });
        if (!add.length) return;
        state.results.images = state.results.images.concat(add).slice(0, state.lite ? 40 : 90);
        replaceBlock(sec.images, imagesHTML());
        sec.images = $('#imagesBlock');
      };
      pImages.then(addImages);
      pOpen.then(addImages);
      pCommons.then(addImages);
      pMemes.then(addImages);
      allDone.push(Promise.allSettled([pImages, pOpen, pCommons, pMemes]).then(() => {
        if (state.results.images.length) return;
        const fallback = state.results.video.map(v => v.thumb).filter(Boolean).slice(0, 24)
          .map(src => ({ src, page: src, host: 'من الفيديوهات' }));
        state.results.images = fallback;
        replaceBlock(sec.images, imagesHTML());
        sec.images = $('#imagesBlock');
      }));
    }

    /* ---- كلام ---- */
    if (wantText) {
      const seen = new Set();
      const addText = (list) => {
        if (!list || !list.length) return;
        const add = [];
        list.forEach(t => {
          if (!t || !t.url || seen.has(t.url)) return;
          seen.add(t.url);
          add.push(t);
        });
        if (!add.length) return;
        state.results.text = state.results.text.concat(add);
        replaceBlock(sec.text, textHTML());
        sec.text = $('#textBlock');
      };
      pWiki.then(addText);
      pDDG.then(addText);
      pBingW.then(addText);
      allDone.push(Promise.allSettled([pWiki, pDDG, pBingW]).then(() => {
        if (!state.results.text.length) {
          replaceBlock(sec.text, textHTML());
          sec.text = $('#textBlock');
        }
      }));
    }

    /* ---- ملفات ---- */
    if (wantFiles) {
      pFiles.then((files) => {
        state.results.files = files || [];
        replaceBlock(sec.files, filesHTML());
        sec.files = $('#filesBlock');
      });
      allDone.push(pFiles);
    }

    Promise.allSettled(allDone).then(() => {
      setStatus(null);
      if (window.EdmanV9 && window.EdmanV9.onResults) window.EdmanV9.onResults();
    });

    setStatus(null);
    state.q = q;
    updateOptsNote();
    syncVideoNav();
  }

  /* ---------------- مزيد من النتائج ---------------- */
  async function loadMoreVideos() {
    if (state.busy) return;
    state.busy = true;
    setStatus('بحمّل نتايج أكتر…');
    try {
      const q = state.q || $('#q').value.trim();
      const cleaned = translateQuery(q);
      state.page += 1;
      const [pt, ia, ep, xv] = await Promise.all([
        fetchPeerTube(cleaned || q, state.page).catch(() => []),
        fetchArchiveVideos(cleaned || q, state.page).catch(() => []),
        state.adult ? fetchEporner(cleaned || q, state.page).catch(() => null) : Promise.resolve(null),
        state.adult ? fetchXvideos(cleaned || q, state.page - 1).catch(() => []) : Promise.resolve([])
      ]);
      if (ep && ep.total) state.totals.video = ep.total;
      const add = mergeVideos([[...state.results.video], pt, ia, ep && ep.list, xv]).slice(state.results.video.length);
      if (!add.length) { toast('مفيش نتايج زيادة'); state.page -= 1; }
      else {
        state.results.video = state.results.video.concat(add);
        replaceBlock($('#videoBlock'), videosHTML());
      }
    } catch (_) {
      toast('مش عارف أجيب أكتر — جرّب تاني');
    } finally {
      state.busy = false;
      setStatus(null);
    }
  }

  async function loadMoreImages() {
    if (state.busy) return;
    state.busy = true;
    setStatus('بحمّل صور أكتر…');
    try {
      const q = state.q || $('#q').value.trim();
      const cleaned = translateQuery(q);
      state.imgPage += 1;
      const [b1, b2] = await Promise.all([
        fetchBingImages(cleaned, state.imgPage).catch(() => []),
        fetchOpenverse(cleaned, state.imgPage).catch(() => [])
      ]);
      const more = (b1 || []).concat(b2 || []);
      const seen = new Set(state.results.images.map(x => x.src.split('?')[0]));
      const add = more.filter(x => { const k = x.src.split('?')[0]; if (seen.has(k)) return false; seen.add(k); return true; });
      if (!add.length) { toast('مفيش صور زيادة'); state.imgPage -= 1; }
      else { state.results.images = state.results.images.concat(add); replaceBlock($('#imagesBlock'), imagesHTML()); }
    } catch (_) {
      toast('مش عارف أجيب أكتر — جرّب تاني');
    } finally {
      state.busy = false;
      setStatus(null);
    }
  }

  async function loadMoreFiles() {
    if (state.busy) return;
    state.busy = true;
    setStatus('بحمّل ملفات أكتر…');
    try {
      const q = state.q || $('#q').value.trim();
      const arabic = rawKeywords(q) || q;
      state.filePage += 1;
      const more = await fetchArchive(arabic, state.filePage, detectFormat(q)).catch(() => []);
      const seen = new Set(state.results.files.map(x => x.url));
      const add = more.filter(x => !seen.has(x.url));
      if (!add.length) { toast('مفيش ملفات زيادة'); state.filePage -= 1; }
      else { state.results.files = state.results.files.concat(add); replaceBlock($('#filesBlock'), filesHTML()); }
    } catch (_) {
      toast('مش عارف أجيب أكتر — جرّب تاني');
    } finally {
      state.busy = false;
      setStatus(null);
    }
  }

  /* ============================================================
     الجودات: كشف الملفات المباشرة لكل مقطع
     ============================================================ */
  const fileCache = new Map();

  function resolveFiles(v) {
    if (v.files && v.files.length) return Promise.resolve(v.files);
    if (fileCache.has(v.key)) return fileCache.get(v.key);
    let p = Promise.resolve([]);
    if (v.kind === 'pt') p = resolvePeerTube(v);
    else if (v.kind === 'ia') p = resolveArchive(v);
    else if (v.kind === 'wm') p = resolveWikimedia(v);
    else if (v.kind === 'ep') p = resolveEporner(v);
    else if (v.kind === 'xv') p = resolveXvideos(v);
    else if (v.kind === 'xn') p = resolveXnxx(v);
    const wrapped = p.catch(() => []).then(files => {
      v.files = files || [];
      return v.files;
    });
    fileCache.set(v.key, wrapped);
    return wrapped;
  }

  function withTimeout(promise, ms) {
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => resolve([]), ms);
      promise.then(v => { clearTimeout(t); resolve(v); }, e => { clearTimeout(t); reject(e); });
    });
  }

  /* ============================================================
     المشغّل (جوّه الصفحة) + الجودات + النزول التلقائي
     ============================================================ */
  let curVideoIdx = -1, playerToken = 0;
  let playerFiles = [], playerKind = '', playerQ = 0;
  let stallTimer = null, lastDowngrade = 0;

  const EMBED_QS = {
    yt: [1080, 720, 480, 360, 240],
    dm: [1080, 720, 480, 240],
    ep: [1080, 720, 480, 360, 240],
    xv: [1080, 720, 480, 360, 240],
    xn: [720, 480, 360, 240],
    ph: [1080, 720, 480, 360, 240]
  };

  function buildEmbed(v, q) {
    q = Number(q) || 0;
    if (v.kind === 'yt') {
      const vq = q >= 1080 ? 'hd1080' : q >= 720 ? 'hd720' : q >= 480 ? 'large' : q >= 360 ? 'medium' : 'small';
      return 'https://www.youtube.com/embed/' + v.id + '?autoplay=1&rel=0&modestbranding=1&playsinline=1&vq=' + vq;
    }
    if (v.kind === 'dm') return 'https://www.dailymotion.com/embed/video/' + v.id + '?autoplay=1&quality=' + (q || 720);
    if (v.kind === 'ep') return 'https://www.eporner.com/embed/' + v.id + '/' + (q ? '?quality=' + q : '');
    if (v.kind === 'xv') return 'https://www.xvideos.com/embedframe/' + v.id;
    if (v.kind === 'xn') return 'https://www.xnxx.com/embed/' + v.id;
    if (v.kind === 'ph') return 'https://www.pornhub.com/embed/' + v.id;
    return v.embed || '';
  }

  function syncVideoNav() {
    const modal = $('#videoModal');
    if (!modal || modal.hidden) return;
    const has = state.results.video.length > 1;
    $('#modalPrev').hidden = !has;
    $('#modalNext').hidden = !has;
  }

  function buildNativeOptions(files, curQ) {
    const sel = $('#qualitySwitch');
    let html = '<option value="auto">تلقائي (أسرع تشغيل)</option>';
    files.forEach(f => {
      html += '<option value="' + f.q + '">' + esc(f.label) + (f.size ? ' · ' + fmtSize(f.size) : '') + '</option>';
    });
    sel.innerHTML = html;
    sel.value = curQ ? String(curQ) : 'auto';
  }

  function buildEmbedOptions(v, curQ) {
    const sel = $('#qualitySwitch');
    const qs = EMBED_QS[v.kind] || [];
    let html = '<option value="auto">تلقائي</option>';
    qs.forEach(q => { html += '<option value="' + q + '">' + q + 'p</option>'; });
    sel.innerHTML = html;
    sel.value = curQ ? String(curQ) : 'auto';
  }

  function showLoading(on) {
    const l = $('#playerLoading');
    if (l) l.hidden = !on;
  }

  function startNative(v, files, q) {
    playerKind = 'native';
    playerFiles = files || [];
    const f = q ? (playerFiles.find(x => String(x.q) === String(q)) || pickFile(playerFiles, q)) : pickFile(playerFiles, state.quality);
    if (!f) { startEmbed(v, 0); return; }
    playerQ = f.q;
    buildNativeOptions(playerFiles, f.q);

    const nv = $('#nativePlayer');
    const fr = $('#modalFrame');
    const fw = $('#playerFrameWrap');
    if (fw) fw.classList.remove('embed-pl');
    fr.hidden = true;
    fr.onload = null;
    fr.src = 'about:blank';
    nv.hidden = false;
    nv.preload = 'metadata';
    if (v.thumb) nv.poster = v.thumb;
    nv.src = f.url;
    try { nv.currentTime = 0; } catch (_) { }
    showLoading(true);
    const done = () => showLoading(false);
    nv.addEventListener('loadeddata', done, { once: true });
    nv.addEventListener('canplay', done, { once: true });
    setTimeout(done, 6000);
    const p = nv.play();
    if (p && p.catch) p.catch(() => { });
    if (state.lite) toast('وضع خفيف: بدأت بأخف جودة عشان يشتغل بسرعة');
  }

  function startEmbed(v, q) {
    playerKind = 'embed';
    playerFiles = [];
    playerQ = 0;
    const nv = $('#nativePlayer');
    try { nv.pause(); } catch (_) { }
    nv.hidden = true;
    nv.removeAttribute('src');
    const fr = $('#modalFrame');
    const fw = $('#playerFrameWrap');
    if (fw) fw.classList.add('embed-pl');
    const url = buildEmbed(v, q || (state.quality === 'auto' ? 0 : Number(state.quality)));
    if (!url) {
      $('#playerLoading').innerHTML = 'المصدر ده مش بيسمح بالتشغيل هنا — <a href="' + esc(v.url) + '" target="_blank" rel="noopener">افتحه في تبويب ↗</a>';
      $('#playerLoading').hidden = false;
      return;
    }
    buildEmbedOptions(v, q);
    fr.hidden = false;
    fr.onload = () => showLoading(false);
    fr.src = url;
    showLoading(true);
    setTimeout(() => showLoading(false), 9000);
  }

  function switchNative(v, f) {
    if (!f) return;
    playerQ = f.q;
    const nv = $('#nativePlayer');
    const t = nv.currentTime || 0;
    const wasPlaying = !nv.paused;
    showLoading(true);
    nv.src = f.url;
    nv.load();
    const onMeta = () => {
      nv.removeEventListener('loadedmetadata', onMeta);
      try { nv.currentTime = t; } catch (_) { }
      if (wasPlaying) { const p = nv.play(); if (p && p.catch) p.catch(() => { }); }
      showLoading(false);
    };
    nv.addEventListener('loadedmetadata', onMeta);
    setTimeout(() => showLoading(false), 5000);
  }

  function tryDowngrade() {
    if (playerKind !== 'native' || !playerFiles.length) return;
    if (Date.now() - lastDowngrade < 9000) return;
    const asc = playerFiles.slice().sort((a, b) => (a.q || 0) - (b.q || 0));
    const idx = asc.findIndex(f => String(f.q) === String(playerQ));
    if (idx <= 0) return;
    lastDowngrade = Date.now();
    const lower = asc[Math.max(0, idx - 1)];
    const v = state.results.video[curVideoIdx];
    if (!v || !lower) return;
    toast('النت بطيء شوية — نزّلت الجودة عشان يشتغل بسرعة');
    switchNative(v, lower);
    buildNativeOptions(playerFiles, lower.q);
  }

  async function openPlayer(i) {
    const v = state.results.video[i];
    if (!v) return;
    curVideoIdx = i;
    const token = ++playerToken;
    stopAllPreviews();
    const modal = $('#videoModal');
    modal.hidden = false;
    document.body.style.overflow = 'hidden';
    $('#modalTitle').textContent = v.title || 'تشغيل';
    $('#modalOpen').href = v.url || '#';
    $('#modalMeta').textContent = [v.src, v.qLabel, v.dur, v.views ? fmtViews(v.views) + ' مشاهدة' : ''].filter(Boolean).join(' · ');
    const poster = v.thumb || (v.thumbs && v.thumbs[0]) || '';
    const pimg = $('#playerPoster');
    pimg.hidden = !poster;
    if (poster) pimg.src = poster;
    const nv = $('#nativePlayer');
    try { nv.pause(); } catch (_) { }
    nv.hidden = true;
    nv.removeAttribute('src');
    const fr = $('#modalFrame');
    fr.hidden = true;
    fr.onload = null;
    fr.src = 'about:blank';
    showLoading(true);
    $('#qualitySwitch').innerHTML = '<option value="auto">تلقائي</option>';
    syncVideoNav();

    const needsFiles = ['pt', 'ia', 'wm', 'xv', 'xn', 'ep'].indexOf(v.kind) > -1;
    let files = (v.files && v.files.length) ? v.files : [];
    let pending = null;
    if (!files.length && needsFiles) {
      pending = resolveFiles(v);
      files = await withTimeout(pending, 6000).catch(() => []);
    }
    if (token !== playerToken) return;
    if (files && files.length) { startNative(v, files, 0); return; }
    if (v.kind === 'wm') {
      showLoading(false);
      $('#playerLoading').innerHTML = 'مش عارف أشغّله هنا — <a href="' + esc(v.url) + '" target="_blank" rel="noopener">افتحه في تبويب ↗</a>';
      $('#playerLoading').hidden = false;
      return;
    }
    startEmbed(v, 0);

    /* لو الملف المباشر وصل بعد ما بدأنا بالمشغّل البديل، نعرض عليه التشغيل المباشر */
    if (pending) {
      pending.then((fs) => {
        if (!fs || !fs.length) return;
        if (token !== playerToken) return;
        if (state.results.video[curVideoIdx] !== v) return;
        const sel = $('#qualitySwitch');
        if (!sel || sel.querySelector('option[value="native"]')) return;
        const o = document.createElement('option');
        o.value = 'native';
        o.textContent = '🔁 تشغيل مباشر (بجودات)';
        sel.appendChild(o);
        toast('الملف المباشر جاهز — اختار «تشغيل مباشر» من قايمة الجودة');
      }).catch(() => { });
    }
  }

  function stepPlayer(delta) {
    const list = state.results.video;
    if (!list.length) return;
    const n = curVideoIdx + delta;
    if (n < 0) { toast('دي أول حاجة في القايمة'); return; }
    if (n >= list.length) { toast('دي آخر حاجة في القايمة'); return; }
    openPlayer(n);
  }

  /* ---------------- معاينة ٥ ثواني من نص الفيديو ---------------- */
  let previewStartTimer = null;
  let previewStopTimer = null;

  function stopPreview(card) {
    if (!card) return;
    card.dataset.pv = '0';
    card.classList.remove('pv');
    const vid = card.querySelector('.vprev');
    if (vid) {
      try { vid.pause(); } catch (_) { }
      vid.hidden = true;
      vid.removeAttribute('src');
      try { vid.load(); } catch (_) { }
    }
  }

  function stopAllPreviews() {
    clearTimeout(previewStopTimer);
    clearTimeout(previewStartTimer);
    $$('.vcard').forEach(c => { if (c.dataset.pv === '1') stopPreview(c); });
  }

  async function startPreview(card) {
    if (!card || card.dataset.pv === '1') return;
    const v = state.results.video[Number(card.dataset.i)];
    const vid = card.querySelector('.vprev');
    if (!v || !vid) return;
    stopAllPreviews();
    card.dataset.pv = '1';
    card.classList.add('pv');

    let url = v.preview || '';
    if (!url) {
      const files = await resolveFiles(v).catch(() => []);
      if (card.dataset.pv !== '1') return;
      if (!files.length) { stopPreview(card); return; }
      const f = pickFile(files, '240');
      url = f ? f.url : '';
    }
    if (!url || card.dataset.pv !== '1') { stopPreview(card); return; }

    vid.hidden = false;
    vid.muted = true;
    vid.loop = false;
    vid.preload = 'metadata';
    vid.setAttribute('playsinline', '');
    vid.src = url;
    card.classList.add('pv-load');
    let jumped = false;
    const jumpAndPlay = () => {
      if (jumped) return;
      jumped = true;
      const d = vid.duration || 0;
      try { vid.currentTime = d > 3 ? d / 2 : 0; } catch (_) { }
      const p = vid.play();
      if (p && p.catch) p.catch(() => { });
      setTimeout(() => card.classList.remove('pv-load'), 300);
    };
    const bail = () => { card.classList.remove('pv-load'); stopPreview(card); };
    vid.addEventListener('loadedmetadata', jumpAndPlay, { once: true });
    vid.addEventListener('canplay', jumpAndPlay, { once: true });
    vid.addEventListener('error', bail, { once: true });
    try { vid.load(); } catch (_) { }
    /* النت البطيء: بنجرّب نقفز بدري، ولو مفيش استجابة في ٣.٥ ثانية بنقفل المعاينة بهدوء */
    setTimeout(() => { if (card.dataset.pv === '1') jumpAndPlay(); }, 800);
    setTimeout(() => { if (!jumped && card.dataset.pv === '1') bail(); }, 3500);
    clearTimeout(previewStopTimer);
    previewStopTimer = setTimeout(() => { card.classList.remove('pv-load'); stopPreview(card); }, 6500);
  }

  function closeModals() {
    $('#videoModal').hidden = true;
    $('#lightbox').hidden = true;
    try { $('#nativePlayer').pause(); } catch (_) { }
    const frame = $('#modalFrame');
    frame.onload = null;
    frame.src = 'about:blank';
    $('#lbImg').src = '';
    document.body.style.overflow = '';
    curVideoIdx = -1;
    clearTimeout(stallTimer);
  }

  /* ============================================================
     التنزيل
     ============================================================ */
  function dlUI(show, name, pct) {
    const box = $('#dlBox');
    if (!box) return;
    if (!show) { box.hidden = true; return; }
    box.hidden = false;
    $('#dlName').textContent = name || 'بينزّل…';
    $('#dlPct').textContent = (pct === null || pct === undefined) ? '' : pct + '%';
    $('#dlFill').style.width = (pct === null || pct === undefined) ? '35%' : Math.max(2, Math.min(100, pct)) + '%';
  }

  function saveBlob(blob, name) {
    const a = document.createElement('a');
    const u = URL.createObjectURL(blob);
    a.href = u;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(u); a.remove(); }, 4000);
  }

  async function downloadDirect(url, name) {
    const r = await fetch(url);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const total = Number(r.headers.get('content-length')) || 0;
    const type = r.headers.get('content-type') || 'application/octet-stream';
    if (!r.body) { saveBlob(await r.blob(), name); return; }
    const reader = r.body.getReader();
    const chunks = [];
    let got = 0;
    dlUI(true, name, total ? 0 : null);
    for (; ;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      got += value.length;
      dlUI(true, name, total ? Math.round(got / total * 100) : null);
    }
    dlUI(false);
    saveBlob(new Blob(chunks, { type }), name);
  }

  async function downloadVideo(i, forceQ) {
    const v = state.results.video[i];
    if (!v) return;
    const safe = String(v.title || v.id || 'video').replace(/[\\/:*?"<>|]+/g, '_').trim().slice(0, 70) || 'video';
    let files = [];
    try { files = await withTimeout(resolveFiles(v), 7000); } catch (_) { files = []; }
    if (files && files.length) {
      let wantQ = forceQ;
      if (!wantQ && i === curVideoIdx && playerKind === 'native' && playerQ) wantQ = playerQ;
      let f = null;
      if (wantQ && wantQ !== 'auto') {
        f = files.find(x => String(x.q) === String(wantQ));
        if (!f) {
          const sorted = files.slice().sort((a, b) => Math.abs((a.q || 0) - Number(wantQ)) - Math.abs((b.q || 0) - Number(wantQ)));
          f = sorted[0];
        }
      }
      if (!f) f = files.slice().sort((a, b) => (b.q || 0) - (a.q || 0))[0];
      if (f && f.url) {
        if (!f.size || f.size < 120 * 1024 * 1024) {
          try {
            toast('بدأ التنزيل…');
            await downloadDirect(f.url, safe + '.mp4');
            toast('تم التنزيل ✅');
            return;
          } catch (_) { dlUI(false); }
        }
        window.open(f.url, '_blank', 'noopener');
        toast('فتحتلك الملف مباشر — احفظه من التبويب');
        return;
      }
    }
    const page = v.dlPage || v.url;
    if (page) {
      window.open(page, '_blank', 'noopener');
      toast('فتحتلك صفحة المصدر — اضغط تنزيل واختار الجودة');
    } else {
      toast('المصدر ده مش بيسمح بالتنزيل المباشر');
    }
  }

  /* ============================================================
     المنصات
     ============================================================ */
  const PLATFORMS = [
    { n: 'YouTube', i: '▶️', safe: true, u: q => 'https://www.youtube.com/results?search_query=' + q },
    { n: 'YouTube Shorts', i: '⚡', safe: true, u: q => 'https://www.youtube.com/results?search_query=' + q + '+%23shorts' },
    { n: 'Dailymotion', i: '🎥', safe: true, u: q => 'https://www.dailymotion.com/search/' + q + '/videos' },
    { n: 'PeerTube', i: '🌐', safe: true, u: q => 'https://sepiasearch.org/search?search=' + q },
    { n: 'TikTok', i: '🎵', safe: true, u: q => 'https://www.tiktok.com/search?q=' + q },
    { n: 'Kwai', i: '📱', safe: true, u: q => 'https://www.kwai.com/search?searchKey=' + q },
    { n: 'Likee', i: '✨', safe: true, u: q => 'https://likee.video/search?query=' + q },
    { n: 'Snapchat', i: '👻', safe: true, u: q => 'https://www.snapchat.com/discover?q=' + q },
    { n: 'Triller', i: '📽️', safe: true, u: q => 'https://triller.co/search?q=' + q },
    { n: 'Clapper', i: '🎬', safe: true, u: q => 'https://clapper.app/search?q=' + q },
    { n: 'VK Clips', i: '🔵', safe: true, u: q => 'https://vk.com/clips?q=' + q },
    { n: 'فيسبوك', i: '📘', safe: true, u: q => 'https://www.facebook.com/search/top?q=' + q },
    { n: 'انستجرام', i: '📸', safe: true, u: q => 'https://www.instagram.com/explore/tags/' + q },
    { n: 'X تويتر', i: '✖️', safe: true, u: q => 'https://x.com/search?q=' + q },
    { n: 'ريديت', i: '👽', safe: true, u: q => 'https://www.reddit.com/search/?q=' + q },
    { n: 'تلجرام', i: '✈️', safe: true, u: q => 'https://www.google.com/search?q=site%3At.me+' + q },
    { n: 'Vimeo', i: '🎞️', safe: true, u: q => 'https://vimeo.com/search?q=' + q },
    { n: 'جوجل', i: '🔎', safe: true, u: q => 'https://www.google.com/search?q=' + q },
    { n: 'بينج', i: '🅱️', safe: true, u: q => 'https://www.bing.com/search?q=' + q },
    { n: 'ويكيبيديا', i: '🌍', safe: true, u: q => 'https://ar.wikipedia.org/w/index.php?search=' + q },
    { n: 'Google Books', i: '📚', safe: true, u: q => 'https://www.google.com/search?tbm=bks&q=' + q },
    { n: 'Open Library', i: '📖', safe: true, u: q => 'https://openlibrary.org/search?q=' + q },
    { n: 'Gutenberg', i: '📕', safe: true, u: q => 'https://www.gutenberg.org/ebooks/search/?query=' + q },
    { n: 'Wiki مصدر', i: '📜', safe: true, u: q => 'https://ar.wikisource.org/w/index.php?search=' + q },
    { n: 'أرشيف', i: '🏛️', safe: true, u: q => 'https://archive.org/search?query=' + q },
    { n: 'arXiv', i: '🔬', safe: true, u: q => 'https://arxiv.org/search/?query=' + q + '&searchtype=all' },
    { n: 'PubMed', i: '🧬', safe: true, u: q => 'https://pubmed.ncbi.nlm.nih.gov/?term=' + q },
    { n: 'Goodreads', i: '⭐', safe: true, u: q => 'https://www.goodreads.com/search?q=' + q },
    { n: 'ساوند كلاود', i: '🎧', safe: true, u: q => 'https://soundcloud.com/search?q=' + q },
    { n: 'Eporner', i: '🔞', safe: false, u: q => 'https://www.eporner.com/search/' + q + '/' },
    { n: 'XVIDEOS', i: '🔞', safe: false, u: q => 'https://www.xvideos.com/?k=' + q },
    { n: 'XNXX', i: '🔞', safe: false, u: q => 'https://www.xnxx.com/search/' + q },
    { n: 'Pornhub', i: '🔞', safe: false, u: q => 'https://www.pornhub.com/video/search?search=' + q }
  ];

  function renderPlatforms() {
    const box = $('#platformGrid');
    if (!box) return;
    const q = ($('#q').value || state.q || '').trim();
    const enc = encodeURIComponent(translateQuery(q) || q);
    const list = PLATFORMS.filter(p => p.safe || state.adult);
    box.innerHTML = list.map((p) => {
      const href = p.u(q ? enc : '');
      return '<a class="pcard' + (p.safe ? '' : ' adult') + '" href="' + esc(href) + '" target="_blank" rel="noopener">'
        + '<span class="pico">' + p.i + '</span><span class="pname">' + esc(p.n) + '</span><span class="pgo">↗</span></a>';
    }).join('');
  }

  function openPlatforms() {
    $('#reversePanel').hidden = true;
    $('#platformsPanel').hidden = false;
    renderPlatforms();
    $('#platformsPanel').scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (!($('#q').value || '').trim()) toast('اكتب كلمة في البحث الأول — والمنصات هتفتح عليها');
  }

  /* ============================================================
     اللايت بوكس (الصور)
     ============================================================ */
  let lbIdx = 0;

  function showLb() {
    const list = state.results.images;
    const im = list[lbIdx];
    if (!im) return;
    $('#lbImg').src = im.src;
    $('#lbOpen').href = im.page || im.src;
    $('#lbDl').href = im.src;
    $('#lbCount').textContent = (lbIdx + 1) + ' / ' + list.length;
    $('#lbSrc').textContent = im.host || hostOf(im.src) || '';
  }

  function openLightbox(i) {
    const list = state.results.images;
    if (!list.length) return;
    lbIdx = Math.max(0, Math.min(i, list.length - 1));
    showLb();
    $('#lightbox').hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function stepLb(delta) {
    const n = lbIdx + delta;
    const list = state.results.images;
    if (n < 0 || n >= list.length) return;
    lbIdx = n;
    showLb();
  }

  /* ============================================================
     بحث بالصورة (عكسي)
     ============================================================ */
  function openReverse() {
    $('#reversePanel').hidden = false;
    $$('#tabs .tab').forEach(t => t.classList.toggle('active', t.dataset.type === 'reverse'));
    state.type = 'reverse';
    $('#reversePanel').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function buildReverseLinks(imgUrl) {
    const u = encodeURIComponent(imgUrl);
    const box = $('#revLinks');
    const links = [
      { n: 'Google Lens', h: 'https://lens.google.com/uploadbyurl?url=' + u },
      { n: 'Yandex Images', h: 'https://yandex.com/images/search?rpt=imageview&url=' + u },
      { n: 'TinEye', h: 'https://tineye.com/search?url=' + u },
      { n: 'Bing Visual', h: 'https://www.bing.com/images/searchbyimage/upload?cbir=sbi&imgurl=' + u }
    ];
    box.innerHTML = links.map(l => '<a class="rev-link" href="' + esc(l.h) + '" target="_blank" rel="noopener"><span>' + esc(l.n) + '</span><span>↗</span></a>').join('');
    box.hidden = false;
  }

  function reverseFromURL(url) {
    if (!/^https?:\/\//i.test(url)) { toast('اكتب لينك صحيح يبدأ بـ http'); return; }
    $('#revPreview').innerHTML = '<img src="' + esc(url) + '" alt="معاينة" referrerpolicy="no-referrer">';
    $('#revPreview').hidden = false;
    buildReverseLinks(url);
    const note = $('#revNote');
    note.textContent = 'اختار محرك من اللي فوق — هيفتح بنفس اللينك ويدوّر على الصورة في كل المواقع.';
    note.hidden = false;
  }

  function reverseFromFile(file) {
    const obj = URL.createObjectURL(file);
    $('#revPreview').innerHTML = '<img src="' + obj + '" alt="معاينة">';
    $('#revPreview').hidden = false;
    const box = $('#revLinks');
    const links = [
      { n: 'Google Lens', h: 'https://lens.google.com/' },
      { n: 'Yandex Images', h: 'https://yandex.com/images/' },
      { n: 'TinEye', h: 'https://tineye.com/' },
      { n: 'Bing Visual', h: 'https://www.bing.com/images/search?view=searchbyimage&iss=sbiupload' }
    ];
    box.innerHTML = links.map(l => '<a class="rev-link" href="' + esc(l.h) + '" target="_blank" rel="noopener"><span>' + esc(l.n) + '</span><span>↗</span></a>').join('');
    box.hidden = false;
    const note = $('#revNote');
    note.textContent = 'الصورة أهو جاهزة — افتح أي محرك من فوق وارفع الصورة اللي اخترتها.';
    note.hidden = false;
  }

  /* ============================================================
     شريط الخيارات
     ============================================================ */
  function updateOptsNote() {
    const note = $('#optsNote');
    if (!note) return;
    const parts = [];
    parts.push('الجودة: ' + (state.quality === 'auto' ? 'تلقائي' : state.quality + 'p'));
    parts.push('يوتيوب: ' + (state.yt ? 'شغال' : 'مقفول'));
    if (state.lite) parts.push('وضع خفيف');
    if (isSlowNet()) parts.push('النت بطيء — هبدأ بجودة أخف');
    note.textContent = parts.join(' · ');
  }

  /* ============================================================
     الأحداث
     ============================================================ */
  function init() {
    /* 18+ */
    const at = $('#adultToggle');
    const syncAdult = () => {
      at.classList.toggle('on', state.adult);
      at.setAttribute('aria-checked', String(state.adult));
      const lbl = at.querySelector('.switch-label');
      if (lbl) lbl.textContent = state.adult ? '18+' : 'آمن';
    };
    syncAdult();
    at.onclick = () => {
      state.adult = !state.adult;
      localStorage.setItem('ed_adult', state.adult ? '1' : '0');
      syncAdult();
      updateOptsNote();
      toast(state.adult ? 'مصادر البالغين مفتوحة' : 'وضع آمن — مصادر البالغين مقفولة');
      if (state.q && state.type !== 'reverse') runSearch(state.q, state.type === 'auto' ? null : state.type);
    };

    /* الجودة */
    const qs = $('#qualitySel');
    qs.value = state.quality;
    qs.onchange = () => {
      state.quality = qs.value;
      localStorage.setItem('ed_q', state.quality);
      updateOptsNote();
      toast('الجودة: ' + (state.quality === 'auto' ? 'تلقائي' : state.quality + 'p'));
    };

    /* يوتيوب ON/OFF */
    const yt = $('#ytToggle');
    const syncYt = () => yt.setAttribute('aria-pressed', String(state.yt));
    syncYt();
    yt.onclick = () => {
      state.yt = !state.yt;
      localStorage.setItem('ed_yt', state.yt ? '1' : '0');
      syncYt();
      updateOptsNote();
      toast(state.yt ? 'بحث يوتيوب اتفعّل ▶️' : 'بحث يوتيوب اتقفل');
      if (state.q) runSearch(state.q, state.type === 'auto' ? null : state.type);
    };

    /* وضع خفيف */
    const lite = $('#liteToggle');
    const syncLite = () => lite.setAttribute('aria-pressed', String(state.lite));
    syncLite();
    lite.onclick = () => {
      state.lite = !state.lite;
      localStorage.setItem('ed_lite', state.lite ? '1' : '0');
      syncLite();
      updateOptsNote();
      toast(state.lite ? 'وضع خفيف: جودة أقل ونتايج أقل عشان النت البطيء' : 'الوضع العادي رجع');
      if (state.q) runSearch(state.q, state.type === 'auto' ? null : state.type);
    };

    updateOptsNote();

    /* الفورم */
    const form = $('#searchForm'), input = $('#q'), clearBtn = $('#clearBtn');
    form.onsubmit = (e) => {
      e.preventDefault();
      const q = input.value.trim();
      if (!q) return;
      state.q = q;
      if (state.type === 'reverse') {
        if (/^https?:\/\//i.test(q)) reverseFromURL(q);
        else { $('#reversePanel').hidden = false; toast('في البحث بالصورة ارفع صورة أو حط لينك'); }
        return;
      }
      runSearch(q, state.type === 'auto' ? null : state.type);
    };
    input.oninput = () => { clearBtn.hidden = !input.value; };
    clearBtn.onclick = () => { input.value = ''; clearBtn.hidden = true; input.focus(); };

    /* التابات */
    $$('#tabs .tab').forEach(tab => {
      tab.onclick = () => {
        $$('#tabs .tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        state.type = tab.dataset.type;
        if (state.type === 'reverse') { openReverse(); return; }
        $('#reversePanel').hidden = true;
        if (state.type === 'platforms') {
          $('#results').innerHTML = '';
          setStatus(null);
          openPlatforms();
          return;
        }
        $('#platformsPanel').hidden = true;
        if (input.value.trim()) { state.q = input.value.trim(); runSearch(state.q, state.type === 'auto' ? null : state.type); }
      };
    });

    /* الاقتراحات */
    $('#chips').onclick = (e) => {
      const c = e.target.closest('.chip');
      if (!c) return;
      input.value = c.dataset.q;
      clearBtn.hidden = false;
      state.q = c.dataset.q;
      const autoTab = $('#tabs .tab[data-type="auto"]');
      if (autoTab) { $$('#tabs .tab').forEach(t => t.classList.remove('active')); autoTab.classList.add('active'); }
      state.type = 'auto';
      $('#reversePanel').hidden = true;
      runSearch(state.q, null);
    };

    /* نتايج: تشغيل / معاينة / تنزيل / مزيد */
    const res = resultsEl();
    res.addEventListener('click', (e) => {
      const peek = e.target.closest('[data-peek]');
      if (peek) {
        e.preventDefault();
        e.stopPropagation();
        const card = peek.closest('.vcard');
        if (card && card.dataset.pv === '1') stopPreview(card);
        else startPreview(card);
        return;
      }
      const dlb = e.target.closest('[data-dl]');
      if (dlb) { e.preventDefault(); e.stopPropagation(); downloadVideo(Number(dlb.dataset.dl)); return; }
      const vc = e.target.closest('.vcard');
      if (vc) { stopAllPreviews(); openPlayer(Number(vc.dataset.i)); return; }
      const ic = e.target.closest('.icard');
      if (ic) { openLightbox(Number(ic.dataset.i)); return; }
      if (e.target.closest('#moreVideos')) { loadMoreVideos(); return; }
      if (e.target.closest('#moreImages')) { loadMoreImages(); return; }
      if (e.target.closest('#moreFiles')) { loadMoreFiles(); return; }
    });

    res.addEventListener('pointerover', (e) => {
      if (e.pointerType === 'touch') return;
      const card = e.target.closest('.vcard');
      if (!card) return;
      if (state.lite) return;
      clearTimeout(previewStartTimer);
      previewStartTimer = setTimeout(() => startPreview(card), 380);
    });
    res.addEventListener('pointerout', (e) => {
      const card = e.target.closest('.vcard');
      if (!card) return;
      if (card.contains(e.relatedTarget)) return;
      clearTimeout(previewStartTimer);
      if (card.dataset.pv === '1') stopPreview(card);
    });
    window.addEventListener('scroll', () => {
      $$('.vcard').forEach(c => {
        if (c.dataset.pv !== '1') return;
        const r = c.getBoundingClientRect();
        if (r.bottom < -40 || r.top > window.innerHeight + 40) stopPreview(c);
      });
    }, { passive: true });

    /* المودالات */
    document.addEventListener('click', (e) => {
      if (e.target.closest('[data-close]')) closeModals();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeModals();
        $('#historyDrawer').hidden = true;
        stopAllPreviews();
      } else if (!$('#videoModal').hidden) {
        if (e.key === 'ArrowLeft') stepPlayer(1);
        if (e.key === 'ArrowRight') stepPlayer(-1);
      } else if (!$('#lightbox').hidden) {
        if (e.key === 'ArrowLeft') stepLb(1);
        if (e.key === 'ArrowRight') stepLb(-1);
      }
    });

    $('#modalDl').onclick = () => downloadVideo(curVideoIdx, (playerKind === 'native' && playerQ) ? playerQ : 0);
    $('#modalPrev').onclick = () => stepPlayer(-1);
    $('#modalNext').onclick = () => stepPlayer(1);
    $('#lbPrev').onclick = () => stepLb(-1);
    $('#lbNext').onclick = () => stepLb(1);

    $('#qualitySwitch').onchange = () => {
      const v = state.results.video[curVideoIdx];
      if (!v) return;
      const val = $('#qualitySwitch').value;
      if (val === 'native' && v.files && v.files.length) { startNative(v, v.files, 0); return; }
      if (playerKind === 'native' && playerFiles.length) {
        const f = val === 'auto' ? pickFile(playerFiles, state.quality) : (playerFiles.find(x => String(x.q) === val) || pickFile(playerFiles, val));
        if (f) switchNative(v, f);
        return;
      }
      startEmbed(v, val === 'auto' ? 0 : Number(val) || 0);
    };

    /* المشغّل: توقّف مفاجئ → جودة أقل */
    const nv = $('#nativePlayer');
    nv.addEventListener('waiting', () => {
      clearTimeout(stallTimer);
      stallTimer = setTimeout(() => tryDowngrade(), 2600);
    });
    nv.addEventListener('playing', () => clearTimeout(stallTimer));
    nv.addEventListener('error', () => {
      if (playerKind !== 'native') return;
      const v = state.results.video[curVideoIdx];
      if (v && (v.embed || v.kind === 'yp')) {
        toast('المصدر المباشر مش راضي — بفتح المشغّل البديل');
        startEmbed(v, playerQ);
      }
    });

    /* سحب/لمس للايت بوكس */
    let tsX = 0;
    $('#lightbox').addEventListener('touchstart', e => { tsX = e.touches[0].clientX; }, { passive: true });
    $('#lightbox').addEventListener('touchend', e => {
      const dx = e.changedTouches[0].clientX - tsX;
      if (Math.abs(dx) > 50) stepLb(dx > 0 ? -1 : 1);
    }, { passive: true });

    /* البحث بالصورة */
    $('#drop').onclick = () => $('#fileInput').click();
    $('#fileInput').onchange = (e) => {
      const f = e.target.files && e.target.files[0];
      if (f) reverseFromFile(f);
    };
    const drop = $('#drop');
    ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('drag'); }));
    ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('drag'); }));
    drop.addEventListener('drop', e => {
      const f = e.dataTransfer.files && e.dataTransfer.files[0];
      if (f && /^image\//.test(f.type)) reverseFromFile(f);
    });
    $('#revGo').onclick = () => reverseFromURL($('#imgUrl').value.trim());
    $('#imgUrl').addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); reverseFromURL($('#imgUrl').value.trim()); }
    });

    /* السجل */
    $('#historyBtn').onclick = () => { renderHistory(); $('#historyDrawer').hidden = false; };
    $('#historyDrawer').addEventListener('click', (e) => {
      if (e.target.closest('[data-close]') || e.target.classList.contains('drawer-backdrop')) {
        $('#historyDrawer').hidden = true; return;
      }
      const del = e.target.closest('[data-del]');
      if (del) {
        e.stopPropagation();
        let h = JSON.parse(localStorage.getItem('ed_hist') || '[]');
        h = h.filter(x => x !== del.dataset.del);
        localStorage.setItem('ed_hist', JSON.stringify(h));
        renderHistory();
        return;
      }
      const li = e.target.closest('[data-h]');
      if (li) {
        $('#historyDrawer').hidden = true;
        input.value = li.dataset.h;
        state.q = li.dataset.h;
        runSearch(state.q, null);
      }
    });

    /* لينك البحث */
    const p = new URLSearchParams(location.search);
    const qp = p.get('q'), tp = p.get('t');
    if (tp && ['video', 'images', 'text', 'files', 'reverse', 'platforms'].indexOf(tp) > -1) {
      state.type = tp;
      $$('#tabs .tab').forEach(t => t.classList.toggle('active', t.dataset.type === tp));
      if (tp === 'reverse') openReverse();
      if (tp === 'platforms') openPlatforms();
    }
    if (qp) {
      input.value = qp;
      clearBtn.hidden = false;
      state.q = qp;
      if (tp !== 'reverse' && tp !== 'platforms') runSearch(qp, tp && tp !== 'auto' ? tp : null);
      else if (tp === 'platforms') renderPlatforms();
    }
  }

  /* نقطة تشخيص صغيرة (مش مؤثرة على الاستخدام) */
  window.Edman = {
    state, resolveFiles, openPlayer, mergeVideos, runSearch, downloadVideo, translateQuery,
    getPlayer: () => ({ kind: playerKind, files: playerFiles, q: playerQ, idx: curVideoIdx }),
    rerenderVideos: () => { const el = $('#videoBlock'); if (el) replaceBlock(el, videosHTML()); },
    setState: (patch) => { Object.assign(state, patch || {}); }
  };

  document.addEventListener('DOMContentLoaded', init);
})();
