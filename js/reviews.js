/* =====================================================================
   آراء وأسئلة أولياء الأمور (زي "الأسئلة والتقييمات" في سلة)
   ---------------------------------------------------------------------
   • اللينك الخارجي: review.html  (أو review.html?type=question للأسئلة)
     ولي الأمر بيكتب اسمه واسم ابنه وتقييمه أو سؤاله من غير تسجيل دخول.
   • كل رأي أو سؤال بيوصل "بانتظار المراجعة" ومش بيظهر غير لما توافق عليه هنا.
   • من لوحة الإدارة: منشور / غير منشور / الرد (وتقدر تخفي الرد) / حذف.
   • المنشور بيظهر في "آراء أولياء الأمور" على الصفحة الرئيسية،
     والأسئلة المنشورة اللي ليها رد بتظهر في "الأسئلة الشائعة".
   • تقييم المدرسين (صفحة منفصلة سرّية): teacher-review.html (ولي الأمر يختار المدرس)
     أو لينك لكل مدرس teacher-review.html?t=كود_المدرس – من غير أي بيانات عن الطالب،
     وولي الأمر بيختار يظهر باسمه أو "من غير اسم". التقييم المنشور بيدخل في نجوم المدرس.
   • اسم الطالب بيظهر للإدارة بس.
   • النسخة الحقيقية: جدول parent_reviews في Supabase (ملف supabase/parent_reviews.sql)
     النسخة التجريبية: محفوظة في المتصفح (nexium_demo_reviews).
   ===================================================================== */
const PR = { tab: 'pending', kind: 'all', q: '', tid: '', linkT: '', low: false };
const PR_DEMO_KEY = 'nexium_demo_reviews';
const PR_COLS = 'id,kind,teacher_id,show_name,parent_name,student_name,stage,grade,relation,stars,body,status,reply,reply_published,created_at,published_at,replied_at';
IC.reply = '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>';
IC.quest = '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.2a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.2-2.4 3.7"/><path d="M12 17h.01"/>';

// PR_url() = تقييم الأكاديمية · PR_url('question') · PR_url('teacher') = يختار المدرس · PR_url('t', id) = مدرس محدد
const PR_url = (type, tid) => new URL(type === 't' && tid ? 'teacher-review.html?t=' + encodeURIComponent(tid) : type === 'teacher' ? 'teacher-review.html' : 'review.html' + (type === 'question' || type === true ? '?type=question' : ''), location.href.split('#')[0]).href;
const prTName = tid => { const t = typeof tchById === 'function' && tchById(tid); return t ? tName(t) : L('مدرس محذوف', 'Removed teacher'); };

