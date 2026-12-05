-- ============================================================
--  NEXIUM FUTURA ACADEMY – تحديث قاعدة البيانات v5: التنبيهات
--  Supabase → SQL Editor → New query → الصق الملف كله → Run (مرة واحدة)
--  لازم يظهر في الآخر: تم التحديث ✓ – NEXIUM v5 (التنبيهات)
--  آمن لو اتشغّل أكتر من مرة، ومش بيمسح أي بيانات.
--  لو حصل أي خطأ مفيش أي حاجة بتتغيّر (الملف كله بيتنفّذ مرة واحدة).
--
--  فيه إيه:
--   كارت "التنبيهات" في لوحة الإدارة ← نظرة عامة، بيتحدّث لحظياً:
--   • حساب جديد اتسجّل / ولي أمر ضاف ابن / الإدارة ضافت طالب   (من قاعدة البيانات نفسها)
--   • طلب اشتراك جديد (طلب دفع)                                 (من قاعدة البيانات نفسها)
--   • حجز حصة                                                    (من قاعدة البيانات نفسها)
--   • تقييم مدرس جديد                                            (من قاعدة البيانات نفسها)
--   • طالب دخل المنصة                                            (من الموقع – مرة كل 30 دقيقة بالكتير)
--   • طالب فتح شاشة الاشتراك في مادة (زي "ضاف للسلة")            (من الموقع)
--   • زائر (من غير حساب) اختار مادة من الصفحة الرئيسية           (من الموقع – من غير أي بيانات شخصية)
--
--  الأمان:
--   • التنبيهات بيشوفها حسابات الإدارة اللي عندها صلاحية "عرض الطلاب" بس.
--   • الموقع مايقدرش يكتب في الجدول مباشرة – بس من خلال الدالة feed_log
--     وبأنواع محددة، ومع حد أقصى عشان محدش يغرق الجدول.
--   • لو أي تنبيه فشل لأي سبب، العملية الأصلية (التسجيل / الدفع / الحجز) بتكمل عادي.
--   • التنبيهات اللي عدّى عليها أكتر من 120 يوم بتتمسح تلقائياً.
-- ============================================================
begin;

-- ---------------------------------------------------------------------
-- 1) الجدول
-- ---------------------------------------------------------------------
create table if not exists public.admin_feed (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  type text not null,
  student_id text,                       -- الطالب (من غير ربط إجباري: التنبيه يفضل حتى لو الطالب اتمسح)
  actor text not null default '',        -- الاسم اللي بيظهر في التنبيه
  visitor boolean not null default false,-- زائر من غير حساب
  subject_id text,
  data jsonb not null default '{}',
  k text                                 -- مين عمل الحدث (لمنع التكرار) – مش بيظهر في الموقع
);
alter table public.admin_feed drop constraint if exists admin_feed_type_check;
alter table public.admin_feed add constraint admin_feed_type_check
  check (type in ('signup', 'child_added', 'student_added', 'login', 'interest', 'checkout', 'order', 'booking', 'rating'));
create index if not exists admin_feed_at_idx on public.admin_feed (at desc);
create index if not exists admin_feed_k_idx on public.admin_feed (k, type, at desc);

alter table public.admin_feed enable row level security;
revoke all on public.admin_feed from anon, authenticated;
grant select on public.admin_feed to authenticated;
drop policy if exists admin_feed_read on public.admin_feed;
create policy admin_feed_read on public.admin_feed for select to authenticated
  using (public.is_staff() and public.has_perm('stu.view'));

