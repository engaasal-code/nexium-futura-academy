-- =====================================================================
-- آراء وأسئلة أولياء الأمور + تقييم المدرسين (اللينك الخارجي review.html)
-- ---------------------------------------------------------------------
-- • ولي الأمر بيكتب اسمه واسم ابنه وتقييمه أو سؤاله من غير ما يسجّل دخول.
-- • تقييم مدرس (صفحة منفصلة teacher-review.html أو teacher-review.html?t=كود_المدرس):
--   سرّي – من غير أي بيانات عن الطالب، نجوم + رأي (إجباري)، وولي الأمر بيختار يظهر باسمه أو من غير اسم
--   (من غير اسم = الاسم مش بيتحفظ خالص). التقييم المنشور بيدخل في نجوم المدرس على الموقع.
-- • أي رأي أو سؤال بيتحفظ "بانتظار المراجعة" ومش بيظهر لحد غير بعد موافقتك
--   من لوحة الإدارة ← آراء وأسئلة أولياء الأمور (منشور / غير منشور / الرد / حذف).
-- • اسم الطالب بيظهر للإدارة بس – مش بيظهر للزوار على الموقع.
-- • حماية من السبام: 6 إرسالات بالكتير من نفس الجهاز/الشبكة في اليوم،
--   و 300 بالكتير بانتظار المراجعة في نفس الوقت.
--
-- طريقة التشغيل (مرة واحدة): Supabase ← SQL Editor ← الصق الملف كله ← Run
-- آمن لو اتشغّل أكتر من مرة (ولو كنت شغّلت النسخة الأولى، شغّله تاني عشان تقييم المدرسين).
-- =====================================================================
begin;

create table if not exists public.parent_reviews (
  id              bigserial primary key,
  kind            text not null default 'review',
  parent_name     text,
  student_name    text check (student_name is null or char_length(student_name) <= 60),
  stage           text check (stage is null or stage ~ '^[a-z]{1,10}$'),
  grade           text check (grade is null or grade ~ '^[A-Z0-9]{1,6}$'),
  relation        text check (relation is null or relation in ('father', 'mother', 'other')),
  stars           int  check (stars is null or stars between 1 and 5),
  body            text not null default '',
  status          text not null default 'pending' check (status in ('pending', 'published', 'hidden')),
  reply           text check (reply is null or char_length(reply) <= 1000),
  reply_published boolean not null default true,
  ip_hash         text,
  reviewed_by     uuid,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz,
  published_at    timestamptz,
  replied_at      timestamptz
);
-- تحديث النسخ القديمة: نوع "تقييم مدرس" + المدرس + التعليق اختياري + تقييم المدرس من غير اسم
alter table public.parent_reviews add column if not exists teacher_id text;
alter table public.parent_reviews add column if not exists show_name boolean not null default true;
alter table public.parent_reviews alter column parent_name drop not null;
alter table public.parent_reviews drop constraint if exists parent_reviews_parent_name_check;
alter table public.parent_reviews add constraint parent_reviews_parent_name_check check ((parent_name is null or char_length(parent_name) between 2 and 60) and (kind = 'teacher' or parent_name is not null) and (show_name or parent_name is null));
alter table public.parent_reviews alter column body set default '';
alter table public.parent_reviews drop constraint if exists parent_reviews_kind_check;
alter table public.parent_reviews add constraint parent_reviews_kind_check check (kind in ('review', 'question', 'teacher'));
alter table public.parent_reviews drop constraint if exists parent_reviews_body_check;
-- الرأي إجباري في كل الأنواع (تقييمات المدرسين القديمة اللي نجوم بس بتفضل زي ما هي – NOT VALID)
alter table public.parent_reviews add constraint parent_reviews_body_check check (char_length(body) between 3 and 800) not valid;
alter table public.parent_reviews drop constraint if exists parent_reviews_teacher_check;
alter table public.parent_reviews add constraint parent_reviews_teacher_check check ((kind = 'teacher') = (teacher_id is not null) and (teacher_id is null or teacher_id ~ '^[A-Za-z0-9_-]{1,64}$'));
-- تقييمات المدرسين القديمة (قبل التحديث ده): نشيل منها بيانات الطالب عشان تبقى سرّية زي الجديدة
update public.parent_reviews set student_name = null, stage = null, grade = null, relation = null
  where kind = 'teacher' and (student_name is not null or stage is not null or grade is not null or relation is not null);
