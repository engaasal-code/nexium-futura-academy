-- ============================================================
--  NEXIUM FUTURA ACADEMY – تحديث قاعدة البيانات v6: المحفظة والفواتير
--  Supabase → SQL Editor → New query → الصق الملف كله → Run (مرة واحدة)
--  لازم يظهر في الآخر: تم التحديث ✓ – NEXIUM v6 (المحفظة والفواتير)
--  آمن لو اتشغّل أكتر من مرة، ومش بيمسح أي بيانات.
--  لو حصل أي خطأ مفيش أي حاجة بتتغيّر (الملف كله بيتنفّذ مرة واحدة).
--  محتاج التحديثات اللي قبله (v2 لحد v4) تكون اتشغّلت.
--
--  فيه إيه:
--   1) محفظة لكل طالب (رصيد لكل عملة) + سجل حركات مايتعدلش ولا يتمسحش
--   2) الإدارة تضيف / تخصم رصيد بسبب وبيان – بصلاحية جديدة fin.wallet (الرئيس التنفيذي بس في الأول)
--   3) الدفع من المحفظة كله أو جزء منه، والباقي بطرق الدفع العادية
--      • الرصيد بيتخصم وقت الطلب، ولو الإدارة رفضت الطلب بيرجع لوحده
--   4) فاتورة برقم مسلسل لكل اشتراك، وحالتها بتتحدث لوحدها مع كل دفعة / انسحاب
--      • الاشتراكات القديمة كمان بيتعمل لها فواتير بتاريخها الأصلي
--   5) رصيد ترحيبي تلقائي (مقفول لحد ما الرئيس التنفيذي يفعّله من الإعدادات)
--
--  الأمان:
--   • الموقع مايقدرش يكتب في أي جدول من دول مباشرة – بس من خلال الدوال اللي تحت.
--   • الطالب بيشوف محفظته وفواتيره بس، واسم الموظف اللي عمل الحركة بيظهر للإدارة بس.
--   • كل عملية ليها مفتاح فريد: الضغط مرتين أو انقطاع النت مش بيكرر الحركة.
-- ============================================================
begin;

-- ---------------------------------------------------------------------
-- 1) الجداول
-- ---------------------------------------------------------------------
create table if not exists public.wallets (
  student_id text not null,
  currency text not null,
  student_name text not null default '',
  balance numeric not null default 0 check (balance >= 0),
  credited numeric not null default 0,             -- كل اللي اتضاف
  spent numeric not null default 0,                -- اللي اتدفع بيه اشتراكات
  deducted numeric not null default 0,             -- اللي الإدارة خصمته
  updated_at timestamptz not null default now(),
  primary key (student_id, currency),
  constraint wallets_adds_up check (balance = credited - spent - deducted)
);

-- من غير ربط إجباري بالطالب: السجل المالي يفضل حتى لو حساب الطالب اتمسح
create table if not exists public.wallet_transactions (
  id text primary key,
  seq bigint generated always as identity,
  at timestamptz not null default now(),
  student_id text not null,
  student_name text not null default '',
  currency text not null,
  type text not null check (type in ('credit', 'debit')),
  amount numeric not null check (amount > 0),
  category text not null check (category in ('compensation', 'welcome', 'trial', 'promo', 'manual', 'payment', 'refund', 'reversal')),
  note text not null default '',
  balance_after numeric not null,
  enrollment_id text,
  session_id text
);
create index if not exists wallet_tx_student_idx on public.wallet_transactions (student_id, seq desc);
create index if not exists wallet_tx_at_idx on public.wallet_transactions (at desc);
-- نفس الحصة مايتعوّضش عنها مرتين
create unique index if not exists wallet_tx_session_once on public.wallet_transactions (session_id) where type = 'credit' and category = 'compensation';

