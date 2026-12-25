/* =====================================================================
   المدرس الافتراضي – حصص إنجليزي صوتية تفاعلية بالذكاء الاصطناعي
   ---------------------------------------------------------------------
   • الإدارة ← المدرس الافتراضي: ارفع المادة، اكتب للمدرس يعمل إيه، جهّز الخطة، حدد المدة (10–60 دقيقة) والطلاب، وتابع التقارير.
   • الطالب ← المدرس الافتراضي: يدخل الحصة، يسمع ويتكلم أو يكتب، والسبورة بتتحدث قدامه.
   • السيرفر: supabase/functions/ai-teacher (المفتاح هناك بس) + NEXIUM_DB_UPDATE_v7_ai_teacher.sql
   غرفة الحصة بتتفتح فوق الصفحة (خارج #app) عشان أي تحديث للمنصة مايقطعهاش.
   ===================================================================== */
Object.assign(IC, {
  bot: '<rect x="4" y="8" width="16" height="12" rx="3"/><path d="M12 8V4M9 4h6M2 13v3M22 13v3M9 16.5c1.8 1.2 4.2 1.2 6 0"/><circle cx="9" cy="13" r="1" fill="currentColor"/><circle cx="15" cy="13" r="1" fill="currentColor"/>',
  mic: '<rect x="9" y="2.5" width="6" height="11.5" rx="3"/><path d="M5 11.5a7 7 0 0 0 14 0M12 18.5V22M8.5 22h7"/>',
  play: '<path d="M7 4.5v15l12-7.5z"/>',
});
const AIT = { missing: false, noServer: false, health: null, tab: 'lessons', lessons: [], sessions: [], reports: [], my: {}, loading: false, loaded: '', f: null, busy: '', q: '' };
const AIT_on = () => IS_LIVE || !!window.AIT_DEMO;
const AIT_DIAL = { eg: ['مصري', 'Egyptian'], sa: ['سعودي', 'Saudi'], msa: ['فصحى مبسطة', 'Simple standard'] };
const AIT_MIX = { ar: ['الشرح بالعربي والتطبيق إنجليزي', 'Arabic explanation, English practice'], half: ['نص ونص', 'Half and half'], en: ['إنجليزي أغلب الوقت', 'Mostly English'] };
const AIT_AUD = { students: ['طلاب أختارهم', 'Selected students'], subscribed: ['كل المشتركين في المادة', 'Everyone subscribed to the subject'], grade: ['كل طلاب الصف (حتى غير المشتركين)', 'The whole grade (even unsubscribed)'] };
const AIT_COMP = { excellent: ['ممتاز', 'Excellent', 'ok'], good: ['جيد', 'Good', 'ok'], needs_support: ['محتاج دعم', 'Needs support', 'warn'], insufficient_evidence: ['مفيش دليل كفاية', 'Not enough evidence', 'gray'] };
const AIT_l = (T, k) => { const x = T[k] || [k, k]; return L(x[0], x[1]); };
const AIT_n = v => `<span class="num">${v}</span>`;

/* ---------- الاتصال بالسيرفر ---------- */
const AIT_ERR = () => ({
  NO_AI_KEY: L('مفتاح الذكاء الاصطناعي لسه ماتضافش في Supabase ← Edge Functions ← Secrets', 'The AI key is not set in Supabase → Edge Functions → Secrets'),
  BAD_AI_KEY: L('مفتاح الذكاء الاصطناعي مرفوض – راجع المفتاح والرصيد', 'The AI key was rejected – check the key and its credit'),
  AI_BUSY: L('المدرس بياخد وقت – جرّب تاني', 'The teacher is taking a while – try again'), AI_BAD_REPLY: L('الرد ماوصلش كامل – جرّب تاني', 'The reply was incomplete – try again'),
  DAILY_LIMIT: L('أخدت الحصة دي كفاية النهارده – ارجع بكرة', 'You have reached today’s limit for this lesson – come back tomorrow'), ACADEMY_LIMIT: L('المدرس مشغول النهارده – كلّم الإدارة', 'The AI teacher is fully booked today – contact the academy'),
  NOT_ASSIGNED: L('الحصة دي مش متاحة للطالب ده', 'This lesson is not available for this student'), PERMISSION: L('مش مسموح بالصلاحيات الحالية', 'Not allowed with current permissions'), LOGIN: L('سجّل دخول تاني', 'Please log in again'),
  ENDED: L('الحصة خلصت', 'The lesson has ended'), EMPTY: L('حط المادة أو اكتب التعليمات الأول', 'Add the material or write instructions first'), FILE_TOO_BIG: L('الملف كبير – أقصى حجم 4.5 ميجا', 'File too large – 4.5 MB maximum'),
  BAD_FILE: L('نوع الملف مش مدعوم', 'Unsupported file type'), NO_SERVER: L('سيرفر المدرس الافتراضي لسه ماتركّبش', 'The AI teacher server is not installed yet'), ACCOUNT_SUSPENDED: L('الحساب موقوف – تواصل مع الإدارة', 'Account suspended – contact admin'),
  STILL_RUNNING: L('الحصة لسه شغالة', 'The lesson is still running'), OFFLINE: L('مفيش اتصال بالإنترنت أو السيرفر', 'No connection to the server'), ...((window.AIT_DEMO || {}).errors || {}),
});
const AIT_err = e => AIT_ERR()[e && e.code] || L('حصل خطأ – جرّب تاني', 'Something went wrong – try again');
const aitFail = code => Object.assign(new Error(code), { code });
async function AIT_api(action, body = {}, raw) {
  if (window.AIT_DEMO) return window.AIT_DEMO.api(action, body);
  const { data: { session } } = await LIVE.sb.auth.getSession(); if (!session) throw aitFail('LOGIN'); let r;
  try { r = await fetch(SUPABASE_URL.replace(/\/$/, '') + '/functions/v1/ai-teacher', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + session.access_token }, body: JSON.stringify({ action, ...body }) }); }
  catch (e) { throw aitFail(action === 'health' ? 'NO_SERVER' : 'OFFLINE'); }
  if (raw && r.ok) return r.arrayBuffer();
  const j = await r.json().catch(() => ({})); if (!r.ok) throw aitFail(j.error || (r.status === 404 ? 'NO_SERVER' : r.status === 546 || r.status === 504 ? 'AI_BUSY' : 'SERVER')); return j;
}

/* ---------- تحميل البيانات ---------- */
const AIT_key = u => APP.portal + ':' + (u ? u.id : '');
async function AIT_load(u) {
  if (AIT.loading) return; AIT.loading = true; const key = AIT_key(u);
  try {
    if (window.AIT_DEMO) window.AIT_DEMO.load(u);
    else if (APP.portal === 'admin') {
      const sb = LIVE.sb; const [l, s, r] = await Promise.all([sb.from('ai_lessons').select('*').order('updated_at', { ascending: false }), sb.from('ai_sessions').select('*').order('started_at', { ascending: false }).limit(500), sb.from('ai_reports').select('*').order('created_at', { ascending: false }).limit(500)]);
      AIT.missing = !!(l.error && (/PGRST205|42P01/.test(l.error.code || '') || /could not find the table|does not exist/i.test(l.error.message || ''))); if (l.error && !AIT.missing) throw new Error(l.error.message);
      AIT.lessons = l.data || []; AIT.sessions = s.data || []; AIT.reports = r.data || [];
      if (!AIT.missing && !AIT.health) try { AIT.health = await AIT_api('health'); } catch (e) { AIT.health = { ok: false, code: e.code }; }
      if (AIT.health && AIT.health.ai && !AIT.swept && AIT.sessions.some(x => x.status === 'active' && AIT_over(x, 3))) { AIT.swept = true; AIT_api('sweep').then(x => { if (x.finished) AIT_reload(); }).catch(() => {}); }
    } else {
      const [l, r] = await Promise.all([LIVE.sb.rpc('ai_my_lessons', { p_student: u.id }), LIVE.sb.rpc('ai_my_reports', { p_student: u.id })]);
      AIT.my = { lessons: Array.isArray(l.data) ? l.data : [], reports: Array.isArray(r.data) ? r.data : [], error: l.error && !/could not find the function/i.test(l.error.message || '') };
    }
  } catch (e) { console.error('ai-teacher', e); toast(AIT_err(e), 'bad'); }
  AIT.loading = false; AIT.loaded = key; if (APP.view === 'aiteacher') AIT_render();
}
function AIT_reload() { AIT.loaded = ''; return AIT_load(currentUser()); }
function AIT_render() { if ($('#ov')) return; softRender(); }
const AIT_over = (s, extra = 0) => Date.now() > new Date(s.started_at).getTime() + (s.duration + extra) * MIN;
const AIT_wait = () => `<div class="card">${emptyBox(L('جاري التحميل…', 'Loading…'), 'bot')}</div>`;

/* =====================================================================
   الإدارة
   ===================================================================== */
