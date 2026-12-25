/* =====================================================================
   التنبيهات – كارت على شمال "ملخص الشهر" في لوحة الإدارة (نظرة عامة)
   ---------------------------------------------------------------------
   بيظهر فيه لحظة بلحظة:
   • حساب جديد اتسجّل / ولي أمر ضاف ابن / طالب اتضاف من الإدارة أو المدرس
   • طالب دخل المنصة
   • زائر (من غير حساب) اختار مادة من الصفحة الرئيسية
   • طالب فتح شاشة الاشتراك في مادة (زي "ضاف للسلة") – ولو ماكمّلش الدفع
     بيظهر زرار واتساب عشان تكلّمه
   • طلب اشتراك جديد، حجز حصة، تقييم مدرس
   النسخة الحقيقية: الجدول admin_feed في Supabase (ملف NEXIUM_DB_UPDATE_v5_notifications.sql)
   النسخة التجريبية: محفوظة في المتصفح.
   التنبيهات "المقروءة" بتتحفظ على كل جهاز لوحده.
   ===================================================================== */
Object.assign(IC, {
  cart: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M3 4h2l2.4 11h11l2-8H6.2"/>',
  login: '<path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4M14 17l5-5-5-5M19 12H9"/>',
});

const FEED = { list: [], missing: false, filter: 'all', ch: null, max: 80 };
const FEED_DEMO_KEY = 'nexium_feed_v1';
const FEED_SEEN_KEY = 'nexium_feed_seen';
const FEED_CLIENT_TYPES = ['login', 'interest', 'checkout'];   // اللي الموقع بيبعته – الباقي بتسجّله قاعدة البيانات نفسها
const FEED_T = {
  signup: { ic: 'user', cls: 'ok', g: 'users' },
  child_added: { ic: 'users', cls: 'ok', g: 'users' },
  student_added: { ic: 'plus', cls: 'navy', g: 'users' },
  login: { ic: 'login', cls: 'navy', g: 'users' },
  interest: { ic: 'eye', cls: 'gold', g: 'interest' },
  checkout: { ic: 'cart', cls: 'gold', g: 'interest' },
  order: { ic: 'wallet', cls: 'info', g: 'orders' },
  booking: { ic: 'cal', cls: 'info', g: 'orders' },
  rating: { ic: 'star', cls: 'gold', g: 'orders' },
};
const FEED_FILTERS = () => [['all', L('الكل', 'All')], ['users', L('الحسابات', 'Accounts')], ['interest', L('اهتمام', 'Interest')], ['orders', L('طلبات', 'Orders')]];
const feedOn = () => APP.portal === 'admin' && can('stu.view');

/* ---------- تسجيل حدث ---------- */
function feedLog(type, o = {}) {
  try {
    if (IS_LIVE) {
      if (!FEED_CLIENT_TYPES.includes(type) || !LIVE.sb) return;
      const u = APP.portal === 'student' ? currentUser() : null;
      if (!u) { if (type === 'login') return; try { if (localStorage.getItem('nexium_staff') === '1') return; } catch (e) {} }   // أجهزة الإدارة والمدرسين مش بتتحسب
      LIVE.sb.rpc('feed_log', { p_type: type, p_subject: o.subjectId || null, p_sessions: o.sessions || null, p_vid: u ? null : visitorId(), p_student: u ? u.id : null }).then(() => {}, () => {});
      return;
    }
    // النسخة التجريبية: في المتصفح
    const s = o.studentId ? stuById(o.studentId) : null; const list = feedDemoRead();
    const dup = list.find(e => e.type === type && (e.student_id || null) === (s ? s.id : null) && (e.subject_id || null) === (o.subjectId || null) && Date.now() - new Date(e.at) < 30 * MIN);
    if (dup && FEED_CLIENT_TYPES.includes(type)) return;
    list.unshift({ id: 'f' + Date.now() + Math.round(Math.random() * 1e4), at: new Date().toISOString(), type, student_id: s ? s.id : null, actor: s ? (s.name || s.parent || '') : '', visitor: !s,
      subject_id: o.subjectId || null, data: Object.assign({}, o.data || {}, s ? { parent: s.parent, stage: s.stage, grade: s.grade, country: s.country } : {}) });
    feedDemoWrite(list.slice(0, 200)); FEED.list = list.slice(0, FEED.max);
  } catch (e) { console.warn(e); }
}
// تسجيل الدخول: مرة واحدة لكل فتحة للموقع (الريفريش مايتحسبش)
function feedLogin() {
  try { if (sessionStorage.getItem('nexium_feed_login')) return; sessionStorage.setItem('nexium_feed_login', '1'); } catch (e) {}
  const u = currentUser(); if (u) feedLog('login', { studentId: u.id });
}
// زائر اختار مادة من الصفحة الرئيسية
function LP_pickSubject(sid) { if (!currentUser()) feedLog('interest', { subjectId: sid }); LP_auth('register'); }

