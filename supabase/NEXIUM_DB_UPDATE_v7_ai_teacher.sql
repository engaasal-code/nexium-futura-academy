-- ============================================================
--  NEXIUM FUTURA ACADEMY – تحديث قاعدة البيانات v7: المدرس الافتراضي
--  Supabase → SQL Editor → New query → الصق الملف كله → Run (مرة واحدة)
--  لازم يظهر في الآخر: تم التحديث ✓ – NEXIUM v7 (المدرس الافتراضي)
--  آمن لو اتشغّل أكتر من مرة، ومش بيمسح أي بيانات.
--  محتاج التحديثات اللي قبله (v2 لحد v6) تكون اتشغّلت.
--
--  الأمان:
--   • الحصص والتقارير الكاملة ونص المحادثة: للإدارة بالصلاحيات الجديدة ai.manage و ai.reports بس.
--   • الطالب / ولي الأمر بيشوف الحصص المتاحة له ونسخة ولي الأمر من التقرير بس (من خلال دوال).
--   • محدش يقدر يكتب حصة أو تقرير طالب من الموقع – السيرفر (Edge Function) بس.
--   • الصوت نفسه مابيتسجلش عندنا – النص بس.
-- ============================================================
begin;

create table if not exists public.ai_lessons (
  id text primary key,
  subject_id text references public.subjects(id) on delete set null,
  title text not null check (length(title) between 2 and 160),
  level text not null default '',
  stage text, grade text,
  duration int not null default 30 check (duration between 10 and 60),
  persona jsonb not null default '{}',
  instructions text not null default '' check (length(instructions) <= 6000),
  material text not null default '' check (length(material) <= 60000),
  material_name text not null default '',
  plan jsonb not null default '{}',
  audience text not null default 'students' check (audience in ('students', 'subscribed', 'grade')),
  student_ids text[] not null default '{}',
  max_per_day int not null default 2 check (max_per_day between 1 and 10),
  share_report boolean not null default false,
  status text not null default 'draft' check (status in ('draft', 'published')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.ai_sessions (
  id text primary key,
  lesson_id text not null references public.ai_lessons(id) on delete cascade,
  lesson_title text not null default '',
  student_id text references public.students(id) on delete cascade,
  student_name text not null default '',
  user_id uuid not null,
  preview boolean not null default false,
  duration int not null,
  started_at timestamptz not null default now(),
  last_at timestamptz,
  ended_at timestamptz,
  consent_at timestamptz,
  status text not null default 'active' check (status in ('active', 'done', 'empty')),
  turns int not null default 0,
  concern text not null default 'none',
  concern_note text not null default ''
);
create index if not exists ai_sessions_started_idx on public.ai_sessions (started_at desc);
create index if not exists ai_sessions_student_idx on public.ai_sessions (student_id, started_at desc);
-- حصة واحدة مفتوحة للطالب في نفس الدرس
create unique index if not exists ai_sessions_one_open on public.ai_sessions (student_id, lesson_id) where status = 'active' and not preview;

create table if not exists public.ai_turns (
  session_id text not null references public.ai_sessions(id) on delete cascade,
  n int not null,
  at timestamptz not null default now(),
  kind text not null,
  text text not null default '',
  prompt text not null default '',
  teacher json,                       -- json مش jsonb: ترتيب الحقول يفضل ثابت
  usage jsonb,
  primary key (session_id, n)
);
create table if not exists public.ai_reports (
  session_id text primary key references public.ai_sessions(id) on delete cascade,
  lesson_id text not null references public.ai_lessons(id) on delete cascade,
  student_id text references public.students(id) on delete cascade,
  stats jsonb not null default '{}',
  report jsonb not null default '{}',   -- كامل – للإدارة
  parent jsonb not null default '{}',   -- المختصر – لولي الأمر
  shared boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists ai_reports_student_idx on public.ai_reports (student_id, created_at desc);

-- الصلاحيات الجديدة: ai.manage (إعداد الحصص) و ai.reports (التقارير)
update public.settings set value = value
  || jsonb_build_object('ceo', coalesce(value -> 'ceo', '{}') || '{"ai.manage": true, "ai.reports": true}')
  || jsonb_build_object('principal', '{"ai.manage": true, "ai.reports": true}'::jsonb || coalesce(value -> 'principal', '{}'))
  || jsonb_build_object('supervisor', '{"ai.manage": false, "ai.reports": true}'::jsonb || coalesce(value -> 'supervisor', '{}'))
  || jsonb_build_object('teacher', '{"ai.manage": false, "ai.reports": false}'::jsonb || coalesce(value -> 'teacher', '{}'))
where key = 'perms';

alter table public.ai_lessons enable row level security;
alter table public.ai_sessions enable row level security;
alter table public.ai_turns enable row level security;
alter table public.ai_reports enable row level security;
revoke all on public.ai_lessons, public.ai_sessions, public.ai_turns, public.ai_reports from anon, authenticated;
grant select, insert, update, delete on public.ai_lessons to authenticated;
grant select on public.ai_sessions, public.ai_turns, public.ai_reports to authenticated;
grant update (shared) on public.ai_reports to authenticated;
grant all on public.ai_lessons, public.ai_sessions, public.ai_turns, public.ai_reports to service_role;

drop policy if exists ai_lessons_read on public.ai_lessons;
create policy ai_lessons_read on public.ai_lessons for select to authenticated using (public.is_staff() and (public.has_perm('ai.manage') or public.has_perm('ai.reports')));
drop policy if exists ai_lessons_write on public.ai_lessons;
create policy ai_lessons_write on public.ai_lessons for all to authenticated using (public.is_staff() and public.has_perm('ai.manage')) with check (public.is_staff() and public.has_perm('ai.manage'));
drop policy if exists ai_sessions_read on public.ai_sessions;
create policy ai_sessions_read on public.ai_sessions for select to authenticated using (public.is_staff() and public.has_perm('ai.reports'));
drop policy if exists ai_turns_read on public.ai_turns;
create policy ai_turns_read on public.ai_turns for select to authenticated using (public.is_staff() and public.has_perm('ai.reports'));
drop policy if exists ai_reports_read on public.ai_reports;
create policy ai_reports_read on public.ai_reports for select to authenticated using (public.is_staff() and public.has_perm('ai.reports'));
drop policy if exists ai_reports_share on public.ai_reports;
create policy ai_reports_share on public.ai_reports for update to authenticated using (public.is_staff() and public.has_perm('ai.reports')) with check (public.is_staff() and public.has_perm('ai.reports'));

-- هل الحصة دي متاحة للطالب ده؟
create or replace function public.ai_can_take(p_lesson text, p_student text) returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.ai_lessons l join public.students s on s.id = p_student
    where l.id = p_lesson and l.status = 'published' and s.active and case l.audience
      when 'students' then s.id = any (l.student_ids)
      when 'grade' then s.grade is not distinct from l.grade
      else exists (select 1 from public.enrollments e where e.student_id = s.id and e.subject_id = l.subject_id
                   and e.status in ('paid', 'partial') and (e.to_date is null or e.to_date >= current_date)) end)
$$;
revoke execute on function public.ai_can_take(text, text) from public, anon, authenticated;
grant execute on function public.ai_can_take(text, text) to service_role;

create or replace function public.ai_my_lessons(p_student text) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'title', l.title, 'subject_id', l.subject_id, 'duration', l.duration, 'goals', coalesce(l.plan -> 'goals', '[]'),
      'persona', l.persona, 'steps', (select coalesce(jsonb_agg(x ->> 'title'), '[]') from jsonb_array_elements(coalesce(l.plan -> 'steps', '[]')) x),
      'taken', (select count(*) from public.ai_sessions a where a.lesson_id = l.id and a.student_id = p_student and a.status = 'done' and not a.preview),
      'open', exists (select 1 from public.ai_sessions a where a.lesson_id = l.id and a.student_id = p_student and a.status = 'active' and not a.preview and a.started_at + make_interval(mins => a.duration) > now()))
    order by l.updated_at desc), '[]')
  from public.ai_lessons l
  where public.ai_can_take(l.id, p_student) and exists (select 1 from public.students where id = p_student and user_id = auth.uid())
$$;
create or replace function public.ai_my_reports(p_student text) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('session_id', r.session_id, 'title', s.lesson_title, 'at', s.started_at, 'parent', r.parent) order by s.started_at desc), '[]')
  from public.ai_reports r join public.ai_sessions s on s.id = r.session_id
  where r.shared and not s.preview and r.student_id = p_student and exists (select 1 from public.students where id = p_student and user_id = auth.uid())
$$;
revoke execute on function public.ai_my_lessons(text), public.ai_my_reports(text) from public, anon;
grant execute on function public.ai_my_lessons(text), public.ai_my_reports(text) to authenticated;

commit;
select 'تم التحديث ✓ – NEXIUM v7 (المدرس الافتراضي)' as result;
