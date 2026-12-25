-- ============================================================
--  NEXIUM FUTURA ACADEMY – تحديث قاعدة البيانات v7: إصدار فاتورة من الإدارة
--  Supabase → SQL Editor → New query → الصق الملف كله → Run (مرة واحدة، بعد v6)
--  النتيجة: تم التحديث ✓ – NEXIUM v7 (إصدار الفواتير)
--  آمن لو اتشغّل أكتر من مرة، ومش بيمسح أي بيانات.
--  • الإدارة تصدر فاتورة بنفسها (لطالب مسجّل أو أي عميل) ببنود ومبالغ تكتبها، وتسجّل دفعاتها أو تلغيها
--  • محتاج صلاحية "تسجيل دفعة" (fin.record)
--  • نفس تسلسل أرقام الفواتير التلقائية
-- ============================================================
begin;
alter table public.invoices alter column enrollment_id drop not null;
alter table public.invoices alter column student_id drop not null;
alter table public.invoice_payments alter column student_id drop not null;
alter table public.invoices add column if not exists manual boolean not null default false;
alter table public.invoices add column if not exists items jsonb not null default '[]';
alter table public.invoices add column if not exists discount numeric not null default 0;
alter table public.invoices add column if not exists note text not null default '';

create or replace function public.invoice_method_ok(p_method text) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(p_method = 'hand' or exists (select 1 from jsonb_array_elements(coalesce(public.setting('methods'), '[]')) m where m ->> 'id' = p_method), false) $$;

create or replace function public.invoice_issue(p_student text, p_name text, p_items jsonb, p_currency text, p_discount numeric, p_paid numeric, p_method text, p_note text, p_key text)
returns public.invoices language plpgsql security definer set search_path = public as $$
declare i public.invoices; s record; x jsonb; d text; q numeric; pr numeric; tot numeric := 0; its jsonb := '[]'; old_ref text; nm text; par text := '';
begin
  if not (public.is_staff() and public.has_perm('fin.record')) then raise exception 'PERMISSION: fin.record'; end if;
  if p_key is null or p_key !~ '^[A-Za-z0-9_-]{8,64}$' then raise exception 'BAD_KEY'; end if;
  perform pg_advisory_xact_lock(hashtextextended('issue:' || p_key, 0));
  select ref into old_ref from public.billing_audit where idem_key = 'iss:' || p_key;   -- ضغطتين = فاتورة واحدة
  if old_ref is not null then select * into i from public.invoices where id = old_ref; return i; end if;
  if p_student is not null then
    select name, parent into s from public.students where id = p_student;
    if not found then raise exception 'STUDENT_NOT_FOUND'; end if;
    nm := s.name; par := s.parent;
  else
    nm := public.clean_txt(left(btrim(coalesce(p_name, '')), 120));
    if length(nm) < 2 then raise exception 'NAME_REQUIRED'; end if;
  end if;
  if not exists (select 1 from jsonb_array_elements(coalesce(public.setting('countries'), '[]')) c where c ->> 'cur' = p_currency) then raise exception 'BAD_CURRENCY'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 10 then raise exception 'BAD_ITEMS'; end if;
  for x in select * from jsonb_array_elements(p_items) loop
    d := public.clean_txt(left(btrim(coalesce(x ->> 'd', '')), 120)); q := (x ->> 'q')::numeric; pr := (x ->> 'p')::numeric;
    if length(d) < 2 or q is null or q <= 0 or q > 10000 or q <> round(q, 2) or pr is null or pr < 0 or pr > 1000000 or pr <> round(pr, 3) then raise exception 'BAD_ITEMS'; end if;
    tot := tot + round(q * pr, 3); its := its || jsonb_build_object('d', d, 'q', q, 'p', pr);
  end loop;
  if coalesce(p_discount, 0) < 0 or coalesce(p_discount, 0) <> round(coalesce(p_discount, 0), 3) then raise exception 'BAD_AMOUNT'; end if;
  tot := tot - coalesce(p_discount, 0);
  if tot <= 0 then raise exception 'BAD_AMOUNT'; end if;
  if p_paid is null or p_paid < 0 or p_paid > tot or p_paid <> round(p_paid, 3) then raise exception 'BAD_AMOUNT'; end if;
  if p_paid > 0 and not public.invoice_method_ok(p_method) then raise exception 'METHOD_DISABLED'; end if;
  insert into public.invoices(id, number, student_id, student_name, parent_name, subject_ar, subject_en, sessions, currency, amount, cash_paid, discount, items, note, manual, method, status, paid_at)
  values (public.new_id('in'), public.next_invoice_number(now()), p_student, nm, par, its -> 0 ->> 'd', its -> 0 ->> 'd', 0, p_currency, tot, p_paid, coalesce(p_discount, 0), its,
    public.clean_txt(left(btrim(coalesce(p_note, '')), 300)), true, case when p_paid > 0 then p_method end,
    case when p_paid >= tot then 'paid' when p_paid > 0 then 'partial' else 'unpaid' end, case when p_paid >= tot then now() end)
  returning * into i;
  perform public.billing_log(i.id, 'iss:' || p_key);
  if p_paid > 0 then perform public.invoice_pay_row(i.id, i.student_id, 'payment', p_method, p_paid, now()); end if;
  return i;