/* ---------- النسخة التجريبية ---------- */
function feedDemoRead() { try { const v = JSON.parse(localStorage.getItem(FEED_DEMO_KEY) || 'null'); if (Array.isArray(v)) return v; } catch (e) {} const d = feedDemoSeed(); feedDemoWrite(d); return d; }
function feedDemoWrite(list) { try { localStorage.setItem(FEED_DEMO_KEY, JSON.stringify(list)); } catch (e) {} }
function feedDemoSeed() {
  const st = D.students || [], sub = (D.subjects || []).filter(s => s.visible), t = D.teachers || []; if (!st.length || !sub.length) return [];
  const pick = (a, i) => a[i % a.length]; const out = [];
  const add = (minAgo, type, si, ji, data = {}) => { const s = si === null ? null : pick(st, si); out.push({ id: 'fd' + out.length, at: new Date(Date.now() - minAgo * MIN).toISOString(), type, student_id: s ? s.id : null, actor: s ? s.name : '', visitor: !s, subject_id: ji === null ? null : pick(sub, ji).id, data: Object.assign(data, s ? { parent: s.parent, stage: s.stage, grade: s.grade, country: s.country } : {}) }); };
  add(4, 'interest', null, 2); add(9, 'signup', 0, null, { provider: 'email' }); add(12, 'checkout', 1, 3, { sessions: 8 }); add(26, 'login', 2, null);
  add(48, 'order', 3, 1, { amount: 1200, currency: 'EGP', sessions: 8, status: 'pending' }); add(75, 'checkout', 4, 0, { sessions: 4 });
  add(130, 'booking', 1, 3, { teacher: t[0] ? t[0].id : null, start: new Date(Date.now() + 2 * DAY).toISOString(), by: 'student' }); add(190, 'interest', null, 5);
  add(260, 'rating', 2, null, { teacher: t[1] ? t[1].id : (t[0] || {}).id, stars: 5 }); add(400, 'signup', 5, null, { provider: 'google' }); add(1500, 'child_added', 6, null);
  return out;
}
// لو الطالب اشتغل في تابة تانية (النسخة التجريبية) التنبيهات تتحدّث هنا
window.addEventListener('storage', e => { if (!IS_LIVE && e.key === FEED_DEMO_KEY) { FEED.list = feedDemoRead().slice(0, FEED.max); if (APP.view === 'overview') softRenderFeed(); } });

/* ---------- النسخة الحقيقية: تحميل + تحديث لحظي ---------- */
async function feedLoad(sb) {
  const { data, error } = await sb.from('admin_feed').select('id,at,type,student_id,actor,visitor,subject_id,data').order('at', { ascending: false }).limit(FEED.max);
  if (error) { FEED.missing = /admin_feed|does not exist|schema cache/i.test(error.message || ''); FEED.list = []; if (!FEED.missing) console.warn('admin_feed', error.message); return; }
  FEED.missing = false; FEED.list = data || [];
}
function feedRealtime() {
  if (!LIVE.sb || !['supervisor', 'principal', 'ceo'].includes(LIVE.profile?.role)) return;
  if (FEED.ch) LIVE.sb.removeChannel(FEED.ch);
  FEED.ch = LIVE.sb.channel('nexium-feed').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'admin_feed' }, p => {
    const e = p.new; if (!e || FEED.list.some(x => x.id === e.id)) return;
    FEED.list.unshift(e); FEED.list.length = Math.min(FEED.list.length, FEED.max);
    if (APP.portal === 'admin') { toast('🔔 ' + feedPlain(e)); if (APP.view === 'overview') softRenderFeed(); }
  }).subscribe();
}
// تحديث الكارت بس من غير ما الصفحة كلها تترسم (عشان ماتبوّظش حاجة بتكتبها)
function softRenderFeed() { const el = document.getElementById('feedCard'); if (el) el.outerHTML = AD_feedCard(); }

