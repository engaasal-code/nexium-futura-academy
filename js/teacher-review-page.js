/* =====================================================================
   صفحة تقييم المدرسين (teacher-review.html) – سرّية
   - من غير أي بيانات عن الطالب (لا اسم، لا مرحلة، لا صف).
   - نجوم + رأي (اختياري) + ولي الأمر بيختار: "من غير اسم" (الاسم مش بيتبعت خالص) أو "باسمي".
   - لينك لكل المدرسين: teacher-review.html  ·  لمدرس محدد: teacher-review.html?t=كود_المدرس
   - النسخة الحقيقية: Supabase (submit_parent_review بنوع teacher) – والتقييم بيستنى موافقة الإدارة.
   - النسخة التجريبية: بيتحفظ في المتصفح.
   ===================================================================== */
(function () {
  const $ = id => document.getElementById(id);
  const STAR_L = ['', 'ضعيف', 'مقبول', 'جيد', 'جيد جداً', 'ممتاز'];
  const ERR = {
    TEACHER: 'اختار المدرس من القائمة', STARS: 'اختار عدد النجوم', NAME: 'اكتب اسمك (حرفين على الأقل) – أو اختار "من غير اسم"',
    TEXT: 'الرأي طويل أوي (800 حرف بالكتير)', LIMIT: 'وصلنا منك تقييمات كتير النهارده – شكراً! جرّب تاني بكرة.', BUSY: 'فيه ضغط حالياً – جرّب تاني بعد شوية.',
  };
  const QS = new URLSearchParams(location.search);
  const F = { teacher: QS.get('t') || '', fixed: !!QS.get('t'), teachers: [], stars: 0, named: false, busy: false };
  const LIVE = typeof IS_LIVE !== 'undefined' && IS_LIVE;
  const sb = LIVE ? supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  $('tr_y').textContent = new Date().getFullYear();

  /* ---------- المدرس ---------- */
  const isF = n => { n = String(n || '').trim(); if (/^(أستاذة|استاذة|الأستاذة|Mrs\.?|Ms\.?|Miss)\s/i.test(n)) return true; if (/^(أستاذ|استاذ|Mr\.?)\s/i.test(n)) return false; const w = n.replace(/^(أ\.|ا\.|د\.|م\.)\s*/, '').split(/\s+/)[0] || ''; return /^عبد/.test(w) ? false : /(ة|ه|اء|ى)$/.test(w) && w.length > 2; };
  const tImg = t => { const p = String(t.photo || ''); return /^(https:\/\/|assets\/|data:image\/)/.test(p) ? p : (isF(t.name) ? 'assets/avatars/teacher-female.svg' : 'assets/avatars/teacher-male.svg'); };
  const curT = () => F.teachers.find(t => t.id === F.teacher);

  async function loadTeachers() {
    let ts = [], subs = [];
    try {
      if (LIVE) {
        const [a, b] = await Promise.all([sb.rpc('public_teachers'), sb.from('subjects').select('id,ar')]);
        ts = Array.isArray(a.data) ? a.data : []; subs = b.data || [];
      } else { const d = JSON.parse(localStorage.getItem('nexium_demo_v1') || 'null'); if (d) { ts = (d.teachers || []).filter(t => t.active).map(t => ({ id: t.id, name: t.name, photo: t.photo, subject_ids: (t.subjects || []).map(x => x.id) })); subs = d.subjects || []; } }
    } catch (e) { console.warn(e); $('rv_tlist').innerHTML = '<div class="tiny muted">تعذّر تحميل المدرسين – حدّث الصفحة.</div>'; return; }
    const sn = Object.fromEntries(subs.map(x => [x.id, x.ar]));
    F.teachers = ts.map(t => ({ id: t.id, name: t.name, photo: t.photo, subj: [...new Set((t.subject_ids || []).map(id => sn[id]).filter(Boolean))].slice(0, 3).join(' · ') }));
    if (F.teacher && !curT()) { F.teacher = ''; F.fixed = false; }   // لينك قديم لمدرس اتوقف
    paintTeachers();
  }
  function paintTeachers() {
    const cur = curT();
    $('tr_title').textContent = F.fixed && cur ? 'قيّم ' + cur.name : 'قيّم المدرس';
    $('rv_tsel').classList.toggle('hidden', !cur); $('rv_tpick').classList.toggle('hidden', !!cur);
    if (cur) {
      $('rv_tsel').innerHTML = `<img src="${esc(tImg(cur))}" alt=""><div><b>${esc(cur.name)}</b>${cur.subj ? `<div class="tiny muted">${esc(cur.subj)}</div>` : ''}</div>${F.fixed ? '' : '<button type="button" class="btn sm ghost" id="rv_tchange">تغيير</button>'}`;
      if ($('rv_tchange')) $('rv_tchange').onclick = () => { F.teacher = ''; paintTeachers(); $('rv_tq').focus(); };
    }
    const q = $('rv_tq').value.trim();
    const list = F.teachers.filter(t => !q || (t.name + ' ' + t.subj).includes(q));
    $('rv_tlist').innerHTML = list.map(t => `<button type="button" class="rv-t" data-id="${esc(t.id)}"><img src="${esc(tImg(t))}" alt="" loading="lazy"><span><b>${esc(t.name)}</b>${t.subj ? `<i>${esc(t.subj)}</i>` : ''}</span></button>`).join('') || `<div class="tiny muted">${F.teachers.length ? 'مفيش مدرس بالاسم ده' : 'مفيش مدرسين متاحين حالياً'}</div>`;
    $('rv_tlist').querySelectorAll('.rv-t').forEach(b => b.onclick = () => { F.teacher = b.dataset.id; paintTeachers(); hideErr(); });
  }
  $('rv_tq').oninput = paintTeachers;

  /* ---------- النجوم ---------- */
  const starBtns = [...document.querySelectorAll('#rv_stars button')];
  const paintStars = n => { starBtns.forEach(b => b.classList.toggle('on', +b.dataset.v <= n)); $('rv_stars_l').textContent = STAR_L[n] || ''; };
  starBtns.forEach(b => {
    b.setAttribute('role', 'radio');
    b.onclick = () => { F.stars = +b.dataset.v; paintStars(F.stars); starBtns.forEach(x => x.setAttribute('aria-checked', +x.dataset.v === F.stars)); hideErr(); };
    b.onmouseenter = () => paintStars(+b.dataset.v);
  });
  $('rv_stars').onmouseleave = () => paintStars(F.stars);
  $('tr_body').oninput = () => { $('tr_count').textContent = $('tr_body').value.length; };

  /* ---------- الاسم: من غير اسم / باسمي ---------- */
  const nameBtns = [...document.querySelectorAll('.tr-name-opts button')];
  function setNamed(on) {
    F.named = on;
    nameBtns.forEach(b => { const s = (b.dataset.v === '1') === on; b.classList.toggle('on', s); b.setAttribute('aria-checked', s); });
    $('tr_name').classList.toggle('hidden', !on); $('tr_name').classList.remove('bad-field');
    $('tr_note').textContent = on ? 'التقييم بيوصل لإدارة الأكاديمية، وبعد المراجعة ممكن يظهر على الموقع باسمك.' : 'من غير اسم: مش بنحفظ اسمك خالص – لا المدرس ولا الإدارة هيعرفوا مين اللي قيّم. والتقييم ما بيظهرش على الموقع غير بعد المراجعة.';
    if (on) $('tr_name').focus();
  }
  nameBtns.forEach(b => b.onclick = () => setNamed(b.dataset.v === '1'));
  $('tr_name').addEventListener('input', () => $('tr_name').classList.remove('bad-field'));

  function showErr(code) { const e = $('tr_err'); e.textContent = ERR[code] || code; e.classList.remove('hidden'); }
  function hideErr() { $('tr_err').classList.add('hidden'); }

  async function send(v) {
    if (LIVE) {
      const { data, error } = await sb.rpc('submit_parent_review', { p_kind: 'teacher', p_parent: v.name, p_student: null, p_stage: null, p_grade: null, p_relation: null, p_stars: v.stars, p_body: v.body, p_hp: v.hp, p_teacher: v.teacher, p_show_name: v.named });
      if (error) { console.warn(error); throw new Error(/function|schema cache/i.test(error.message) ? 'الخدمة لسه بتتجهز – جرّب تاني بعد شوية.' : 'تعذّر الإرسال – اتأكد من الإنترنت وجرّب تاني.'); }
      return data;
    }
    if (v.hp) return 'OK';
    const KEY = 'nexium_demo_reviews'; let a = []; try { a = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) {}
    a.unshift({ id: Date.now(), kind: 'teacher', teacher_id: v.teacher, parent_name: v.named ? v.name : null, show_name: v.named, student_name: null, stage: null, grade: null, relation: null, stars: v.stars, body: v.body, status: 'pending', reply: null, reply_published: true, created_at: new Date().toISOString(), published_at: null });
    try { localStorage.setItem(KEY, JSON.stringify(a)); } catch (e) {}
    return 'OK';
  }

  $('tr_form').onsubmit = async e => {
    e.preventDefault(); if (F.busy) return; hideErr();
    const v = { teacher: F.teacher, stars: F.stars, body: $('tr_body').value.trim(), named: F.named, name: F.named ? $('tr_name').value.replace(/\s+/g, ' ').trim() : null, hp: $('tr_hp').value };
    if (!v.teacher) { showErr('TEACHER'); $('rv_tq').focus(); return; }
    if (!v.stars) { showErr('STARS'); starBtns[0].focus(); return; }
    if (v.named && v.name.length < 2) { showErr('NAME'); $('tr_name').classList.add('bad-field'); $('tr_name').focus(); return; }
    F.busy = true; const btn = $('tr_send'); btn.disabled = true; btn.textContent = 'جاري الإرسال…';
    try {
      const r = await send(v);
      if (r !== 'OK') { showErr(r); if (r === 'TEACHER') { F.teacher = ''; F.fixed = false; paintTeachers(); } return; }
      $('tr_done_t').textContent = v.named ? 'شكراً يا ' + (v.name.length > 24 ? v.name.split(' ').slice(0, 2).join(' ') : v.name) + '! 💛' : 'شكراً لك! 💛';
      $('tr_done_p').textContent = v.named ? 'تقييمك وصل لإدارة الأكاديمية، وهيظهر بعد المراجعة.' : 'تقييمك وصل لإدارة الأكاديمية من غير اسم – محدش هيعرف مين اللي قيّم.';
      $('tr_again').classList.toggle('hidden', F.fixed);
      $('tr_form_card').classList.add('hidden'); $('tr_done').classList.remove('hidden');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) { showErr(err.message); }
    finally { F.busy = false; btn.disabled = false; btn.textContent = 'إرسال التقييم'; }
  };
  $('tr_again').onclick = () => {
    F.teacher = ''; F.stars = 0; paintStars(0); $('tr_body').value = ''; $('tr_count').textContent = '0';
    $('tr_done').classList.add('hidden'); $('tr_form_card').classList.remove('hidden'); paintTeachers();
  };

  setNamed(false);
  loadTeachers();
})();