/* ---------- البيانات ---------- */
function prDemoAll() {
  let a = null; try { a = JSON.parse(localStorage.getItem(PR_DEMO_KEY)); } catch (e) {}
  if (!Array.isArray(a)) {   // أمثلة للنسخة التجريبية
    const ago = h => new Date(Date.now() - h * 36e5).toISOString();
    const t0 = (D.teachers || []).find(t => t.active);
    a = [
      ...(t0 ? [{ id: 5, kind: 'teacher', teacher_id: t0.id, parent_name: null, show_name: false, student_name: null, stage: null, grade: null, relation: null, stars: 2, body: 'المدرس بيتأخر على الحصة أكتر من مرة، ياريت حد يتابع.', status: 'pending', reply: null, reply_published: true, created_at: ago(1), published_at: null },
        { id: 4, kind: 'teacher', teacher_id: t0.id, parent_name: 'أم ليلى', show_name: true, student_name: null, stage: null, grade: null, relation: null, stars: 5, body: 'ما شاء الله شرحها واضح وصبورة جداً.', status: 'pending', reply: null, reply_published: true, created_at: ago(2), published_at: null }] : []),
      { id: 3, kind: 'review', parent_name: 'عبد الناصر الثبيتي', student_name: 'ريان', stage: 'prep', grade: 'G8', relation: 'father', stars: 5, body: 'الأستاذ صبور جداً وابني بقى بيحب الرياضيات. المتابعة بعد كل حصة ممتازة.', status: 'pending', reply: null, reply_published: true, created_at: ago(5), published_at: null },
      { id: 2, kind: 'question', parent_name: 'أم سارة', student_name: 'سارة', stage: 'pri', grade: 'G3', relation: 'mother', stars: null, body: 'ينفع أغيّر المدرس لو بنتي ماارتاحتش معاه؟', status: 'pending', reply: null, reply_published: true, created_at: ago(30), published_at: null },
      { id: 1, kind: 'review', parent_name: 'منى إبراهيم', student_name: 'عمر', stage: 'prep', grade: 'G7', relation: 'mother', stars: 5, body: 'أكتر حاجة عجبتني تصحيح الواجب على الورقة نفسها.', status: 'published', reply: 'شكراً لثقتك يا أستاذة منى، ربنا يوفق عمر 💙', reply_published: true, created_at: ago(200), published_at: ago(190) },
    ];
    prDemoSave(a);
  }
  return a;
}
function prDemoSave(a) { try { localStorage.setItem(PR_DEMO_KEY, JSON.stringify(a)); } catch (e) {} }
const prAll = () => IS_LIVE ? (D.parentReviews || []) : prDemoAll();
const prToPublic = r => ({ id: r.id, kind: r.kind, teacher: r.teacher_id || null, name: r.show_name === false ? null : r.parent_name, stage: r.stage, grade: r.grade, rel: r.relation, stars: r.stars, text: r.body, reply: r.reply_published ? r.reply : null, at: r.published_at || r.created_at });
function prPublic() { return IS_LIVE ? (D.pubReviews || []) : prDemoAll().filter(r => r.status === 'published').map(prToPublic); }
// تقييمات المدرس المنشورة من اللينك (بتدخل في نجوم المدرس – js/core.js ratingOf)
const PR_teacherPub = tid => prPublic().filter(r => r.kind === 'teacher' && r.teacher === tid);
const PR_teacherStars = tid => PR_teacherPub(tid).map(r => +r.stars).filter(n => n >= 1 && n <= 5);
const PR_teacherAsRatings = tid => PR_teacherPub(tid).map(r => ({ stars: +r.stars, comment: r.text, parent: r.name || L('ولي أمر', 'A parent'), reply: r.reply, ext: true }));
const prWho = r => r.parent_name || L('🔒 من غير اسم', '🔒 Anonymous');
const PR_pending = () => { const a = IS_LIVE ? D.parentReviews : prDemoAll(); return Array.isArray(a) ? a.filter(r => r.status === 'pending').length : 0; };

// بيتنادوا من js/backend.js وقت التحميل
async function prLoadPublic(sb) { try { const r = await sb.rpc('public_parent_reviews'); return Array.isArray(r.data) ? r.data : []; } catch (e) { return []; } }
async function prLoadAdmin(sb) {
  try { const r = await sb.from('parent_reviews').select(PR_COLS).order('created_at', { ascending: false }).limit(2000); if (r.error) { console.warn('parent_reviews', r.error.message); return null; } return r.data || []; }
  catch (e) { return null; }
}

/* ---------- الصفحة الرئيسية ---------- */
function prRole(r) {
  const who = r.rel === 'mother' ? L('ولية أمر', 'Parent') : L('ولي أمر', 'Parent');
  const where = r.grade ? gradeName(r.grade) : r.stage ? stageName(r.stage) : '';
  return where ? who + ' – ' + where : who;
}
function PR_homeReviews(H) {
  const src = H.reviews.source || 'both';
  const live = src === 'manual' ? [] : prPublic().filter(r => r.kind === 'review').map(r => ({ name: r.name, role: prRole(r), text: r.text, stars: r.stars || 5, img: '', g: r.rel === 'mother' ? 'f' : r.rel === 'father' ? 'm' : '', reply: r.reply || '' }));
  return [...live, ...(src === 'live' ? [] : (H.reviews.items || []))];
}
function PR_homeFaq(H) {
  return [...(H.faq.items || []), ...prPublic().filter(r => r.kind === 'question' && r.reply).map(r => ({ q: r.text, a: r.reply }))];
}