/* ---------- نص التنبيه ---------- */
function feedName(e) { const s = e.student_id ? stuById(e.student_id) : null; return (s && (s.name || s.parent)) || e.actor || L('طالب', 'A student'); }
function feedSubj(e) { const s = e.subject_id ? subjById(e.subject_id) : null; return s ? subjName(s) + (s.stage ? ' – ' + stageName(s.stage) : '') : ''; }
function feedTeacher(id) { const t = id ? tchById(id) : null; return t ? tName(t) : ''; }
function feedSessions(n) { n = +n || 0; return n ? (n === 1 ? L('حصة تجريبية', 'trial session') : `${n} ${L('حصص', 'sessions')}`) : ''; }
function feedText(e) {
  const d = e.data || {}; const n = `<b>${esc(feedName(e))}</b>`; const sj = feedSubj(e) ? `<span class="fd-s">${esc(feedSubj(e))}</span>` : '';
  switch (e.type) {
    case 'signup': return `${n} ${L('سجّل حساب جديد', 'created a new account')}${d.provider && d.provider !== 'email' ? ` <span class="tiny muted">(${esc(PROVIDER_NAME[d.provider] || d.provider)})</span>` : ''}`;
    case 'child_added': return `${d.parent ? `<b>${esc(d.parent)}</b>` : L('ولي أمر', 'A parent')} ${L('ضاف ابن جديد:', 'added a child:')} ${n}`;
    case 'student_added': return `${L('تمت إضافة الطالب', 'Student added:')} ${n}${d.by && feedTeacher(d.by) ? ` ${L('بواسطة', 'by')} ${esc(feedTeacher(d.by))}` : ''}`;
    case 'login': return `${n} ${L('دخل المنصة', 'logged in')}`;
    case 'interest': return e.visitor ? `<b>${L('زائر', 'A visitor')}</b> ${L('اختار مادة', 'picked')} ${sj} ${L('من الصفحة الرئيسية', 'on the home page')}` : `${n} ${L('بيتفرج على', 'is looking at')} ${sj}`;
    case 'checkout': return `${n} ${L('فتح الاشتراك في', 'opened checkout for')} ${sj}${d.sessions ? ` · ${feedSessions(d.sessions)}` : ''}`;
    case 'order': return `${n} ${L('أرسل طلب اشتراك', 'sent a subscription request')} ${sj}${d.sessions ? ` · ${feedSessions(d.sessions)}` : ''}${d.amount && can('fin.dash') ? ` · <b class="num">${esc(nfmt(d.amount))} ${esc(d.currency || '')}</b>` : ''}`;
    case 'booking': return (d.by && d.by !== 'student' ? `${L('اتحجزت حصة', 'A session was booked:')} ${sj} ${L('للطالب', 'for')} ${n}` : `${n} ${L('حجز حصة', 'booked a session:')} ${sj}`) + (feedTeacher(d.teacher) ? ` ${L('مع', 'with')} ${esc(feedTeacher(d.teacher))}` : '') + (d.start ? ` <span class="tiny muted num">${fmtDT(d.start)}</span>` : '');
    case 'rating': return `${n} ${L('قيّم', 'rated')} ${esc(feedTeacher(d.teacher) || L('مدرس', 'a teacher'))} <span class="fd-stars">${'★'.repeat(Math.max(0, Math.min(5, +d.stars || 0)))}</span>`;
  }
  return n;
}
const feedPlain = e => { const x = document.createElement('div'); x.innerHTML = feedText(e); return x.textContent.replace(/\s+/g, ' ').trim(); };

// "ضاف للسلة" وماكمّلش؟ بندوّر على طلب اشتراك بعدها لنفس الطالب ونفس المادة
function feedCheckoutState(e) {
  if (e.type !== 'checkout') return '';
  const t = new Date(e.at).getTime();
  const done = FEED.list.some(x => x.type === 'order' && x.student_id === e.student_id && x.subject_id === e.subject_id && new Date(x.at).getTime() >= t)
    || (D.enrollments || []).some(x => x.studentId === e.student_id && x.subjectId === e.subject_id && new Date(x.created).getTime() >= t - MIN);
  if (done) return `<span class="pill ok">${L('كمّل الطلب ✓', 'Completed ✓')}</span>`;
  if (Date.now() - t < 30 * MIN) return `<span class="pill gray">${L('لسه في شاشة الدفع', 'Still at checkout')}</span>`;
  const wa = feedWa(e.student_id, e.subject_id);
  return `<span class="pill warn">${L('ماكمّلش الدفع', 'Did not pay')}</span>${wa ? ` <a class="btn sm ghost fd-wa" href="${wa}" target="_blank" rel="noopener" onclick="event.stopPropagation()">${bicon('whatsapp', 14)} ${L('كلّمه', 'Message')}</a>` : ''}`;
}
const FEED_DIAL = { SA: '966', EG: '20', AE: '971', KW: '965', QA: '974', BH: '973', OM: '968', JO: '962' };
function feedWa(sid, subId) {
  const s = sid ? stuById(sid) : null; if (!s || !s.phone) return '';
  let p = String(s.phone).trim(); let d = p.replace(/\D/g, ''); if (d.length < 8) return '';
  if (p.startsWith('+')) {} else if (d.startsWith('00')) d = d.slice(2); else if (d.startsWith('0') && FEED_DIAL[s.country]) d = FEED_DIAL[s.country] + d.slice(1);
  const sub = subId ? subjById(subId) : null;
  const msg = L(`أهلاً ${s.parent || s.name}، معاك NEXIUM FUTURA ACADEMY 👋 لاحظنا إنك كنت بتشترك في ${sub ? subjName(sub) : 'مادة'} – لو محتاج أي مساعدة في الدفع أو عندك سؤال إحنا موجودين.`,
    `Hi ${s.parent || s.name}, this is NEXIUM FUTURA ACADEMY 👋 We noticed you started subscribing to ${sub ? subjName(sub) : 'a subject'} – happy to help if you have any question.`);
  return `https://wa.me/${d}?text=${encodeURIComponent(msg)}`;
}

