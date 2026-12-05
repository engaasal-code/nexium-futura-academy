/* =====================================================================
   صفحة التقييم الخارجية (review.html)
   - ولي الأمر بيبعت تقييم أو سؤال من غير تسجيل دخول.
   - النسخة الحقيقية: بيتبعت لـ Supabase (دالة submit_parent_review) ويتحفظ "بانتظار المراجعة".
   - النسخة التجريبية: بيتحفظ في المتصفح ويظهر في لوحة الإدارة على نفس الجهاز.
   - لينك مباشر للسؤال: review.html?type=question
   - تقييم المدرسين: صفحة منفصلة teacher-review.html (js/teacher-review-page.js)
   ===================================================================== */
(function () {
  // تقييم المدرسين بقى صفحة منفصلة سرّية (teacher-review.html) – أي لينك مدرس قديم بيتحوّل لها
  const q0 = new URLSearchParams(location.search);
  if (q0.get('t') || q0.get('type') === 'teacher') { location.replace('teacher-review.html' + (q0.get('t') ? '?t=' + encodeURIComponent(q0.get('t')) : '')); return; }
  const $ = id => document.getElementById(id);
  const STAGES = [
    { id: 'kg', ar: 'رياض الأطفال', grades: [['KG1', 'KG1'], ['KG2', 'KG2']] },
    { id: 'pri', ar: 'الابتدائية', grades: [1, 2, 3, 4, 5, 6].map(n => ['G' + n, 'الصف ' + n]) },
    { id: 'prep', ar: 'الإعدادية / المتوسطة', grades: [7, 8, 9].map(n => ['G' + n, 'الصف ' + n]) },
    { id: 'sec', ar: 'الثانوية', grades: [10, 11, 12].map(n => ['G' + n, 'الصف ' + n]) },
    { id: 'summer', ar: 'كورسات الصيف', grades: [] },
  ];
  const STAR_L = ['', 'ضعيف', 'مقبول', 'جيد', 'جيد جداً', 'ممتاز'];
  const ERR = {
    NAME: 'اكتب اسم ولي الأمر (حرفين على الأقل)', STUDENT: 'اكتب اسم الطالب', STARS: 'اختار عدد النجوم',
    TEXT: 'اكتب رأيك أو سؤالك (3 أحرف على الأقل)', LIMIT: 'وصلنا منك أكتر من رأي النهارده – شكراً! جرّب تاني بكرة.',
    BUSY: 'فيه ضغط حالياً – جرّب تاني بعد شوية.', CONSENT: 'لازم توافق على النشر عشان نقدر نعرض رأيك',
  };
  const F = { kind: new URLSearchParams(location.search).get('type') === 'question' ? 'question' : 'review', rel: '', stars: 0, busy: false };
  const LIVE = typeof IS_LIVE !== 'undefined' && IS_LIVE;
  const sb = LIVE ? supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } }) : null;

  $('rv_y').textContent = new Date().getFullYear();
  $('rv_stage').insertAdjacentHTML('beforeend', STAGES.map(s => `<option value="${s.id}">${s.ar}</option>`).join(''));
  $('rv_stage').onchange = () => {
    const s = STAGES.find(x => x.id === $('rv_stage').value); const g = $('rv_grade');
    g.innerHTML = '<option value="">—</option>' + (s ? s.grades.map(([v, t]) => `<option value="${v}">${t}</option>`).join('') : '');
    g.disabled = !s || !s.grades.length;
  };

  function setKind(k) {
    F.kind = k; const q = k === 'question';
    document.querySelectorAll('.rv-seg button').forEach(b => { const on = b.dataset.kind === k; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    $('rv_stars_field').classList.toggle('hidden', q);
    $('rv_student_req').classList.toggle('hidden', q);
    $('rv_title').textContent = q ? 'اسألنا أي سؤال' : 'شاركنا رأيك';
    $('rv_sub').textContent = q ? 'اكتب سؤالك وفريق الأكاديمية هيرد عليك، وممكن السؤال والرد يظهروا في الأسئلة الشائعة عشان يفيدوا غيرك.' : 'رأيك بيفرق معانا وبيساعد أولياء أمور تانيين يختاروا. مش محتاج تسجّل دخول.';
    $('rv_body_l').innerHTML = (q ? 'سؤالك' : 'رأيك في الأكاديمية') + ' <b class="req"></b>';
    $('rv_body').placeholder = q ? 'مثلاً: الحصة مدتها قد إيه؟ ينفع أغيّر المدرس؟' : 'إيه اللي عجبك؟ المدرس، المواعيد، المتابعة، مستوى ابنك…';
    $('rv_ok_l').textContent = q ? 'أوافق إن سؤالي يظهر مع الرد في الأسئلة الشائعة على الموقع (من غير اسمي).' : 'أوافق إن رأيي يظهر على موقع الأكاديمية باسمي.';
    $('rv_send').textContent = q ? 'إرسال السؤال' : 'إرسال التقييم';
    hideErr();
  }
  document.querySelectorAll('.rv-seg button').forEach(b => b.onclick = () => setKind(b.dataset.kind));

  document.querySelectorAll('#rv_rel button').forEach(b => b.onclick = () => {
    F.rel = F.rel === b.dataset.v ? '' : b.dataset.v;
    document.querySelectorAll('#rv_rel button').forEach(x => x.classList.toggle('on', x.dataset.v === F.rel));
  });

  const starBtns = [...document.querySelectorAll('#rv_stars button')];
  const paintStars = n => { starBtns.forEach(b => b.classList.toggle('on', +b.dataset.v <= n)); $('rv_stars_l').textContent = STAR_L[n] || ''; };
  starBtns.forEach(b => {
    b.onclick = () => { F.stars = +b.dataset.v; paintStars(F.stars); starBtns.forEach(x => x.setAttribute('aria-checked', +x.dataset.v === F.stars)); hideErr(); };
    b.onmouseenter = () => paintStars(+b.dataset.v);
    b.setAttribute('role', 'radio');
  });
  $('rv_stars').onmouseleave = () => paintStars(F.stars);

  $('rv_body').oninput = () => { $('rv_count').textContent = $('rv_body').value.length; };
  ['rv_parent', 'rv_student', 'rv_body'].forEach(id => $(id).addEventListener('input', () => $(id).classList.remove('bad-field')));

  function showErr(code, fieldId) {
    const e = $('rv_err'); e.textContent = ERR[code] || code; e.classList.remove('hidden');
    if (fieldId) { $(fieldId).classList.add('bad-field'); $(fieldId).focus(); }
  }
  function hideErr() { $('rv_err').classList.add('hidden'); }

  // التحقق قبل الإرسال (نفس قواعد السيرفر)
  function collect() {
    const clean = s => s.replace(/\s+/g, ' ').trim();
    const v = { kind: F.kind, parent: clean($('rv_parent').value), student: clean($('rv_student').value), stage: $('rv_stage').value, grade: $('rv_grade').value, rel: F.rel, stars: F.kind === 'review' ? F.stars : null, body: $('rv_body').value.trim(), hp: $('rv_hp').value };
    if (v.parent.length < 2) return showErr('NAME', 'rv_parent');
    if (v.kind === 'review' && v.student.length < 2) return showErr('STUDENT', 'rv_student');
    if (v.kind === 'review' && !v.stars) { showErr('STARS'); starBtns[0].focus(); return; }
    if (v.body.length < 3) return showErr('TEXT', 'rv_body');
    if (!$('rv_ok').checked) return showErr('CONSENT');
    return v;
  }

  async function send(v) {
    if (LIVE) {
      const { data, error } = await sb.rpc('submit_parent_review', { p_kind: v.kind, p_parent: v.parent, p_student: v.student, p_stage: v.stage, p_grade: v.grade, p_relation: v.rel, p_stars: v.stars, p_body: v.body, p_hp: v.hp });
      if (error) { console.warn(error); throw new Error(/function|schema cache/i.test(error.message) ? 'الخدمة لسه بتتجهز – جرّب تاني بعد شوية.' : 'تعذّر الإرسال – اتأكد من الإنترنت وجرّب تاني.'); }
      return data;
    }
    // النسخة التجريبية: بيتحفظ في المتصفح
    if (v.hp) return 'OK';
    const KEY = 'nexium_demo_reviews'; let a = []; try { a = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) {}
    a.unshift({ id: Date.now(), kind: v.kind, parent_name: v.parent, student_name: v.student || null, stage: v.stage || null, grade: v.grade || null, relation: v.rel || null, stars: v.stars, body: v.body, status: 'pending', reply: null, reply_published: true, created_at: new Date().toISOString(), published_at: null });
    try { localStorage.setItem(KEY, JSON.stringify(a)); } catch (e) {}
    return 'OK';
  }

  $('rv_form').onsubmit = async e => {
    e.preventDefault(); if (F.busy) return; hideErr();
    const v = collect(); if (!v) return;
    F.busy = true; const btn = $('rv_send'); const t = btn.textContent; btn.disabled = true; btn.textContent = 'جاري الإرسال…';
    try {
      const r = await send(v);
      if (r !== 'OK') { showErr(r, { NAME: 'rv_parent', STUDENT: 'rv_student', TEXT: 'rv_body' }[r]); return; }
      const who = v.parent.length > 24 ? v.parent.split(' ').slice(0, 2).join(' ') : v.parent;
      $('rv_done_t').textContent = 'شكراً يا ' + who + '! 💛';
      $('rv_done_p').textContent = v.kind === 'question' ? 'سؤالك وصل لفريق الأكاديمية، وهنرد عليك في أقرب وقت. ولو السؤال مفيد لغيرك هيظهر مع الرد في الأسئلة الشائعة.' : 'رأيك وصل لإدارة الأكاديمية، وهيظهر على الموقع بعد المراجعة.';
      $('rv_form_card').classList.add('hidden'); $('rv_done').classList.remove('hidden');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) { showErr(err.message); }
    finally { F.busy = false; btn.disabled = false; btn.textContent = t; }
  };

  $('rv_again').onclick = () => {
    $('rv_body').value = ''; $('rv_count').textContent = '0'; F.stars = 0; paintStars(0);
    $('rv_done').classList.add('hidden'); $('rv_form_card').classList.remove('hidden');
  };

  setKind(F.kind);
})();