function AD_aiTeacher(u) {
  if (AIT.f) return AIT_formHTML();
  if (AIT.loaded !== AIT_key(u)) { setTimeout(() => AIT_load(u)); if (!AIT.lessons.length) return AIT_wait(); }
  const man = can('ai.manage'); if (!man && AIT.tab !== 'reports') AIT.tab = 'reports';
  const newR = AIT.sessions.filter(s => s.concern && s.concern !== 'none').length;
  const h = `<div class="page-h"><div><div class="crumbs">${L('الأكاديمية', 'Academy')}</div><h1>${L('المدرس الافتراضي', 'AI teacher')}</h1><p>${L('ارفع المادة واكتب المطلوب، والمدرس يشرح للطالب بالصوت ويتفاعل معاه، وبعدها يوصلك تقرير', 'Upload the material and say what to teach. The AI teacher gives a spoken, interactive lesson, then you get a report')}</p></div>${man && !AIT.missing ? `<button class="btn gold" onclick="AIT_edit()">${icon('plus')} ${L('حصة جديدة', 'New lesson')}</button>` : ''}</div>`;
  if (AIT.missing) return h + AIT_setupHTML(true);
  const bad = AIT.health && (!AIT.health.ok || !AIT.health.ai);
  return h + (bad && AIT.tab !== 'setup' ? `<div class="notice gold ait-note">${icon('gear')} <div>${AIT.health.ok ? AIT_err({ code: 'NO_AI_KEY' }) : AIT_err({ code: 'NO_SERVER' })} <button class="btn link" onclick="AIT.tab='setup';render()">${L('خطوات التركيب', 'Setup steps')}</button></div></div>` : '')
    + `<div class="tabs">${[...(man ? [['lessons', L('الحصص', 'Lessons')]] : []), ['reports', L('التقارير', 'Reports') + (newR ? ` <span class="pill bad">${newR}</span>` : '')], ...(man ? [['setup', L('التركيب والحالة', 'Setup & status')]] : [])].map(([k, t]) => `<button class="${AIT.tab === k ? 'on' : ''}" onclick="AIT.tab='${k}';render()">${t}</button>`).join('')}</div>`
    + (AIT.tab === 'reports' ? AIT_reportsHTML() : AIT.tab === 'setup' ? AIT_setupHTML() : AIT_lessonsHTML());
}
function AIT_lessonsHTML() {
  if (!AIT.lessons.length) return `<div class="card">${emptyBox(L('لسه مفيش حصص. ابدأ بحصة جديدة وارفع ملف المادة.', 'No lessons yet. Create one and upload the material.'), 'bot')}</div>`;
  return `<div class="ait-list">${AIT.lessons.map(l => { const sub = subjById(l.subject_id); const n = AIT.sessions.filter(s => s.lesson_id === l.id && !s.preview && s.status === 'done').length;
    return `<div class="card ait-l"><div class="ait-l-m"><div class="row"><h3>${esc(l.title)}</h3><span class="pill ${l.status === 'published' ? 'ok' : 'gray'}">${l.status === 'published' ? L('متاحة للطلاب', 'Live for students') : L('مسودة', 'Draft')}</span></div>
      <div class="small muted ait-meta"><span>${sub ? esc(subjName(sub)) + ' · ' + stageName(sub.stage) : ''}${l.grade ? ' · ' + gradeName(l.grade) : ''}</span><span>${icon('clock')} ${AIT_n(l.duration)} ${L('دقيقة', 'min')}</span><span>${icon('users')} ${l.audience === 'students' ? AIT_n(l.student_ids.length) + ' ' + L('طالب', 'students') : AIT_l(AIT_AUD, l.audience)}</span><span>${icon('check')} ${AIT_n(n)} ${L('حصة تمت', 'completed')}</span></div></div>
      <div class="ait-acts"><button class="btn sm" onclick="AIT_open('${l.id}',true)">${icon('play')} ${L('جرّبها بنفسك', 'Try it')}</button><button class="btn sm ghost" onclick="AIT_edit('${l.id}')">${icon('edit')} ${L('تعديل', 'Edit')}</button><button class="btn sm ghost" onclick="AIT_publish('${l.id}')">${l.status === 'published' ? L('إيقاف', 'Unpublish') : L('إتاحة للطلاب', 'Publish')}</button><button class="btn sm bad ghost" title="${L('حذف', 'Delete')}" onclick="AIT_del('${l.id}')">${icon('trash')}</button></div></div>`; }).join('')}</div>`;
}
async function AIT_store(row) { if (window.AIT_DEMO) return window.AIT_DEMO.store(row); const { error } = await LIVE.sb.from('ai_lessons').upsert({ ...row, updated_at: new Date().toISOString() }); if (error) throw new Error(error.message); }
function AIT_ready(l) { if (!String(l.material || '').trim() && !String(l.instructions || '').trim()) return L('حط المادة أو اكتب للمدرس يعمل إيه', 'Add the material or tell the teacher what to do'); if (l.audience === 'students' && !l.student_ids.length) return L('اختار الطلاب اللي هياخدوا الحصة', 'Choose the students'); if (l.audience === 'subscribed' && !l.subject_id) return L('اختار المادة', 'Choose the subject'); if (l.audience === 'grade' && !l.grade) return L('اختار الصف', 'Choose the grade'); return ''; }
async function AIT_publish(id) {
  const l = AIT.lessons.find(x => x.id === id); const to = l.status === 'published' ? 'draft' : 'published'; const why = to === 'published' && AIT_ready(l); if (why) return toast(why, 'bad');
  try { await AIT_store({ ...l, status: to }); toast(to === 'published' ? L('الحصة بقت متاحة للطلاب', 'Lesson is live') : L('الحصة اتوقفت', 'Lesson unpublished'), 'ok'); } catch (e) { toast(liveErr(e.message), 'bad'); } AIT_reload();
}
function AIT_del(id) {
  const n = AIT.sessions.filter(s => s.lesson_id === id && !s.preview).length;
  confirmBox(L('حذف الحصة نهائياً؟', 'Delete this lesson permanently?') + (n ? ` ${L('هيتمسح معاها سجل وتقارير', 'This also deletes the records and reports of')} ${n} ${L('حصة للطلاب.', 'student lessons.')}` : ''), async () => { if (window.AIT_DEMO) window.AIT_DEMO.del(id); else { const { error } = await LIVE.sb.from('ai_lessons').delete().eq('id', id); if (error) toast(liveErr(error.message), 'bad'); } AIT_reload(); }, L('حذف', 'Delete'));
}

