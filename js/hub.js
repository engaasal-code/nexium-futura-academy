/* =====================================================================
   لوحة شركاتي (hub.html)
   ---------------------------------------------------------------------
   • دخول واحد (حساب الرئيس التنفيذي في Supabase + كود التحقق بخطوتين لو مفعّل).
   • كارت لكل شركة فيه كل صفحاتها (الموقع، الإدارة، المدرس، العميل…) + فتح ومشاركة ونسخ.
   • تقدر تضيف/تعدّل/تحذف/ترتّب الشركات واللينكات من اللوحة نفسها.
   • البيانات محفوظة في جدول hub في Supabase (شغّل supabase/hub.sql مرة واحدة).
     لو الجدول لسه مش موجود، اللوحة بتشتغل وبتحفظ على الجهاز ده بس لحد ما تشغّله.
   ===================================================================== */
(() => {
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const safeUrl = u => { try { const x = new URL(String(u || '').trim()); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch (e) { return ''; } };
const safeImgUrl = u => { const s = String(u || '').trim(); if (/^assets\/[\w./-]+$/.test(s)) return s; if (/^data:image\/(png|webp|jpeg|gif);base64,[A-Za-z0-9+/=]+$/.test(s) && s.length < 400000) return s; return safeUrl(s); };
const isDark = () => document.documentElement.getAttribute('data-theme') === 'dark';
const LIVE_OK = typeof supabase !== 'undefined' && typeof SUPABASE_URL !== 'undefined' && SUPABASE_URL && SUPABASE_ANON_KEY;
const sb = LIVE_OK ? supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true, autoRefreshToken: true } }) : null;
const BASE = location.origin + location.pathname.replace(/hub\.html$/, '');
const LOCAL_KEY = 'nexium_hub_local';