create index if not exists parent_reviews_teacher_idx on public.parent_reviews (teacher_id) where teacher_id is not null;
create index if not exists parent_reviews_status_idx on public.parent_reviews (status, created_at desc);
create index if not exists parent_reviews_ip_idx on public.parent_reviews (ip_hash, created_at desc);

-- محدش يلمس الجدول مباشرة غير الإدارة (بالقواعد تحت)، والزوار بيبعتوا عن طريق دالة بس
alter table public.parent_reviews enable row level security;
revoke all on public.parent_reviews from anon, authenticated;
revoke all on sequence public.parent_reviews_id_seq from anon, authenticated;

-- مين يقدر يراجع وينشر: الرئيس التنفيذي دايماً + أي حساب إدارة عنده صلاحية "آراء أولياء الأمور" أو "واجهة الموقع"
create or replace function public.can_reviews() returns boolean language sql stable security definer set search_path = public as $$
  select public.is_staff() and (public.has_perm('cnt.reviews') or public.has_perm('cnt.home')) $$;

drop policy if exists parent_reviews_admin_read on public.parent_reviews;
drop policy if exists parent_reviews_admin_update on public.parent_reviews;
drop policy if exists parent_reviews_admin_delete on public.parent_reviews;
create policy parent_reviews_admin_read on public.parent_reviews for select to authenticated using (public.can_reviews());
create policy parent_reviews_admin_update on public.parent_reviews for update to authenticated using (public.can_reviews()) with check (public.can_reviews());
create policy parent_reviews_admin_delete on public.parent_reviews for delete to authenticated using (public.can_reviews());
grant select, delete on public.parent_reviews to authenticated;
-- الإدارة تقدر تغيّر الحالة والرد بس – كلام ولي الأمر نفسه مايتعدّلش
grant update (status, reply, reply_published) on public.parent_reviews to authenticated;

-- تواريخ النشر والرد + تنظيف نص الرد
create or replace function public.trg_parent_reviews_update() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  new.reviewed_by := auth.uid();
  if new.status = 'published' and old.status is distinct from 'published' then new.published_at := now(); end if;
  new.reply := nullif(btrim(translate(coalesce(new.reply, ''), '<>', '‹›')), '');
  if new.reply is distinct from old.reply then new.replied_at := case when new.reply is null then null else now() end; end if;
  return new;
end $$;
drop trigger if exists parent_reviews_before_update on public.parent_reviews;
create trigger parent_reviews_before_update before update on public.parent_reviews for each row execute function public.trg_parent_reviews_update();

-- ---------------------------------------------------------------------
-- إرسال رأي أو سؤال أو تقييم مدرس (للزوار من غير تسجيل دخول)
-- بترجع: OK – أو كود الخطأ (NAME / STUDENT / TEACHER / STARS / TEXT / LIMIT / BUSY)
-- تقييم المدرس: مفيش أي بيانات عن الطالب بتتحفظ، ولو p_show_name = false الاسم مش بيتحفظ خالص
-- ---------------------------------------------------------------------
drop function if exists public.submit_parent_review(text, text, text, text, text, text, int, text, text);
drop function if exists public.submit_parent_review(text, text, text, text, text, text, int, text, text, text);
drop function if exists public.submit_parent_review(text, text, text, text, text, text, int, text, text, text, boolean);
create or replace function public.submit_parent_review(
  p_kind text, p_parent text, p_student text, p_stage text, p_grade text, p_relation text,
  p_stars int, p_body text, p_hp text default '', p_teacher text default null, p_show_name boolean default true
) returns text language plpgsql security definer set search_path = public as $$
declare
  k text := case when p_kind in ('question', 'teacher') then p_kind else 'review' end;
  shw boolean := k <> 'teacher' or coalesce(p_show_name, true);
  nm text := nullif(btrim(regexp_replace(translate(coalesce(p_parent, ''), '<>', '‹›'), '\s+', ' ', 'g')), '');
  st text := nullif(btrim(regexp_replace(translate(coalesce(p_student, ''), '<>', '‹›'), '\s+', ' ', 'g')), '');
  bd text := btrim(translate(coalesce(p_body, ''), '<>', '‹›'));
  hdr json; ip text; h text;