/* ---------- إعداد الحصة ---------- */
function AIT_edit(id) {
  const l = AIT.lessons.find(x => x.id === id); const sub = D.subjects.find(s => s.key === 'en' && s.stage === 'pri') || D.subjects.find(s => s.key === 'en') || D.subjects[0] || {};
  AIT.f = l ? JSON.parse(JSON.stringify(l)) : { id: uid('ail_'), subject_id: sub.id || null, title: '', level: '', stage: sub.stage || null, grade: null, duration: 30, persona: { name: L('ميس نور', 'Miss Nour'), gender: 'f', dialect: 'eg', mix: 'ar' }, instructions: '', material: '', material_name: '', plan: {}, audience: 'students', student_ids: [], max_per_day: 2, share_report: false, status: 'draft' };
  AIT.sq = ''; render(); window.scrollTo(0, 0);
}
function AIT_set(k, v, draw) { const p = k.split('.'); let o = AIT.f; while (p.length > 1) o = o[p.shift()]; o[p[0]] = v; if (draw) render(); }
const AIT_sel = (k, T, cur) => `<select class="input" id="aif_${k.replace('.', '_')}" onchange="AIT_set('${k}',this.value,true)">${Object.keys(T).map(x => `<option value="${x}" ${cur === x ? 'selected' : ''}>${AIT_l(T, x)}</option>`).join('')}</select>`;
function AIT_formHTML() {
  const f = AIT.f, p = f.persona, plan = f.plan || {}, steps = plan.steps || [], sum = steps.reduce((a, s) => a + (+s.minutes || 0), 0);
  const subs = D.subjects.slice().sort((a, b) => (b.key === 'en') - (a.key === 'en')); const st = STAGES.find(s => s.id === f.stage); const q = (AIT.sq || '').trim().toLowerCase();
  const pool = D.students.filter(s => s.active && (!f.grade || s.grade === f.grade || f.student_ids.includes(s.id)) && (!q || (s.name + ' ' + s.parent).toLowerCase().includes(q))).slice(0, 60);
  const F = (label, inner, hint = '') => `<div class="field"><label>${label}</label>${inner}${hint ? `<span class="tiny muted">${hint}</span>` : ''}</div>`;
  const inp = (k, v, ph = '', x = '') => `<input class="input" id="aif_${k.replace('.', '_')}" value="${esc(v)}" placeholder="${ph}" oninput="AIT_set('${k}',this.value)" ${x}>`;
  return `<div class="page-h"><div><div class="crumbs"><button class="btn link" onclick="AIT_close()">${L('المدرس الافتراضي', 'AI teacher')}</button></div><h1>${f.title ? esc(f.title) : L('حصة جديدة', 'New lesson')}</h1></div></div>
  <div class="card"><div class="card-h"><h2>${L('الحصة', 'Lesson')}</h2></div><div class="form-grid">
    ${F(L('عنوان الحصة', 'Lesson title'), inp('title', f.title, L('مثلاً: Unit 3 – At the airport', 'e.g. Unit 3 – At the airport'), 'maxlength="160"'))}
    ${F(L('المادة', 'Subject'), `<select class="input" id="aif_subject" onchange="AIT_subject(this.value)">${subs.map(s => `<option value="${s.id}" ${s.id === f.subject_id ? 'selected' : ''}>${esc(subjName(s))} – ${stageName(s.stage)}</option>`).join('')}</select>`)}
    ${F(L('الصف', 'Grade'), `<select class="input" id="aif_grade" onchange="AIT_set('grade',this.value||null,true)"><option value="">${L('كل الصفوف', 'All grades')}</option>${((st && st.grades) || []).map(g => `<option value="${g}" ${g === f.grade ? 'selected' : ''}>${gradeName(g)}</option>`).join('')}</select>`)}
    ${F(L('مستوى الطالب', 'Student level'), inp('level', f.level, L('مثلاً: مبتدئ A1', 'e.g. Beginner A1')))}</div>
    ${F(`${L('مدة الحصة', 'Lesson length')}: <b id="aif_dl" class="ait-min">${AIT_n(f.duration)} ${L('دقيقة', 'min')}</b>`, `<input type="range" class="ait-range" id="aif_duration" min="10" max="60" step="5" value="${f.duration}" oninput="AIT.f.duration=+this.value;document.getElementById('aif_dl').textContent=this.value+' '+L('دقيقة','min')" onchange="render()">`)}</div>
  <div class="card"><div class="card-h"><div><h2>${L('ملف المادة', 'Material')}</h2><div class="small muted">${L('PDF أو Word أو نص أو صورة صفحة من الكتاب. المدرس بيشرح من اللي مكتوب هنا.', 'PDF, Word, text, or a photo of a page. The teacher teaches from the text below.')}</div></div>
      <label class="btn ${AIT.busy ? 'ghost' : ''}">${icon('upload')} ${AIT.busy === 'file' ? L('جاري قراءة الملف…', 'Reading…') : L('رفع ملف', 'Upload file')}<input type="file" hidden ${AIT.busy ? 'disabled' : ''} accept=".pdf,.docx,.txt,.md,image/png,image/jpeg,image/webp" onchange="AIT_file(this.files[0])"></label></div>
    ${f.material_name ? `<div class="small" style="margin-bottom:8px">${icon('file')} <b>${esc(f.material_name)}</b></div>` : ''}
    <textarea class="input ait-mat" id="aif_material" dir="auto" maxlength="60000" placeholder="${L('أو الصق نص الدرس هنا', 'Or paste the lesson text here')}" oninput="AIT_set('material',this.value)">${esc(f.material)}</textarea><div class="tiny muted">${AIT_n(f.material.length.toLocaleString('en'))} / ${AIT_n('60,000')} ${L('حرف', 'characters')}</div></div>
  <div class="card"><div class="card-h"><div><h2>${L('اكتب للمدرس يعمل إيه مع الطالب', 'Tell the teacher what to do')}</h2><div class="small muted">${L('بلغتك العادية، زي ما بتوصّي مدرس قبل الحصة', 'In plain words, as you would brief a human teacher')}</div></div></div>
    <textarea class="input" id="aif_instructions" dir="auto" maxlength="6000" style="min-height:120px" placeholder="${L('مثلاً: راجع كلمات المطار الأول، وبعدين اشرح can / can’t بأمثلة سهلة، وفي الآخر اعمل حوار: الطالب مسافر وإنت موظف المطار. لو غلط خليه يعيد مرتين.', 'e.g. Review the airport words, explain can / can’t with easy examples, then role-play: the student is a traveller and you are airport staff.')}" oninput="AIT_set('instructions',this.value)">${esc(f.instructions)}</textarea></div>
  <div class="card"><div class="card-h"><div><h2>${L('خطة الحصة', 'Lesson plan')}</h2><div class="small muted">${L('بتتجهّز من المادة والتعليمات، وتقدر تعدّلها', 'Built from the material and instructions. You can edit it')}</div></div><button class="btn gold" onclick="AIT_plan()" ${AIT.busy ? 'disabled' : ''}>${icon('layers')} ${AIT.busy === 'plan' ? L('جاري التجهيز…', 'Preparing…') : steps.length ? L('جهّزها من جديد', 'Rebuild') : L('جهّز الخطة', 'Build the plan')}</button></div>
    ${steps.length ? `<div class="ait-steps">${steps.map((s, i) => `<div class="ait-step"><b class="ait-sn">${i + 1}</b><div class="ait-sb"><div class="ait-sr"><input class="input" id="ais_t${i}" aria-label="${L('اسم الجزء', 'Step title')}" value="${esc(s.title)}" oninput="AIT.f.plan.steps[${i}].title=this.value"><input class="input num" id="ais_m${i}" aria-label="${L('الدقايق', 'Minutes')}" type="number" min="1" max="60" value="${+s.minutes}" onchange="AIT.f.plan.steps[${i}].minutes=Math.max(1,Math.min(60,+this.value||1));render()"><span class="small muted">${L('د', 'min')}</span><button class="btn sm bad ghost" title="${L('حذف', 'Remove')}" onclick="AIT.f.plan.steps.splice(${i},1);render()">${icon('trash')}</button></div><textarea class="input" id="ais_a${i}" dir="auto" aria-label="${L('النشاط', 'Activity')}" oninput="AIT.f.plan.steps[${i}].activity=this.value">${esc(s.activity || s.goal)}</textarea></div></div>`).join('')}</div>
      <div class="row between" style="margin-top:10px"><button class="btn sm ghost" onclick="AIT.f.plan.steps.push({title:'',minutes:5,goal:'',activity:''});render()">${icon('plus')} ${L('جزء جديد', 'Add step')}</button><span class="small ${sum === f.duration ? 'muted' : 'ait-bad'}">${L('المجموع', 'Total')}: ${AIT_n(sum)} ${L('من', 'of')} ${AIT_n(f.duration)} ${L('دقيقة', 'min')}</span></div>
      ${(plan.vocabulary || []).length ? `<h4 class="ait-h">${L('الكلمات', 'Vocabulary')}</h4><div class="chips">${plan.vocabulary.map((v, i) => `<span class="pill navy ait-v"><bdi>${esc(v.en)}</bdi> – ${esc(v.ar)} <button title="${L('حذف', 'Remove')}" onclick="AIT.f.plan.vocabulary.splice(${i},1);render()">×</button></span>`).join('')}</div>` : ''}
      ${(plan.questions || []).length ? `<details class="ait-h"><summary>${L('أسئلة المتابعة', 'Check questions')} (${AIT_n(plan.questions.length)})</summary><ul dir="auto">${plan.questions.map(x => `<li><bdi>${esc(x.q)}</bdi> <span class="muted">← <bdi>${esc(x.a)}</bdi></span></li>`).join('')}</ul></details>` : ''}
      ${(plan.notes || []).length ? `<div class="notice gold ait-note">${icon('page')} <div>${plan.notes.map(esc).join('<br>')}</div></div>` : ''}` : emptyBox(L('ارفع المادة أو اكتب التعليمات، وبعدها اضغط "جهّز الخطة"', 'Add the material or instructions, then build the plan'), 'layers')}</div>
  <div class="card"><div class="card-h"><h2>${L('شخصية المدرس', 'Teacher persona')}</h2></div><div class="form-grid">
    ${F(L('الاسم', 'Name'), inp('persona.name', p.name, '', 'maxlength="40"'))}${F(L('النوع', 'Gender'), AIT_sel('persona.gender', { f: ['مدرّسة', 'Female'], m: ['مدرّس', 'Male'] }, p.gender))}
    ${F(L('لهجة الشرح', 'Arabic dialect'), AIT_sel('persona.dialect', AIT_DIAL, p.dialect))}${F(L('اللغة في الحصة', 'Language balance'), AIT_sel('persona.mix', AIT_MIX, p.mix))}</div></div>
  <div class="card"><div class="card-h"><h2>${L('مين ياخد الحصة', 'Who can take it')}</h2></div><div class="form-grid">${F(L('متاحة لـ', 'Available to'), AIT_sel('audience', AIT_AUD, f.audience))}${F(L('أقصى عدد مرات في اليوم للطالب', 'Max times per day per student'), `<input class="input num" type="number" id="aif_max" min="1" max="10" value="${f.max_per_day}" onchange="AIT.f.max_per_day=Math.max(1,Math.min(10,+this.value||1))">`)}</div>
    ${f.audience === 'students' ? `<div class="field"><label>${L('الطلاب', 'Students')} (${AIT_n(f.student_ids.length)})</label><input class="input" id="aif_sq" placeholder="${L('بحث بالاسم…', 'Search by name…')}" value="${esc(AIT.sq || '')}" oninput="AIT.sq=this.value;clearTimeout(window.__aq);window.__aq=setTimeout(softRender,250)"><div class="ait-pick">${pool.map(s => `<label><input type="checkbox" ${f.student_ids.includes(s.id) ? 'checked' : ''} onchange="AIT_pick('${s.id}',this.checked)"> <span>${esc(s.name)} <span class="tiny muted">${gradeName(s.grade)}</span></span></label>`).join('') || `<span class="small muted">${L('مفيش طلاب بالاختيار ده', 'No matching students')}</span>`}</div></div>` : ''}
    <label class="row small ait-ck"><input type="checkbox" ${f.share_report ? 'checked' : ''} onchange="AIT.f.share_report=this.checked"> ${L('ابعت ملخص التقرير لولي الأمر تلقائياً (التقرير الكامل بيفضل للإدارة)', 'Share a summary with the parent automatically (the full report stays with management)')}</label></div>
  <div class="ait-foot"><button class="btn ghost" onclick="AIT_close()">${L('إلغاء', 'Cancel')}</button><span style="flex:1"></span><button class="btn ghost" onclick="AIT_save('${f.status}',true)">${icon('play')} ${L('احفظ وجرّب', 'Save & try')}</button>${f.status === 'published' ? '' : `<button class="btn ghost" onclick="AIT_save('draft')">${L('حفظ مسودة', 'Save draft')}</button>`}<button class="btn gold" onclick="AIT_save('published')">${f.status === 'published' ? L('حفظ', 'Save') : L('حفظ وإتاحة للطلاب', 'Save & publish')}</button></div>`;
}
function AIT_close() { confirmBox(L('الخروج من غير حفظ؟', 'Leave without saving?'), () => { AIT.f = null; render(); }, L('خروج', 'Leave')); }
function AIT_subject(id) { const s = subjById(id); AIT.f.subject_id = id; if (s && s.stage !== AIT.f.stage) { AIT.f.stage = s.stage; AIT.f.grade = null; } render(); }
function AIT_pick(id, on) { const a = AIT.f.student_ids; if (on && !a.includes(id)) a.push(id); if (!on) AIT.f.student_ids = a.filter(x => x !== id); render(); }
async function AIT_save(status, tryIt) {
  const f = AIT.f; f.title = f.title.trim() || (f.plan && f.plan.title) || ''; if (f.title.length < 2) return toast(L('اكتب عنوان الحصة', 'Enter a lesson title'), 'bad');
  if (!f.material.trim() && !f.instructions.trim()) return toast(AIT_err({ code: 'EMPTY' }), 'bad'); const why = status === 'published' && AIT_ready(f); if (why) return toast(why, 'bad');
  try { await AIT_store({ ...f, status }); } catch (e) { return toast(liveErr(e.message), 'bad'); }
  AIT.f = null; toast(status === 'published' ? L('اتحفظت ومتاحة للطلاب', 'Saved and live') : L('اتحفظت', 'Saved'), 'ok'); await AIT_reload(); if (tryIt) AIT_open(f.id, true);
}
async function AIT_plan() {
  const f = AIT.f; AIT.busy = 'plan'; render();
  try { const r = await AIT_api('plan', { duration: f.duration, level: [f.level, f.grade].filter(Boolean).join(' – '), instructions: f.instructions, material: f.material }); f.plan = r.plan; if (!f.title.trim()) f.title = r.plan.title || ''; toast(L('الخطة جاهزة – راجعها وعدّل اللي تحبه', 'The plan is ready – review and adjust it'), 'ok'); } catch (e) { toast(AIT_err(e), 'bad'); }
  AIT.busy = ''; if (AIT.f === f) render();
}