/* ---------- أيقونات ---------- */
const IC = {
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  shield: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
  cap: '<path d="m2 9 10-5 10 5-10 5z"/><path d="M6 11v5c3 2 9 2 12 0v-5M22 9v6"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.7-3.5 3.2-5.5 6.5-5.5s5.8 2 6.5 5.5"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c2 .7 3.2 2.5 3.5 5.2"/>',
  cart: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M3 4h2l2.4 11h11l2-8H6.2"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  megaphone: '<path d="M3 11v2a1 1 0 0 0 1 1h3l6 4V6L7 10H4a1 1 0 0 0-1 1zM16 8a5 5 0 0 1 0 8M19 5a9 9 0 0 1 0 14"/>',
  brief: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  doc: '<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"/><path d="M14 3v5h5M8 13h8M8 17h5"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  link: '<path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/>',
  // أدوات
  ext: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  share: '<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="m8.2 10.8 7.6-4.6M8.2 13.2l7.6 4.6"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  up: '<path d="m6 15 6-6 6 6"/>', down: '<path d="m6 9 6 6 6-6"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  logout: '<path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 16l-4-4 4-4M6 12h10"/>',
};
const icon = (n, s = 18) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${IC[n] || IC.link}</svg>`;
const LINK_ICONS = [['globe', 'موقع'], ['shield', 'إدارة'], ['cap', 'مدرس'], ['user', 'طالب / عميل'], ['users', 'فريق'], ['cart', 'متجر'], ['chart', 'تقارير'], ['megaphone', 'تسويق'], ['brief', 'شغل'], ['mail', 'إيميل'], ['doc', 'ملفات'], ['gear', 'إعدادات'], ['link', 'لينك']];
const COLORS = ['#0B2463', '#1F3F8F', '#2F6FDB', '#1F9D6B', '#0E7C86', '#7B3FA0', '#C2185B', '#D64545', '#E07A1F', '#A67812', '#3A4766', '#111111'];

/* ---------- البيانات ---------- */
const defaults = () => ({
  companies: [{
    id: 'nexium', name: 'NEXIUM FUTURA ACADEMY', desc: 'منصة تعليمية أونلاين', color: '#0B2463', logo: 'assets/emblem-light.webp', logoDark: 'assets/emblem-dark.webp',
    links: [
      { label: 'الموقع (الصفحة الرئيسية)', url: BASE + '#site', icon: 'globe' },
      { label: 'لوحة الإدارة', url: BASE + '#admin', icon: 'shield' },
      { label: 'بوابة المدرس', url: BASE + '#teacher', icon: 'cap' },
      { label: 'دخول الطالب / ولي الأمر', url: BASE + '#login', icon: 'user' },
    ],
  }],
});
// شركات بتتضاف تلقائياً للوحة لو مش موجودة (ولو حذفتها مش بترجع تاني)
const SEEDS = [
  { id: 'nexora360', name: 'NEXORA 360', desc: 'Marketing • Media • AI Solutions', color: '#2F6FDB', logo: 'https://engaasal-code.github.io/nexora-360/assets/logo.png',
    links: [
      { label: 'الموقع (الصفحة الرئيسية)', url: 'https://engaasal-code.github.io/nexora-360/', icon: 'globe' },
      { label: 'لوحة الإدارة', url: 'https://engaasal-code.github.io/nexora-360/#admin', icon: 'shield' },
      { label: 'صفحة العملاء', url: 'https://engaasal-code.github.io/nexora-360/#clients', icon: 'users' },
    ] },
];
function applySeeds(d) { let changed = false; d.removedSeeds = d.removedSeeds || []; SEEDS.forEach(x => { if (!d.companies.some(c => c.id === x.id) && !d.removedSeeds.includes(x.id)) { d.companies.push(JSON.parse(JSON.stringify(x))); changed = true; } }); return changed; }
const S = { user: null, data: null, mode: 'live', q: '', saving: false, err: '' };

/* ---------- أدوات الواجهة ---------- */
function toast(msg, kind = '') { let c = $('.toasts'); if (!c) { c = document.createElement('div'); c.className = 'toasts'; document.body.appendChild(c); } const t = document.createElement('div'); t.className = 'toast ' + kind; t.textContent = msg; c.appendChild(t); setTimeout(() => t.remove(), 3200); }
function modal(title, body, foot) {
  closeModal(); const el = document.createElement('div'); el.className = 'ov'; el.id = 'ov';
  el.innerHTML = `<div class="modal" role="dialog"><div class="modal-h"><h3>${title}</h3><button class="ib sm" data-act="close" aria-label="إغلاق">${icon('x')}</button></div><div class="modal-b">${body}</div>${foot ? `<div class="modal-f">${foot}</div>` : ''}</div>`;
  el.addEventListener('mousedown', e => { if (e.target === el) closeModal(); });
  document.body.appendChild(el);
}
function closeModal() { const o = $('#ov'); if (o) o.remove(); }
function toggleTheme() { const d = !isDark(); if (d) document.documentElement.setAttribute('data-theme', 'dark'); else document.documentElement.removeAttribute('data-theme'); try { localStorage.setItem('nexium_theme', d ? 'dark' : 'light'); } catch (e) {} render(); }
const logo = (cls = '') => `<img class="th-l ${cls}" src="assets/logo-light.webp" alt="NEXIUM"><img class="th-d ${cls}" src="assets/logo-dark.webp" alt="NEXIUM">`;

/* ---------- الدخول ---------- */
function loginHTML(step = 'pw') {
  return `<div class="fx"></div><div class="wrap login"><div class="login-card">
    ${logo('lg')}
    <h1>لوحة شركاتي</h1><div class="muted small">دخول واحد لكل مواقعك وصفحاتها</div>
    ${step === 'mfa' ? `<form data-form="mfa"><div class="field"><label>كود التحقق بخطوتين (من تطبيق Authenticator)</label><input class="input code-in" id="h_code" inputmode="numeric" autocomplete="one-time-code" maxlength="12" dir="ltr" placeholder="••••••" required></div>
      <button class="btn gold" type="submit">تأكيد</button><div class="err" id="h_err">${esc(S.err)}</div><button type="button" class="btn ghost sm" style="margin-top:6px" data-act="logout">خروج</button></form>`
    : `<form data-form="login"><div class="field"><label>البريد الإلكتروني</label><input class="input" id="h_em" type="email" dir="ltr" autocomplete="username" required></div>
      <div class="field"><label>كلمة المرور</label><input class="input" id="h_pw" type="password" dir="ltr" autocomplete="current-password" required></div>
      <button class="btn gold" type="submit" id="h_go">دخول</button><div class="err" id="h_err">${esc(S.err)}</div>
      ${LIVE_OK ? '<div class="tiny muted" style="text-align:center">نفس حساب الرئيس التنفيذي في لوحة إدارة NEXIUM</div>' : '<div class="tiny muted" style="text-align:center">نسخة تجريبية: أي إيميل وكلمة المرور 123456</div>'}</form>`}
  </div></div>`;
}
async function doLogin(em, pw) {
  S.err = '';
  if (!LIVE_OK) { if (pw !== '123456') { S.err = 'كلمة المرور غلط'; return render(); } S.user = { email: em }; S.mode = 'local'; return loadData(); }
  const btn = $('#h_go'); if (btn) { btn.disabled = true; btn.textContent = 'جاري الدخول…'; }
  const { error } = await sb.auth.signInWithPassword({ email: em, password: pw });
  if (error) { S.err = /invalid/i.test(error.message) ? 'الإيميل أو كلمة المرور غلط' : error.message; return render(); }
  afterAuth();
}
async function afterAuth() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) { S.user = null; return render(); }
  // تحقق بخطوتين
  try {
    const { data: aal } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal && aal.nextLevel === 'aal2' && aal.currentLevel !== 'aal2') { S.view = 'mfa'; return render(); }
  } catch (e) { console.warn(e); }
  const { data: prof } = await sb.from('profiles').select('role').eq('id', session.user.id).maybeSingle();
  if (!prof || prof.role !== 'ceo') { S.user = null; S.view = null; S.err = 'اللوحة دي لحساب الرئيس التنفيذي بس – ادخل بحسابه'; return render(); }
  S.user = session.user; S.view = null; loadData();
}
async function verifyMfa(code) {
  const c = String(code || '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\D/g, '');
  if (c.length !== 6) { S.err = 'الكود 6 أرقام'; return render(); }
  const { data: f } = await sb.auth.mfa.listFactors(); const factor = (f?.totp || []).find(x => x.status === 'verified');
  if (!factor) { S.err = 'مفيش تطبيق تحقق متسجل'; return render(); }
  const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: factor.id, code: c });
  if (error) { S.err = 'الكود غلط أو انتهى – جرّب الكود الجديد'; return render(); }
  S.err = ''; afterAuth();
}
async function logout() { if (sb) await sb.auth.signOut(); S.user = null; S.data = null; S.view = null; S.err = ''; render(); }

/* ---------- تحميل وحفظ ---------- */
function readLocal() { try { return JSON.parse(localStorage.getItem(LOCAL_KEY) || 'null'); } catch (e) { return null; } }
async function loadData() {
  if (S.mode !== 'local' && sb) {
    const { data, error } = await sb.from('hub').select('data').eq('id', 'main').maybeSingle();
    if (error) { console.warn('hub', error); S.mode = 'local'; S.tableMissing = /hub|relation|schema cache|does not exist|42P01|PGRST205/i.test((error.message || '') + (error.code || '')); }
    else { S.mode = 'live'; S.data = data && data.data && Array.isArray(data.data.companies) ? data.data : null; if (!S.data) { const loc = readLocal(); S.data = loc || defaults(); await save(true); } }
  }
  if (S.mode === 'local') S.data = readLocal() || defaults();
  if (applySeeds(S.data)) await save(true);
  render();
}
async function save(silent) {
  try { localStorage.setItem(LOCAL_KEY, JSON.stringify(S.data)); } catch (e) {}
  if (S.mode !== 'live') { if (!silent) toast('اتحفظ على الجهاز ده', 'ok'); return true; }
  const { error } = await sb.from('hub').upsert({ id: 'main', data: S.data, updated_at: new Date().toISOString() });
  if (error) { toast('ما اتحفظش: ' + error.message, 'bad'); return false; }
  if (!silent) toast('تم الحفظ ✓', 'ok'); return true;
}

/* ---------- اللوحة ---------- */
const coById = id => S.data.companies.find(c => c.id === id);
function coLogo(c) {
  const l = safeImgUrl(isDark() && c.logoDark ? c.logoDark : c.logo);
  if (l) return `<div class="co-logo img"><img src="${esc(l)}" alt="" onerror="this.parentNode.classList.remove('img');this.parentNode.style.background='${esc(c.color || '#0B2463')}';this.replaceWith(document.createTextNode('${esc((c.name || '?').trim().charAt(0))}'))"></div>`;
  return `<div class="co-logo" style="background:${esc(/^#[0-9a-f]{3,8}$/i.test(c.color) ? c.color : '#0B2463')}">${esc((c.name || '?').trim().charAt(0).toUpperCase())}</div>`;
}
function coCard(c, i, n) {
  const links = (c.links || []).filter(l => safeUrl(l.url));
  return `<div class="co"><div class="co-h">${coLogo(c)}<div class="co-t"><h3 dir="auto">${esc(c.name)}</h3>${c.desc ? `<p>${esc(c.desc)}</p>` : ''}</div>
    <div class="co-acts">${i > 0 ? `<button class="ib sm" title="لفوق" data-act="up" data-id="${esc(c.id)}">${icon('up', 16)}</button>` : ''}${i < n - 1 ? `<button class="ib sm" title="لتحت" data-act="down" data-id="${esc(c.id)}">${icon('down', 16)}</button>` : ''}<button class="ib sm" title="تعديل" data-act="edit" data-id="${esc(c.id)}">${icon('edit', 16)}</button></div></div>
    <div class="links">${links.map((l, k) => { const u = safeUrl(l.url); return `<div class="ln"><a class="ln-a" href="${esc(u)}" target="_blank" rel="noopener"><span class="ln-ic">${icon(l.icon)}</span><span class="ln-tx"><b>${esc(l.label || u)}</b><small>${esc(u.replace(/^https?:\/\//, ''))}</small></span><span class="ln-go">${icon('ext', 16)}</span></a>
      <button class="ib" title="مشاركة" data-act="share" data-id="${esc(c.id)}" data-k="${k}">${icon('share', 17)}</button><button class="ib" title="نسخ اللينك" data-act="copy" data-id="${esc(c.id)}" data-k="${k}">${icon('copy', 17)}</button></div>`; }).join('') || '<div class="muted small" style="padding:6px 4px">مفيش لينكات لسه – اضغط تعديل وضيف صفحات الشركة</div>'}</div></div>`;
}
function hubHTML() {
  const q = S.q.trim().toLowerCase(); const all = S.data.companies;
  const list = q ? all.filter(c => (c.name + ' ' + (c.desc || '') + ' ' + (c.links || []).map(l => l.label + ' ' + l.url).join(' ')).toLowerCase().includes(q)) : all;
  const name = (S.user && S.user.email || '').split('@')[0];
  return `<div class="fx"></div><div class="wrap">
  <header class="top"><div class="top-in"><div class="brand"><img class="th-l" src="assets/emblem-light.webp" alt=""><img class="th-d" src="assets/emblem-dark.webp" alt=""><div><b>لوحة شركاتي</b><span>كل مواقعك في مكان واحد</span></div></div><div class="sp"></div>
    <div class="search">${icon('search', 16)}<input class="input" id="h_q" placeholder="دوّر على شركة أو صفحة…" value="${esc(S.q)}"></div>
    <button class="ib" data-act="theme" title="الوضع الليلي/الفاتح">${icon(isDark() ? 'sun' : 'moon')}</button>
    <button class="btn ghost sm" data-act="logout">${icon('logout', 16)} خروج</button></div></header>
  <main class="main">
    <div class="hello"><div><h1>أهلاً ${esc(name)} 👋 – عندك <em>${all.length}</em> ${all.length === 1 ? 'شركة' : all.length === 2 ? 'شركتين' : 'شركات'}</h1><div class="muted small">اضغط على أي صفحة تفتح في تاب جديد، أو شاركها بعلامة الشير.</div></div>
      <button class="btn gold" data-act="add">${icon('plus')} إضافة شركة</button></div>
    ${S.mode === 'local' && LIVE_OK ? `<div class="notice">⚠️ <div>${S.tableMissing ? 'القايمة دلوقتي محفوظة على الجهاز ده بس. عشان تتحفظ على السيرفر وتظهر على كل أجهزتك: افتح Supabase ← SQL Editor وشغّل ملف <code>supabase/hub.sql</code> مرة واحدة، وبعدين اعمل تحديث للصفحة.' : 'تعذّر الاتصال بالسيرفر – التعديلات بتتحفظ على الجهاز ده مؤقتاً.'}</div></div>` : ''}
    <div class="grid">${list.map((c, i) => coCard(c, all.indexOf(c), all.length)).join('')}${q ? (list.length ? '' : '<div class="empty">مفيش نتايج</div>') : `<button class="add-card" data-act="add">${icon('plus', 28)}<b>إضافة شركة جديدة</b><span class="small">اسمها ولوجوها وكل صفحاتها</span></button>`}</div>
  </main></div>`;
}

/* ---------- تعديل شركة ---------- */
let ED = null;
function editCompany(id) {
  const c = id ? JSON.parse(JSON.stringify(coById(id))) : { id: uid(), name: '', desc: '', color: COLORS[S.data.companies.length % COLORS.length], logo: '', links: [{ label: 'الموقع', url: '', icon: 'globe' }, { label: 'لوحة الإدارة', url: '', icon: 'shield' }, { label: 'بوابة العميل', url: '', icon: 'user' }] };
  ED = { c, isNew: !id }; drawEditor();
}
function drawEditor() {
  const c = ED.c;
  modal(ED.isNew ? 'إضافة شركة' : 'تعديل الشركة', `
    <div class="row2"><div class="field"><label>اسم الشركة *</label><input class="input" data-ed="name" value="${esc(c.name)}" placeholder="مثلاً: شركة التسويق"></div>
      <div class="field"><label>وصف قصير</label><input class="input" data-ed="desc" value="${esc(c.desc)}" placeholder="مثلاً: وكالة تسويق رقمي"></div></div>
    <div class="field"><label>لوجو الشركة</label><div class="logo-ed">
      ${logoSlot(c, 'logo', 'اللوجو')}${logoSlot(c, 'logoDark', 'نسخة الوضع الليلي (اختياري)')}</div>
      <div class="tiny muted" style="margin-top:6px">ارفع صورة من جهازك (PNG بخلفية شفافة أحسن)، أو الصق لينك صورة.</div></div>
    <div class="row2"><div class="field"><label>أو لينك اللوجو</label><input class="input" data-ed="logo" dir="ltr" value="${esc(/^data:/.test(c.logo || '') ? '' : c.logo)}" placeholder="https://…/logo.png"></div>
      <div class="field"><label>لون الشركة (لو مفيش لوجو)</label><div class="colors">${COLORS.map(x => `<button type="button" class="${c.color === x ? 'on' : ''}" style="background:${x}" data-act="color" data-c="${x}" aria-label="${x}"></button>`).join('')}</div></div></div>
    <label style="margin-top:4px">صفحات الشركة</label>
    <div class="tiny muted" style="margin:-2px 0 10px">اسم الصفحة · اللينك الكامل (يبدأ بـ https://) · نوع الأيقونة</div>
    <div id="ed_links">${(c.links || []).map((l, k) => `<div class="lrow"><input class="input" data-lk="${k}" data-f="label" value="${esc(l.label)}" placeholder="مثلاً: لوحة الإدارة"><input class="input" dir="ltr" data-lk="${k}" data-f="url" value="${esc(l.url)}" placeholder="https://"><select class="input" data-lk="${k}" data-f="icon">${LINK_ICONS.map(([v, t]) => `<option value="${v}" ${l.icon === v ? 'selected' : ''}>${t}</option>`).join('')}</select><button type="button" class="ib sm" data-act="rmlink" data-k="${k}" title="حذف">${icon('trash', 15)}</button></div>`).join('')}</div>
    <button type="button" class="btn ghost sm" data-act="addlink">${icon('plus', 16)} إضافة صفحة</button>`,
    `${ED.isNew ? '' : `<button class="btn bad" data-act="delco" style="margin-inline-end:auto">${icon('trash', 16)} حذف الشركة</button>`}<button class="btn ghost" data-act="close">إلغاء</button><button class="btn gold" data-act="saveco">حفظ</button>`);
}
function logoSlot(c, f, t) {
  const u = safeImgUrl(c[f]);
  return `<div class="lslot ${f === 'logoDark' ? 'dk' : ''}"><div class="lprev">${u ? `<img src="${esc(u)}" alt="">` : `<span>${icon('plus', 20)}</span>`}</div><div class="lmeta"><b>${t}</b><div class="lbtns"><button type="button" class="btn ghost sm" data-act="uplogo" data-f="${f}">${u ? 'تغيير' : 'رفع صورة'}</button>${u ? `<button type="button" class="ib sm" data-act="rmlogo" data-f="${f}" title="إزالة">${icon('trash', 14)}</button>` : ''}</div></div></div>`;
}
function pickLogo(f) {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/png,image/jpeg,image/webp,image/svg+xml,image/gif';
  inp.onchange = async () => {
    const file = inp.files[0]; if (!file) return; if (file.size > 8 * 1024 * 1024) return toast('الصورة أكبر من 8 ميجا', 'bad');
    try {
      const url = URL.createObjectURL(file); const img = new Image(); img.src = url; await img.decode();
      const max = 256, r = Math.min(1, max / Math.max(img.naturalWidth || max, img.naturalHeight || max));
      const w = Math.max(1, Math.round((img.naturalWidth || max) * r)), h = Math.max(1, Math.round((img.naturalHeight || max) * r));
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, w, h); URL.revokeObjectURL(url);
      let d = cv.toDataURL('image/webp', 0.9); if (!/^data:image\/webp/.test(d)) d = cv.toDataURL('image/png');
      readEditor(); ED.c[f] = d; drawEditor(); toast('تمت إضافة اللوجو – اضغط حفظ', 'ok');
    } catch (e) { console.error(e); toast('تعذّر قراءة الصورة', 'bad'); }
  };
  inp.click();
}
function readEditor() {
  document.querySelectorAll('[data-ed]').forEach(i => { const v = i.value.trim(); if (i.dataset.ed === 'logo' && !v && /^data:/.test(ED.c.logo || '')) return; ED.c[i.dataset.ed] = v; });
  document.querySelectorAll('[data-lk]').forEach(i => { const l = ED.c.links[+i.dataset.lk]; if (l) l[i.dataset.f] = i.value.trim(); });
}
async function saveCompany() {
  readEditor(); const c = ED.c;
  if (!c.name) return toast('اكتب اسم الشركة', 'bad');
  if (c.logo && !safeImgUrl(c.logo)) return toast('لينك اللوجو لازم يبدأ بـ https://', 'bad');
  if (c.logoDark && !safeImgUrl(c.logoDark)) delete c.logoDark;
  c.links = (c.links || []).filter(l => l.url || l.label);
  const bad = c.links.find(l => !safeUrl(l.url)); if (bad) return toast(`لينك "${bad.label || '…'}" غلط – لازم يبدأ بـ https://`, 'bad');
  const i = S.data.companies.findIndex(x => x.id === c.id); if (i >= 0) S.data.companies[i] = c; else S.data.companies.push(c);
  closeModal(); render(); await save();
}

