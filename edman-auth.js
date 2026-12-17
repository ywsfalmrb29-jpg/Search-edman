/* ============================================================
   Edman v9 — تسجيل الدخول + الحساب + رمز قفل قسم الكبار
   (حساب محلي على الجهاز: localStorage — من غير سيرفر)
   ============================================================ */
(() => {
  'use strict';
  const LS = window.localStorage;
  const K_USERS = 'ed_users';
  const K_SESS = 'ed_session';
  const DAY = 86400000;

  const $ = (s, r = document) => r.querySelector(s);

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function readJSON(k, def) {
    try { const v = JSON.parse(LS.getItem(k)); return v == null ? def : v; } catch (_) { return def; }
  }
  function writeJSON(k, v) { try { LS.setItem(k, JSON.stringify(v)); } catch (_) { } }

  async function sha(txt) {
    const s = String(txt || '');
    try {
      if (window.crypto && crypto.subtle) {
        const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('edman::' + s));
        return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
      }
    } catch (_) { }
    /* بديل بسيط لو crypto.subtle مش متاحة */
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
    return 'x' + h.toString(16) + '_' + s.length;
  }

  /* ---------------- المستخدمون والجلسة ---------------- */
  function users() { return readJSON(K_USERS, {}); }

  function sessionUser() {
    const s = readJSON(K_SESS, null);
    if (!s || !s.u) return null;
    if (s.exp && Date.now() > s.exp) { LS.removeItem(K_SESS); return null; }
    const u = users()[s.u];
    if (!u) { LS.removeItem(K_SESS); return null; }
    return u;
  }

  function saveSession(u, remember) {
    writeJSON(K_SESS, { u: u.u, exp: Date.now() + (remember === false ? 1 : 30) * DAY });
  }

  function logout() {
    LS.removeItem(K_SESS);
    document.dispatchEvent(new CustomEvent('edman:logout'));
    location.reload();
  }

  /* ---------------- رمز قفل 18+ ---------------- */
  const pinKey = (u) => 'ed_pin_' + (u || '_');

  function currentUser() { return sessionUser(); }

  function hasPin(u) {
    const usr = u || (currentUser() || {}).u;
    if (!usr) return false;
    return !!LS.getItem(pinKey(usr));
  }

  async function setPin(u, pin) {
    if (!u) return false;
    if (!pin) { LS.removeItem(pinKey(u)); return true; }
    if (!/^\d{4,8}$/.test(pin)) return false;
    LS.setItem(pinKey(u), await sha(pin));
    return true;
  }

  async function checkPin(u, pin) {
    if (!u) return false;
    const h = LS.getItem(pinKey(u));
    if (!h) return true;
    return (await sha(pin)) === h;
  }

  /* ---------------- مودالات عامة ---------------- */
  function buildModal(id, html) {
    let m = document.getElementById(id);
    if (m) { m.innerHTML = html; return m; }
    m = document.createElement('div');
    m.id = id;
    m.className = 'ed-modal';
    m.innerHTML = html;
    document.body.appendChild(m);
    m.addEventListener('click', (e) => { if (e.target.classList.contains('ed-back')) m.hidden = true; });
    return m;
  }

  /* نافذة إدخال رمز — ترجع Promise<boolean> */
  function askPin(opts) {
    opts = opts || {};
    const title = opts.title || 'اكتب رمز قسم الكبار';
    const sub = opts.sub || 'القسم ده مقفول برمز من إعدادات حسابك.';
    return new Promise((resolve) => {
      const m = buildModal('edPinModal', ''
        + '<div class="ed-back"></div>'
        + '<div class="ed-card">'
        + '  <h3>🔒 ' + esc(title) + '</h3>'
        + '  <p class="ed-sub">' + esc(sub) + '</p>'
        + '  <input id="edPinInput" class="ed-input" type="password" inputmode="numeric" maxlength="8" placeholder="••••" autocomplete="off" style="text-align:center;letter-spacing:.4em;font-size:1.3rem">'
        + '  <p class="auth-err" id="edPinErr"></p>'
        + '  <div class="ed-actions">'
        + '    <button type="button" class="ed-btn" id="edPinCancel">إلغاء</button>'
        + '    <button type="button" class="ed-btn primary" id="edPinOk">تأكيد</button>'
        + '  </div>'
        + '</div>');
      m.hidden = false;
      const inp = $('#edPinInput', m);
      const err = $('#edPinErr', m);
      const close = (val) => { m.hidden = true; resolve(val); };
      $('#edPinCancel', m).onclick = () => close(false);
      const submit = async () => {
        const pin = (inp.value || '').trim();
        if (!/^\d{4,8}$/.test(pin)) { err.textContent = 'الرمز ٤ لـ ٨ أرقام'; return; }
        const ok = await checkPin(currentUser().u, pin);
        if (!ok) { err.textContent = 'الرمز غلط — جرّب تاني'; inp.value = ''; inp.focus(); return; }
        close(true);
      };
      $('#edPinOk', m).onclick = submit;
      inp.onkeydown = (e) => { if (e.key === 'Enter') submit(); };
      setTimeout(() => inp.focus(), 60);
    });
  }

  /* ---------------- شريحة المستخدم ---------------- */
  function buildChip() {
    const u = currentUser();
    const actions = $('.top-actions');
    if (!actions) return;
    let chip = $('#edUserChip');
    if (!u) { if (chip) chip.remove(); return; }
    if (!chip) {
      chip = document.createElement('button');
      chip.id = 'edUserChip';
      chip.type = 'button';
      chip.className = 'user-chip';
      chip.title = 'حسابك وإعداداتك';
      actions.insertBefore(chip, actions.firstChild);
      chip.onclick = openSettings;
    }
    const initial = (u.n || u.u || '?').trim().charAt(0).toUpperCase();
    chip.innerHTML = '<span class="avatar">' + esc(initial) + '</span><span class="uname">' + esc(u.n || u.u) + '</span>';
  }

  /* ---------------- الإعدادات ---------------- */
  function openSettings() {
    const u = currentUser();
    if (!u) return;
    const pinOn = hasPin(u.u);
    const m = buildModal('edSetModal', ''
      + '<div class="ed-back"></div>'
      + '<div class="ed-card">'
      + '  <h3>حسابك</h3>'
      + '  <p class="ed-sub">' + esc(u.n || u.u) + ' · @' + esc(u.u) + '</p>'
      + '  <div class="ed-row"><span>رمز قفل قسم الكبار (18+)</span><span class="ed-badge-pin' + (pinOn ? '' : ' off') + '">' + (pinOn ? 'مفعّل' : 'مقفول') + '</span></div>'
      + '  <p class="ed-hint">لو فعّلت الرمز، قسم الكبار مش هيفتح غير لما تكتبه.</p>'
      + '  <div class="ed-actions">'
      + '    <button type="button" class="ed-btn primary" id="edSetPin">' + (pinOn ? 'تغيير الرمز' : 'تفعيل الرمز') + '</button>'
      + (pinOn ? '    <button type="button" class="ed-btn danger" id="edDelPin">إلغاء الرمز</button>' : '')
      + '  </div>'
      + '  <div class="ed-actions">'
      + '    <button type="button" class="ed-btn" id="edLogout">تسجيل الخروج</button>'
      + '    <button type="button" class="ed-btn" id="edCloseSet">إغلاق</button>'
      + '  </div>'
      + '</div>');
    m.hidden = false;
    $('#edCloseSet', m).onclick = () => { m.hidden = true; };
    $('#edLogout', m).onclick = () => { m.hidden = true; logout(); };
    $('#edSetPin', m).onclick = () => { m.hidden = true; askNewPin(); };
    const del = $('#edDelPin', m);
    if (del) del.onclick = async () => {
      m.hidden = true;
      const ok = await askPin({ title: 'اكتب الرمز الحالي', sub: 'عشان نلغي قفل قسم الكبار.' });
      if (!ok) return;
      await setPin(u.u, '');
      toast('اتلغى رمز قفل قسم الكبار');
      buildChip();
    };
  }

  function askNewPin() {
    const u = currentUser();
    if (!u) return;
    const m = buildModal('edNewPinModal', ''
      + '<div class="ed-back"></div>'
      + '<div class="ed-card">'
      + '  <h3>🔐 رمز قفل قسم الكبار</h3>'
      + '  <p class="ed-sub">اكتب رمز من ٤ لـ ٨ أرقام. هتكتبه كل مرة تفتح فيها القسم.</p>'
      + '  <input id="edNewPin1" class="ed-input" type="password" inputmode="numeric" maxlength="8" placeholder="الرمز الجديد" autocomplete="off" style="text-align:center;letter-spacing:.35em;font-size:1.15rem;margin-bottom:.5rem">'
      + '  <input id="edNewPin2" class="ed-input" type="password" inputmode="numeric" maxlength="8" placeholder="تأكيد الرمز" autocomplete="off" style="text-align:center;letter-spacing:.35em;font-size:1.15rem">'
      + '  <p class="auth-err" id="edNewPinErr"></p>'
      + '  <div class="ed-actions">'
      + '    <button type="button" class="ed-btn" id="edNewPinCancel">إلغاء</button>'
      + '    <button type="button" class="ed-btn primary" id="edNewPinOk">حفظ</button>'
      + '  </div>'
      + '</div>');
    m.hidden = false;
    const p1 = $('#edNewPin1', m), p2 = $('#edNewPin2', m), err = $('#edNewPinErr', m);
    $('#edNewPinCancel', m).onclick = () => { m.hidden = true; };
    $('#edNewPinOk', m).onclick = async () => {
      const a = (p1.value || '').trim(), b = (p2.value || '').trim();
      if (!/^\d{4,8}$/.test(a)) { err.textContent = 'الرمز لازم يكون ٤ لـ ٨ أرقام'; return; }
      if (a !== b) { err.textContent = 'الرمزين مش زي بعض'; return; }
      await setPin(u.u, a);
      m.hidden = true;
      toast('تم حفظ رمز قفل قسم الكبار ✅');
      buildChip();
    };
    setTimeout(() => p1.focus(), 60);
  }

  /* ---------------- بوابة تسجيل الدخول ---------------- */
  function buildGate() {
    if ($('#authGate')) return;
    const g = document.createElement('div');
    g.id = 'authGate';
    g.hidden = true;
    g.innerHTML = ''
      + '<div class="auth-card" role="dialog" aria-modal="true" aria-labelledby="authTitle">'
      + '  <div class="auth-brand">'
      + '    <span class="lg">E</span>'
      + '    <div><b id="authTitle">Edman</b><small>سجّل دخولك وكمّل البحث</small></div>'
      + '  </div>'
      + '  <div class="auth-tabs">'
      + '    <button type="button" data-auth-tab="login" class="on">تسجيل الدخول</button>'
      + '    <button type="button" data-auth-tab="signup">حساب جديد</button>'
      + '  </div>'
      + '  <form id="authForm" autocomplete="on">'
      + '    <div class="auth-field" id="authNameWrap" hidden>'
      + '      <label for="authName">الاسم (اختياري)</label>'
      + '      <input id="authName" type="text" placeholder="الاسم اللي يظهر في حسابك" maxlength="30">'
      + '    </div>'
      + '    <div class="auth-field">'
      + '      <label for="authUser">اسم المستخدم</label>'
      + '      <input id="authUser" type="text" required minlength="3" maxlength="20" placeholder="مثال: edman_7" autocomplete="username" spellcheck="false" autocapitalize="none">'
      + '    </div>'
      + '    <div class="auth-field">'
      + '      <label for="authPass">كلمة السر</label>'
      + '      <input id="authPass" type="password" required minlength="4" placeholder="٤ أحرف على الأقل" autocomplete="current-password">'
      + '    </div>'
      + '    <div class="auth-field" id="authPass2Wrap" hidden>'
      + '      <label for="authPass2">تأكيد كلمة السر</label>'
      + '      <input id="authPass2" type="password" placeholder="اكتبها تاني" autocomplete="new-password">'
      + '    </div>'
      + '    <p class="auth-err" id="authErr"></p>'
      + '    <button class="auth-submit" id="authSubmit" type="submit">دخول</button>'
      + '  </form>'
      + '  <p class="auth-note">حسابك محفوظ على جهازك بس — <b>مفيش بيانات بتتبعت لأي مكان</b>.</p>'
      + '</div>';
    document.body.appendChild(g);

    let mode = 'login';
    const tabs = g.querySelectorAll('[data-auth-tab]');
    const form = $('#authForm', g);
    const nameWrap = $('#authNameWrap', g), pass2Wrap = $('#authPass2Wrap', g);
    const err = $('#authErr', g), submit = $('#authSubmit', g);
    const pass = $('#authPass', g), pass2 = $('#authPass2', g);

    const setMode = (m) => {
      mode = m;
      tabs.forEach(t => t.classList.toggle('on', t.dataset.authTab === m));
      nameWrap.hidden = m !== 'signup';
      pass2Wrap.hidden = m !== 'signup';
      pass2.required = m === 'signup';
      submit.textContent = m === 'signup' ? 'إنشاء الحساب' : 'دخول';
      pass.autocomplete = m === 'signup' ? 'new-password' : 'current-password';
      err.textContent = '';
    };
    tabs.forEach(t => t.addEventListener('click', () => setMode(t.dataset.authTab)));

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      err.textContent = '';
      const un = ($('#authUser', g).value || '').trim().toLowerCase();
      const pw = (pass.value || '');
      const nm = ($('#authName', g).value || '').trim();
      if (!/^[a-z0-9._-]{3,20}$/.test(un)) { err.textContent = 'اسم المستخدم: ٣ لـ ٢٠ حرف إنجليزي/أرقام/_ . -'; return; }
      if (pw.length < 4) { err.textContent = 'كلمة السر ٤ أحرف على الأقل'; return; }

      const all = users();
      submit.disabled = true;

      if (mode === 'signup') {
        if (all[un]) { err.textContent = 'اسم المستخدم ده متاخد — جرّب اسم تاني'; submit.disabled = false; return; }
        if ((pass2.value || '') !== pw) { err.textContent = 'كلمتين السر مش زي بعض'; submit.disabled = false; return; }
        all[un] = { u: un, n: nm || un, p: await sha(pw), c: Date.now() };
        writeJSON(K_USERS, all);
        saveSession(all[un], true);
      } else {
        const usr = all[un];
        if (!usr || usr.p !== await sha(pw)) { err.textContent = 'اسم المستخدم أو كلمة السر غلط'; submit.disabled = false; return; }
        saveSession(usr, true);
      }
      submit.disabled = false;
      g.hidden = true;
      buildChip();
      document.dispatchEvent(new CustomEvent('edman:auth', { detail: currentUser() }));
      toast(mode === 'signup' ? 'اتعمل حسابك يا ' + (nm || un) + ' ✅' : 'أهلاً بيك تاني 👋');
    });
  }

  let toastTimer;
  function toast(msg) {
    const t = $('#toast');
    if (!t) return;
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (t.hidden = true), 2800);
  }

  function showGate() {
    buildGate();
    const g = $('#authGate');
    g.hidden = false;
    setTimeout(() => { const i = $('#authUser', g); if (i) i.focus(); }, 80);
  }

  function init() {
    buildGate();
    buildChip();
    if (!sessionUser()) showGate();
    document.addEventListener('edman:auth', buildChip);
    /* أي عنصر عليه data-auth-required يفتح البوابة لو مش داخل */
    document.addEventListener('click', (e) => {
      const el = e.target.closest && e.target.closest('[data-auth-required]');
      if (el && !sessionUser()) { e.preventDefault(); e.stopPropagation(); showGate(); }
    }, true);
  }

  window.EdmanAuth = {
    current: currentUser,
    logout,
    showGate,
    hasPin,
    setPin,
    checkPin,
    askPin,
    openSettings,
    toast
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