/* ---------- قراءة الملفات ---------- */
async function AIT_pdfText(file) {
  if (!__pdfjs) { __pdfjs = await import(new URL('js/vendor/pdf-4.10.38.min.mjs', location.href).href); __pdfjs.GlobalWorkerOptions.workerSrc = new URL('js/vendor/pdf-4.10.38.worker.min.mjs', location.href).href; }
  const pdf = await __pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false, enableXfa: false }).promise; let out = '';
  for (let i = 1; i <= pdf.numPages && out.length < 60000; i++) { const c = await (await pdf.getPage(i)).getTextContent(); out += c.items.map(x => x.str + (x.hasEOL ? '\n' : ' ')).join('').replace(/[ \t]+/g, ' ').trim() + '\n\n'; }
  return { text: out.trim(), pages: pdf.numPages };
}
async function AIT_docxText(file) {
  const b = new Uint8Array(await file.arrayBuffer()), v = new DataView(b.buffer); let e = b.length - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw aitFail('BAD_FILE');
  let p = v.getUint32(e + 16, true); const n = v.getUint16(e + 10, true);
  for (let i = 0; i < n; i++) {
    const size = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), off = v.getUint32(p + 42, true), m = v.getUint16(p + 10, true);
    if (new TextDecoder().decode(b.subarray(p + 46, p + 46 + nl)) === 'word/document.xml') {
      const s = off + 30 + v.getUint16(off + 26, true) + v.getUint16(off + 28, true); const raw = b.subarray(s, s + size);
      const xml = m === 0 ? new TextDecoder().decode(raw) : await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
      const d = new DOMParser().parseFromString(xml, 'application/xml'); return [...d.getElementsByTagName('w:p')].map(x => [...x.getElementsByTagName('*')].map(t => t.nodeName === 'w:t' ? t.textContent : t.nodeName === 'w:tab' ? '\t' : t.nodeName === 'w:br' ? '\n' : '').join('')).filter(Boolean).join('\n');
    } p += 46 + nl + xl + cl;
  } throw aitFail('BAD_FILE');
}
const AIT_b64 = file => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = no; r.readAsDataURL(file); });
async function AIT_file(file) {
  if (!file) return; const f = AIT.f; AIT.busy = 'file'; render(); let text = '';
  try {
    const ext = file.name.split('.').pop().toLowerCase(); const img = /^image\/(png|jpeg|webp)$/.test(file.type); let scan = img;
    if (ext === 'pdf') { const r = await AIT_pdfText(file); text = r.text; scan = text.replace(/\s/g, '').length < 40 * Math.min(r.pages, 10); }
    else if (ext === 'docx') text = await AIT_docxText(file); else if (['txt', 'md'].includes(ext)) text = await file.text(); else if (!img) throw aitFail('BAD_FILE');
    if (scan) { if (file.size > 4.5 * 1024 * 1024) throw aitFail('FILE_TOO_BIG'); toast(L('ده ملف مصوّر – المدرس بيقرا الصفحات', 'Scanned file – reading the pages')); text = (await AIT_api('extract', { type: img ? file.type : 'application/pdf', data: await AIT_b64(file) })).text; }
    const all = ((f.material ? f.material + '\n\n' : '') + text.trim()); f.material = all.slice(0, 60000); f.material_name = [f.material_name, file.name].filter(Boolean).join('، ').slice(0, 200);
    toast(all.length > 60000 ? L('الملف طويل: أول 60 ألف حرف بس اللي اتاخدوا. الأفضل ترفع درس واحد.', 'Long file: only the first 60,000 characters were kept. Upload one lesson at a time.') : L('الملف اتقرا ✓ راجع النص', 'File read ✓ check the text'), all.length > 60000 ? 'bad' : 'ok');
  } catch (e) { console.error(e); toast(AIT_err(e.code ? e : { code: 'BAD_FILE' }), 'bad'); }
  AIT.busy = ''; if (AIT.f === f) render();
}

/* ---------- التركيب ---------- */
function AIT_setupHTML(first) {
  const h = AIT.health || {}; const li = (ok, t, d) => `<li class="${ok ? 'ok' : ''}"><span class="ait-st">${icon(ok ? 'check' : 'clock')}</span><div><b>${t}</b><div class="small muted">${d}</div></div></li>`;
  return `<div class="card"><div class="card-h"><h2>${L('حالة التركيب', 'Setup status')}</h2><button class="btn sm ghost" onclick="AIT.health=null;AIT_reload()">${L('افحص تاني', 'Check again')}</button></div><ul class="ait-setup">
    ${li(!first, L('1. قاعدة البيانات', '1. Database'), L('Supabase ← SQL Editor: شغّل supabase/NEXIUM_DB_UPDATE_v7_ai_teacher.sql مرة واحدة', 'Supabase → SQL Editor: run supabase/NEXIUM_DB_UPDATE_v7_ai_teacher.sql once'))}
    ${li(h.ok, L('2. سيرفر المدرس', '2. Teacher server'), L('Edge Functions ← Deploy a new function ← Via Editor: الاسم ai-teacher، والصق محتوى supabase/functions/ai-teacher/index.ts، واقفل Verify JWT', 'Edge Functions → Deploy a new function → Via Editor: name it ai-teacher, paste supabase/functions/ai-teacher/index.ts, turn Verify JWT off'))}
    ${li(h.ai, L('3. مفتاح الذكاء الاصطناعي', '3. AI key'), L('Edge Functions ← Secrets: ضيف ANTHROPIC_API_KEY من platform.claude.com. ماتحطوش في ملفات الموقع أبداً', 'Edge Functions → Secrets: add ANTHROPIC_API_KEY from platform.claude.com. Never put it in the site files'))}
    ${li(h.voice, L('4. صوت طبيعي (اختياري)', '4. Natural voice (optional)'), L('ضيف AZURE_SPEECH_KEY و AZURE_SPEECH_REGION. من غيرهم المدرس بيتكلم بصوت المتصفح، وجودته بتختلف من جهاز للتاني', 'Add AZURE_SPEECH_KEY and AZURE_SPEECH_REGION. Without them the browser voice is used, and quality varies by device'))}</ul>${h.model ? `<div class="small muted">${L('النموذج', 'Model')}: <bdi>${esc(h.model)}</bdi></div>` : ''}</div>`;
}