create table if not exists public.invoices (
  id text primary key,
  number text not null unique,
  enrollment_id text not null unique,
  student_id text not null,
  student_name text not null default '',
  parent_name text not null default '',
  subject_ar text not null default '', subject_en text not null default '',
  stage text,
  sessions int not null,
  currency text not null,
  amount numeric not null default 0,
  wallet_used numeric not null default 0,
  cash_paid numeric not null default 0,
  refunded numeric not null default 0,
  closed boolean not null default false,           -- الطالب انسحب: الباقي مش مطلوب
  method text,
  status text not null default 'unpaid' check (status in ('unpaid', 'partial', 'paid', 'refunded', 'void')),
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  updated_at timestamptz not null default now()
);
create index if not exists invoices_student_idx on public.invoices (student_id, created_at desc);
create index if not exists invoices_created_idx on public.invoices (created_at desc);

create table if not exists public.invoice_payments (
  id text primary key,
  seq bigint generated always as identity,
  invoice_id text not null,
  student_id text not null,
  at timestamptz not null default now(),
  kind text not null check (kind in ('payment', 'refund', 'adjust')),
  source text not null default '',                 -- wallet أو كود طريقة الدفع
  amount numeric not null
);
create index if not exists invoice_payments_inv_idx on public.invoice_payments (invoice_id);

create table if not exists public.invoice_counters (year int primary key, last int not null default 0);

-- مين عمل كل حركة (للإدارة بس) + مفتاح منع التكرار
create table if not exists public.billing_audit (
  ref text primary key,                            -- رقم حركة المحفظة أو الدفعة
  at timestamptz not null default now(),
  actor_id uuid,
  actor_name text not null default '',
  actor_role text not null default 'system',
  idem_key text unique
);