/* ---------- مشاركة ---------- */
async function shareLink(c, l) {
  const url = safeUrl(l.url); if (!url) return; const title = `${c.name} – ${l.label}`;
  if (navigator.share) { try { await navigator.share({ title, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
  copyLink(url);
}
async function copyLink(url) { try { await navigator.clipboard.writeText(url); toast('تم نسخ اللينك ✓', 'ok'); } catch (e) { modal('انسخ اللينك', `<input class="input" dir="ltr" value="${esc(url)}" readonly onclick="this.select()">`); } }

/* ---------- الأحداث ---------- */
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-act]'); if (!b) return; const a = b.dataset.act; const c = b.dataset.id ? coById(b.dataset.id) : null;
  if (a === 'close') closeModal();
  else if (a === 'theme') toggleTheme();
  else if (a === 'logout') logout();
  else if (a === 'add') editCompany();
  else if (a === 'edit') editCompany(b.dataset.id);
  else if (a === 'up' || a === 'down') { const arr = S.data.companies, i = arr.indexOf(c), j = a === 'up' ? i - 1 : i + 1; if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; render(); save(true); }
  else if (a === 'share') shareLink(c, c.links.filter(l => safeUrl(l.url))[+b.dataset.k]);
  else if (a === 'copy') copyLink(safeUrl(c.links.filter(l => safeUrl(l.url))[+b.dataset.k].url));
  else if (a === 'color') { readEditor(); ED.c.color = b.dataset.c; drawEditor(); }
  else if (a === 'addlink') { readEditor(); ED.c.links.push({ label: '', url: '', icon: 'link' }); drawEditor(); const r = document.querySelectorAll('#ed_links .lrow'); r[r.length - 1]?.querySelector('input')?.focus(); }
  else if (a === 'rmlink') { readEditor(); ED.c.links.splice(+b.dataset.k, 1); drawEditor(); }
  else if (a === 'uplogo') pickLogo(b.dataset.f);
  else if (a === 'rmlogo') { readEditor(); ED.c[b.dataset.f] = ''; if (b.dataset.f === 'logo') { const i = document.querySelector('[data-ed=logo]'); if (i) i.value = ''; } drawEditor(); }
  else if (a === 'saveco') saveCompany();
  else if (a === 'delco') { if (b.dataset.sure) { S.data.companies = S.data.companies.filter(x => x.id !== ED.c.id); if (SEEDS.some(x => x.id === ED.c.id)) { S.data.removedSeeds = S.data.removedSeeds || []; S.data.removedSeeds.push(ED.c.id); } closeModal(); render(); save(); } else { b.dataset.sure = '1'; b.innerHTML = `${icon('trash', 16)} اضغط تاني للتأكيد`; } }
});
document.addEventListener('submit', e => {
  const f = e.target.closest('[data-form]'); if (!f) return; e.preventDefault();
  if (f.dataset.form === 'login') doLogin($('#h_em').value.trim(), $('#h_pw').value);
  if (f.dataset.form === 'mfa') verifyMfa($('#h_code').value);
});
document.addEventListener('input', e => { if (e.target.id === 'h_q') { S.q = e.target.value; const pos = e.target.selectionStart; render(); const i = $('#h_q'); if (i) { i.focus(); i.setSelectionRange(pos, pos); } } });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });

/* ---------- العرض ---------- */
function render() {
  const root = $('#hub');
  if (S.view === 'mfa') { root.innerHTML = loginHTML('mfa'); setTimeout(() => $('#h_code')?.focus(), 30); return; }
  if (!S.user || !S.data) { if (S.user && !S.data) { root.innerHTML = `<div class="login"><div class="muted">جاري التحميل…</div></div>`; return; } root.innerHTML = loginHTML(); return; }
  root.innerHTML = hubHTML();
}
render();
if (sb) sb.auth.getSession().then(({ data }) => { if (data && data.session) { S.user = data.session.user; render(); afterAuth(); } });
})();