/* ---------- التقارير ---------- */
function AIT_reportsHTML() {
  const q = AIT.q.trim().toLowerCase(); const list = AIT.sessions.filter(s => s.status !== 'empty' && (!q || (s.student_name + ' ' + s.lesson_title).toLowerCase().includes(q))); const R = Object.fromEntries(AIT.reports.map(r => [r.session_id, r]));
  return `<div class="row" style="margin-bottom:14px"><input class="input" id="ait_q" style="max-width:320px" placeholder="${L('بحث باسم الطالب أو الحصة…', 'Search student or lesson…')}" value="${esc(AIT.q)}" oninput="AIT.q=this.value;clearTimeout(window.__aq);window.__aq=setTimeout(softRender,250)"></div>
  ${list.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${L('الطالب', 'Student')}</th><th>${L('الحصة', 'Lesson')}</th><th>${L('التاريخ', 'Date')}</th><th>${L('المدة', 'Time')}</th><th>${L('الإجابات الصحيحة', 'Accuracy')}</th><th>${L('الاستيعاب', 'Comprehension')}</th><th></th></tr></thead><tbody>${list.map(s => { const r = R[s.id], c = r && AIT_COMP[r.report.comprehension]; const live = s.status === 'active' && !AIT_over(s);
    return `<tr><td><b>${s.preview ? L('تجربة الإدارة', 'Admin trial') : esc(s.student_name)}</b>${s.concern !== 'none' ? ` <span class="pill bad">${L('محتاج متابعة', 'Follow up')}</span>` : ''}</td><td>${esc(s.lesson_title)}</td><td class="small">${fmtDT(s.started_at)}</td><td>${r ? AIT_n(r.stats.minutes) + ' / ' : ''}${AIT_n(s.duration)} ${L('د', 'min')}</td><td>${r && r.stats.accuracy != null ? AIT_n(r.stats.accuracy + '%') : '—'}</td><td>${c ? `<span class="pill ${c[2]}">${L(c[0], c[1])}</span>` : '—'}</td>
      <td>${r ? `<button class="btn sm" onclick="AIT_report('${s.id}')">${L('التقرير', 'Report')}</button>` : live ? `<span class="pill info">${L('شغالة دلوقتي', 'In progress')}</span>` : `<button class="btn sm ghost" onclick="AIT_make('${s.id}',this)">${L('اعمل التقرير', 'Create report')}</button>`}</td></tr>`; }).join('')}</tbody></table></div>` : `<div class="card">${emptyBox(L('التقارير هتظهر هنا بعد أول حصة', 'Reports appear here after the first lesson'), 'chart')}</div>`}`;
}
async function AIT_make(id, b) { b.disabled = true; b.textContent = L('جاري التجهيز…', 'Preparing…'); try { const r = await AIT_api('report', { session_id: id }); if (!r.ok) toast(L('الطالب ماردش في الحصة دي، فمفيش تقرير', 'The student never answered, so there is no report')); } catch (e) { toast(AIT_err(e), 'bad'); } AIT_reload(); }
const AIT_metric = (l, v, cls = '', hint = '') => `<div class="metric"><div class="row"><span>${l}</span><b class="num">${v == null ? '—' : v + '%'}</b></div><div class="bar ${cls}"><i style="width:${v || 0}%"></i></div>${hint ? `<div class="tiny muted">${hint}</div>` : ''}</div>`;
function AIT_reportBody(st, r) {
  const c = AIT_COMP[r.comprehension] || AIT_COMP.insufficient_evidence; const ul = (a, f) => (a && a.length) ? `<ul>${a.map(x => `<li dir="auto">${f(x)}</li>`).join('')}</ul>` : `<p class="small muted">${L('مفيش', 'None')}</p>`; const SK = { vocabulary: ['المفردات', 'Vocabulary'], grammar: ['القواعد', 'Grammar'], comprehension: ['الفهم', 'Understanding'], speaking: ['التحدث', 'Speaking'] };
  return `${r.attention ? `<div class="notice gold ait-note">${icon('bell')} <div><b>${L('محتاج متابعة منك', 'Needs your attention')}:</b> ${esc(r.attention)}</div></div>` : ''}
  <p class="ait-sum">${esc(r.summary)}</p><div class="ait-kp"><div><b class="num">${st.minutes}</b><span>${L('دقيقة', 'minutes')}</span></div><div><b class="num">${st.replies}</b><span>${L('رد من الطالب', 'student replies')}</span></div><div><b class="num">${st.checks}</b><span>${L('نقطة اتقيّمت', 'items checked')}</span></div><div><span class="pill ${c[2]}">${L(c[0], c[1])}</span><span>${L('الاستيعاب', 'Comprehension')}</span></div></div>
  <p class="small muted">${esc(r.comprehension_why)}</p>
  <div class="grid g2 ait-g">${AIT_metric(L('الإجابات الصحيحة', 'Accuracy'), st.accuracy, 'ok', `${AIT_n(st.correct)} ${L('صح', 'right')} · ${AIT_n(st.partial)} ${L('جزئي', 'partial')} · ${AIT_n(st.wrong)} ${L('غلط', 'wrong')}`)}${AIT_metric(L('التفاعل', 'Participation'), st.participation, '', `${L('سكت', 'Silent')} ${AIT_n(st.silences)} ${L('مرة', 'times')}`)}${Object.keys(st.skills || {}).map(k => AIT_metric(AIT_l(SK, k), st.skills[k].pct, 'gold', `${AIT_n(st.skills[k].n)} ${L('تقييم', 'checks')}`)).join('')}</div>
  <h4 class="ait-h">${L('التفاعل', 'Engagement')}</h4><p>${esc(r.engagement)}</p>
  <h4 class="ait-h">${L('أتقن', 'Mastered')}</h4>${ul(r.mastered, x => `<b><bdi>${esc(x.item)}</bdi></b> <span class="muted">${esc(x.evidence)}</span>`)}
  <h4 class="ait-h">${L('محتاج شغل', 'Needs work')}</h4>${ul(r.needs_work, x => `<b><bdi>${esc(x.item)}</bdi></b> <span class="muted">${esc(x.evidence)}</span><br>${esc(x.how)}`)}
  <h4 class="ait-h">${L('أجزاء الحصة', 'Lesson steps')}</h4>${ul(r.steps, x => `${esc(x.title)} <span class="pill ${x.status === 'covered' ? 'ok' : x.status === 'partial' ? 'warn' : 'gray'}">${x.status === 'covered' ? L('تم', 'Done') : x.status === 'partial' ? L('جزء منه', 'Partly') : L('ماوصلناش له', 'Not reached')}</span>`)}
  ${r.student_questions && r.student_questions.length ? `<h4 class="ait-h">${L('أسئلة الطالب', 'Student questions')}</h4>${ul(r.student_questions, esc)}` : ''}
  <h4 class="ait-h">${L('الحصة الجاية', 'Next lesson')}</h4>${ul(r.next_lesson, esc)}<h4 class="ait-h">${L('الواجب المقترح', 'Suggested homework')}</h4>${ul(r.homework, esc)}
  <h4 class="ait-h">${L('رسالة ولي الأمر', 'Message for the parent')}</h4><p>${esc(r.parent_message)}</p>
  <p class="tiny muted">${L('الأرقام محسوبة من إجابات الطالب المسجّلة، والوصف كتبه الذكاء الاصطناعي من نص الحصة. النطق مش متقيّم، والكلام المسموع ممكن يتكتب غلط، فراجع نص الحصة قبل أي قرار.', 'Numbers are counted from recorded answers; the text was written by AI from the transcript. Pronunciation is not assessed and speech can be mis-heard, so check the transcript before acting on it.')}</p>`;
}
async function AIT_report(id) {
  const s = AIT.sessions.find(x => x.id === id), r = AIT.reports.find(x => x.session_id === id); let turns = [];
  if (window.AIT_DEMO) turns = window.AIT_DEMO.turns(id); else { const q = await LIVE.sb.from('ai_turns').select('n,kind,text,teacher').eq('session_id', id).order('n'); turns = q.data || []; }
  const who = s.preview ? L('تجربة الإدارة', 'Admin trial') : s.student_name;
  modal(`${L('تقرير', 'Report')}: ${esc(who)} – ${esc(s.lesson_title)}`, `<div class="ait-rep"><div class="small muted">${fmtDT(s.started_at)}</div>${s.concern !== 'none' ? `<div class="notice ait-alert">${icon('bell')} <div><b>${L('الطالب قال حاجة محتاجة شخص كبير يتكلم معاه', 'The student said something an adult should follow up')}:</b> ${esc(s.concern_note)}</div></div>` : ''}${AIT_reportBody(r.stats, r.report)}
    <details class="ait-h"><summary>${L('نص الحصة كامل', 'Full transcript')}</summary><div class="ait-tr">${turns.map(t => `${['speech', 'typed', 'choice'].includes(t.kind) ? `<div class="me" dir="auto">${esc(t.text)}</div>` : t.kind === 'silence' ? `<div class="sys">${L('الطالب ساكت', 'Silence')}</div>` : ''}${t.teacher ? `<div dir="auto">${t.teacher.say.map(x => `<bdi>${esc(x.text)}</bdi>`).join(' ')}</div>` : ''}`).join('')}</div></details></div>`,
    `${s.preview ? '' : `<label class="row small" style="margin-inline-end:auto"><input type="checkbox" ${r.shared ? 'checked' : ''} onchange="AIT_share('${id}',this)"> ${L('الملخص ظاهر لولي الأمر', 'Summary visible to parent')}</label>`}${window.AIT_DEMO ? '' : `<button class="btn ghost" onclick="AIT_print()">${L('طباعة / PDF', 'Print / PDF')}</button>`}<button class="btn" onclick="closeModal()">${L('إغلاق', 'Close')}</button>`, { wide: true });
}
async function AIT_share(id, el) { const r = AIT.reports.find(x => x.session_id === id); if (window.AIT_DEMO) window.AIT_DEMO.share(id, el.checked); else { const { error } = await LIVE.sb.from('ai_reports').update({ shared: el.checked }).eq('session_id', id); if (error) { el.checked = !el.checked; return toast(liveErr(error.message), 'bad'); } } r.shared = el.checked; toast(el.checked ? L('الملخص بقى ظاهر لولي الأمر', 'Shared with the parent') : L('الملخص اتخفى', 'Hidden from the parent'), 'ok'); }
function AIT_print() { document.body.classList.add('ait-print'); window.print(); setTimeout(() => document.body.classList.remove('ait-print'), 500); }

/* =====================================================================
   الطالب
   ===================================================================== */
function S_aiTeacher(u) {
  if (AIT.loaded !== AIT_key(u)) { setTimeout(() => AIT_load(u)); return AIT_wait(); } const m = AIT.my;
  return `<div class="page-h"><div><div class="crumbs">${L('الرئيسية', 'Home')}</div><h1>${L('المدرس الافتراضي', 'AI teacher')}</h1><p>${L('حصص إنجليزي بالصوت مع مدرس بالذكاء الاصطناعي: اسمع، اتكلم، واسأل', 'Spoken English lessons with an AI teacher: listen, speak and ask')}</p></div></div>
  ${(m.lessons || []).length ? `<div class="ait-list">${m.lessons.map(l => `<div class="card ait-l"><div class="ait-face">${AIT_face(l.persona)}</div><div class="ait-l-m"><h3>${esc(l.title)}</h3><div class="small muted ait-meta"><span>${esc((l.persona || {}).name || '')}</span><span>${icon('clock')} ${AIT_n(l.duration)} ${L('دقيقة', 'min')}</span>${l.taken ? `<span>${icon('check')} ${L('أخدتها', 'Taken')} ${AIT_n(l.taken)}</span>` : ''}</div>${(l.goals || []).length ? `<div class="small" style="margin-top:6px">${l.goals.slice(0, 3).map(esc).join(' · ')}</div>` : ''}</div><div class="ait-acts"><button class="btn gold" onclick="AIT_open('${l.id}')">${icon('play')} ${l.open ? L('كمّل الحصة', 'Resume') : L('ابدأ الحصة', 'Start lesson')}</button></div></div>`).join('')}</div>` : `<div class="card">${emptyBox(L('مفيش حصص متاحة دلوقتي. الإدارة هتضيفها هنا.', 'No lessons available yet. The academy will add them here.'), 'bot')}</div>`}
  ${(m.reports || []).length ? `<h2 class="sec" style="margin-bottom:12px">${L('نتيجة الحصص اللي فاتت', 'Past lessons')}</h2>${m.reports.map(r => AIT_parentCard(r.title, r.at, r.parent)).join('')}` : ''}`;
}
const AIT_parentCard = (title, at, p) => `<div class="card"><div class="card-h"><div><h3>${esc(title)}</h3><div class="small muted">${fmtDate(at)} · ${AIT_n(p.minutes)} ${L('دقيقة', 'min')}</div></div></div><p style="margin-top:0">${esc(p.message)}</p><div class="grid g2 ait-g">${AIT_metric(L('الإجابات الصحيحة', 'Accuracy'), p.accuracy, 'ok')}${AIT_metric(L('التفاعل', 'Participation'), p.participation)}</div>${(p.needs_work || []).length ? `<h4 class="ait-h">${L('نتدرب على', 'Practise')}</h4><ul>${p.needs_work.map(x => `<li><b><bdi>${esc(x.item)}</bdi></b> ${esc(x.how)}</li>`).join('')}</ul>` : ''}${(p.homework || []).length ? `<h4 class="ait-h">${L('الواجب', 'Homework')}</h4><ul>${p.homework.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</div>`;

/* رسمة المدرس – SVG أصلي، والبُق بيتحرك مع الصوت */
function AIT_face(p) {
  const m = p && p.gender === 'm'; const skin = '#E9B98F';
  return `<svg viewBox="0 0 200 220" role="img" aria-label="${L('المدرس الافتراضي', 'AI teacher')}"><path d="M18 220c4-46 36-64 82-64s78 18 82 64z" fill="#0B2463"/><path d="M78 158l22 28 22-28v-22H78z" fill="${m ? skin : '#D4A12A'}"/>${m ? '<path d="M78 156l22 30-14 12-18-36zM122 156l-22 30 14 12 18-36z" fill="#fff"/><path d="M95 186h10l5 34H90z" fill="#D4A12A"/>' : '<path d="M100 14c-44 0-64 34-62 78 1 34 14 62 30 72 20 12 44 12 64 0 16-10 29-38 30-72 2-44-18-78-62-78z" fill="#D4A12A"/><path d="M62 150c22 18 54 18 76 0l8 22c-28 18-64 18-92 0z" fill="#B98718"/>'}
  <ellipse cx="100" cy="92" rx="${m ? 46 : 43}" ry="${m ? 54 : 50}" fill="${skin}"/>${m ? '<path d="M53 86c-6-46 18-66 48-66s54 20 46 66c-4-20-12-30-20-34-16 8-38 8-54 0-8 6-16 14-20 34z" fill="#2B1D16"/><ellipse cx="53" cy="96" rx="7" ry="11" fill="#E9B98F"/><ellipse cx="147" cy="96" rx="7" ry="11" fill="#E9B98F"/>' : ''}
  <g class="ait-eyes" fill="#1D1B24"><ellipse cx="82" cy="92" rx="5" ry="6.5"/><ellipse cx="118" cy="92" rx="5" ry="6.5"/></g><path d="M72 78q10-7 19-1M109 77q9-6 19 1" stroke="#2B1D16" stroke-width="3.5" fill="none" stroke-linecap="round"/><path d="M100 97q-5 11 1 13" stroke="#C98E63" stroke-width="2.5" fill="none" stroke-linecap="round"/><g fill="#DB8F6E" opacity=".45"><circle cx="70" cy="110" r="7"/><circle cx="130" cy="110" r="7"/></g>
  <path class="ait-smile" d="M84 121q16 13 32 0" stroke="#8E3B34" stroke-width="3.5" fill="none" stroke-linecap="round"/><ellipse class="ait-mouth" cx="100" cy="124" rx="12" ry="8" fill="#7A2B2B"/></svg>`;
}

/* =====================================================================
   غرفة الحصة
   ===================================================================== */
let ROOM = null;
const AIT_SR = () => window.SpeechRecognition || window.webkitSpeechRecognition;
function AIT_open(id, preview) {
  const l = (preview ? AIT.lessons : AIT.my.lessons || []).find(x => x.id === id); if (!l) return;
  if (preview && !String(l.material || '').trim() && !String(l.instructions || '').trim()) return toast(AIT_err({ code: 'EMPTY' }), 'bad'); window.__ail = l;
  modal(esc(l.title), `<div class="ait-pre"><div class="ait-face big">${AIT_face(l.persona)}</div><div><p style="margin-top:0"><b>${esc((l.persona || {}).name || '')}</b> ${L('مدرس بالذكاء الاصطناعي، مش شخص حقيقي. هيتكلم معاك', 'is an AI teacher, not a real person. The lesson takes')} ${AIT_n(l.duration)} ${L('دقيقة.', 'minutes.')}</p><ul class="small"><li>${L('اقعد في مكان هادي، والأفضل بسماعة.', 'Sit somewhere quiet, ideally with headphones.')}</li><li>${AIT_SR() ? L('لما المتصفح يسأل، اسمح بالمايك. وتقدر تكتب بدل ما تتكلم.', 'Allow the microphone when asked. You can also type.') : L('المتصفح ده مش بيدعم الكلام، فهتجاوب بالكتابة. للصوت افتح المنصة من Chrome.', 'This browser cannot hear speech, so you will type. For voice, use Chrome.')}</li><li>${L('ماتقولش عنوانك أو رقمك أو أي بيانات خاصة.', 'Do not share your address, phone or private details.')}</li></ul></div></div>
    ${preview ? `<div class="notice info">${icon('eye')} <div>${L('دي تجربة ليك إنت. مش بتتحسب على أي طالب، والتقرير هيظهر بعدها.', 'This is your own trial. It does not count for any student, and you will see the report after it.')}</div></div>` : `<label class="ait-consent"><input type="checkbox" id="ait_ok" onchange="document.getElementById('ait_go').disabled=!this.checked"> <span>${L('أنا ولي الأمر، أو ولي أمري موافق: كلام الطالب بيتحول لنص، وبيتبعت لخدمة الذكاء الاصطناعي عشان المدرس يرد، والنص والتقرير بيتحفظوا عند الأكاديمية. الصوت نفسه مابيتحفظش عندنا.', 'I am the parent, or my parent agrees: speech is turned into text and sent to an AI service so the teacher can reply; the text and report are kept by the academy. We do not store the audio.')}</span></label>`}`,
    `<button class="btn ghost" onclick="closeModal()">${L('إلغاء', 'Cancel')}</button><button class="btn gold" id="ait_go" ${preview ? '' : 'disabled'} onclick="AIT_enter(${!!preview})">${icon('play')} ${L('ادخل الحصة', 'Enter the lesson')}</button>`);
}
async function AIT_enter(preview) {
  const l = window.__ail; closeModal(); const steps = preview ? ((l.plan || {}).steps || []).map(s => s.title) : l.steps || [];
  const el = document.createElement('div'); el.id = 'aitRoom'; el.dir = LANG === 'ar' ? 'rtl' : 'ltr';
  el.innerHTML = `<header><div class="ait-t"><b>${esc(l.title)}</b><span id="ar_step"></span></div><div class="ait-time"><span class="num" id="ar_time">${l.duration}:00</span><i><u id="ar_prog"></u></i></div><button class="btn sm bad" onclick="ROOM.askEnd()">${L('إنهاء', 'End')}</button></header>
    <main><section class="ait-who"><div class="ait-face" id="ar_face">${AIT_face(l.persona)}</div><b>${esc((l.persona || {}).name || '')}</b><span class="tiny">${L('مدرس بالذكاء الاصطناعي', 'AI teacher')}</span></section>
    <section class="ait-board"><h2 id="ar_bt" dir="auto"></h2><div id="ar_bi"></div><div id="ar_ask" aria-live="polite"></div></section></main>
    <p class="ait-sub" id="ar_sub" dir="auto" aria-live="polite"></p>
    <footer><div class="ait-state" id="ar_state" role="status"></div><div class="ait-ctl"><button class="ait-lang" id="ar_lang" onclick="ROOM.flip()" title="${L('لغة المايك', 'Microphone language')}"></button><button class="ait-mic" id="ar_mic" onclick="ROOM.mic()" aria-label="${L('اتكلم', 'Speak')}">${icon('mic')}</button><button class="ait-lang" id="ar_again" onclick="ROOM.again()" title="${L('اسمع تاني', 'Hear it again')}">${L('تاني', 'Again')}</button></div>
    <form id="ar_form"><input id="ar_in" dir="auto" autocomplete="off" maxlength="400" placeholder="${L('أو اكتب هنا…', 'Or type here…')}" aria-label="${L('اكتب ردك', 'Type your answer')}"><button class="btn gold" aria-label="${L('إرسال', 'Send')}">${icon('send')}</button></form></footer>`;
  document.body.appendChild(el); document.documentElement.classList.add('ait-lock');
  ROOM = new AIT_Room(l, preview, steps, el); $('#ar_form').addEventListener('submit', e => { e.preventDefault(); const v = $('#ar_in').value.trim(); if (v) { $('#ar_in').value = ''; ROOM.send(v, 'typed'); } }); ROOM.begin();
}
class AIT_Room {
  constructor(l, preview, steps, el) { Object.assign(this, { l, preview, steps, el, n: 0, sid: null, st: 'wait', quiet: 0, listenLang: 'ar', micOk: !!AIT_SR(), dead: false, gen: 0, voice: null }); try { this.ac = new (window.AudioContext || window.webkitAudioContext)(); this.ac.resume(); } catch (e) {} if (!this.micOk) { $('#ar_mic').hidden = true; $('#ar_lang').hidden = true; } }
  async begin() {
    this.state('think', L('المدرس بيجهّز الحصة…', 'The teacher is getting ready…')); if (window.speechSynthesis) speechSynthesis.getVoices();
    try { this.wake = await navigator.wakeLock.request('screen'); } catch (e) {}
    try { const r = await AIT_api('start', { lesson_id: this.l.id, preview: this.preview, student_id: this.preview ? null : currentUser().id, consent: true }); if (this.dead) return; this.sid = r.session.id; this.sync(r.session.remaining); this.tick = setInterval(() => this.clock(), 500); this.show(r); }
    catch (e) { if (this.dead) return; console.error(e); this.fail(e, () => this.begin()); }
  }
  sync(sec) { this.endAt = Date.now() + sec * 1000; this.clock(); }
  clock() {
    const s = Math.max(0, Math.round((this.endAt - Date.now()) / 1000)); $('#ar_time').textContent = Math.floor(s / 60) + ':' + pad(s % 60); $('#ar_prog').style.width = Math.min(100, 100 - s / (this.l.duration * 60) * 100) + '%';
    if (s <= 0 && !this.closing && ['listen', 'idle'].includes(this.st)) { this.closing = true; this.send('', 'time_up'); }
  }
  state(st, msg) { this.st = st; this.el.dataset.st = st; const M = { think: L('بيفكر…', 'Thinking…'), talk: L('المدرس بيتكلم. اضغط المايك لو عايز تقاطعه', 'Speaking. Tap the mic to interrupt'), listen: L('بسمعك… اتكلم', 'Listening… speak now'), idle: this.micOk ? L('اضغط المايك واتكلم، أو اكتب', 'Tap the mic and speak, or type') : L('اكتب ردك', 'Type your answer') }; $('#ar_state').textContent = msg || M[st] || ''; $('#ar_lang').textContent = this.listenLang === 'en' ? 'English' : 'عربي'; }
  show(r) {
    this.n = r.n; const t = this.turn = r.turn; this.listenLang = t.listen; if (t.step) $('#ar_step').textContent = this.steps[t.step - 1] ? `${t.step}/${this.steps.length} ${this.steps[t.step - 1]}` : '';
    if (t.board.title || t.board.items.length) { $('#ar_bt').textContent = t.board.title; $('#ar_bi').innerHTML = t.board.items.map((i, k) => `<div class="ait-bi" style="--k:${k}">${i.en ? `<b dir="ltr">${esc(i.en)}</b>` : ''}${i.ar ? `<span dir="rtl">${esc(i.ar)}</span>` : ''}</div>`).join(''); }
    $('#ar_ask').innerHTML = t.ask.type === 'none' || !t.ask.text && !t.ask.choices.length ? '' : `<p dir="auto">${esc(t.ask.text)}</p>${t.ask.choices.length ? `<div class="ait-ch">${t.ask.choices.map((c, i) => `<button dir="auto" data-i="${i}">${esc(c)}</button>`).join('')}</div>` : ''}`;
    $('#ar_ask').querySelectorAll('button').forEach(b => b.onclick = () => this.send(t.ask.choices[+b.dataset.i], 'choice')); this.say(t, r.n - 1);
  }
  async say(t, n) {
    const g = ++this.gen; this.state('talk'); const sub = $('#ar_sub'); sub.textContent = t.say.map(x => x.text).join(' ');
    try { await this.speak(t, n, g); } catch (e) { console.warn('voice', e); }
    if (g !== this.gen || this.dead) return; this.mouth(0); if (t.end) return this.finish(); if (this.endAt <= Date.now()) { this.closing = true; return this.send('', 'time_up'); } if (this.micOk) this.listen(); else this.state('idle');
  }
  mouth(v) { const f = $('#ar_face'); if (f) f.style.setProperty('--m', v.toFixed(2)); }
  async speak(t, n, g) {
    const flap = () => { const i = setInterval(() => { if (g !== this.gen || this.st !== 'talk') return clearInterval(i); this.mouth(0.25 + Math.random() * 0.75); }, 110); return () => clearInterval(i); };
    if (window.AIT_DEMO) { const stop = flap(); try { if (await window.AIT_DEMO.speak(t.say, this.l.persona)) return; } finally { stop(); } }
    else if (this.voice !== 'browser' && this.ac) {
      try { const buf = await AIT_api('voice', { session_id: this.sid, n }, true); if (g !== this.gen) return; const a = await this.ac.decodeAudioData(buf); if (g !== this.gen) return;
        await new Promise(ok => { const s = this.src = this.ac.createBufferSource(), an = this.ac.createAnalyser(), d = new Uint8Array(256); an.fftSize = 512; s.buffer = a; s.connect(an); an.connect(this.ac.destination); let on = true; const lip = () => { if (!on) return; an.getByteTimeDomainData(d); let m = 0; for (const x of d) m = Math.max(m, Math.abs(x - 128)); this.mouth(Math.min(1, m / 50)); requestAnimationFrame(lip); }; const end = () => { on = false; ok(); }; s.onended = end; setTimeout(end, a.duration * 1000 + 1500); s.start(); lip(); }); return;
      } catch (e) { if (e.code === 'NO_VOICE') this.voice = 'browser'; if (g !== this.gen) return; }
    }
    if (window.speechSynthesis) { const stop = flap(); try { for (const x of t.say) { if (g !== this.gen) return; $('#ar_sub').textContent = x.text; await this.utter(x); } $('#ar_sub').textContent = t.say.map(x => x.text).join(' '); return; } finally { stop(); } }
    await new Promise(r => setTimeout(r, Math.min(9000, 1200 + t.say.reduce((a, x) => a + x.text.length, 0) * 45)));
  }
  utter(x) {
    return new Promise(ok => {
      const p = this.l.persona || {}, u = new SpeechSynthesisUtterance(x.text), want = x.lang === 'en' ? 'en-US' : p.dialect === 'eg' ? 'ar-EG' : 'ar-SA'; u.lang = want; u.rate = x.lang === 'en' ? 0.88 : 0.98;
      const vs = speechSynthesis.getVoices().filter(v => v.lang.toLowerCase().replace('_', '-').startsWith(x.lang)); const fem = /female|salma|zariyah|laila|hoda|samantha|jenny|aria|zira|google us/i, mal = /\bmale|shakir|hamed|maged|naayf|guy|david|alex|daniel/i, pref = p.gender === 'm' ? mal : fem;
      const score = v => (v.lang.replace('_', '-') === want ? 4 : 0) + (pref.test(v.name) ? 3 : 0) + (/natural|neural|enhanced|premium|google/i.test(v.name) ? 2 : 0); const v = vs.sort((a, b) => score(b) - score(a))[0]; if (v) u.voice = v;
      let done = false; const end = () => { if (!done) { done = true; clearTimeout(w); this.cut = null; ok(); } }; const w = setTimeout(end, 4000 + x.text.length * 130); this.cut = end; u.onend = end; u.onerror = end; speechSynthesis.speak(u);
    });
  }
  hush() { this.gen++; if (window.speechSynthesis) speechSynthesis.cancel(); if (this.cut) this.cut(); if (this.src) { try { this.src.stop(); } catch (e) {} this.src = null; } if (window.AIT_DEMO) window.AIT_DEMO.hush(); this.mouth(0); }
  deaf() { const r = this.rec; this.rec = null; clearTimeout(this.sil); if (r) { r.onresult = r.onend = r.onerror = null; try { r.abort(); } catch (e) {} } }
  listen() {
    if (this.dead) return; this.deaf(); const R = AIT_SR(); if (!R) { this.micOk = false; return this.state('idle'); } const rec = this.rec = new R(); let fin = '', all = ''; const p = this.l.persona || {};
    rec.lang = this.listenLang === 'en' ? 'en-US' : p.dialect === 'eg' ? 'ar-EG' : 'ar-SA'; rec.interimResults = true; rec.continuous = true; rec.maxAlternatives = 1;
    const done = () => { if (this.rec !== rec) return; const t = (all || fin).trim(); this.deaf(); if (t) { this.quiet = 0; this.send(t, 'speech'); } else if (++this.quiet > 2) this.state('idle', L('أنا مستنيك. اضغط المايك لما تكون جاهز', 'I am waiting. Tap the mic when you are ready')); else this.send('', 'silence'); };
    const arm = ms => { clearTimeout(this.sil); this.sil = setTimeout(done, ms); }; const t0 = Date.now();
    rec.onresult = e => { fin = ''; let mid = ''; for (const r of e.results) r.isFinal ? fin += r[0].transcript + ' ' : mid += r[0].transcript; all = fin + mid; $('#ar_sub').textContent = all; arm(1700); };
    rec.onerror = e => { if (this.rec !== rec) return; if (['not-allowed', 'service-not-allowed', 'audio-capture', 'language-not-supported'].includes(e.error)) { this.micOk = false; this.deaf(); $('#ar_mic').hidden = true; this.state('idle', L('المايك مش متاح هنا. اكتب ردك وهيرد عليك', 'The microphone is not available here. Type instead')); } };
    rec.onend = () => { if (this.rec !== rec) return; if (all.trim()) return done(); if (rec.tapped) { this.deaf(); return this.state('idle'); } if (Date.now() - t0 < 14000) { try { rec.start(); return; } catch (e) {} } done(); };
    this.state('listen'); arm(16000); try { rec.start(); } catch (e) { this.deaf(); this.state('idle'); }
  }
  mic() { if (!this.sid || this.closing) return; if (this.st === 'listen') { clearTimeout(this.sil); const r = this.rec; if (r) try { r.tapped = true; r.stop(); } catch (e) {} return; } if (this.st === 'think') return; this.hush(); this.quiet = 0; this.listen(); }
  flip() { this.listenLang = this.listenLang === 'en' ? 'ar' : 'en'; if (this.st === 'listen') this.listen(); else this.state(this.st); }
  again() { if (!this.turn || this.st === 'think' || this.closing) return; this.hush(); this.deaf(); this.say(this.turn, this.n - 1); }
  async send(text, kind) {
    if (!this.sid || this.st === 'think' || this.dead) return; this.hush(); this.deaf(); if (text) $('#ar_sub').textContent = text; $('#ar_ask').querySelectorAll('button').forEach(b => { b.disabled = true; }); this.state('think'); await this.post(text, kind);
  }
  async post(text, kind) {
    try { const r = await AIT_api('turn', { session_id: this.sid, n: this.n, text, kind }); if (this.dead) return; this.sync(r.session.remaining); this.show(r); }
    catch (e) { if (this.dead) return; console.error(e); if (e.code === 'ENDED') return this.finish(); this.fail(e, () => { this.state('think'); this.post(text, kind); }); }
  }
  fail(e, again) { this.state('err', AIT_err(e)); const b = document.createElement('button'); b.className = 'btn sm gold'; b.textContent = L('جرّب تاني', 'Try again'); b.onclick = again; const x = document.createElement('button'); x.className = 'btn sm ghost'; x.textContent = L('خروج', 'Leave'); x.onclick = () => this.sid && this.n > 1 ? this.finish() : this.leave(); $('#ar_state').append(' ', b, ' ', x); }
  askEnd() { if (this.closing2) return; if (!this.sid || this.n < 2) return this.leave(); confirmBox(L('تنهي الحصة دلوقتي؟ المدرس هيكتب التقرير على اللي اتعمل.', 'End the lesson now? The report will cover what was done.'), () => this.finish(), L('إنهاء الحصة', 'End lesson')); }
  async finish() {
    if (this.closing2) return; this.closing2 = this.closing = true; this.hush(); this.deaf(); clearInterval(this.tick); const main = this.el; main.dataset.st = 'done'; main.innerHTML = `<div class="ait-done"><div class="ait-face big">${AIT_face(this.l.persona)}</div><h2>${L('الحصة خلصت، برافو!', 'Lesson finished, well done!')}</h2><p id="ar_done">${L('بنجهّز التقرير…', 'Preparing the report…')}</p><div id="ar_res"></div><button class="btn gold" onclick="ROOM.leave()">${L('رجوع للمنصة', 'Back to the platform')}</button></div>`;
    try { const r = await AIT_api('finish', { session_id: this.sid }); if (this.dead) return; $('#ar_done').textContent = !r.report ? L('مفيش تقرير، لأن مفيش ردود اتسجلت.', 'No report, because no answers were recorded.') : r.full ? '' : r.parent ? '' : L('التقرير وصل للإدارة.', 'The report was sent to the academy.');
      if (r.full) $('#ar_res').innerHTML = `<div class="card ait-rep">${AIT_reportBody(r.full.stats, r.full.report)}</div>`; else if (r.parent) $('#ar_res').innerHTML = AIT_parentCard(this.l.title, new Date().toISOString(), r.parent); }
    catch (e) { console.error(e); if (!this.dead) $('#ar_done').textContent = L('الحصة اتحفظت، والتقرير هيتجهّز عند الإدارة.', 'The lesson is saved. The academy will prepare the report.'); }
  }
  leave() { this.dead = true; this.hush(); this.deaf(); clearInterval(this.tick); try { this.wake && this.wake.release(); } catch (e) {} try { this.ac && this.ac.close(); } catch (e) {} this.el.remove(); document.documentElement.classList.remove('ait-lock'); ROOM = null; AIT_reload(); }
}
window.addEventListener('beforeunload', e => { if (ROOM && ROOM.sid && !ROOM.closing2) { e.preventDefault(); e.returnValue = ''; } });