const feedAgo = iso => Date.now() - new Date(iso).getTime() < MIN ? L('الآن', 'just now') : relTime(iso);

/* ---------- الضغط على تنبيه ---------- */
function feedOpen(id) {
  const e = FEED.list.find(x => String(x.id) === String(id)); if (!e) return;
  if (e.type === 'order') { AD.payFilter = (e.data || {}).status === 'paid' ? 'all' : 'pending'; return go('payments'); }
  if (e.type === 'booking') return go('schedule');
  if (e.type === 'rating') return go('ratings');
  if (e.student_id && stuById(e.student_id)) { if (can('stu.edit')) return AD_studentForm(e.student_id); AD.stuQ = stuById(e.student_id).name || ''; return go('students'); }
}

/* ---------- المقروء / الجديد (لكل جهاز) ---------- */
const feedSeen = () => { try { return +localStorage.getItem(FEED_SEEN_KEY) || 0; } catch (e) { return 0; } };
function feedMarkRead() { try { localStorage.setItem(FEED_SEEN_KEY, String(Date.now())); } catch (e) {} softRenderFeed(); }
const feedUnread = () => { const s = feedSeen(); return FEED.list.filter(e => new Date(e.at).getTime() > s).length; };

/* ---------- الكارت ---------- */
function AD_feedCard() {
  if (!feedOn()) return '';
  if (!IS_LIVE && !FEED.list.length) FEED.list = feedDemoRead().slice(0, FEED.max);
  const seen = feedSeen(); const un = feedUnread();
  const list = FEED.list.filter(e => FEED.filter === 'all' || (FEED_T[e.type] || {}).g === FEED.filter);
  const thumb = e => { const s = e.subject_id ? subjById(e.subject_id) : null; if (!s) return ''; const img = safeImg(s.image);
    return `<div class="fd-th" title="${esc(subjName(s))}">${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : `<span>${esc(s.icon || '📘')}</span>`}</div>`; };
  const item = e => { const T = FEED_T[e.type] || { ic: 'bell', cls: 'navy' }; const isNew = new Date(e.at).getTime() > seen;
    return `<div class="fd-it ${isNew ? 'new' : ''} ${e.visitor ? 'vis' : ''}" onclick="feedOpen('${esc(String(e.id))}')">
      <div class="fd-av ic ${e.visitor ? 'gray' : T.cls}">${icon(e.visitor ? 'user' : T.ic)}</div>
      <div class="fd-tx"><div>${feedText(e)}</div><div class="fd-m"><span class="num">${feedAgo(e.at)}</span>${feedCheckoutState(e)}</div></div>
      ${thumb(e)}</div>`; };
  let body;
  if (IS_LIVE && FEED.missing) body = `<div class="notice warn small" style="margin:12px">${icon('shield')} ${L('التنبيهات محتاجة تحديث قاعدة البيانات: شغّل ملف NEXIUM_DB_UPDATE_v5_notifications.sql في Supabase مرة واحدة.', 'Notifications need the database update: run NEXIUM_DB_UPDATE_v5_notifications.sql once in Supabase.')}</div>`;
  else body = list.length ? list.map(item).join('') : emptyBox(L('مفيش تنبيهات لسه – أول ما حد يسجّل أو يشترك هيظهر هنا', 'No notifications yet – sign-ups and orders will show here'), 'bell');
  return `<div class="card fd-card" id="feedCard">
    <div class="fd-head"><h2>${icon('bell')} ${L('التنبيهات', 'Notifications')}${un ? ` <span class="fd-badge num">${un > 99 ? '99+' : un}</span>` : ''}</h2>
      ${un ? `<button class="btn link tiny" onclick="feedMarkRead()">${L('تعليم الكل كمقروء', 'Mark all read')}</button>` : `<span class="fd-live tiny muted" title="${L('بتتحدّث لحظياً', 'Updates live')}"><i></i>${L('مباشر', 'Live')}</span>`}</div>
    <div class="fd-tabs">${FEED_FILTERS().map(([k, l]) => `<button class="${FEED.filter === k ? 'on' : ''}" onclick="FEED.filter='${k}';softRenderFeed()">${l}</button>`).join('')}</div>
    <div class="fd-list">${body}</div></div>`;
}