/* ---------- الإجراءات ---------- */
async function PR_update(id, patch, okMsg) {
  if (IS_LIVE) {
    const { data, error } = await LIVE.sb.from('parent_reviews').update(patch).eq('id', id).select(PR_COLS).maybeSingle();
    if (error) return toast(liveErr(error.message), 'bad'), false;
    if (!data) return toast(L('العملية دي مش مسموحة بالصلاحيات الحالية', 'Not allowed with the current permissions'), 'bad'), false;
    const i = D.parentReviews.findIndex(x => x.id === id); if (i >= 0) D.parentReviews[i] = data;
    D.pubReviews = await prLoadPublic(LIVE.sb);
  } else {
    const a = prDemoAll(); const r = a.find(x => x.id === id); if (!r) return false;
    if (patch.status === 'published' && r.status !== 'published') r.published_at = new Date().toISOString();
    if ('reply' in patch) { patch.reply = (patch.reply || '').trim() || null; r.replied_at = patch.reply ? new Date().toISOString() : null; }
    Object.assign(r, patch); prDemoSave(a);
  }
  if (okMsg) toast(okMsg, 'ok');
  render(); return true;
}
const PR_publish = id => PR_update(id, { status: 'published' }, L('اتنشر ✓ وظهر على الموقع', 'Published ✓ – live on the site'));
const PR_hide = id => PR_update(id, { status: 'hidden' }, L('اتشال من الموقع', 'Removed from the site'));
function PR_delete(id) {
  confirmBox(L('حذف نهائي؟ مش هتقدر ترجّعه.', 'Delete permanently? This can’t be undone.'), async () => {
    if (IS_LIVE) {
      const { data, error } = await LIVE.sb.from('parent_reviews').delete().eq('id', id).select('id');
      if (error) return toast(liveErr(error.message), 'bad');
      if (!data || !data.length) return toast(L('العملية دي مش مسموحة بالصلاحيات الحالية', 'Not allowed with the current permissions'), 'bad');
      D.parentReviews = D.parentReviews.filter(x => x.id !== id); D.pubReviews = await prLoadPublic(LIVE.sb);
    } else prDemoSave(prDemoAll().filter(x => x.id !== id));
    toast(L('اتحذف', 'Deleted')); render();
  }, L('حذف', 'Delete'));
}
function PR_reply(id) {
  const r = prAll().find(x => x.id === id); if (!r) return;
  modal(L('الرد على', 'Reply to') + ' ' + esc(prWho(r)), `<div class="pr-quote">${r.kind === 'teacher' ? '👩‍🏫 <b>' + esc(prTName(r.teacher_id)) + '</b><br>' : ''}${r.kind !== 'question' ? stars(r.stars) + ' ' : ''}${esc(r.body)}</div>
    <div class="field"><label>${L('ردّك', 'Your reply')}</label><textarea class="input" id="pr_rep" rows="5" maxlength="1000" placeholder="${L('مثلاً: شكراً لثقتك، ربنا يوفق ابنك 💙', 'e.g. Thank you for your trust!')}">${esc(r.reply || '')}</textarea></div>
    <label class="row small" style="gap:8px;cursor:pointer"><input type="checkbox" id="pr_rep_pub" ${r.reply_published !== false ? 'checked' : ''}> ${L('إظهار الرد على الموقع تحت', 'Show the reply on the site under the')} ${r.kind === 'question' ? L('السؤال', 'question') : L('الرأي', 'review')}</label>
    ${r.status !== 'published' ? `<div class="notice info" style="margin-top:12px">${icon('eye')} ${L('الرد هيظهر لما تنشر', 'The reply appears once you publish the')} ${r.kind === 'question' ? L('السؤال', 'question') : L('الرأي', 'review')}${r.kind === 'question' ? L(' – والسؤال بيظهر في الأسئلة الشائعة بعد ما يكون ليه رد', ' – questions show in the FAQ only once answered') : ''}.</div>` : ''}`,
    `${r.reply ? `<button class="btn bad ghost" onclick="closeModal();PR_update(${+id},{reply:null},L('اتمسح الرد','Reply removed'))">${icon('trash')} ${L('مسح الرد', 'Remove reply')}</button>` : ''}
     ${r.status !== 'published' ? `<button class="btn ok" onclick="PR_saveReply(${+id},true)">${icon('check')} ${L('حفظ ونشر', 'Save & publish')}</button>` : ''}
     <button class="btn gold" onclick="PR_saveReply(${+id},false)">${L('حفظ الرد', 'Save reply')}</button>`);
  setTimeout(() => $('#pr_rep')?.focus(), 60);
}
async function PR_saveReply(id, publish) {
  const t = ($('#pr_rep')?.value || '').trim(); if (!t) return toast(L('اكتب الرد الأول', 'Write the reply first'), 'bad');
  const patch = { reply: t, reply_published: !!$('#pr_rep_pub')?.checked }; if (publish) patch.status = 'published';
  closeModal(); await PR_update(id, patch, publish ? L('اتحفظ الرد واتنشر ✓', 'Reply saved & published ✓') : L('اتحفظ الرد ✓', 'Reply saved ✓'));
}
const PR_toggleReply = (id, on) => PR_update(id, { reply_published: on }, on ? L('الرد ظاهر على الموقع', 'Reply shown on the site') : L('الرد اتخفى من الموقع', 'Reply hidden from the site'));
async function PR_refresh() {
  if (IS_LIVE) { D.parentReviews = await prLoadAdmin(LIVE.sb); D.pubReviews = await prLoadPublic(LIVE.sb); }
  render(); toast(L('اتحدّث ✓', 'Refreshed ✓'), 'ok');
}
function PR_copy(q) { const u = PR_url(q ? 'question' : ''); (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(() => toast(L('اتنسخ اللينك ✓', 'Link copied ✓'), 'ok'), () => prompt(L('انسخ اللينك:', 'Copy the link:'), u)); }
const PR_waTeacher = tid => { const n = tid ? prTName(tid) : ''; const u = tid ? PR_url('t', tid) : PR_url('teacher'); return L(`أهلاً بحضرتك 👋\nممكن تقيّم ${n ? 'الأستاذ/ة ' + n : 'مدرس ابنك'} في NEXIUM FUTURA ACADEMY؟ دقيقة واحدة ومن غير تسجيل:\n${u}\n\n🔒 التقييم سرّي: مش بنسأل عن بيانات الطالب، وتقدر تقيّم من غير اسمك.\nتقييمك بيساعدنا نحافظ على المستوى 💙`, `Hello 👋\nCould you rate ${n || 'your child’s teacher'} at NEXIUM FUTURA ACADEMY? One minute, no sign-up:\n${u}\n\nThank you 💙`); };
function PR_copyTeacher(tid) { const u = tid ? PR_url('t', tid) : PR_url('teacher'); (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(() => toast(L('اتنسخ لينك المدرس ✓', 'Teacher link copied ✓'), 'ok'), () => prompt(L('انسخ اللينك:', 'Copy the link:'), u)); }
// أزرار لينك المدرس (في صفحة تقييمات المدرسين)
const PR_teacherLinkBtns = tid => `<div class="row" style="gap:6px;margin-top:12px;padding-top:10px;border-top:1px dashed var(--line)"><span class="tiny muted" style="flex:1">🔗 ${L('لينك تقييم المدرس', 'Teacher rating link')}</span><button class="btn sm ghost" onclick="PR_copyTeacher('${esc(tid)}')">${L('نسخ', 'Copy')}</button><a class="btn sm gold" href="https://wa.me/?text=${encodeURIComponent(PR_waTeacher(tid))}" target="_blank" rel="noopener">${bicon('whatsapp', 14)}</a></div>`;
const PR_waMsg = () => L(`أهلاً بحضرتك 👋\nرأيك يهمنا جداً! ممكن تقيّم تجربتكم مع NEXIUM FUTURA ACADEMY في دقيقة (من غير تسجيل):\n${PR_url()}\n\nشكراً لثقتكم 💙`, `Hello 👋\nYour opinion matters! Rate your experience with NEXIUM FUTURA ACADEMY in a minute (no sign-up):\n${PR_url()}\n\nThank you 💙`);

/* ---------- صفحة لوحة الإدارة ---------- */
function AD_previews() {
  const all0 = prAll();
  if (IS_LIVE && !Array.isArray(D.parentReviews)) return `<div class="page-h"><div><div class="crumbs">${L('الأكاديمية', 'Academy')}</div><h1>${L('آراء وأسئلة أولياء الأمور', 'Parent reviews & questions')}</h1></div></div>
    <div class="notice warn">${icon('shield')}<div><b>${L('محتاج خطوة واحدة في Supabase', 'One step needed in Supabase')}</b><br>${L('افتح Supabase ← SQL Editor ← الصق ملف', 'Open Supabase → SQL Editor → paste the file')} <code>supabase/parent_reviews.sql</code> ${L('كله واضغط Run، وبعدين اضغط تحديث.', 'and press Run, then refresh.')}</div></div>
    <button class="btn" style="margin-top:12px" onclick="PR_refresh()">↻ ${L('تحديث', 'Refresh')}</button>`;
  const cnt = st => all0.filter(r => st === 'all' || r.status === st).length;
  const revs = all0.filter(r => r.kind !== 'question' && r.status === 'published');
  const tchs = (D.teachers || []).filter(t => t.active); if (PR.linkT && !tchs.some(t => t.id === PR.linkT)) PR.linkT = ''; const avg = revs.length ? revs.reduce((s, r) => s + (+r.stars || 0), 0) / revs.length : 0;
  const ql = PR.q.trim().toLowerCase();
  const list = all0.filter(r => (PR.tab === 'all' || r.status === PR.tab) && (PR.kind === 'all' || r.kind === PR.kind) && (!PR.tid || r.teacher_id === PR.tid) && (!PR.low || (r.kind === 'teacher' && +r.stars <= PR_LOW)) && (!ql || [r.parent_name, r.student_name, r.body, r.reply, r.teacher_id ? prTName(r.teacher_id) : ''].some(x => String(x || '').toLowerCase().includes(ql))))
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  const tabs = [['pending', L('بانتظار المراجعة', 'Awaiting review')], ['published', L('منشور', 'Published')], ['hidden', L('غير منشور', 'Unpublished')], ['all', L('الكل', 'All')]];
  const url = PR_url();
  return `<div class="page-h"><div><div class="crumbs">${L('الأكاديمية', 'Academy')}</div><h1>${L('آراء وأسئلة أولياء الأمور', 'Parent reviews & questions')}</h1><p>${L('ابعت لينك التقييم لأولياء الأمور، وأي رأي أو سؤال مش هيظهر على الموقع غير بعد ما توافق عليه.', 'Send the review link to parents – nothing appears on the site until you approve it.')}</p></div><button class="btn ghost" onclick="PR_refresh()">↻ ${L('تحديث', 'Refresh')}</button></div>

  <div class="card pr-link"><div class="row between" style="gap:14px;align-items:flex-start"><div style="flex:1;min-width:240px">
      <b>🔗 ${L('لينك التقييم لأولياء الأمور', 'Review link for parents')}</b>
      <div class="small muted" style="margin:2px 0 10px">${L('من غير تسجيل دخول – ولي الأمر بيكتب اسمه واسم ابنه ويقيّم أو يسأل.', 'No sign-in – the parent writes their name and their child’s, then rates or asks.')}</div>
      <div class="pr-url"><input class="input num" dir="ltr" readonly value="${esc(url)}" onclick="this.select()"><button class="btn" onclick="PR_copy()">${L('نسخ', 'Copy')}</button></div>
    </div>
    <div class="pr-link-acts"><a class="btn gold" href="https://wa.me/?text=${encodeURIComponent(PR_waMsg())}" target="_blank" rel="noopener">${bicon('whatsapp', 16)} ${L('ابعته واتساب', 'Send on WhatsApp')}</a>
      <a class="btn ghost" href="${esc(url)}" target="_blank" rel="noopener">${icon('ext')} ${L('افتح الصفحة', 'Open page')}</a>
      <button class="btn ghost" onclick="PR_copy(true)">${icon('quest')} ${L('نسخ لينك الأسئلة', 'Copy questions link')}</button></div></div>
    <div class="pr-tlink"><div style="flex:1;min-width:240px"><b>👩‍🏫 ${L('لينك تقييم مدرس', 'Teacher rating link')}</b> <span class="pill navy">🔒 ${L('سرّي', 'Confidential')}</span><div class="small muted">${L('صفحة منفصلة من غير أي بيانات عن الطالب، وولي الأمر بيختار يظهر باسمه أو من غير اسم. اختار مدرس عشان اللينك يفتح عليه على طول (وتعرف تقييم كل مدرس لوحده)، أو سيبها "كل المدرسين" وولي الأمر يختار من القائمة.', 'Pick a teacher for a link that opens on them directly, or leave “All teachers” so the parent chooses.')}</div></div>
      <select class="input" style="width:auto;min-width:200px" onchange="PR.linkT=this.value;render()"><option value="">${L('كل المدرسين (يختار من القائمة)', 'All teachers (parent chooses)')}</option>${tchs.map(t => `<option value="${esc(t.id)}" ${PR.linkT === t.id ? 'selected' : ''}>${esc(tName(t))}</option>`).join('')}</select>
      <button class="btn" onclick="PR_copyTeacher(PR.linkT)">${L('نسخ', 'Copy')}</button>
      <a class="btn gold" href="https://wa.me/?text=${encodeURIComponent(PR_waTeacher(PR.linkT))}" target="_blank" rel="noopener">${bicon('whatsapp', 16)} ${L('واتساب', 'WhatsApp')}</a>
      <a class="btn ghost" href="${esc(PR.linkT ? PR_url('t', PR.linkT) : PR_url('teacher'))}" target="_blank" rel="noopener">${icon('ext')}</a></div></div>

  <div class="grid g4 pr-stats">
    <div class="card pr-stat pend" onclick="PR.tab='pending';render()"><b class="num">${cnt('pending')}</b><span>${L('بانتظار المراجعة', 'Awaiting review')}</span></div>
    <div class="card pr-stat ok" onclick="PR.tab='published';render()"><b class="num">${cnt('published')}</b><span>${L('منشور على الموقع', 'Published')}</span></div>
    <div class="card pr-stat" onclick="PR.tab='hidden';render()"><b class="num">${cnt('hidden')}</b><span>${L('غير منشور', 'Unpublished')}</span></div>
    <div class="card pr-stat gold"><b class="num">${avg ? avg.toFixed(1) : '—'}</b><span>${stars(avg)} ${L('متوسط المنشور', 'avg. published')}</span></div>
  </div>

  <div class="row between" style="gap:10px;margin-bottom:4px">
    <div class="tabs" style="margin:0">${tabs.map(([k, l]) => `<button class="${PR.tab === k ? 'on' : ''}" onclick="PR.tab='${k}';render()">${l} <span class="num pr-tc">${cnt(k)}</span></button>`).join('')}</div>
    <div class="row" style="gap:8px"><select class="input" style="width:auto" onchange="PR.kind=this.value;render()">${[['all', L('الكل', 'All')], ['review', L('تقييم الأكاديمية', 'Academy reviews')], ['teacher', L('تقييم المدرسين', 'Teacher ratings')], ['question', L('الأسئلة', 'Questions')]].map(([k, t]) => `<option value="${k}" ${PR.kind === k ? 'selected' : ''}>${t}</option>`).join('')}</select>
    <button class="btn sm ${PR.low ? 'bad' : 'ghost'}" onclick="PR.low=!PR.low;if(PR.low){PR.kind='teacher';PR.tab='all'};render()">⚠️ ${L('التقييمات المنخفضة', 'Low ratings')} <span class="num">${all0.filter(r => r.kind === 'teacher' && +r.stars <= PR_LOW).length}</span></button>
    ${PR.kind === 'teacher' || PR.tid ? `<select class="input" style="width:auto" onchange="PR.tid=this.value;render()"><option value="">${L('كل المدرسين', 'All teachers')}</option>${(D.teachers || []).map(t => `<option value="${esc(t.id)}" ${PR.tid === t.id ? 'selected' : ''}>${esc(tName(t))} (${all0.filter(r => r.teacher_id === t.id).length})</option>`).join('')}</select>` : ''}
    <input class="input" style="width:200px" placeholder="${L('بحث بالاسم أو الكلام…', 'Search name or text…')}" value="${esc(PR.q)}" onchange="PR.q=this.value;render()"></div>
  </div>

  ${PR.kind === 'teacher' && !PR.tid ? PR_attentionHTML() : ''}
  <div class="pr-list">${list.map(PR_card).join('') || `<div class="card">${emptyBox(PR.tab === 'pending' ? L('مفيش حاجة بانتظار المراجعة 👌', 'Nothing awaiting review 👌') : L('مفيش نتائج', 'No results'), 'star')}</div>`}</div>
  ${IS_LIVE ? '' : `<div class="notice info" style="margin-top:14px">${icon('eye')} ${L('النسخة التجريبية: الآراء محفوظة في المتصفح ده بس. جرّب تبعت رأي من لينك التقييم وارجع اضغط تحديث.', 'Demo: reviews are stored in this browser only. Send one from the link, then press refresh.')}</div>`}`;
}

function PR_card(r) {
  const pub = r.status === 'published', hid = r.status === 'hidden', q = r.kind === 'question', T = r.kind === 'teacher', id = +r.id;
  const g = r.relation === 'mother' ? 'f' : r.relation === 'father' ? 'm' : '';
  const meta = [r.student_name ? L('ولي أمر الطالب:', 'Parent of:') + ' <b>' + esc(r.student_name) + '</b>' : '', r.relation === 'father' ? L('الأب', 'Father') : r.relation === 'mother' ? L('الأم', 'Mother') : '', r.grade ? esc(gradeName(r.grade)) + (r.stage ? ' · ' + esc(stageName(r.stage)) : '') : r.stage ? esc(stageName(r.stage)) : ''].filter(Boolean).join(' · ');
  const stPill = pub ? `<span class="pill ok">${L('منشور', 'Published')}</span>` : hid ? `<span class="pill gray">${L('غير منشور', 'Unpublished')}</span>` : `<span class="pill gold">${L('بانتظار المراجعة', 'Awaiting review')}</span>`;
  return `<div class="card pr-card ${r.status}">
    <div class="pr-head"><div class="row" style="gap:8px">${q ? `<span class="pill info">${icon('quest')} ${L('سؤال', 'Question')}</span>` : T ? `<span class="pill gold pr-tpill" onclick="PR.kind='teacher';PR.tid='${esc(r.teacher_id)}';render()" title="${L('كل تقييمات المدرس ده', 'All ratings for this teacher')}">👩‍🏫 ${L('تقييم مدرس:', 'Teacher:')} <b>${esc(prTName(r.teacher_id))}</b></span>` : `<span class="pill navy">★ ${L('تقييم الأكاديمية', 'Academy review')}</span>`}${stPill}${T && +r.stars <= PR_LOW ? `<span class="pill bad">⚠️ ${L('تقييم منخفض', 'Low rating')}</span>` : ''}</div><span class="small muted" title="${esc(fmtDT(r.created_at))}">${Date.now() - new Date(r.created_at).getTime() < 60000 ? L('الآن', 'just now') : esc(relTime(r.created_at))}</span></div>
    <div class="pr-main">
      <div class="row" style="gap:12px;align-items:flex-start">${r.parent_name ? `<img class="av-img pr-av" src="${esc(genderAvatar(r.parent_name, g))}" alt="">` : '<div class="pr-av pr-anon">🔒</div>'}
        <div style="flex:1;min-width:0"><div class="row" style="gap:10px"><b class="pr-name ${r.parent_name ? '' : 'anon'}">${esc(prWho(r))}</b>${q ? '' : stars(r.stars)}</div>${T ? `<div class="tiny muted">${r.parent_name ? L('اختار يظهر باسمه على الموقع', 'Chose to show their name') : L('تقييم سرّي – ولي الأمر اختار من غير اسم (الاسم مش متسجّل)', 'Confidential – the parent chose to stay anonymous (no name stored)')}</div>` : meta ? `<div class="tiny muted">${meta}</div>` : ''}
        ${r.body ? `<p class="pr-text">${esc(r.body)}</p>` : `<p class="pr-text muted small">${L('(نجوم بس من غير تعليق)', '(stars only, no comment)')}</p>`}
        ${r.reply ? `<div class="pr-reply ${r.reply_published === false ? 'off' : ''}"><div class="row between" style="gap:8px"><b>${icon('reply')} ${L('ردّك', 'Your reply')}</b><label class="row tiny" style="gap:6px;cursor:pointer" title="${L('إظهار الرد على الموقع', 'Show reply on the site')}">${r.reply_published === false ? L('مخفي', 'Hidden') : L('ظاهر على الموقع', 'Shown on site')}<span class="sw"><input type="checkbox" ${r.reply_published === false ? '' : 'checked'} onchange="PR_toggleReply(${id},this.checked)"><span></span></span></label></div><div>${esc(r.reply)}</div></div>` : ''}
        </div></div>
      <div class="pr-acts">
        <button class="pr-btn ${pub ? 'on ok' : ''}" ${pub ? 'disabled' : ''} onclick="PR_publish(${id})">${icon('check')} ${L('منشور', 'Published')}</button>
        <button class="pr-btn ${hid ? 'on' : ''}" ${hid ? 'disabled' : ''} onclick="PR_hide(${id})">${icon('x')} ${L('غير منشور', 'Unpublished')}</button>
        <button class="pr-btn" onclick="PR_reply(${id})">${icon('reply')} ${r.reply ? L('تعديل الرد', 'Edit reply') : L('الرد', 'Reply')}</button>
        <span style="flex:1"></span>
        <button class="pr-del" title="${L('حذف', 'Delete')}" onclick="PR_delete(${id})">${icon('trash')}</button>
      </div>
    </div></div>`;
}

/* ---------- مدرسين محتاجين متابعة (أي تقييم 2 نجوم أو أقل – منشور أو لا) ---------- */
const PR_LOW = 2;
function PR_attention() {
  const by = {};
  prAll().filter(r => r.kind === 'teacher' && r.teacher_id && +r.stars <= PR_LOW).forEach(r => { (by[r.teacher_id] = by[r.teacher_id] || []).push(r); });
  return Object.entries(by).map(([tid, low]) => {
    const all = prAll().filter(r => r.kind === 'teacher' && r.teacher_id === tid && +r.stars);
    return { tid, n: low.length, total: all.length, avg: all.reduce((a, r) => a + +r.stars, 0) / (all.length || 1), last: low.map(r => String(r.created_at)).sort().pop(), pend: low.filter(r => r.status === 'pending').length };
  }).sort((a, b) => b.n - a.n || b.last.localeCompare(a.last));
}
function PR_attentionHTML() {
  if (!can('cnt.reviews')) return '';
  const A = PR_attention();
  return `<div class="card pr-att"><div class="row between" style="margin-bottom:${A.length ? 10 : 0}px"><h3>⚠️ ${L('مدرسين محتاجين متابعة', 'Teachers needing attention')} ${A.length ? `<span class="pill bad num">${A.length}</span>` : ''}</h3><span class="tiny muted">${L('أي تقييم من اللينك بـ 2 نجوم أو أقل – منشور أو لا', 'Any link rating of 2 stars or less – published or not')}</span></div>
    ${A.length ? A.map(x => { const t = tchById(x.tid); return `<div class="pr-att-row">${t ? avatarHTML(t, 'sm') : '<div class="pr-av pr-anon" style="width:36px;height:36px">?</div>'}<div style="flex:1;min-width:0"><b>${esc(prTName(x.tid))}</b><div class="tiny muted"><b class="num" style="color:var(--bad)">${x.n}</b> ${L('تقييم منخفض من', 'low ratings out of')} <span class="num">${x.total}</span> · ${L('متوسط تقييمات اللينك', 'link average')} ${stars(x.avg)} <span class="num">${x.avg.toFixed(1)}</span>${x.pend ? ` · <span style="color:var(--warn)">${x.pend} ${L('لسه ما اتراجعش', 'not reviewed yet')}</span>` : ''}</div></div><button class="btn sm ghost" onclick="PR.tab='all';PR.kind='teacher';PR.tid='${esc(x.tid)}';PR.low=true;go('previews')">${L('عرض التقييمات', 'View ratings')}</button></div>`; }).join('') : `<div class="small muted" style="margin-top:6px">✅ ${L('مفيش مدرس عنده تقييمات منخفضة دلوقتي', 'No teacher has low ratings right now')}</div>`}</div>`;
}

/* ---------- الصفحة الرئيسية: آراء أولياء الأمور في كل مدرس ---------- */
function PR_teacherReviewsList(tid) {
  const own = typeof stuById === 'function' && Array.isArray(D.ratings) ? D.ratings.filter(r => r.teacherId === tid).map(r => ({ stars: +r.stars, comment: r.comment, parent: stuById(r.studentId)?.parent || L('ولي أمر', 'A parent') })) : [];
  return [...PR_teacherAsRatings(tid), ...own];
}
function LP_tReviews(tid) {
  const t = (typeof publicTeachers === 'function' ? publicTeachers() : []).find(x => x.id === tid) || tchById(tid) || {};
  const rs = PR_teacherReviewsList(tid);
  modal(`${L('آراء أولياء الأمور في', 'Parent reviews for')} ${esc(t.name ? tName(t) : '')}`, `${t.r ? `<div class="row" style="gap:8px;margin-bottom:10px">${stars(t.r.v)} <b class="num">${t.r.v ? t.r.v.toFixed(1) : '—'}</b> <span class="small muted">(${t.r.n} ${L('تقييم', 'ratings')})</span></div>` : ''}
    ${rs.length ? rs.map(r => `<div class="lp-trev"><div class="row between" style="gap:8px"><b class="small">${esc(r.parent)}</b>${stars(r.stars)}</div>${r.comment ? `<div class="small" style="margin-top:4px;line-height:1.8">${esc(r.comment)}</div>` : ''}${r.reply ? `<div class="lp-rev-reply" style="margin:8px 0 0"><b>${L('رد الأكاديمية', 'Academy reply')}</b>${esc(r.reply)}</div>` : ''}</div>`).join('') : `<div class="muted small">${L('لسه مفيش آراء مكتوبة', 'No written reviews yet')}</div>`}`);
}
const LP_tReviewsBtn = tid => { const n = PR_teacherReviewsList(tid).length; return n ? `<button class="lp-trev-btn" onclick="LP_tReviews('${esc(tid)}')">💬 ${L('آراء أولياء الأمور', 'Parent reviews')} (<span class="num">${n}</span>)</button>` : ''; };
