-- =====================================================================
--  لوحة الشركات (hub.html) – شغّل الملف ده مرة واحدة في Supabase:
--  Supabase ← SQL Editor ← New query ← الصق الملف كله ← Run
--  ---------------------------------------------------------------------
--  • جدول واحد بيحفظ قايمة الشركات واللينكات بتاعتها.
--  • محدش يقدر يقرأه أو يعدّل فيه غير حساب الرئيس التنفيذي (ceo)،
--    وبعد كود التحقق بخطوتين لو مفعّل (نفس حماية لوحة الإدارة).
-- =====================================================================
create table if not exists public.hub (
  id text primary key default 'main',
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.hub enable row level security;

drop policy if exists hub_read on public.hub;
drop policy if exists hub_insert on public.hub;
drop policy if exists hub_update on public.hub;
create policy hub_read on public.hub for select to authenticated using (public.my_role() = 'ceo');
create policy hub_insert on public.hub for insert to authenticated with check (public.my_role() = 'ceo');
create policy hub_update on public.hub for update to authenticated using (public.my_role() = 'ceo') with check (public.my_role() = 'ceo');

revoke all on public.hub from anon;
grant select, insert, update on public.hub to authenticated;