begin
  if coalesce(p_hp, '') <> '' then return 'OK'; end if;                 -- فخ للبرامج الآلية: بنقول OK ومش بنحفظ
  if k = 'teacher' then st := null; if not shw then nm := null; end if; end if;   -- تقييم المدرس سرّي: من غير بيانات الطالب
  if shw and (nm is null or char_length(nm) < 2 or char_length(nm) > 60) then return 'NAME'; end if;
  if k = 'review' and (st is null or char_length(st) < 2) then return 'STUDENT'; end if;
  if st is not null and char_length(st) > 60 then return 'STUDENT'; end if;
  if k = 'teacher' and (p_teacher is null or not exists (select 1 from public.teachers t where t.id = p_teacher and t.active)) then return 'TEACHER'; end if;
  if k <> 'question' and (p_stars is null or p_stars < 1 or p_stars > 5) then return 'STARS'; end if;
  if char_length(bd) < 3 or char_length(bd) > 800 then return 'TEXT'; end if;

  begin hdr := current_setting('request.headers', true)::json; exception when others then hdr := null; end;
  ip := btrim(coalesce(nullif(hdr ->> 'cf-connecting-ip', ''), nullif(split_part(coalesce(hdr ->> 'x-forwarded-for', ''), ',', 1), ''), hdr ->> 'x-real-ip', ''));
  h := case when ip = '' then null else md5('nexium-pr|' || ip) end;
  if h is not null and (select count(*) from public.parent_reviews where ip_hash = h and created_at > now() - interval '24 hours') >= 6 then return 'LIMIT'; end if;
  if (select count(*) from public.parent_reviews where status = 'pending') >= 300 then return 'BUSY'; end if;

  insert into public.parent_reviews (kind, teacher_id, parent_name, show_name, student_name, stage, grade, relation, stars, body, ip_hash)
  values (k, case when k = 'teacher' then p_teacher end, nm, shw, st,
          case when k <> 'teacher' and p_stage ~ '^[a-z]{1,10}$' then p_stage end,
          case when k <> 'teacher' and p_grade ~ '^[A-Z0-9]{1,6}$' then p_grade end,
          case when k <> 'teacher' and p_relation in ('father', 'mother', 'other') then p_relation end,
          case when k <> 'question' then p_stars end,
          bd, h);
  return 'OK';
end $$;
revoke execute on function public.submit_parent_review(text, text, text, text, text, text, int, text, text, text, boolean) from public;
grant execute on function public.submit_parent_review(text, text, text, text, text, text, int, text, text, text, boolean) to anon, authenticated;

-- ---------------------------------------------------------------------
-- الآراء والأسئلة المنشورة بس (للصفحة الرئيسية) – من غير اسم الطالب ولا أي بيانات خاصة
-- ---------------------------------------------------------------------
create or replace function public.public_parent_reviews() returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', r.id, 'kind', r.kind, 'teacher', r.teacher_id, 'name', case when r.show_name then r.parent_name end, 'stage', r.stage, 'grade', r.grade, 'rel', r.relation,
      'stars', r.stars, 'text', r.body, 'reply', case when r.reply_published then r.reply end,
      'at', coalesce(r.published_at, r.created_at)) order by coalesce(r.published_at, r.created_at) desc), '[]'::jsonb)
  from (select * from public.parent_reviews where status = 'published' order by coalesce(published_at, created_at) desc limit 500) r $$;
revoke execute on function public.public_parent_reviews() from public;
grant execute on function public.public_parent_reviews() to anon, authenticated;

commit;
select 'تم ✓ – آراء وأسئلة أولياء الأمور وتقييم المدرسين (السرّي) جاهزين' as result;