alter table public.enrollments add column if not exists wallet_used numeric not null default 0;
alter table public.withdrawals add column if not exists refund_to text not null default 'cash';
do $$ begin
  alter table public.withdrawals add constraint withdrawals_refund_to_check check (refund_to in ('cash', 'wallet'));
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------
-- 2) الصلاحيات: قراءة بس، والكتابة من الدوال
-- ---------------------------------------------------------------------
do $$ declare t text; begin
  foreach t in array array['wallets', 'wallet_transactions', 'invoices', 'invoice_payments', 'invoice_counters', 'billing_audit'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
  foreach t in array array['wallets', 'wallet_transactions', 'invoices', 'invoice_payments'] loop
    execute format('grant select on public.%I to authenticated', t);
    execute format('drop policy if exists %I on public.%I', t || '_read', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.is_my_kid(student_id) or (public.is_staff() and (public.has_perm(''fin.dash'') or public.has_perm(''fin.wallet''))))', t || '_read', t);
  end loop;
end $$;
grant select on public.billing_audit to authenticated;
drop policy if exists billing_audit_read on public.billing_audit;
create policy billing_audit_read on public.billing_audit for select to authenticated
  using (public.is_staff() and (public.has_perm('fin.dash') or public.has_perm('fin.wallet')));

-- السجل بيتضاف عليه بس: مفيش تعديل ولا مسح
create or replace function public.trg_billing_locked() returns trigger language plpgsql as $$
begin raise exception 'RECORD_LOCKED'; end $$;
drop trigger if exists wallet_tx_locked on public.wallet_transactions;
create trigger wallet_tx_locked before update or delete on public.wallet_transactions for each row execute function public.trg_billing_locked();
drop trigger if exists invoice_payments_locked on public.invoice_payments;
create trigger invoice_payments_locked before update or delete on public.invoice_payments for each row execute function public.trg_billing_locked();
drop trigger if exists billing_audit_locked on public.billing_audit;
create trigger billing_audit_locked before update or delete on public.billing_audit for each row execute function public.trg_billing_locked();
drop trigger if exists invoices_no_delete on public.invoices;
create trigger invoices_no_delete before delete on public.invoices for each row execute function public.trg_billing_locked();

-- الصلاحية الجديدة fin.wallet (الرئيس التنفيذي بس – ويقدر يفتحها لغيره من صفحة الصلاحيات)
update public.settings set value = jsonb_set(jsonb_set(jsonb_set(jsonb_set(value,
    '{ceo,fin.wallet}', coalesce(value #> '{ceo,fin.wallet}', 'true')),
    '{principal,fin.wallet}', coalesce(value #> '{principal,fin.wallet}', 'false')),
    '{supervisor,fin.wallet}', coalesce(value #> '{supervisor,fin.wallet}', 'false')),
    '{teacher,fin.wallet}', coalesce(value #> '{teacher,fin.wallet}', 'false'))
where key = 'perms';
insert into public.settings (key, value) values ('walletCfg', '{"welcomeOn": false, "welcomeSAR": 0, "welcomeEGP": 0}'::jsonb) on conflict (key) do nothing;

-- ---------------------------------------------------------------------
-- 3) دوال داخلية (مش متاحة للموقع)
-- ---------------------------------------------------------------------
-- عملة الطالب = نفس قاعدة الأسعار في الموقع (settings.displayCur ثم دولة الطالب)
create or replace function public.student_country(p_student text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare mode text := coalesce(public.setting('settings') ->> 'displayCur', 'auto'); cc text; c jsonb;
begin
  select case mode when 'SAR' then 'SA' when 'EGP' then 'EG' else country end into cc from public.students where id = p_student;
  select x into c from jsonb_array_elements(coalesce(public.setting('countries'), '[]')) x where x ->> 'code' = cc limit 1;
  if c is null then select x into c from jsonb_array_elements(coalesce(public.setting('countries'), '[]')) x where x ->> 'code' = 'SA' limit 1; end if;
  return coalesce(c, '{"code":"SA","cur":"SAR","rate":1}'::jsonb);
end $$;

create or replace function public.billing_log(p_ref text, p_key text default null) returns void language plpgsql security definer set search_path = public as $$
declare r text := public.my_role(); nm text;
begin
  if auth.uid() is not null then
    if r = 'student' then select parent into nm from public.students where id = public.my_ref();
    elsif r = 'teacher' then select name into nm from public.teachers where id = public.my_ref();
    else select name into nm from public.staff where id = public.my_ref(); end if;
    nm := coalesce(nullif(nm, ''), (select email from public.profiles where id = auth.uid()), '');
  end if;
  insert into public.billing_audit(ref, actor_id, actor_name, actor_role, idem_key) values (p_ref, auth.uid(), coalesce(nm, ''), coalesce(r, 'system'), p_key);
end $$;

-- كل حركة على أي محفظة بتعدّي من هنا: قفل المحفظة ← التأكد إن الحركة مش مكررة ← تحديث الرصيد ← التسجيل
create or replace function public.wallet_post(p_student text, p_cur text, p_type text, p_amount numeric, p_category text, p_note text,
  p_key text default null, p_enrollment text default null, p_session text default null) returns public.wallet_transactions language plpgsql security definer set search_path = public as $$
declare w public.wallets; t public.wallet_transactions; nm text; old_ref text; dc numeric := 0; ds numeric := 0; dd numeric := 0;
begin
  select name into nm from public.students where id = p_student;
  insert into public.wallets(student_id, currency, student_name) values (p_student, p_cur, coalesce(nm, '')) on conflict do nothing;
  select * into w from public.wallets where student_id = p_student and currency = p_cur for update;
  if p_key is not null then
    select ref into old_ref from public.billing_audit where idem_key = p_key;
    if old_ref is not null then
      select * into t from public.wallet_transactions where id = old_ref;
      if t.student_id is distinct from p_student or t.type <> p_type then raise exception 'DUPLICATE_REQUEST'; end if;
      return t;
    end if;
  end if;
  if p_amount is null or p_amount <= 0 then raise exception 'BAD_AMOUNT'; end if;
  if p_type = 'debit' and w.balance < p_amount then raise exception 'WALLET_BALANCE'; end if;
  if p_type = 'debit' then if p_category = 'payment' then ds := p_amount; else dd := p_amount; end if;
  elsif p_category = 'reversal' then ds := -p_amount;            -- رجوع مبلغ طلب مرفوض: كأنه ما اتصرفش
  else dc := p_amount; end if;
  update public.wallets set balance = balance + dc - ds - dd, credited = credited + dc, spent = spent + ds, deducted = deducted + dd,
    student_name = coalesce(nm, student_name), updated_at = now() where student_id = p_student and currency = p_cur returning * into w;
  insert into public.wallet_transactions(id, student_id, student_name, currency, type, amount, category, note, balance_after, enrollment_id, session_id)
  values (public.new_id('wt'), p_student, w.student_name, p_cur, p_type, p_amount, p_category, public.clean_txt(left(btrim(coalesce(p_note, '')), 300)), w.balance, p_enrollment, p_session)
  returning * into t;
  perform public.billing_log(t.id, p_key);
  return t;
end $$;

create or replace function public.next_invoice_number(p_at timestamptz) returns text language plpgsql security definer set search_path = public as $$
declare y int := extract(year from p_at at time zone 'Asia/Riyadh'); n int;
begin
  insert into public.invoice_counters(year, last) values (y, 1) on conflict (year) do update set last = public.invoice_counters.last + 1 returning last into n;
  return 'INV-' || y || '-' || lpad(n::text, greatest(5, length(n::text)), '0');
end $$;

create or replace function public.invoice_pay_row(p_inv text, p_student text, p_kind text, p_source text, p_amount numeric, p_at timestamptz) returns void language plpgsql security definer set search_path = public as $$
declare v text := public.new_id('ip');
begin
  insert into public.invoice_payments(id, invoice_id, student_id, at, kind, source, amount) values (v, p_inv, p_student, p_at, p_kind, coalesce(p_source, ''), p_amount);
  perform public.billing_log(v);
end $$;

-- يعمل الفاتورة لو مش موجودة، ويسجّل أي فرق في المدفوع أو المسترد
create or replace function public.invoice_sync(p_enrollment text, p_at timestamptz default now()) returns void language plpgsql security definer set search_path = public as $$
declare e public.enrollments; i public.invoices; s record; sub record; cash numeric; dw numeric; dcash numeric;
begin
  select * into e from public.enrollments where id = p_enrollment;
  if not found then return; end if;
  select * into i from public.invoices where enrollment_id = e.id for update;
  if not found then
    select name, parent into s from public.students where id = e.student_id;
    select ar, en, stage into sub from public.subjects where id = e.subject_id;
    insert into public.invoices(id, number, enrollment_id, student_id, student_name, parent_name, subject_ar, subject_en, stage, sessions, currency, amount, method, created_at)
    values (public.new_id('in'), public.next_invoice_number(p_at), e.id, e.student_id, coalesce(s.name, ''), coalesce(s.parent, ''), coalesce(sub.ar, ''), coalesce(sub.en, ''), sub.stage, e.sessions, e.currency, e.amount, e.method, p_at)
    returning * into i;
  end if;
  cash := greatest(0, e.paid - e.wallet_used);
  dw := e.wallet_used - i.wallet_used; dcash := cash - i.cash_paid;
  if dw <> 0 then perform public.invoice_pay_row(i.id, i.student_id, case when dw > 0 then 'payment' else 'adjust' end, 'wallet', dw, p_at); end if;
  if dcash <> 0 then perform public.invoice_pay_row(i.id, i.student_id, case when dcash > 0 then 'payment' else 'adjust' end, e.method, dcash, p_at); end if;
  update public.invoices set sessions = e.sessions, amount = e.amount, method = e.method, currency = e.currency, wallet_used = e.wallet_used, cash_paid = cash, closed = (e.status = 'withdrawn'),
    status = case when refunded > 0 then 'refunded' when e.paid >= e.amount then 'paid' when e.paid > 0 then 'partial' else 'unpaid' end,
    paid_at = case when e.paid >= e.amount then coalesce(paid_at, p_at) else null end, updated_at = now()
  where id = i.id;
end $$;

-- يسجّل المبلغ المسترد على الفاتورة
create or replace function public.invoice_refund(p_enrollment text, p_amount numeric, p_source text, p_at timestamptz default now()) returns void language plpgsql security definer set search_path = public as $$
declare i public.invoices; a numeric;
begin
  select * into i from public.invoices where enrollment_id = p_enrollment for update;
  if not found then return; end if;
  a := least(coalesce(p_amount, 0), i.wallet_used + i.cash_paid - i.refunded);
  if a <= 0 then return; end if;
  perform public.invoice_pay_row(i.id, i.student_id, 'refund', p_source, a, p_at);
  update public.invoices set refunded = refunded + a, status = 'refunded', updated_at = now() where id = i.id;
end $$;

-- ---------------------------------------------------------------------
-- 4) الربط بالاشتراكات والانسحابات الموجودة (من غير تغيير في طريقة شغلها)
-- ---------------------------------------------------------------------
-- المبلغ المدفوع من المحفظة مايتغيّرش من الموقع مباشرة (current_user = صاحب الدالة لو جاي من الدوال اللي هنا)
create or replace function public.trg_enrollment_wallet_guard() returns trigger language plpgsql as $$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then new.wallet_used := 0;
    else
      new.wallet_used := old.wallet_used;
      if old.wallet_used > 0 then
        new.paid := greatest(new.paid, old.wallet_used); new.currency := old.currency; new.student_id := old.student_id;
      end if;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists enrollment_wallet_guard on public.enrollments;
create trigger enrollment_wallet_guard before insert or update on public.enrollments for each row execute function public.trg_enrollment_wallet_guard();

create or replace function public.trg_enrollment_invoice() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    -- الإدارة رفضت الطلب: الرصيد يرجع للمحفظة والفاتورة تتلغي
    if old.status = 'pending' then
      if old.wallet_used > 0 then
        perform public.wallet_post(old.student_id, old.currency, 'credit', old.wallet_used, 'reversal', 'رجوع الرصيد – طلب الاشتراك ما اتقبلش', 'rev:' || old.id, old.id);
        perform public.invoice_refund(old.id, old.wallet_used, 'wallet');
      end if;
      update public.invoices set status = 'void', closed = true, updated_at = now() where enrollment_id = old.id;
    end if;
    return old;
  end if;
  perform public.invoice_sync(new.id);
  return new;
end $$;
drop trigger if exists enrollment_invoice on public.enrollments;
create trigger enrollment_invoice after insert or delete or update of status, amount, paid, wallet_used, sessions, method, currency on public.enrollments for each row execute function public.trg_enrollment_invoice();

-- انسحاب: المبلغ المسترد يتسجّل على الفاتورة، ولو "للمحفظة" يتضاف للرصيد
create or replace function public.trg_withdrawal_refund() returns trigger language plpgsql security definer set search_path = public as $$
declare e public.enrollments; all_ref numeric; cash_ref numeric;
begin
  if coalesce(new.refund, 0) <= 0 or new.enrollment_id is null then return new; end if;
  select * into e from public.enrollments where id = new.enrollment_id for update;
  if not found then
    if new.refund_to = 'wallet' then raise exception 'REFUND_TOO_BIG'; end if;
    return new;
  end if;
  select coalesce(sum(refund), 0), coalesce(sum(refund) filter (where refund_to = 'cash'), 0) into all_ref, cash_ref from public.withdrawals where enrollment_id = e.id;
  if (new.refund_to = 'wallet' or e.wallet_used > 0) and all_ref > e.paid then raise exception 'REFUND_TOO_BIG'; end if;
  if e.wallet_used > 0 and cash_ref > e.paid - e.wallet_used then raise exception 'REFUND_CASH_LIMIT'; end if;
  if new.refund_to = 'wallet' then
    perform public.wallet_post(e.student_id, e.currency, 'credit', new.refund, 'refund', 'استرداد من اشتراك', 'wd:' || new.id, e.id);
  end if;
  perform public.invoice_refund(e.id, new.refund, new.refund_to);
  return new;
end $$;
drop trigger if exists withdrawal_refund on public.withdrawals;
create trigger withdrawal_refund after insert on public.withdrawals for each row execute function public.trg_withdrawal_refund();

-- رصيد ترحيبي: مرة واحدة لكل حساب ولي أمر جديد، بعد تأكيد البريد (لو مفعّل من الإعدادات)
create or replace function public.trg_wallet_welcome() returns trigger language plpgsql security definer set search_path = public as $$
declare cfg jsonb; c jsonb; amt numeric;
begin
  begin
    cfg := public.setting('walletCfg');
    if not coalesce((cfg ->> 'welcomeOn')::boolean, false) then return new; end if;
    if new.user_id is null or not new.confirmed then return new; end if;
    if tg_op = 'UPDATE' and old.confirmed and old.user_id is not distinct from new.user_id then return new; end if;
    if exists (select 1 from public.students where user_id = new.user_id and id <> new.id) then return new; end if;
    c := public.student_country(new.id);
    amt := case when c ->> 'cur' = 'EGP' then (cfg ->> 'welcomeEGP')::numeric else round((cfg ->> 'welcomeSAR')::numeric * coalesce((c ->> 'rate')::numeric, 1), coalesce((c ->> 'dec')::int, 0)) end;
    if coalesce(amt, 0) > 0 then
      perform public.wallet_post(new.id, c ->> 'cur', 'credit', amt, 'welcome', 'رصيد ترحيبي – أهلاً بيك في NEXIUM FUTURA ACADEMY', 'welcome:' || new.user_id);
    end if;
  exception when others then raise warning 'wallet welcome: %', sqlerrm;   -- الرصيد الترحيبي مايوقفش التسجيل أبداً
  end;
  return new;
end $$;
drop trigger if exists wallet_welcome on public.students;
create trigger wallet_welcome after insert or update of confirmed, user_id on public.students for each row execute function public.trg_wallet_welcome();

-- ---------------------------------------------------------------------
-- 5) الدوال اللي الموقع بيستخدمها
-- ---------------------------------------------------------------------
-- الإدارة: إضافة / خصم رصيد
create or replace function public.wallet_adjust(p_student text, p_type text, p_amount numeric, p_category text, p_note text, p_key text,
  p_currency text default null, p_session text default null, p_notify boolean default false) returns public.wallet_transactions language plpgsql security definer set search_path = public as $$
declare c jsonb; cur text; t public.wallet_transactions; em text; seen boolean;
begin
  if not (public.is_staff() and public.has_perm('fin.wallet')) then raise exception 'PERMISSION: fin.wallet'; end if;
  if not exists (select 1 from public.students where id = p_student) then raise exception 'STUDENT_NOT_FOUND'; end if;
  if p_type is null or p_type not in ('credit', 'debit') or p_category is null or p_category not in ('compensation', 'welcome', 'trial', 'promo', 'manual') then raise exception 'BAD_CATEGORY'; end if;
  if p_key is null or p_key !~ '^[A-Za-z0-9_-]{8,64}$' then raise exception 'BAD_KEY'; end if;
  if p_amount is null or p_amount <= 0 or p_amount > 1000000 or p_amount <> round(p_amount, 3) then raise exception 'BAD_AMOUNT'; end if;
  if (p_type = 'debit' or p_category = 'manual') and length(btrim(coalesce(p_note, ''))) < 3 then raise exception 'NOTE_REQUIRED'; end if;
  c := public.student_country(p_student); cur := coalesce(p_currency, c ->> 'cur');
  if not exists (select 1 from jsonb_array_elements(coalesce(public.setting('countries'), '[]')) x where x ->> 'cur' = cur) then raise exception 'BAD_CURRENCY'; end if;
  if p_session is not null then
    if p_type <> 'credit' or p_category <> 'compensation' or not exists (select 1 from public.sessions where id = p_session and student_id = p_student) then raise exception 'BAD_SESSION'; end if;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('wallet:' || p_student, 0));
  seen := exists (select 1 from public.billing_audit where idem_key = 'adj:' || p_key);
  if not seen and p_session is not null and exists (select 1 from public.wallet_transactions where session_id = p_session and type = 'credit' and category = 'compensation') then raise exception 'ALREADY_COMPENSATED'; end if;
  t := public.wallet_post(p_student, cur, p_type, p_amount, p_category, p_note, 'adj:' || p_key, null, p_session);
  if p_notify and p_type = 'credit' and not seen then
    select email into em from public.student_private where student_id = p_student;
    if coalesce(em, '') <> '' then
      perform public.queue_email(em, 'payment', 'تمت إضافة رصيد لمحفظتك في NEXIUM FUTURA ACADEMY',
        'تمت إضافة ' || trim_scale(t.amount) || ' ' || cur || ' لمحفظة ' || t.student_name || '.' || case when t.note <> '' then chr(10) || t.note else '' end || chr(10) ||
        'الرصيد الحالي: ' || trim_scale(t.balance_after) || ' ' || cur || '. تقدر تستخدمه في أي اشتراك جديد من المنصة.');
    end if;
  end if;
  return t;
end $$;

-- الطالب: اشتراك مدفوع كله أو جزء منه من المحفظة
--  • المحفظة غطّت المبلغ كله ← الباقة بتتفعّل على طول من غير إيصال
--  • جزء بس ← الباقي بطريقة دفع عادية + إيصال، وبيستنى اعتماد الإدارة زي أي طلب
create or replace function public.checkout_package(p_subject text, p_sessions int, p_student text, p_total numeric, p_wallet numeric, p_key text,
  p_method text default null, p_receipt text default null) returns public.enrollments language plpgsql security definer set search_path = public as $$
declare st record; sub record; c jsonb; pps numeric; disc numeric; total numeric; days int; full_pay boolean; bal numeric; eid text; old_ref text; e public.enrollments; em text; k text;
begin
  if public.my_role() is distinct from 'student' then raise exception 'ONLY_STUDENTS'; end if;
  if not public.is_my_kid(p_student) then raise exception 'NOT_YOUR_CHILD'; end if;
  if p_key is null or p_key !~ '^[A-Za-z0-9_-]{8,64}$' then raise exception 'BAD_KEY'; end if;
  perform pg_advisory_xact_lock(hashtextextended('wallet:' || p_student, 0));
  -- نفس الطلب اتبعت مرتين ← نرجّع نفس الاشتراك
  k := 'ck:' || auth.uid() || ':' || p_key;
  select ref into old_ref from public.billing_audit where idem_key = k;
  if old_ref is not null then
    select x.* into e from public.enrollments x join public.wallet_transactions t on t.enrollment_id = x.id where t.id = old_ref;
    if found then return e; end if;
    raise exception 'REQUEST_CLOSED';
  end if;
  select * into st from public.students where id = p_student;
  if not st.active then raise exception 'ACCOUNT_SUSPENDED'; end if;
  select * into sub from public.subjects where id = p_subject and visible;
  if not found then raise exception 'SUBJECT_NOT_AVAILABLE'; end if;
  -- نفس حساب السعر في request_package
  disc := case p_sessions when 1 then 0.5 when 8 then 1 when 16 then 0.93 when 24 then 0.88 else null end;
  if disc is null then raise exception 'INVALID_PACKAGE'; end if;
  c := public.student_country(p_student);
  if sub.country_pps ? (c ->> 'code') and coalesce(sub.country_pps ->> (c ->> 'code'), '') <> '' then pps := (sub.country_pps ->> (c ->> 'code'))::numeric;
  elsif c ->> 'cur' = 'EGP' then pps := (sub.pps ->> 'EGP')::numeric;
  else pps := (sub.pps ->> 'SAR')::numeric * coalesce((c ->> 'rate')::numeric, 1); end if;
  total := round(pps * p_sessions * disc, coalesce((c ->> 'dec')::int, 0));
  if total is null or total <= 0 or total is distinct from p_total then raise exception 'PRICE_CHANGED'; end if;
  if p_wallet is null or p_wallet <= 0 or p_wallet > total or p_wallet <> round(p_wallet, 3) then raise exception 'BAD_AMOUNT'; end if;
  select balance into bal from public.wallets where student_id = p_student and currency = c ->> 'cur' for update;
  if coalesce(bal, 0) < p_wallet then raise exception 'WALLET_BALANCE'; end if;
  full_pay := p_wallet = total;
  if not full_pay then
    if p_receipt is null or p_receipt !~ ('^' || auth.uid()::text || '/[A-Za-z0-9_.-]{1,120}$') then raise exception 'BAD_FILE'; end if;
    if not exists (select 1 from jsonb_array_elements(coalesce(public.setting('methods'), '[]')) m where m ->> 'id' = p_method and (m ->> 'on')::boolean) then raise exception 'METHOD_DISABLED'; end if;
    if (select count(*) from public.enrollments x where x.student_id in (select id from public.students where user_id = auth.uid()) and x.status = 'pending') >= 5 then raise exception 'TOO_MANY_PENDING'; end if;
  end if;
  days := least(365, greatest(7, coalesce((public.setting('settings') ->> 'packageDays')::int, 60)));
  eid := public.new_id('e');
  perform public.wallet_post(p_student, c ->> 'cur', 'debit', p_wallet, 'payment', 'اشتراك ' || coalesce(sub.ar, '') || ' – ' || p_sessions || ' حصة', k, eid);
  insert into public.enrollments(id, student_id, subject_id, sessions, amount, paid, wallet_used, currency, method, status, created, from_date, to_date, receipt, approved_by)
  values (eid, p_student, p_subject, p_sessions, total, p_wallet, p_wallet, c ->> 'cur', case when full_pay then 'wallet' else p_method end, case when full_pay then 'paid' else 'pending' end,
    now(), current_date, current_date + days, case when full_pay then null else p_receipt end, case when full_pay then 'wallet' end)
  returning * into e;
  if full_pay then
    select email into em from public.student_private where student_id = p_student;
    if coalesce(em, '') <> '' then
      perform public.queue_email(em, 'payment', 'تم الدفع من المحفظة وتفعيل الباقة ✓', 'تم تفعيل باقة ' || p_sessions || ' حصة في مادة ' || coalesce(sub.ar, '') || '. تقدر تحجز حصصك دلوقتي من المنصة.');
    end if;
  end if;
  return e;
end $$;

revoke execute on function public.student_country(text), public.billing_log(text, text), public.wallet_post(text, text, text, numeric, text, text, text, text, text),
  public.next_invoice_number(timestamptz), public.invoice_pay_row(text, text, text, text, numeric, timestamptz), public.invoice_sync(text, timestamptz),
  public.invoice_refund(text, numeric, text, timestamptz) from public, anon, authenticated;
revoke execute on function public.wallet_adjust(text, text, numeric, text, text, text, text, text, boolean),
  public.checkout_package(text, int, text, numeric, numeric, text, text, text) from public, anon;
grant execute on function public.wallet_adjust(text, text, numeric, text, text, text, text, text, boolean),
  public.checkout_package(text, int, text, numeric, numeric, text, text, text) to authenticated;

-- ---------------------------------------------------------------------
-- 6) فواتير الاشتراكات اللي موجودة قبل التحديث (بتاريخها الأصلي)
-- ---------------------------------------------------------------------
do $$ declare r record; begin
  for r in select e.id, e.created from public.enrollments e where not exists (select 1 from public.invoices i where i.enrollment_id = e.id) order by e.created, e.id loop
    perform public.invoice_sync(r.id, r.created);
    perform public.invoice_refund(w.enrollment_id, w.refund, w.refund_to, w.date) from public.withdrawals w where w.enrollment_id = r.id and w.refund > 0 order by w.date;
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 7) التحديث اللحظي (Realtime)
-- ---------------------------------------------------------------------
do $$ begin
  begin alter publication supabase_realtime add table public.wallets; exception when others then null; end;
  begin alter publication supabase_realtime add table public.invoices; exception when others then null; end;
end $$;

commit;
select 'تم التحديث ✓ – NEXIUM v6 (المحفظة والفواتير)' as result;