end $$;

-- تسجيل دفعة على فاتورة صادرة من الإدارة (p_expect = المدفوع قبلها، عشان الضغطتين مايتسجلوش مرتين)
create or replace function public.invoice_manual_pay(p_id text, p_amount numeric, p_method text, p_expect numeric) returns public.invoices language plpgsql security definer set search_path = public as $$
declare i public.invoices;
begin
  if not (public.is_staff() and public.has_perm('fin.record')) then raise exception 'PERMISSION: fin.record'; end if;
  select * into i from public.invoices where id = p_id and manual for update;
  if not found or i.status not in ('unpaid', 'partial') then raise exception 'NOT_ALLOWED'; end if;
  if i.cash_paid is distinct from p_expect then raise exception 'INVOICE_CHANGED'; end if;
  if p_amount is null or p_amount <= 0 or p_amount > i.amount - i.cash_paid or p_amount <> round(p_amount, 3) then raise exception 'BAD_AMOUNT'; end if;
  if not public.invoice_method_ok(p_method) then raise exception 'METHOD_DISABLED'; end if;
  perform public.invoice_pay_row(i.id, i.student_id, 'payment', p_method, p_amount, now());
  update public.invoices set cash_paid = cash_paid + p_amount, method = p_method, status = case when cash_paid + p_amount >= amount then 'paid' else 'partial' end,
    paid_at = case when cash_paid + p_amount >= amount then now() end, updated_at = now() where id = p_id returning * into i;
  return i;
end $$;

-- إلغاء فاتورة صادرة من الإدارة: الرقم والسجل بيفضلوا، والمدفوع بيتسجّل كتصحيح
create or replace function public.invoice_manual_void(p_id text) returns public.invoices language plpgsql security definer set search_path = public as $$
declare i public.invoices;
begin
  if not (public.is_staff() and public.has_perm('fin.record')) then raise exception 'PERMISSION: fin.record'; end if;
  select * into i from public.invoices where id = p_id and manual for update;
  if not found or i.status = 'void' then raise exception 'NOT_ALLOWED'; end if;
  if i.cash_paid > 0 then perform public.invoice_pay_row(i.id, i.student_id, 'adjust', i.method, -i.cash_paid, now()); end if;
  update public.invoices set status = 'void', closed = true, cash_paid = 0, paid_at = null, updated_at = now() where id = p_id returning * into i;
  perform public.billing_log(i.id || '-void');
  return i;
end $$;

revoke execute on function public.invoice_method_ok(text) from public, anon, authenticated;
revoke execute on function public.invoice_issue(text, text, jsonb, text, numeric, numeric, text, text, text), public.invoice_manual_pay(text, numeric, text, numeric), public.invoice_manual_void(text) from public, anon;
grant execute on function public.invoice_issue(text, text, jsonb, text, numeric, numeric, text, text, text), public.invoice_manual_pay(text, numeric, text, numeric), public.invoice_manual_void(text) to authenticated;
notify pgrst, 'reload schema';
commit;
select 'تم التحديث ✓ – NEXIUM v7 (إصدار الفواتير)' as result;