-- ---------------------------------------------------------------------
-- 2) دالة داخلية بتضيف تنبيه (مش متاحة للموقع)
-- ---------------------------------------------------------------------
create or replace function public.feed_add(p_type text, p_student text, p_subject text default null, p_data jsonb default '{}', p_k text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_name text; v_parent text; v_stage text; v_grade text; v_country text;
begin
  if p_student is not null then
    select name, parent, stage, grade, country into v_name, v_parent, v_stage, v_grade, v_country from public.students where id = p_student;
  end if;
  insert into public.admin_feed(type, student_id, actor, subject_id, data, k)
  values (p_type, p_student, left(coalesce(nullif(v_name, ''), nullif(v_parent, ''), ''), 80), p_subject,
          coalesce(p_data, '{}') || jsonb_strip_nulls(jsonb_build_object('parent', left(nullif(v_parent, ''), 80), 'stage', v_stage, 'grade', v_grade, 'country', v_country)),
          p_k);
  if random() < 0.01 then delete from public.admin_feed where at < now() - interval '120 days'; end if;
end $$;
revoke execute on function public.feed_add(text, text, text, jsonb, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 3) تنبيهات من قاعدة البيانات نفسها (مستحيل تتزوّر من الموقع)
-- ---------------------------------------------------------------------
-- طالب جديد: تسجيل حساب / ولي أمر ضاف ابن / الإدارة أو المدرس ضاف طالب
create or replace function public.trg_feed_student() returns trigger language plpgsql security definer set search_path = public as $$
begin
  begin
    if new.user_id is null then
      perform public.feed_add('student_added', new.id, null, jsonb_strip_nulls(jsonb_build_object('by', new.added_by)));
    elsif exists (select 1 from public.profiles where id = new.user_id) then
      perform public.feed_add('child_added', new.id);
    else
      perform public.feed_add('signup', new.id, null, jsonb_build_object('provider', new.provider));
    end if;
  exception when others then null;   -- التنبيه مايوقفش التسجيل أبداً
  end;
  return new;
end $$;
drop trigger if exists feed_student on public.students;
create trigger feed_student after insert on public.students for each row execute function public.trg_feed_student();

-- طلب اشتراك جديد
create or replace function public.trg_feed_enrollment() returns trigger language plpgsql security definer set search_path = public as $$
begin
  begin
    perform public.feed_add('order', new.student_id, new.subject_id,
      jsonb_strip_nulls(jsonb_build_object('amount', new.amount, 'currency', new.currency, 'sessions', new.sessions, 'method', new.method, 'status', new.status, 'enrollment', new.id)));
  exception when others then null;
  end;
  return new;
end $$;
drop trigger if exists feed_enrollment on public.enrollments;
create trigger feed_enrollment after insert on public.enrollments for each row execute function public.trg_feed_enrollment();

-- حجز حصة (الطالب حجز، أو المدرس / الإدارة حجزوله)
create or replace function public.trg_feed_session() returns trigger language plpgsql security definer set search_path = public as $$
begin
  begin
    if new.status = 'booked' and new.student_id is not null
       and (tg_op = 'INSERT' or old.status is distinct from 'booked' or old.student_id is distinct from new.student_id) then
      perform public.feed_add('booking', new.student_id, new.subject_id,
        jsonb_build_object('teacher', new.teacher_id, 'start', new.start_at, 'session', new.id, 'by', coalesce(public.my_role(), '')));
    end if;
  exception when others then null;
  end;
  return new;
end $$;
drop trigger if exists feed_session on public.sessions;
create trigger feed_session after insert or update of status, student_id on public.sessions for each row execute function public.trg_feed_session();

-- تقييم مدرس
create or replace function public.trg_feed_rating() returns trigger language plpgsql security definer set search_path = public as $$
begin
  begin
    perform public.feed_add('rating', new.student_id, null, jsonb_build_object('teacher', new.teacher_id, 'stars', new.stars));
  exception when others then null;
  end;
  return new;
end $$;
drop trigger if exists feed_rating on public.ratings;
create trigger feed_rating after insert on public.ratings for each row execute function public.trg_feed_rating();

-- ---------------------------------------------------------------------
-- 4) تنبيهات من الموقع: دخول / فتح شاشة الاشتراك / زائر اختار مادة
-- ---------------------------------------------------------------------
create or replace function public.feed_log(p_type text, p_subject text default null, p_sessions int default null, p_vid text default null, p_student text default null)
returns void language plpgsql security definer set search_path = public as $$
declare uidv uuid := auth.uid(); sid text; key text; subj text; d jsonb := '{}';
begin
  if p_type not in ('login', 'interest', 'checkout') then return; end if;
  if p_subject is not null then select id into subj from public.subjects where id = p_subject and visible; end if;

  if uidv is not null then
    -- طالب / ولي أمر مسجّل دخول
    if public.my_role() is distinct from 'student' then return; end if;
    select id into sid from public.students where user_id = uidv and (p_student is null or id = p_student) order by (id = p_student) desc nulls last, joined limit 1;
    if sid is null then return; end if;
    key := 'u:' || uidv::text;
  else
    -- زائر من غير حساب: رقم عشوائي من المتصفح بس (نفس رقم عدّاد الزيارات)
    if p_type = 'login' then return; end if;
    if p_vid is null or p_vid !~ '^[A-Za-z0-9_-]{8,40}$' then return; end if;
    key := 'v:' || p_vid;
    if (select count(*) from public.admin_feed where visitor and at > now() - interval '1 hour') >= 300 then return; end if;
  end if;

  if p_type <> 'login' and subj is null then return; end if;
  -- نفس الحدث من نفس الشخص على نفس المادة مايتكررش خلال 30 دقيقة
  if exists (select 1 from public.admin_feed where k = key and type = p_type and subject_id is not distinct from subj and at > now() - interval '30 minutes') then return; end if;
  -- حد أقصى 40 تنبيه في اليوم لكل شخص
  if (select count(*) from public.admin_feed where k = key and at > now() - interval '1 day') >= 40 then return; end if;

  if p_type = 'checkout' and p_sessions between 1 and 500 then d := jsonb_build_object('sessions', p_sessions); end if;
  if sid is not null then
    perform public.feed_add(p_type, sid, subj, d, key);
  else
    insert into public.admin_feed(type, visitor, subject_id, data, k) values (p_type, true, subj, d, key);
  end if;
end $$;
revoke execute on function public.feed_log(text, text, int, text, text) from public;
grant execute on function public.feed_log(text, text, int, text, text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 5) التحديث اللحظي (Realtime) للوحة الإدارة
-- ---------------------------------------------------------------------
do $$ begin
  begin alter publication supabase_realtime add table public.admin_feed; exception when others then null; end;
end $$;

commit;
select 'تم التحديث ✓ – NEXIUM v5 (التنبيهات)' as result;
