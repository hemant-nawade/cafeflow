-- CafeFlow · complete database setup. Paste this whole file in Supabase → SQL Editor → Run. Safe to run again.

-- >>>>>>>>>> 01_tables.sql
-- =====================================================================
-- CafeFlow — Smart Cafe Management · Supabase schema (part 1/3: tables)
-- Run 01_tables.sql, 02_security.sql, 03_logic.sql in order (SQL Editor). Safe to re-run.
-- =====================================================================
create extension if not exists pgcrypto with schema extensions;

-- ---------- platform (company) ----------
create table if not exists public.platform_admins (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  name       text,
  created_at timestamptz not null default now()
);

create table if not exists public.platform_settings (
  key   text primary key,
  value jsonb not null
);
insert into public.platform_settings (key, value) values
  ('trial_days', '14'), ('grace_days', '5'), ('require_approval', 'false'), ('support_email', '""'), ('support_phone', '""')
on conflict (key) do nothing;

create table if not exists public.plans_config (
  tier                 text primary key check (tier in ('gold','premium','diamond')),
  name                 text not null,
  monthly_price        integer not null,          -- rupees
  yearly_price         integer not null,          -- rupees
  razorpay_plan_monthly text,                     -- plan_xxx from Razorpay Dashboard → Subscriptions → Plans
  razorpay_plan_yearly  text,
  limits               jsonb not null,
  features             text[] not null default '{}',
  sort                 integer not null default 0
);
insert into public.plans_config (tier, name, monthly_price, yearly_price, limits, features, sort) values
  ('gold', 'Gold', 499, 4990,
   '{"outlets":1,"staff":2,"tables":15,"items":150,"inventory":false,"customer_analytics":false,"advanced_reports":false,"whatsapp":false,"branding":false}',
   array['POS billing (GST & non-GST)','QR table ordering','Menu management','Kitchen display','1 cafe outlet','Basic sales reports'], 1),
  ('premium', 'Premium', 999, 9990,
   '{"outlets":1,"staff":10,"tables":40,"items":500,"inventory":true,"customer_analytics":true,"advanced_reports":true,"whatsapp":true,"branding":false}',
   array['Everything in Gold','Inventory & stock alerts','Staff accounts & roles (10)','Customer analytics','Advanced reports','WhatsApp bill sharing'], 2),
  ('diamond', 'Diamond', 1999, 19990,
   '{"outlets":5,"staff":1000,"tables":200,"items":5000,"inventory":true,"customer_analytics":true,"advanced_reports":true,"whatsapp":true,"branding":true}',
   array['Everything in Premium','Up to 5 outlets','Advanced analytics','Custom branding on menu & bills','Priority support','Higher usage limits'], 3)
on conflict (tier) do nothing;

-- ---------- cafes (tenants) ----------
create table if not exists public.cafes (
  id                 uuid primary key default gen_random_uuid(),
  owner_id           uuid not null references auth.users(id) on delete cascade,
  name               text not null,
  slug               text not null unique,
  owner_name         text,
  phone              text,
  email              text,
  address            text,
  city               text,
  state              text,
  state_code         text,                      -- 2-digit GST state code, e.g. 27 = Maharashtra
  pincode            text,
  logo_url           text,
  brand_color        text default '#1E3A8A',
  -- tax
  gst_registered     boolean not null default false,
  gst_scheme         text not null default 'regular' check (gst_scheme in ('regular','composition')),
  gstin              text,
  gst_rate           numeric(5,2) not null default 5,      -- restaurant service, most cafes 5%
  prices_include_gst boolean not null default true,
  default_sac        text not null default '996331',
  -- payments to the cafe (customers pay the cafe directly)
  upi_id             text,
  upi_name           text,
  bill_footer        text default 'Thank you! Visit again ☕',
  invoice_prefix     text not null default 'INV',
  -- subscription (what the cafe pays the company)
  plan               text not null default 'trial' check (plan in ('trial','active','past_due','expired','cancelled')),
  tier               text not null default 'diamond' references public.plans_config(tier),
  billing_cycle      text not null default 'monthly' check (billing_cycle in ('monthly','yearly')),
  trial_ends_at      timestamptz not null default (now() + interval '14 days'),
  current_period_end timestamptz,
  grace_until        timestamptz,
  razorpay_subscription_id text unique,
  status             text not null default 'active' check (status in ('pending','active','suspended')),
  outlets_planned    integer not null default 1,
  created_at         timestamptz not null default now()
);
create index if not exists cafes_owner_idx on public.cafes(owner_id);

create table if not exists public.cafe_staff (
  id         uuid primary key default gen_random_uuid(),
  cafe_id    uuid not null references public.cafes(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  role       text not null check (role in ('owner','manager','cashier','kitchen','waiter')),
  name       text,
  is_active  boolean not null default true,
  created_at timestamptz not null default now(),
  unique (cafe_id, user_id)
);
create index if not exists cafe_staff_user_idx on public.cafe_staff(user_id);

create table if not exists public.staff_invites (
  code       text primary key,
  cafe_id    uuid not null references public.cafes(id) on delete cascade,
  role       text not null check (role in ('manager','cashier','kitchen','waiter')),
  name       text,
  created_by uuid default auth.uid(),
  expires_at timestamptz not null default (now() + interval '7 days'),
  used_by    uuid,
  created_at timestamptz not null default now()
);

-- ---------- menu ----------
create table if not exists public.categories (
  id         uuid primary key default gen_random_uuid(),
  cafe_id    uuid not null references public.cafes(id) on delete cascade,
  name       text not null,
  icon       text,
  sort       integer not null default 0,
  is_active  boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists categories_cafe_idx on public.categories(cafe_id, sort);

create table if not exists public.items (
  id           uuid primary key default gen_random_uuid(),
  cafe_id      uuid not null references public.cafes(id) on delete cascade,
  category_id  uuid references public.categories(id) on delete set null,
  name         text not null,
  description  text,
  price        numeric(10,2) not null check (price >= 0),
  image_url    text,
  is_veg       boolean not null default true,
  is_available boolean not null default true,
  is_featured  boolean not null default false,
  track_stock  boolean not null default false,
  stock_qty    numeric(10,2) not null default 0,
  low_stock_at numeric(10,2) not null default 5,
  gst_rate     numeric(5,2),                     -- null = cafe default
  hsn_sac      text,
  prep_minutes integer not null default 10,
  sort         integer not null default 0,
  created_at   timestamptz not null default now()
);
create index if not exists items_cafe_idx on public.items(cafe_id, category_id, sort);

create table if not exists public.item_variants (      -- sizes: Small / Regular / Large (price replaces item price)
  id       uuid primary key default gen_random_uuid(),
  item_id  uuid not null references public.items(id) on delete cascade,
  cafe_id  uuid not null references public.cafes(id) on delete cascade,
  name     text not null,
  price    numeric(10,2) not null check (price >= 0),
  sort     integer not null default 0
);
create table if not exists public.item_addons (        -- extras: Extra shot +30, Oat milk +40
  id       uuid primary key default gen_random_uuid(),
  item_id  uuid not null references public.items(id) on delete cascade,
  cafe_id  uuid not null references public.cafes(id) on delete cascade,
  name     text not null,
  price    numeric(10,2) not null check (price >= 0),
  sort     integer not null default 0
);

-- ---------- tables & QR ----------
create table if not exists public.cafe_tables (
  id         uuid primary key default gen_random_uuid(),
  cafe_id    uuid not null references public.cafes(id) on delete cascade,
  label      text not null,
  kind       text not null default 'dine_in' check (kind in ('dine_in','takeaway')),
  seats      integer not null default 4,
  qr_token   text not null unique default encode(extensions.gen_random_bytes(12), 'hex'),
  is_active  boolean not null default true,
  sort       integer not null default 0,
  created_at timestamptz not null default now(),
  unique (cafe_id, label)
);

-- ---------- customers ----------
create table if not exists public.customers (
  id          uuid primary key default gen_random_uuid(),
  cafe_id     uuid not null references public.cafes(id) on delete cascade,
  name        text,
  phone       text not null,
  visits      integer not null default 0,
  total_spent numeric(12,2) not null default 0,
  last_visit  timestamptz,
  created_at  timestamptz not null default now(),
  unique (cafe_id, phone)
);

-- ---------- orders ----------
create table if not exists public.order_counters (cafe_id uuid not null references public.cafes(id) on delete cascade, day date not null, last integer not null default 0, primary key (cafe_id, day));

create table if not exists public.orders (
  id             uuid primary key default gen_random_uuid(),
  cafe_id        uuid not null references public.cafes(id) on delete cascade,
  table_id       uuid references public.cafe_tables(id) on delete set null,
  table_label    text,
  order_no       integer not null,
  order_day      date not null default ((now() at time zone 'Asia/Kolkata')::date),
  source         text not null default 'qr' check (source in ('qr','pos')),
  order_type     text not null default 'dine_in' check (order_type in ('dine_in','takeaway')),
  customer_id    uuid references public.customers(id) on delete set null,
  customer_name  text,
  customer_phone text,
  status         text not null default 'new' check (status in ('new','accepted','preparing','ready','served','cancelled')),
  cancel_reason  text,
  note           text,
  subtotal       numeric(12,2) not null default 0,
  tracking_token text not null unique default encode(extensions.gen_random_bytes(12), 'hex'),
  client_token   text,                       -- the customer's browser session (rate limits, "my orders")
  bill_requested boolean not null default false,
  bill_id        uuid,
  created_at     timestamptz not null default now(),
  accepted_at    timestamptz,
  preparing_at   timestamptz,
  ready_at       timestamptz,
  served_at      timestamptz,
  created_by     uuid,
  unique (cafe_id, order_day, order_no)
);
create index if not exists orders_cafe_idx on public.orders(cafe_id, created_at desc);
create index if not exists orders_open_idx on public.orders(cafe_id, status) where status not in ('served','cancelled');
create index if not exists orders_table_idx on public.orders(table_id, created_at desc);

create table if not exists public.order_items (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid not null references public.orders(id) on delete cascade,
  cafe_id     uuid not null references public.cafes(id) on delete cascade,
  item_id     uuid references public.items(id) on delete set null,
  name        text not null,
  variant     text,
  addons      jsonb not null default '[]',
  qty         integer not null check (qty > 0),
  unit_price  numeric(10,2) not null,
  line_total  numeric(12,2) not null,
  gst_rate    numeric(5,2),
  hsn_sac     text,
  note        text
);
create index if not exists order_items_order_idx on public.order_items(order_id);

-- ---------- bills / invoices ----------
create table if not exists public.invoice_counters (cafe_id uuid not null references public.cafes(id) on delete cascade, fy text not null, last integer not null default 0, primary key (cafe_id, fy));

create table if not exists public.bills (
  id              uuid primary key default gen_random_uuid(),
  cafe_id         uuid not null references public.cafes(id) on delete cascade,
  invoice_no      text not null,
  fy              text not null,
  doc_type        text not null check (doc_type in ('tax_invoice','bill_of_supply','receipt')),
  table_label     text,
  order_type      text not null default 'dine_in',
  customer_id     uuid references public.customers(id) on delete set null,
  customer_name   text,
  customer_phone  text,
  customer_gstin  text,
  interstate      boolean not null default false,
  subtotal        numeric(12,2) not null,      -- sum of line totals as priced on the menu
  discount        numeric(12,2) not null default 0,
  taxable_value   numeric(12,2) not null,
  cgst            numeric(12,2) not null default 0,
  sgst            numeric(12,2) not null default 0,
  igst            numeric(12,2) not null default 0,
  round_off       numeric(6,2) not null default 0,
  total           numeric(12,2) not null,
  paid            numeric(12,2) not null default 0,
  payment_status  text not null default 'unpaid' check (payment_status in ('unpaid','partial','paid','refunded','cancelled')),
  cancel_reason   text,
  -- snapshot of the seller details printed on the bill (bills never change when settings change)
  seller          jsonb not null,
  created_by      uuid default auth.uid(),
  created_at      timestamptz not null default now(),
  unique (cafe_id, invoice_no)
);
create index if not exists bills_cafe_idx on public.bills(cafe_id, created_at desc);

create table if not exists public.bill_lines (
  id          uuid primary key default gen_random_uuid(),
  bill_id     uuid not null references public.bills(id) on delete cascade,
  cafe_id     uuid not null references public.cafes(id) on delete cascade,
  name        text not null,
  hsn_sac     text,
  qty         integer not null,
  unit_price  numeric(10,2) not null,
  line_total  numeric(12,2) not null,
  gst_rate    numeric(5,2) not null default 0,
  taxable     numeric(12,2) not null,
  tax         numeric(12,2) not null default 0
);
create index if not exists bill_lines_bill_idx on public.bill_lines(bill_id);

create table if not exists public.bill_payments (
  id         uuid primary key default gen_random_uuid(),
  bill_id    uuid not null references public.bills(id) on delete cascade,
  cafe_id    uuid not null references public.cafes(id) on delete cascade,
  mode       text not null check (mode in ('cash','upi','card','other')),
  amount     numeric(12,2) not null,          -- negative = refund
  reference  text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists bill_payments_cafe_idx on public.bill_payments(cafe_id, created_at desc);

-- ---------- inventory, expenses ----------
create table if not exists public.stock_movements (
  id         uuid primary key default gen_random_uuid(),
  cafe_id    uuid not null references public.cafes(id) on delete cascade,
  item_id    uuid not null references public.items(id) on delete cascade,
  change     numeric(10,2) not null,
  reason     text not null check (reason in ('order','cancel','purchase','adjust','waste')),
  ref_id     uuid,
  note       text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists stock_mv_idx on public.stock_movements(cafe_id, item_id, created_at desc);

create table if not exists public.expenses (
  id         uuid primary key default gen_random_uuid(),
  cafe_id    uuid not null references public.cafes(id) on delete cascade,
  category   text not null default 'other' check (category in ('rent','salary','ingredients','electricity','gas','maintenance','marketing','other')),
  amount     numeric(12,2) not null check (amount > 0),
  spent_on   date not null default ((now() at time zone 'Asia/Kolkata')::date),
  note       text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists expenses_cafe_idx on public.expenses(cafe_id, spent_on desc);

-- ---------- subscription, support, audit ----------
create table if not exists public.subscription_events (
  id          uuid primary key default gen_random_uuid(),
  cafe_id     uuid references public.cafes(id) on delete set null,
  event_id    text unique,                     -- Razorpay webhook event id (idempotency)
  event       text not null,
  amount      numeric(12,2),
  status      text,
  payload     jsonb,
  created_at  timestamptz not null default now()
);
create index if not exists sub_events_idx on public.subscription_events(created_at desc);

create table if not exists public.support_tickets (
  id          uuid primary key default gen_random_uuid(),
  cafe_id     uuid not null references public.cafes(id) on delete cascade,
  subject     text not null,
  message     text not null,
  status      text not null default 'open' check (status in ('open','in_progress','resolved')),
  priority    text not null default 'normal' check (priority in ('normal','high')),
  admin_reply text,
  created_by  uuid default auth.uid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id         bigint generated always as identity primary key,
  actor      uuid default auth.uid(),
  cafe_id    uuid,
  action     text not null,
  details    jsonb,
  created_at timestamptz not null default now()
);
create index if not exists audit_logs_idx on public.audit_logs(created_at desc);

-- >>>>>>>>>> 02_security.sql
-- =====================================================================
-- CafeFlow · part 2/3: tenant isolation, roles, plan limits, Row Level Security
-- =====================================================================

-- ---------- helpers ----------
create or replace function public.is_platform_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from platform_admins where user_id = auth.uid());
$$;

create or replace function public.staff_role(p_cafe uuid) returns text
language sql stable security definer set search_path = public as $$
  select role from cafe_staff where cafe_id = p_cafe and user_id = auth.uid() and is_active;
$$;

create or replace function public.has_role(p_cafe uuid, p_roles text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(staff_role(p_cafe) = any(p_roles), false);
$$;

create or replace function public.is_staff(p_cafe uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select staff_role(p_cafe) is not null;
$$;

create or replace function public.setting_int(p_key text, p_default int) returns int
language sql stable security definer set search_path = public as $$
  select coalesce((select (value #>> '{}')::int from platform_settings where key = p_key), p_default);
$$;

-- Effective limits: trial = Diamond features, otherwise the paid tier
create or replace function public.cafe_limits(p_cafe uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select p.limits from cafes c join plans_config p on p.tier = case when c.plan = 'trial' then 'diamond' else c.tier end
  where c.id = p_cafe;
$$;

create or replace function public.cafe_feature(p_cafe uuid, p_feature text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((cafe_limits(p_cafe) ->> p_feature)::boolean, false);
$$;

-- Can the cafe take orders and make bills right now?
create or replace function public.cafe_operational(p_cafe uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from cafes c where c.id = p_cafe and c.status = 'active' and (
      (c.plan = 'trial'    and c.trial_ends_at > now())
   or (c.plan = 'active'   and coalesce(c.current_period_end, now() + interval '1 day') > now() - make_interval(days => setting_int('grace_days', 5)))
   or (c.plan = 'past_due' and coalesce(c.grace_until, now()) > now())
   or (c.plan = 'cancelled' and coalesce(c.current_period_end, now()) > now())
  ));
$$;

create or replace function public.assert_operational(p_cafe uuid) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not cafe_operational(p_cafe) then
    raise exception 'SUBSCRIPTION_INACTIVE: This cafe''s CafeFlow plan is not active. Renew in Settings → Subscription.';
  end if;
end $$;

create or replace function public.need_role(p_cafe uuid, p_roles text[]) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not has_role(p_cafe, p_roles) then raise exception 'NOT_ALLOWED: your role cannot do this'; end if;
end $$;

create or replace function public.log_action(p_cafe uuid, p_action text, p_details jsonb default null) returns void
language sql volatile security definer set search_path = public as $$
  insert into audit_logs (cafe_id, action, details) values (p_cafe, p_action, p_details);
$$;

-- ---------- plan limits enforced in the database ----------
create or replace function public.enforce_limit() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_key text := tg_argv[0]; v_limit int; v_count int;
begin
  if v_key = 'tables' then
    if (to_jsonb(new) ->> 'kind') = 'takeaway' then return new; end if;   -- the takeaway counter QR is free
  end if;
  v_limit := (cafe_limits(new.cafe_id) ->> v_key)::int;
  if v_key = 'tables' then select count(*) into v_count from cafe_tables where cafe_id = new.cafe_id and is_active and kind = 'dine_in';
  elsif v_key = 'items' then select count(*) into v_count from items where cafe_id = new.cafe_id;
  elsif v_key = 'staff' then select count(*) into v_count from cafe_staff where cafe_id = new.cafe_id and is_active and role <> 'owner';
  end if;
  if v_limit is not null and v_count >= v_limit then
    raise exception 'PLAN_LIMIT: your plan allows % %. Upgrade to add more.', v_limit, v_key;
  end if;
  return new;
end $$;

drop trigger if exists trg_limit_tables on public.cafe_tables;
create trigger trg_limit_tables before insert on public.cafe_tables for each row execute function public.enforce_limit('tables');
drop trigger if exists trg_limit_items on public.items;
create trigger trg_limit_items before insert on public.items for each row execute function public.enforce_limit('items');
drop trigger if exists trg_limit_staff on public.cafe_staff;
create trigger trg_limit_staff before insert on public.cafe_staff for each row when (new.role <> 'owner') execute function public.enforce_limit('staff');

-- Inventory fields need a plan with inventory
create or replace function public.enforce_inventory() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.track_stock and not cafe_feature(new.cafe_id, 'inventory') then
    raise exception 'PLAN_LIMIT: inventory tracking needs the Premium or Diamond plan.';
  end if;
  return new;
end $$;
drop trigger if exists trg_inventory_items on public.items;
create trigger trg_inventory_items before insert or update of track_stock on public.items for each row execute function public.enforce_inventory();

-- Owners/managers may edit their cafe profile, never its subscription or ownership fields
create or replace function public.protect_cafe_columns() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon') and not is_platform_admin() then
    new.owner_id := old.owner_id; new.plan := old.plan; new.tier := old.tier; new.billing_cycle := old.billing_cycle;
    new.trial_ends_at := old.trial_ends_at; new.current_period_end := old.current_period_end; new.grace_until := old.grace_until;
    new.razorpay_subscription_id := old.razorpay_subscription_id; new.status := old.status; new.slug := old.slug;
    if new.brand_color is distinct from old.brand_color and not cafe_feature(old.id, 'branding') then
      new.brand_color := old.brand_color;
    end if;
  end if;
  if new.gst_registered and coalesce(new.gstin, '') !~ '^[0-9]{2}[A-Z0-9]{13}$' then
    raise exception 'INVALID_GSTIN: enter a valid 15-character GSTIN';
  end if;
  if new.gst_registered and new.gstin is not null then new.state_code := left(new.gstin, 2); end if;
  return new;
end $$;
drop trigger if exists trg_protect_cafe on public.cafes;
create trigger trg_protect_cafe before update on public.cafes for each row execute function public.protect_cafe_columns();

-- ---------- Row Level Security ----------
do $$
declare t text;
begin
  foreach t in array array['platform_admins','platform_settings','plans_config','cafes','cafe_staff','staff_invites','categories','items',
    'item_variants','item_addons','cafe_tables','customers','order_counters','orders','order_items','invoice_counters','bills','bill_lines',
    'bill_payments','stock_movements','expenses','subscription_events','support_tickets','audit_logs'] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- drop our policies so the file can be re-run
do $$
declare r record;
begin
  for r in select policyname, tablename from pg_policies where schemaname = 'public' and policyname like 'cf\_%' loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

create policy cf_admins_self on public.platform_admins for select using (user_id = auth.uid());
create policy cf_settings_read on public.platform_settings for select using (true);
create policy cf_plans_read on public.plans_config for select using (true);

create policy cf_cafes_read on public.cafes for select using (is_staff(id) or is_platform_admin());
create policy cf_cafes_update on public.cafes for update using (has_role(id, array['owner','manager'])) with check (has_role(id, array['owner','manager']));

create policy cf_staff_read on public.cafe_staff for select using (is_staff(cafe_id) or is_platform_admin());
create policy cf_staff_update on public.cafe_staff for update using (has_role(cafe_id, array['owner']) and role <> 'owner') with check (has_role(cafe_id, array['owner']) and role <> 'owner');
create policy cf_staff_delete on public.cafe_staff for delete using (has_role(cafe_id, array['owner']) and role <> 'owner');

create policy cf_invites_read on public.staff_invites for select using (has_role(cafe_id, array['owner','manager']));
create policy cf_invites_delete on public.staff_invites for delete using (has_role(cafe_id, array['owner','manager']));

-- menu & tables: every staff member reads; owner/manager edit; kitchen may toggle availability
do $$
declare t text;
begin
  foreach t in array array['categories','items','item_variants','item_addons','cafe_tables'] loop
    execute format('create policy cf_%1$s_read on public.%1$I for select using (is_staff(cafe_id))', t);
    execute format('create policy cf_%1$s_ins on public.%1$I for insert with check (has_role(cafe_id, array[''owner'',''manager'']))', t);
    execute format('create policy cf_%1$s_upd on public.%1$I for update using (has_role(cafe_id, array[''owner'',''manager''%2$s])) with check (has_role(cafe_id, array[''owner'',''manager''%2$s]))', t, case when t = 'items' then ',''kitchen''' else '' end);
    execute format('create policy cf_%1$s_del on public.%1$I for delete using (has_role(cafe_id, array[''owner'',''manager'']))', t);
  end loop;
end $$;

create policy cf_customers_read on public.customers for select using (has_role(cafe_id, array['owner','manager','cashier']));
create policy cf_orders_read on public.orders for select using (is_staff(cafe_id));
create policy cf_order_items_read on public.order_items for select using (is_staff(cafe_id));
create policy cf_bills_read on public.bills for select using (has_role(cafe_id, array['owner','manager','cashier']));
create policy cf_bill_lines_read on public.bill_lines for select using (has_role(cafe_id, array['owner','manager','cashier']));
create policy cf_bill_payments_read on public.bill_payments for select using (has_role(cafe_id, array['owner','manager','cashier']));
create policy cf_stock_read on public.stock_movements for select using (has_role(cafe_id, array['owner','manager']));
create policy cf_expenses_all on public.expenses for all using (has_role(cafe_id, array['owner','manager'])) with check (has_role(cafe_id, array['owner','manager']));
create policy cf_sub_events_read on public.subscription_events for select using (has_role(cafe_id, array['owner']) or is_platform_admin());
create policy cf_tickets_read on public.support_tickets for select using (has_role(cafe_id, array['owner','manager']) or is_platform_admin());
create policy cf_tickets_ins on public.support_tickets for insert with check (has_role(cafe_id, array['owner','manager']));
create policy cf_audit_read on public.audit_logs for select using (is_platform_admin() or (cafe_id is not null and has_role(cafe_id, array['owner'])));

-- ---------- grants (newer Supabase projects do not grant automatically) ----------
grant usage on schema public to anon, authenticated;
grant select on public.plans_config, public.platform_settings to anon, authenticated;
grant select, insert, update, delete on public.cafes, public.cafe_staff, public.staff_invites, public.categories, public.items,
  public.item_variants, public.item_addons, public.cafe_tables, public.expenses, public.support_tickets to authenticated;
grant select on public.platform_admins, public.customers, public.orders, public.order_items, public.bills, public.bill_lines,
  public.bill_payments, public.stock_movements, public.subscription_events, public.audit_logs to authenticated;

-- live orders for the kitchen screen and dashboard (Supabase Realtime respects RLS)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin execute 'alter publication supabase_realtime add table public.orders'; exception when duplicate_object then null; end;
    begin execute 'alter publication supabase_realtime add table public.order_items'; exception when duplicate_object then null; end;
  end if;
end $$;

-- >>>>>>>>>> 03_logic.sql
-- =====================================================================
-- CafeFlow · part 3/3: business logic (RPCs). All money maths happens here, never in the browser.
-- =====================================================================

-- ---------- small utilities ----------
create or replace function public.ist_today() returns date language sql stable as $$ select (now() at time zone 'Asia/Kolkata')::date $$;

-- Indian financial year label for a date: 2026-11-24 → '26-27'
create or replace function public.fy_label(d date) returns text language sql immutable as $$
  select case when extract(month from d) >= 4
    then to_char(d, 'YY') || '-' || to_char(d + interval '1 year', 'YY')
    else to_char(d - interval '1 year', 'YY') || '-' || to_char(d, 'YY') end;
$$;

create or replace function public.clean_phone(p text) returns text language sql immutable as $$
  select case when regexp_replace(coalesce(p,''), '\D', '', 'g') ~ '^(91)?[6-9][0-9]{9}$'
    then right(regexp_replace(p, '\D', '', 'g'), 10) end;
$$;

create or replace function public.next_order_no(p_cafe uuid) returns integer
language plpgsql volatile security definer set search_path = public as $$
declare v int;
begin
  insert into order_counters (cafe_id, day, last) values (p_cafe, ist_today(), 1)
  on conflict (cafe_id, day) do update set last = order_counters.last + 1 returning last into v;
  return v;
end $$;

-- ---------- registration ----------
create or replace function public.register_cafe(p jsonb) returns json
language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  v_id uuid; v_slug text; v_owned int; v_outlets int; v_tables int; v_cat uuid; i int;
  v_gst boolean := coalesce((p->>'gst_registered')::boolean, false);
  v_gstin text := upper(nullif(trim(p->>'gstin'), ''));
begin
  if auth.uid() is null then raise exception 'NOT_LOGGED_IN'; end if;
  if coalesce(trim(p->>'name'), '') = '' then raise exception 'Cafe name is required'; end if;
  if clean_phone(p->>'phone') is null then raise exception 'Enter a valid 10-digit mobile number'; end if;
  if v_gst and coalesce(v_gstin, '') !~ '^[0-9]{2}[A-Z0-9]{13}$' then raise exception 'INVALID_GSTIN: enter a valid 15-character GSTIN'; end if;

  -- extra outlets need a cafe on a plan that allows them (Diamond)
  select count(*) into v_owned from cafes where owner_id = auth.uid();
  if v_owned > 0 then
    select max((cafe_limits(id) ->> 'outlets')::int) into v_outlets from cafes where owner_id = auth.uid();
    if v_owned >= coalesce(v_outlets, 1) then raise exception 'PLAN_LIMIT: your plan allows % outlet(s). Upgrade to Diamond for more.', coalesce(v_outlets, 1); end if;
  end if;

  v_slug := trim(both '-' from regexp_replace(lower(p->>'name'), '[^a-z0-9]+', '-', 'g'));
  v_slug := left(coalesce(nullif(v_slug, ''), 'cafe'), 40) || '-' || substr(encode(gen_random_bytes(3), 'hex'), 1, 5);

  insert into cafes (owner_id, name, slug, owner_name, phone, email, address, city, state, pincode,
                     gst_registered, gst_scheme, gstin, state_code, gst_rate, prices_include_gst, upi_id, upi_name,
                     invoice_prefix, outlets_planned, trial_ends_at, status, tier)
  values (auth.uid(), trim(p->>'name'), v_slug, nullif(trim(p->>'owner_name'), ''), clean_phone(p->>'phone'),
          coalesce(nullif(trim(p->>'email'), ''), (select email from auth.users where id = auth.uid())),
          nullif(trim(p->>'address'), ''), nullif(trim(p->>'city'), ''), nullif(trim(p->>'state'), ''), nullif(trim(p->>'pincode'), ''),
          v_gst, coalesce(nullif(p->>'gst_scheme', ''), 'regular'), case when v_gst then v_gstin end,
          case when v_gst then left(v_gstin, 2) else nullif(p->>'state_code', '') end,
          coalesce((p->>'gst_rate')::numeric, 5), coalesce((p->>'prices_include_gst')::boolean, true),
          nullif(trim(p->>'upi_id'), ''), nullif(trim(p->>'upi_name'), ''),
          coalesce(nullif(upper(regexp_replace(p->>'invoice_prefix', '[^A-Za-z0-9]', '', 'g')), ''), 'INV'),
          greatest(1, coalesce((p->>'outlets')::int, 1)),
          now() + make_interval(days => setting_int('trial_days', 14)),
          case when coalesce((select (value #>> '{}')::boolean from platform_settings where key = 'require_approval'), false) then 'pending' else 'active' end,
          coalesce(nullif(p->>'tier', ''), 'diamond'))
  returning id into v_id;

  insert into cafe_staff (cafe_id, user_id, role, name) values (v_id, auth.uid(), 'owner', nullif(trim(p->>'owner_name'), ''));

  v_tables := least(greatest(coalesce((p->>'tables')::int, 6), 0), 30);
  for i in 1..v_tables loop
    insert into cafe_tables (cafe_id, label, sort) values (v_id, 'T' || i, i);
  end loop;
  insert into cafe_tables (cafe_id, label, kind, seats, sort) values (v_id, 'Takeaway', 'takeaway', 0, 999);

  if coalesce((p->>'starter_menu')::boolean, true) then
    insert into categories (cafe_id, name, icon, sort) values (v_id, 'Hot Coffee', '☕', 1) returning id into v_cat;
    insert into items (cafe_id, category_id, name, description, price, sort, is_featured) values
      (v_id, v_cat, 'Cappuccino', 'Espresso with steamed milk & foam', 160, 1, true),
      (v_id, v_cat, 'Cafe Latte', 'Smooth espresso with lots of milk', 170, 2, false),
      (v_id, v_cat, 'Americano', 'Espresso topped with hot water', 140, 3, false);
    insert into item_variants (item_id, cafe_id, name, price, sort)
      select i.id, v_id, v.name, i.price + v.extra, v.sort from items i,
        (values ('Regular', 0, 1), ('Large', 40, 2)) as v(name, extra, sort) where i.cafe_id = v_id;
    insert into item_addons (item_id, cafe_id, name, price, sort)
      select i.id, v_id, a.name, a.price, a.sort from items i,
        (values ('Extra shot', 40, 1), ('Oat milk', 50, 2)) as a(name, price, sort) where i.cafe_id = v_id;
    insert into categories (cafe_id, name, icon, sort) values (v_id, 'Cold Drinks', '🧊', 2) returning id into v_cat;
    insert into items (cafe_id, category_id, name, description, price, sort) values
      (v_id, v_cat, 'Cold Coffee', 'Classic blended cold coffee', 180, 1),
      (v_id, v_cat, 'Iced Lemon Tea', 'Refreshing lemon iced tea', 130, 2);
    insert into categories (cafe_id, name, icon, sort) values (v_id, 'Snacks', '🥪', 3) returning id into v_cat;
    insert into items (cafe_id, category_id, name, description, price, sort, is_veg) values
      (v_id, v_cat, 'Veg Club Sandwich', 'Triple-decker with fresh veggies & cheese', 190, 1, true),
      (v_id, v_cat, 'Chicken Burger', 'Grilled chicken patty, lettuce, mayo', 220, 2, false),
      (v_id, v_cat, 'French Fries', 'Crispy salted fries', 120, 3, true);
  end if;

  perform log_action(v_id, 'cafe.registered', jsonb_build_object('name', p->>'name'));
  return json_build_object('cafe_id', v_id, 'slug', v_slug);
end $$;

-- ---------- staff ----------
create or replace function public.create_staff_invite(p_cafe uuid, p_role text, p_name text) returns text
language plpgsql volatile security definer set search_path = public, extensions as $$
declare v_code text;
begin
  perform need_role(p_cafe, array['owner','manager']);
  if p_role not in ('manager','cashier','kitchen','waiter') then raise exception 'Invalid role'; end if;
  if p_role = 'manager' and not has_role(p_cafe, array['owner']) then raise exception 'NOT_ALLOWED: only the owner can add managers'; end if;
  v_code := upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 6));
  insert into staff_invites (code, cafe_id, role, name) values (v_code, p_cafe, p_role, nullif(trim(p_name), ''));
  perform log_action(p_cafe, 'staff.invited', jsonb_build_object('role', p_role, 'name', p_name));
  return v_code;
end $$;

create or replace function public.join_cafe(p_code text, p_name text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare v staff_invites%rowtype;
begin
  if auth.uid() is null then raise exception 'NOT_LOGGED_IN'; end if;
  select * into v from staff_invites where code = upper(trim(p_code)) for update;
  if not found or v.used_by is not null or v.expires_at < now() then raise exception 'Invite code is invalid or expired'; end if;
  if exists (select 1 from cafe_staff where cafe_id = v.cafe_id and user_id = auth.uid()) then raise exception 'You are already part of this cafe'; end if;
  insert into cafe_staff (cafe_id, user_id, role, name) values (v.cafe_id, auth.uid(), v.role, coalesce(nullif(trim(p_name), ''), v.name));
  update staff_invites set used_by = auth.uid() where code = v.code;
  perform log_action(v.cafe_id, 'staff.joined', jsonb_build_object('role', v.role));
  return json_build_object('cafe_id', v.cafe_id, 'role', v.role);
end $$;

create or replace function public.my_cafes() returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object('cafe', to_jsonb(c) - 'razorpay_subscription_id', 'role', s.role,
           'operational', cafe_operational(c.id), 'limits', cafe_limits(c.id)) order by c.created_at), '[]'::json)
  from cafe_staff s join cafes c on c.id = s.cafe_id where s.user_id = auth.uid() and s.is_active;
$$;

-- ---------- customer QR ordering (anonymous, by table token) ----------
create or replace function public.public_menu(p_token text) returns json
language plpgsql stable security definer set search_path = public as $$
declare t cafe_tables%rowtype; c cafes%rowtype;
begin
  select * into t from cafe_tables where qr_token = p_token and is_active;
  if not found then raise exception 'INVALID_QR: this QR code is not valid any more. Please ask the staff.'; end if;
  select * into c from cafes where id = t.cafe_id;
  if c.status <> 'active' then raise exception 'CAFE_UNAVAILABLE: online ordering is not available right now.'; end if;
  return json_build_object(
    'cafe', json_build_object('name', c.name, 'logo_url', c.logo_url, 'brand_color', case when cafe_feature(c.id, 'branding') then c.brand_color else '#1E3A8A' end,
             'address', c.address, 'city', c.city, 'phone', c.phone, 'prices_include_gst', c.prices_include_gst,
             'gst_registered', c.gst_registered and c.gst_scheme = 'regular', 'gst_rate', c.gst_rate, 'accepting', cafe_operational(c.id)),
    'table', json_build_object('label', t.label, 'kind', t.kind),
    'categories', (select coalesce(json_agg(json_build_object('id', id, 'name', name, 'icon', icon) order by sort, name), '[]'::json)
                   from categories where cafe_id = c.id and is_active),
    'items', (select coalesce(json_agg(json_build_object('id', i.id, 'category_id', i.category_id, 'name', i.name, 'description', i.description,
                'price', i.price, 'image_url', i.image_url, 'is_veg', i.is_veg, 'is_featured', i.is_featured, 'prep_minutes', i.prep_minutes,
                'available', i.is_available and (not i.track_stock or i.stock_qty > 0),
                'variants', (select coalesce(json_agg(json_build_object('id', v.id, 'name', v.name, 'price', v.price) order by v.sort), '[]'::json) from item_variants v where v.item_id = i.id),
                'addons', (select coalesce(json_agg(json_build_object('id', a.id, 'name', a.name, 'price', a.price) order by a.sort), '[]'::json) from item_addons a where a.item_id = i.id)
              ) order by i.sort, i.name), '[]'::json)
              from items i left join categories cat on cat.id = i.category_id
              where i.cafe_id = c.id and (cat.id is null or cat.is_active)));
end $$;

-- Price a cart from the database (never trust prices sent by a browser). Returns rows for order_items.
create or replace function public._price_lines(p_cafe uuid, p_items jsonb, p_allow_custom boolean) returns table
  (item_id uuid, name text, variant text, addons jsonb, qty int, unit_price numeric, line_total numeric, gst_rate numeric, hsn_sac text, note text)
language plpgsql stable security definer set search_path = public as $$
declare r jsonb; it items%rowtype; v item_variants%rowtype; a record; v_addons jsonb; v_price numeric; v_qty int;
begin
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'EMPTY_CART: add at least one item'; end if;
  if jsonb_array_length(p_items) > 40 then raise exception 'Too many lines in one order'; end if;
  for r in select * from jsonb_array_elements(p_items) loop
    v_qty := coalesce((r->>'qty')::int, 0);
    if v_qty < 1 or v_qty > 50 then raise exception 'Quantity must be between 1 and 50'; end if;
    if r ? 'custom_name' then
      if not p_allow_custom then raise exception 'Custom items are only allowed at the counter'; end if;
      v_price := (r->>'custom_price')::numeric;
      if v_price is null or v_price < 0 or coalesce(trim(r->>'custom_name'), '') = '' then raise exception 'Custom item needs a name and price'; end if;
      item_id := null; name := left(trim(r->>'custom_name'), 80); variant := null; addons := '[]'; qty := v_qty;
      unit_price := round(v_price, 2); line_total := round(v_price * v_qty, 2); gst_rate := null; hsn_sac := null; note := left(r->>'note', 140);
      return next; continue;
    end if;
    select * into it from items where id = (r->>'item_id')::uuid and cafe_id = p_cafe;
    if not found then raise exception 'ITEM_NOT_FOUND'; end if;
    if not it.is_available then raise exception 'ITEM_UNAVAILABLE: % is not available right now', it.name; end if;
    v_price := it.price; variant := null;
    if coalesce(r->>'variant_id', '') <> '' then
      select * into v from item_variants where item_variants.id = (r->>'variant_id')::uuid and item_variants.item_id = it.id;
      if not found then raise exception 'Invalid size for %', it.name; end if;
      v_price := v.price; variant := v.name;
    elsif exists (select 1 from item_variants where item_variants.item_id = it.id) then
      raise exception 'Choose a size for %', it.name;
    end if;
    v_addons := '[]';
    if jsonb_typeof(r->'addon_ids') = 'array' then
      for a in select ad.name, ad.price from item_addons ad where ad.item_id = it.id and ad.id::text in (select jsonb_array_elements_text(r->'addon_ids')) loop
        v_price := v_price + a.price; v_addons := v_addons || jsonb_build_object('name', a.name, 'price', a.price);
      end loop;
      if jsonb_array_length(v_addons) <> jsonb_array_length(r->'addon_ids') then raise exception 'Invalid add-on for %', it.name; end if;
    end if;
    item_id := it.id; name := it.name; addons := v_addons; qty := v_qty; unit_price := v_price;
    line_total := round(v_price * v_qty, 2); gst_rate := it.gst_rate; hsn_sac := it.hsn_sac; note := left(r->>'note', 140);
    return next;
  end loop;
end $$;

create or replace function public.place_order(p_token text, p_name text, p_phone text, p_items jsonb, p_note text, p_client_token text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare t cafe_tables%rowtype; v_order uuid; v_no int; v_cust uuid; v_phone text := clean_phone(p_phone); v_sub numeric; v_track text;
begin
  select * into t from cafe_tables where qr_token = p_token and is_active;
  if not found then raise exception 'INVALID_QR: this QR code is not valid any more. Please ask the staff.'; end if;
  perform assert_operational(t.cafe_id);
  if coalesce(trim(p_name), '') = '' or length(trim(p_name)) > 60 then raise exception 'Please enter your name'; end if;
  if v_phone is null then raise exception 'Please enter a valid 10-digit mobile number'; end if;
  if coalesce(length(p_client_token), 0) < 16 then raise exception 'Session error. Please re-open the menu.'; end if;
  -- anti-spam: at most 3 orders per browser per 2 minutes, at most 6 unaccepted orders per table
  if (select count(*) from orders where client_token = p_client_token and created_at > now() - interval '2 minutes') >= 3 then
    raise exception 'TOO_MANY_ORDERS: please wait a moment before ordering again';
  end if;
  if (select count(*) from orders where table_id = t.id and status = 'new') >= 6 then
    raise exception 'TOO_MANY_ORDERS: the staff will confirm your earlier orders first';
  end if;

  insert into customers (cafe_id, name, phone) values (t.cafe_id, trim(p_name), v_phone)
  on conflict (cafe_id, phone) do update set name = excluded.name returning id into v_cust;

  v_no := next_order_no(t.cafe_id);
  insert into orders (cafe_id, table_id, table_label, order_no, source, order_type, customer_id, customer_name, customer_phone, note, client_token)
  values (t.cafe_id, t.id, t.label, v_no, 'qr', case when t.kind = 'takeaway' then 'takeaway' else 'dine_in' end,
          v_cust, trim(p_name), v_phone, left(p_note, 240), p_client_token)
  returning id, tracking_token into v_order, v_track;

  insert into order_items (order_id, cafe_id, item_id, name, variant, addons, qty, unit_price, line_total, gst_rate, hsn_sac, note)
  select v_order, t.cafe_id, l.item_id, l.name, l.variant, l.addons, l.qty, l.unit_price, l.line_total, l.gst_rate, l.hsn_sac, l.note
  from _price_lines(t.cafe_id, p_items, false) l;
  select sum(line_total) into v_sub from order_items where order_id = v_order;
  update orders set subtotal = v_sub where id = v_order;
  return json_build_object('tracking_token', v_track, 'order_no', v_no, 'subtotal', v_sub);
end $$;

create or replace function public.order_status(p_tracking text) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'order_no', o.order_no, 'status', o.status, 'table', o.table_label, 'order_type', o.order_type, 'subtotal', o.subtotal,
    'created_at', o.created_at, 'accepted_at', o.accepted_at, 'ready_at', o.ready_at, 'served_at', o.served_at,
    'cancel_reason', o.cancel_reason, 'bill_requested', o.bill_requested,
    'cafe', json_build_object('name', c.name, 'logo_url', c.logo_url, 'phone', c.phone),
    'items', (select coalesce(json_agg(json_build_object('name', i.name, 'variant', i.variant, 'addons', i.addons, 'qty', i.qty, 'line_total', i.line_total)), '[]'::json) from order_items i where i.order_id = o.id),
    'eta_minutes', (select max(it.prep_minutes) from order_items oi join items it on it.id = oi.item_id where oi.order_id = o.id),
    'bill', (select json_build_object('invoice_no', b.invoice_no, 'total', b.total, 'paid', b.paid, 'payment_status', b.payment_status,
               'upi_id', c.upi_id, 'upi_name', coalesce(c.upi_name, c.name)) from bills b where b.id = o.bill_id))
  from orders o join cafes c on c.id = o.cafe_id where o.tracking_token = p_tracking;
$$;

create or replace function public.request_bill(p_tracking text) returns void
language sql volatile security definer set search_path = public as $$
  update orders set bill_requested = true where tracking_token = p_tracking and status <> 'cancelled';
$$;

-- ---------- kitchen / order workflow ----------
create or replace function public.set_order_status(p_order uuid, p_status text, p_reason text default null) returns json
language plpgsql volatile security definer set search_path = public as $$
declare o orders%rowtype; r record; v_ok boolean := false;
begin
  select * into o from orders where id = p_order for update;
  if not found or not is_staff(o.cafe_id) then raise exception 'Order not found'; end if;
  if o.status = p_status then return json_build_object('status', o.status); end if;

  if p_status = 'accepted'  and o.status = 'new' then v_ok := has_role(o.cafe_id, array['owner','manager','cashier','waiter','kitchen']); end if;
  if p_status = 'preparing' and o.status in ('new','accepted') then v_ok := has_role(o.cafe_id, array['owner','manager','kitchen']); end if;
  if p_status = 'ready'     and o.status in ('accepted','preparing') then v_ok := has_role(o.cafe_id, array['owner','manager','kitchen']); end if;
  if p_status = 'served'    and o.status in ('accepted','preparing','ready') then v_ok := has_role(o.cafe_id, array['owner','manager','cashier','waiter']); end if;
  if p_status = 'cancelled' and o.status not in ('served','cancelled') then v_ok := has_role(o.cafe_id, array['owner','manager','cashier']); end if;
  if not v_ok then raise exception 'NOT_ALLOWED: cannot move order from % to %', o.status, p_status; end if;
  if p_status = 'cancelled' and o.bill_id is not null then raise exception 'This order is already billed. Cancel the bill instead.'; end if;

  -- stock: deduct when the order is first accepted, return it if an accepted order is cancelled
  if p_status in ('accepted','preparing','ready','served') and o.status = 'new' then
    for r in select oi.item_id, sum(oi.qty) q from order_items oi join items it on it.id = oi.item_id
             where oi.order_id = o.id and it.track_stock group by oi.item_id loop
      update items set stock_qty = stock_qty - r.q where id = r.item_id and stock_qty >= r.q;
      if not found then raise exception 'OUT_OF_STOCK: not enough stock for %', (select name from items where id = r.item_id); end if;
      insert into stock_movements (cafe_id, item_id, change, reason, ref_id) values (o.cafe_id, r.item_id, -r.q, 'order', o.id);
    end loop;
  end if;
  if p_status = 'cancelled' and o.status <> 'new' then
    for r in select oi.item_id, sum(oi.qty) q from order_items oi join items it on it.id = oi.item_id
             where oi.order_id = o.id and it.track_stock group by oi.item_id loop
      update items set stock_qty = stock_qty + r.q where id = r.item_id;
      insert into stock_movements (cafe_id, item_id, change, reason, ref_id) values (o.cafe_id, r.item_id, r.q, 'cancel', o.id);
    end loop;
  end if;

  update orders set status = p_status,
    accepted_at = coalesce(accepted_at, case when p_status <> 'cancelled' then now() end),
    preparing_at = case when p_status = 'preparing' then now() else preparing_at end,
    ready_at = case when p_status = 'ready' then now() else ready_at end,
    served_at = case when p_status = 'served' then now() else served_at end,
    cancel_reason = case when p_status = 'cancelled' then coalesce(nullif(trim(p_reason), ''), 'Cancelled by staff') else cancel_reason end
  where id = o.id;
  if p_status = 'cancelled' then perform log_action(o.cafe_id, 'order.cancelled', jsonb_build_object('order_no', o.order_no, 'reason', p_reason)); end if;
  return json_build_object('status', p_status);
end $$;

-- ---------- billing (GST / composition / non-GST) ----------
create or replace function public._make_bill(p_cafe uuid, p_lines jsonb, p_discount numeric, p_table text, p_order_type text,
  p_customer uuid, p_cname text, p_cphone text, p_cgstin text, p_interstate boolean) returns uuid
language plpgsql volatile security definer set search_path = public as $$
declare
  c cafes%rowtype; v_doc text; v_fy text := fy_label(ist_today()); v_seq int; v_no text; v_bill uuid;
  v_sub numeric; v_disc numeric; v_factor numeric; l jsonb; v_gross numeric; v_rate numeric; v_taxable numeric; v_tax numeric;
  t_taxable numeric := 0; t_tax numeric := 0; v_pre numeric; v_total numeric;
begin
  select * into c from cafes where id = p_cafe;
  v_doc := case when c.gst_registered and c.gst_scheme = 'regular' then 'tax_invoice'
                when c.gst_registered and c.gst_scheme = 'composition' then 'bill_of_supply' else 'receipt' end;
  select coalesce(sum((x->>'line_total')::numeric), 0) into v_sub from jsonb_array_elements(p_lines) x;
  if v_sub <= 0 then raise exception 'Nothing to bill'; end if;
  v_disc := round(least(greatest(coalesce(p_discount, 0), 0), v_sub), 2);
  v_factor := (v_sub - v_disc) / v_sub;

  insert into invoice_counters (cafe_id, fy, last) values (p_cafe, v_fy, 1)
  on conflict (cafe_id, fy) do update set last = invoice_counters.last + 1 returning last into v_seq;
  v_no := c.invoice_prefix || '/' || v_fy || '/' || lpad(v_seq::text, 5, '0');

  insert into bills (cafe_id, invoice_no, fy, doc_type, table_label, order_type, customer_id, customer_name, customer_phone, customer_gstin,
                     interstate, subtotal, discount, taxable_value, total, seller)
  values (p_cafe, v_no, v_fy, v_doc, p_table, coalesce(p_order_type, 'dine_in'), p_customer, p_cname, p_cphone,
          case when v_doc = 'tax_invoice' then upper(nullif(trim(p_cgstin), '')) end,
          v_doc = 'tax_invoice' and coalesce(p_interstate, false), v_sub, v_disc, 0, 0,
          jsonb_build_object('name', c.name, 'address', c.address, 'city', c.city, 'state', c.state, 'pincode', c.pincode, 'phone', c.phone,
            'gstin', case when c.gst_registered then c.gstin end, 'scheme', case when c.gst_registered then c.gst_scheme end,
            'logo_url', c.logo_url, 'footer', c.bill_footer, 'upi_id', c.upi_id, 'upi_name', coalesce(c.upi_name, c.name),
            'prices_include_gst', c.prices_include_gst, 'sac', c.default_sac))
  returning id into v_bill;

  for l in select * from jsonb_array_elements(p_lines) loop
    v_gross := round((l->>'line_total')::numeric * v_factor, 2);
    if v_doc = 'tax_invoice' then
      v_rate := coalesce((l->>'gst_rate')::numeric, c.gst_rate);
      if c.prices_include_gst then v_taxable := round(v_gross / (1 + v_rate / 100), 2); v_tax := v_gross - v_taxable;
      else v_taxable := v_gross; v_tax := round(v_gross * v_rate / 100, 2); end if;
    else v_rate := 0; v_taxable := v_gross; v_tax := 0; end if;
    t_taxable := t_taxable + v_taxable; t_tax := t_tax + v_tax;
    insert into bill_lines (bill_id, cafe_id, name, hsn_sac, qty, unit_price, line_total, gst_rate, taxable, tax)
    values (v_bill, p_cafe, l->>'name', case when v_doc = 'tax_invoice' then coalesce(nullif(l->>'hsn_sac', ''), c.default_sac) end,
            (l->>'qty')::int, (l->>'unit_price')::numeric, (l->>'line_total')::numeric, v_rate, v_taxable, v_tax);
  end loop;

  v_pre := t_taxable + t_tax;
  v_total := round(v_pre);
  update bills set taxable_value = t_taxable,
    igst = case when interstate then t_tax else 0 end,
    cgst = case when interstate then 0 else round(t_tax / 2, 2) end,
    sgst = case when interstate then 0 else t_tax - round(t_tax / 2, 2) end,
    round_off = v_total - v_pre, total = v_total
  where id = v_bill;
  return v_bill;
end $$;

create or replace function public._apply_payments(p_bill uuid, p_payments jsonb) returns void
language plpgsql volatile security definer set search_path = public as $$
declare b bills%rowtype; p jsonb; v_paid numeric;
begin
  select * into b from bills where id = p_bill for update;
  for p in select * from jsonb_array_elements(coalesce(p_payments, '[]'::jsonb)) loop
    if (p->>'mode') not in ('cash','upi','card','other') then raise exception 'Invalid payment mode'; end if;
    if coalesce((p->>'amount')::numeric, 0) <= 0 then continue; end if;
    insert into bill_payments (bill_id, cafe_id, mode, amount, reference) values (b.id, b.cafe_id, p->>'mode', round((p->>'amount')::numeric, 2), nullif(p->>'reference', ''));
  end loop;
  select coalesce(sum(amount), 0) into v_paid from bill_payments where bill_id = b.id;
  if v_paid > b.total + 0.01 then raise exception 'Payment is more than the bill total (₹%)', b.total; end if;
  update bills set paid = v_paid, payment_status = case when v_paid >= b.total then 'paid' when v_paid > 0 then 'partial' else 'unpaid' end where id = b.id;
  if v_paid >= b.total and b.payment_status <> 'paid' and b.customer_id is not null then
    update customers set visits = visits + 1, total_spent = total_spent + b.total, last_visit = now() where id = b.customer_id;
  end if;
end $$;

-- Bill one or more open orders (a table's orders become one bill)
create or replace function public.bill_orders(p_cafe uuid, p_order_ids uuid[], p_discount numeric default 0, p_customer_gstin text default null,
  p_interstate boolean default false, p_payments jsonb default '[]') returns json
language plpgsql volatile security definer set search_path = public as $$
declare v_lines jsonb; v_bill uuid; o orders%rowtype; v_cnt int;
begin
  perform need_role(p_cafe, array['owner','manager','cashier']);
  perform assert_operational(p_cafe);
  select count(*) into v_cnt from orders where id = any(p_order_ids) and cafe_id = p_cafe and status not in ('cancelled','new') and bill_id is null;
  if v_cnt = 0 or v_cnt <> coalesce(array_length(p_order_ids, 1), 0) then raise exception 'Only accepted, unbilled orders of this cafe can be billed'; end if;
  select * into o from orders where id = any(p_order_ids) order by created_at limit 1;
  select jsonb_agg(jsonb_build_object('name', oi.name || coalesce(' (' || oi.variant || ')', '') ||
            coalesce((select ' + ' || string_agg(a->>'name', ', ') from jsonb_array_elements(oi.addons) a), ''),
          'qty', oi.qty, 'unit_price', oi.unit_price, 'line_total', oi.line_total, 'gst_rate', oi.gst_rate, 'hsn_sac', oi.hsn_sac))
    into v_lines from order_items oi where oi.order_id = any(p_order_ids);
  v_bill := _make_bill(p_cafe, v_lines, p_discount, o.table_label, o.order_type, o.customer_id, o.customer_name, o.customer_phone, p_customer_gstin, p_interstate);
  update orders set bill_id = v_bill, bill_requested = false where id = any(p_order_ids);
  perform _apply_payments(v_bill, p_payments);
  return json_build_object('bill_id', v_bill, 'invoice_no', (select invoice_no from bills where id = v_bill), 'total', (select total from bills where id = v_bill));
end $$;

-- Counter POS: one call makes the order (optionally sent to the kitchen), the bill and the payments
create or replace function public.pos_checkout(p_cafe uuid, p_items jsonb, p_order_type text default 'takeaway', p_table_id uuid default null,
  p_customer_name text default null, p_customer_phone text default null, p_discount numeric default 0, p_payments jsonb default '[]',
  p_send_to_kitchen boolean default true, p_customer_gstin text default null, p_interstate boolean default false) returns json
language plpgsql volatile security definer set search_path = public as $$
declare v_order uuid; v_no int; v_cust uuid; v_phone text := clean_phone(p_customer_phone); v_label text; v_lines jsonb; v_bill uuid; r record;
begin
  perform need_role(p_cafe, array['owner','manager','cashier']);
  perform assert_operational(p_cafe);
  if p_table_id is not null then
    select label into v_label from cafe_tables where id = p_table_id and cafe_id = p_cafe;
    if not found then raise exception 'Table not found'; end if;
  end if;
  if v_phone is not null then
    insert into customers (cafe_id, name, phone) values (p_cafe, nullif(trim(p_customer_name), ''), v_phone)
    on conflict (cafe_id, phone) do update set name = coalesce(excluded.name, customers.name) returning id into v_cust;
  end if;
  v_no := next_order_no(p_cafe);
  insert into orders (cafe_id, table_id, table_label, order_no, source, order_type, customer_id, customer_name, customer_phone, status, accepted_at, served_at, created_by)
  values (p_cafe, p_table_id, coalesce(v_label, case when p_order_type = 'takeaway' then 'Counter' end), v_no, 'pos',
          case when p_order_type = 'takeaway' then 'takeaway' else 'dine_in' end, v_cust, nullif(trim(p_customer_name), ''), v_phone,
          'new', null, null, auth.uid())
  returning id into v_order;
  insert into order_items (order_id, cafe_id, item_id, name, variant, addons, qty, unit_price, line_total, gst_rate, hsn_sac, note)
  select v_order, p_cafe, l.item_id, l.name, l.variant, l.addons, l.qty, l.unit_price, l.line_total, l.gst_rate, l.hsn_sac, l.note
  from _price_lines(p_cafe, p_items, true) l;
  update orders set subtotal = (select sum(line_total) from order_items where order_id = v_order) where id = v_order;
  -- accept (deducts stock) and either send to the kitchen or close immediately
  perform set_order_status(v_order, 'accepted');
  if not coalesce(p_send_to_kitchen, true) then update orders set status = 'served', served_at = now() where id = v_order; end if;
  select jsonb_agg(jsonb_build_object('name', oi.name || coalesce(' (' || oi.variant || ')', '') ||
            coalesce((select ' + ' || string_agg(a->>'name', ', ') from jsonb_array_elements(oi.addons) a), ''),
          'qty', oi.qty, 'unit_price', oi.unit_price, 'line_total', oi.line_total, 'gst_rate', oi.gst_rate, 'hsn_sac', oi.hsn_sac))
    into v_lines from order_items oi where oi.order_id = v_order;
  v_bill := _make_bill(p_cafe, v_lines, p_discount, coalesce(v_label, 'Counter'), p_order_type, v_cust, nullif(trim(p_customer_name), ''), v_phone, p_customer_gstin, p_interstate);
  update orders set bill_id = v_bill where id = v_order;
  perform _apply_payments(v_bill, p_payments);
  return json_build_object('bill_id', v_bill, 'order_no', v_no, 'invoice_no', (select invoice_no from bills where id = v_bill), 'total', (select total from bills where id = v_bill));
end $$;

create or replace function public.add_payment(p_bill uuid, p_mode text, p_amount numeric, p_reference text default null) returns json
language plpgsql volatile security definer set search_path = public as $$
declare b bills%rowtype;
begin
  select * into b from bills where id = p_bill;
  if not found then raise exception 'Bill not found'; end if;
  perform need_role(b.cafe_id, array['owner','manager','cashier']);
  if b.payment_status in ('cancelled','refunded') then raise exception 'This bill is cancelled'; end if;
  perform _apply_payments(p_bill, jsonb_build_array(jsonb_build_object('mode', p_mode, 'amount', p_amount, 'reference', p_reference)));
  return (select json_build_object('paid', paid, 'payment_status', payment_status) from bills where id = p_bill);
end $$;

-- Cancel / refund: owner or manager only, always logged
create or replace function public.cancel_bill(p_bill uuid, p_reason text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare b bills%rowtype; r record;
begin
  select * into b from bills where id = p_bill for update;
  if not found then raise exception 'Bill not found'; end if;
  perform need_role(b.cafe_id, array['owner','manager']);
  if b.payment_status in ('cancelled','refunded') then raise exception 'Already cancelled'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'Enter a reason'; end if;
  for r in select mode, sum(amount) amt from bill_payments where bill_id = b.id group by mode having sum(amount) > 0 loop
    insert into bill_payments (bill_id, cafe_id, mode, amount, reference) values (b.id, b.cafe_id, r.mode, -r.amt, 'Refund: ' || p_reason);
  end loop;
  update bills set payment_status = case when b.paid > 0 then 'refunded' else 'cancelled' end, paid = 0, cancel_reason = p_reason where id = b.id;
  if b.payment_status = 'paid' and b.customer_id is not null then
    update customers set visits = greatest(visits - 1, 0), total_spent = greatest(total_spent - b.total, 0) where id = b.customer_id;
  end if;
  perform log_action(b.cafe_id, 'bill.cancelled', jsonb_build_object('invoice_no', b.invoice_no, 'total', b.total, 'refunded', b.paid, 'reason', p_reason));
  return json_build_object('status', case when b.paid > 0 then 'refunded' else 'cancelled' end, 'refunded', b.paid);
end $$;

-- ---------- inventory ----------
create or replace function public.adjust_stock(p_item uuid, p_change numeric, p_reason text, p_note text default null) returns numeric
language plpgsql volatile security definer set search_path = public as $$
declare it items%rowtype;
begin
  select * into it from items where id = p_item for update;
  if not found then raise exception 'Item not found'; end if;
  perform need_role(it.cafe_id, array['owner','manager']);
  if not cafe_feature(it.cafe_id, 'inventory') then raise exception 'PLAN_LIMIT: inventory needs Premium or Diamond'; end if;
  if p_reason not in ('purchase','adjust','waste') then raise exception 'Invalid reason'; end if;
  if it.stock_qty + p_change < 0 then raise exception 'Stock cannot go below zero'; end if;
  update items set stock_qty = stock_qty + p_change, track_stock = true where id = p_item;
  insert into stock_movements (cafe_id, item_id, change, reason, note) values (it.cafe_id, p_item, p_change, p_reason, p_note);
  return it.stock_qty + p_change;
end $$;

-- ---------- owner dashboard & reports ----------
create or replace function public.cafe_dashboard(p_cafe uuid) returns json
language plpgsql stable security definer set search_path = public as $$
declare v_today date := ist_today(); r json;
begin
  if not is_staff(p_cafe) then raise exception 'NOT_ALLOWED'; end if;
  select json_build_object(
    'sales_today', (select coalesce(sum(p.amount), 0) from bill_payments p where p.cafe_id = p_cafe and (p.created_at at time zone 'Asia/Kolkata')::date = v_today),
    'billed_today', (select coalesce(sum(total), 0) from bills where cafe_id = p_cafe and (created_at at time zone 'Asia/Kolkata')::date = v_today and payment_status not in ('cancelled','refunded')),
    'orders_today', (select count(*) from orders where cafe_id = p_cafe and order_day = v_today and status <> 'cancelled'),
    'bills_today', (select count(*) from bills where cafe_id = p_cafe and (created_at at time zone 'Asia/Kolkata')::date = v_today and payment_status not in ('cancelled','refunded')),
    'kitchen_active', (select count(*) from orders where cafe_id = p_cafe and status in ('accepted','preparing')),
    'new_orders', (select count(*) from orders where cafe_id = p_cafe and status = 'new'),
    'ready_orders', (select count(*) from orders where cafe_id = p_cafe and status = 'ready'),
    'bill_requests', (select count(*) from orders where cafe_id = p_cafe and bill_requested and bill_id is null and status <> 'cancelled'),
    'unpaid_amount', (select coalesce(sum(total - paid), 0) from bills where cafe_id = p_cafe and payment_status in ('unpaid','partial')),
    'customers', (select count(*) from customers where cafe_id = p_cafe),
    'popular', (select coalesce(json_agg(x order by x.qty desc), '[]'::json) from (
        select oi.name, sum(oi.qty) qty, sum(oi.line_total) amount from order_items oi join orders o on o.id = oi.order_id
        where oi.cafe_id = p_cafe and o.status <> 'cancelled' and o.created_at > now() - interval '7 days' group by oi.name order by 2 desc limit 5) x),
    'sales_7d', (select coalesce(json_agg(json_build_object('day', to_char(d, 'Dy'), 'amount', (select coalesce(sum(amount), 0) from bill_payments p
                   where p.cafe_id = p_cafe and (p.created_at at time zone 'Asia/Kolkata')::date = d::date)) order by d), '[]'::json)
                 from generate_series(v_today - 6, v_today, interval '1 day') d),
    'hourly_today', (select coalesce(json_agg(json_build_object('hour', h, 'orders', c) order by h), '[]'::json) from (
        select extract(hour from created_at at time zone 'Asia/Kolkata')::int h, count(*) c from orders
        where cafe_id = p_cafe and order_day = v_today and status <> 'cancelled' group by 1) s),
    'modes_today', (select coalesce(json_agg(json_build_object('mode', mode, 'amount', amt)), '[]'::json) from (
        select mode, sum(amount) amt from bill_payments where cafe_id = p_cafe and (created_at at time zone 'Asia/Kolkata')::date = v_today group by mode) s),
    'low_stock', (select coalesce(json_agg(json_build_object('id', id, 'name', name, 'stock_qty', stock_qty)), '[]'::json)
                  from items where cafe_id = p_cafe and track_stock and stock_qty <= low_stock_at)
  ) into r;
  return r;
end $$;

create or replace function public.cafe_reports(p_cafe uuid, p_from date, p_to date) returns json
language plpgsql stable security definer set search_path = public as $$
declare v_adv boolean := cafe_feature(p_cafe, 'advanced_reports'); v_cust boolean := cafe_feature(p_cafe, 'customer_analytics'); r json;
begin
  perform need_role(p_cafe, array['owner','manager']);
  with b as (select * from bills where cafe_id = p_cafe and (created_at at time zone 'Asia/Kolkata')::date between p_from and p_to)
  select json_build_object(
    'from', p_from, 'to', p_to, 'advanced', v_adv, 'customer_analytics', v_cust,
    'sales', (select coalesce(sum(total), 0) from b where payment_status not in ('cancelled','refunded')),
    'bills', (select count(*) from b where payment_status not in ('cancelled','refunded')),
    'cancelled_bills', (select count(*) from b where payment_status in ('cancelled','refunded')),
    'discounts', (select coalesce(sum(discount), 0) from b where payment_status not in ('cancelled','refunded')),
    'collected', (select coalesce(sum(p.amount), 0) from bill_payments p where p.cafe_id = p_cafe and (p.created_at at time zone 'Asia/Kolkata')::date between p_from and p_to),
    'expenses', (select coalesce(sum(amount), 0) from expenses where cafe_id = p_cafe and spent_on between p_from and p_to),
    'daily', (select coalesce(json_agg(json_build_object('day', to_char(d, 'DD Mon'), 'amount',
                (select coalesce(sum(total), 0) from b where (b.created_at at time zone 'Asia/Kolkata')::date = d::date and payment_status not in ('cancelled','refunded'))) order by d), '[]'::json)
              from generate_series(p_from, p_to, interval '1 day') d),
    'by_mode', (select coalesce(json_agg(json_build_object('mode', mode, 'amount', amt) order by amt desc), '[]'::json) from (
        select mode, sum(amount) amt from bill_payments where cafe_id = p_cafe and (created_at at time zone 'Asia/Kolkata')::date between p_from and p_to group by mode) s),
    'gst', (select json_build_object(
        'taxable', coalesce(sum(taxable_value), 0), 'cgst', coalesce(sum(cgst), 0), 'sgst', coalesce(sum(sgst), 0), 'igst', coalesce(sum(igst), 0),
        'invoices', count(*) filter (where doc_type = 'tax_invoice'), 'bills_of_supply', count(*) filter (where doc_type = 'bill_of_supply'),
        'receipts', count(*) filter (where doc_type = 'receipt'),
        'by_rate', (select coalesce(json_agg(json_build_object('rate', rate, 'taxable', tx, 'tax', tax) order by rate), '[]'::json) from (
            select bl.gst_rate rate, sum(bl.taxable) tx, sum(bl.tax) tax from bill_lines bl join b on b.id = bl.bill_id
            where b.payment_status not in ('cancelled','refunded') group by bl.gst_rate) s))
      from b where payment_status not in ('cancelled','refunded')),
    'top_items', (select coalesce(json_agg(x order by x.amount desc), '[]'::json) from (
        select bl.name, sum(bl.qty) qty, sum(bl.line_total) amount from bill_lines bl join b on b.id = bl.bill_id
        where b.payment_status not in ('cancelled','refunded') group by bl.name order by 3 desc limit case when v_adv then 15 else 5 end) x),
    'by_category', case when v_adv then (select coalesce(json_agg(json_build_object('category', cat, 'amount', amt) order by amt desc), '[]'::json) from (
        select coalesce(c.name, 'Other') cat, sum(oi.line_total) amt from order_items oi join orders o on o.id = oi.order_id
        left join items i on i.id = oi.item_id left join categories c on c.id = i.category_id
        where o.cafe_id = p_cafe and o.status <> 'cancelled' and o.order_day between p_from and p_to group by 1) s) end,
    'by_hour', case when v_adv then (select coalesce(json_agg(json_build_object('hour', h, 'orders', c) order by h), '[]'::json) from (
        select extract(hour from created_at at time zone 'Asia/Kolkata')::int h, count(*) c from orders
        where cafe_id = p_cafe and status <> 'cancelled' and order_day between p_from and p_to group by 1) s) end,
    'expenses_by_category', (select coalesce(json_agg(json_build_object('category', category, 'amount', amt) order by amt desc), '[]'::json) from (
        select category, sum(amount) amt from expenses where cafe_id = p_cafe and spent_on between p_from and p_to group by category) s),
    'top_customers', case when v_cust then (select coalesce(json_agg(json_build_object('name', name, 'phone', phone, 'visits', visits, 'spent', total_spent) order by total_spent desc), '[]'::json)
        from (select * from customers where cafe_id = p_cafe order by total_spent desc limit 10) s) end,
    'new_customers', case when v_cust then (select count(*) from customers where cafe_id = p_cafe and (created_at at time zone 'Asia/Kolkata')::date between p_from and p_to) end,
    'returning_customers', case when v_cust then (select count(*) from customers where cafe_id = p_cafe and visits > 1) end
  ) into r;
  return r;
end $$;

-- ---------- subscription ----------
create or replace function public.my_subscription(p_cafe uuid) returns json
language sql stable security definer set search_path = public as $$
  select case when has_role(p_cafe, array['owner','manager']) then json_build_object(
    'plan', c.plan, 'tier', c.tier, 'billing_cycle', c.billing_cycle, 'trial_ends_at', c.trial_ends_at,
    'current_period_end', c.current_period_end, 'grace_until', c.grace_until, 'operational', cafe_operational(c.id),
    'has_subscription', c.razorpay_subscription_id is not null, 'limits', cafe_limits(c.id),
    'usage', json_build_object('tables', (select count(*) from cafe_tables where cafe_id = c.id and is_active and kind = 'dine_in'),
                               'items', (select count(*) from items where cafe_id = c.id),
                               'staff', (select count(*) from cafe_staff where cafe_id = c.id and is_active and role <> 'owner'),
                               'outlets', (select count(*) from cafes x where x.owner_id = c.owner_id)),
    'plans', (select json_agg(to_jsonb(p) - 'razorpay_plan_monthly' - 'razorpay_plan_yearly' order by sort) from plans_config p),
    'events', (select coalesce(json_agg(json_build_object('event', e.event, 'amount', e.amount, 'status', e.status, 'created_at', e.created_at) order by e.created_at desc), '[]'::json)
               from (select * from subscription_events where cafe_id = c.id order by created_at desc limit 20) e)
  ) end from cafes c where c.id = p_cafe;
$$;

-- Called ONLY by the Razorpay edge functions (service role). Idempotent on event id.
create or replace function public.apply_subscription_event(p_cafe uuid, p_event text, p_event_id text, p_tier text, p_cycle text,
  p_sub_id text, p_period_end timestamptz, p_amount numeric, p_payload jsonb) returns text
language plpgsql volatile security definer set search_path = public as $$
declare v_rows int;
begin
  insert into subscription_events (cafe_id, event_id, event, amount, status, payload)
  values (p_cafe, p_event_id, p_event, p_amount, p_event, p_payload) on conflict (event_id) do nothing;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then return 'duplicate'; end if;
  if p_cafe is null then return 'logged'; end if;
  -- events about an old (replaced) subscription must not touch the current plan
  if p_sub_id is not null and p_event not in ('subscription.authenticated','subscription.activated','subscription.charged')
     and exists (select 1 from cafes where id = p_cafe and razorpay_subscription_id is not null and razorpay_subscription_id <> p_sub_id) then
    return 'stale';
  end if;

  if p_event in ('subscription.authenticated') then
    update cafes set razorpay_subscription_id = coalesce(p_sub_id, razorpay_subscription_id) where id = p_cafe;
  elsif p_event in ('subscription.activated', 'subscription.charged', 'subscription.resumed') then
    update cafes set plan = 'active', tier = coalesce(p_tier, tier), billing_cycle = coalesce(p_cycle, billing_cycle),
      razorpay_subscription_id = coalesce(p_sub_id, razorpay_subscription_id),
      current_period_end = coalesce(p_period_end, greatest(coalesce(current_period_end, now()), now()) + case when coalesce(p_cycle, billing_cycle) = 'yearly' then interval '1 year' else interval '1 month' end),
      grace_until = null where id = p_cafe;
  elsif p_event in ('subscription.pending', 'subscription.halted', 'payment.failed') then
    update cafes set plan = case when plan in ('active','past_due') then 'past_due' else plan end,
      grace_until = coalesce(grace_until, now() + make_interval(days => setting_int('grace_days', 5))) where id = p_cafe;
  elsif p_event in ('subscription.cancelled', 'subscription.paused') then
    update cafes set plan = 'cancelled' where id = p_cafe;
  elsif p_event in ('subscription.completed', 'subscription.expired') then
    update cafes set plan = 'expired' where id = p_cafe;
  end if;
  perform log_action(p_cafe, 'subscription.' || p_event, jsonb_build_object('amount', p_amount, 'tier', p_tier));
  return 'applied';
end $$;

-- Marks trials / subscriptions past their dates as expired (run daily, and from the admin panel)
create or replace function public.expire_overdue() returns int
language plpgsql volatile security definer set search_path = public as $$
declare n int; m int;
begin
  update cafes set plan = 'expired' where plan = 'trial' and trial_ends_at < now();
  get diagnostics n = row_count;
  update cafes set plan = 'expired' where (plan = 'past_due' and grace_until < now())
    or (plan = 'cancelled' and coalesce(current_period_end, now()) < now())
    or (plan = 'active' and current_period_end < now() - make_interval(days => setting_int('grace_days', 5)));
  get diagnostics m = row_count;
  return n + m;
end $$;

-- ---------- company super admin ----------
create or replace function public.need_admin() returns void language plpgsql stable security definer set search_path = public as $$
begin if not is_platform_admin() then raise exception 'NOT_ALLOWED: platform admins only'; end if; end $$;

create or replace function public.admin_overview() returns json
language plpgsql volatile security definer set search_path = public as $$
declare r json;
begin
  perform need_admin();
  perform expire_overdue();
  select json_build_object(
    'cafes', (select count(*) from cafes),
    'pending', (select count(*) from cafes where status = 'pending'),
    'suspended', (select count(*) from cafes where status = 'suspended'),
    'by_plan', (select coalesce(json_object_agg(plan, n), '{}'::json) from (select plan, count(*) n from cafes group by plan) s),
    'by_tier', (select coalesce(json_object_agg(tier, n), '{}'::json) from (select tier, count(*) n from cafes where plan in ('active','past_due','cancelled') group by tier) s),
    'mrr', (select coalesce(sum(case when c.billing_cycle = 'yearly' then round(p.yearly_price / 12.0) else p.monthly_price end), 0)
            from cafes c join plans_config p on p.tier = c.tier where c.plan in ('active','past_due') and c.status = 'active'),
    'revenue_6m', (select coalesce(json_agg(json_build_object('month', to_char(m, 'Mon'), 'amount',
        (select coalesce(sum(amount), 0) from subscription_events e where e.event = 'subscription.charged' and date_trunc('month', e.created_at) = m)) order by m), '[]'::json)
        from generate_series(date_trunc('month', now()) - interval '5 months', date_trunc('month', now()), interval '1 month') m),
    'signups_6m', (select coalesce(json_agg(json_build_object('month', to_char(m, 'Mon'), 'count',
        (select count(*) from cafes c where date_trunc('month', c.created_at) = m)) order by m), '[]'::json)
        from generate_series(date_trunc('month', now()) - interval '5 months', date_trunc('month', now()), interval '1 month') m),
    'failed_payments_30d', (select count(*) from subscription_events where event = 'payment.failed' and created_at > now() - interval '30 days'),
    'open_tickets', (select count(*) from support_tickets where status <> 'resolved'),
    'recent_payments', (select coalesce(json_agg(json_build_object('cafe', c.name, 'event', e.event, 'amount', e.amount, 'created_at', e.created_at) order by e.created_at desc), '[]'::json)
        from (select * from subscription_events order by created_at desc limit 15) e left join cafes c on c.id = e.cafe_id)
  ) into r;
  return r;
end $$;

create or replace function public.admin_cafes(p_search text default null) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  perform need_admin();
  return (select coalesce(json_agg(json_build_object('id', c.id, 'name', c.name, 'slug', c.slug, 'city', c.city, 'owner_name', c.owner_name,
      'owner_email', u.email, 'phone', c.phone, 'plan', c.plan, 'tier', c.tier, 'billing_cycle', c.billing_cycle, 'status', c.status,
      'trial_ends_at', c.trial_ends_at, 'current_period_end', c.current_period_end, 'created_at', c.created_at, 'gst_registered', c.gst_registered,
      'orders_30d', (select count(*) from orders o where o.cafe_id = c.id and o.created_at > now() - interval '30 days')) order by c.created_at desc), '[]'::json)
    from cafes c left join auth.users u on u.id = c.owner_id
    where p_search is null or c.name ilike '%' || p_search || '%' or c.city ilike '%' || p_search || '%' or u.email ilike '%' || p_search || '%');
end $$;

create or replace function public.admin_update_cafe(p_cafe uuid, p_action text, p_days int default null, p_tier text default null) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  perform need_admin();
  if p_action = 'approve' or p_action = 'activate' then update cafes set status = 'active' where id = p_cafe;
  elsif p_action = 'suspend' then update cafes set status = 'suspended' where id = p_cafe;
  elsif p_action = 'extend_trial' then update cafes set plan = 'trial', trial_ends_at = greatest(trial_ends_at, now()) + make_interval(days => coalesce(p_days, 7)) where id = p_cafe;
  elsif p_action = 'grant' then   -- complimentary / offline-paid period
    update cafes set plan = 'active', tier = coalesce(p_tier, tier), grace_until = null,
      current_period_end = greatest(coalesce(current_period_end, now()), now()) + make_interval(days => coalesce(p_days, 30)) where id = p_cafe;
  elsif p_action = 'set_tier' then update cafes set tier = p_tier where id = p_cafe;
  else raise exception 'Unknown action';
  end if;
  perform log_action(p_cafe, 'admin.' || p_action, jsonb_build_object('days', p_days, 'tier', p_tier));
end $$;

create or replace function public.admin_update_plan(p_tier text, p_monthly int, p_yearly int, p_rzp_monthly text, p_rzp_yearly text, p_limits jsonb, p_features text[]) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  perform need_admin();
  update plans_config set monthly_price = p_monthly, yearly_price = p_yearly, razorpay_plan_monthly = nullif(trim(p_rzp_monthly), ''),
    razorpay_plan_yearly = nullif(trim(p_rzp_yearly), ''), limits = coalesce(p_limits, limits), features = coalesce(p_features, features) where tier = p_tier;
  perform log_action(null, 'admin.plan_updated', jsonb_build_object('tier', p_tier, 'monthly', p_monthly, 'yearly', p_yearly));
end $$;

create or replace function public.admin_plans() returns json language plpgsql stable security definer set search_path = public as $$
begin perform need_admin(); return (select json_agg(to_jsonb(p) order by sort) from plans_config p); end $$;

create or replace function public.admin_set_setting(p_key text, p_value jsonb) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  perform need_admin();
  insert into platform_settings (key, value) values (p_key, p_value) on conflict (key) do update set value = excluded.value;
  perform log_action(null, 'admin.setting', jsonb_build_object('key', p_key, 'value', p_value));
end $$;

create or replace function public.admin_tickets() returns json language plpgsql stable security definer set search_path = public as $$
begin
  perform need_admin();
  return (select coalesce(json_agg(json_build_object('id', t.id, 'cafe', c.name, 'subject', t.subject, 'message', t.message, 'status', t.status,
    'priority', t.priority, 'admin_reply', t.admin_reply, 'created_at', t.created_at) order by (t.status = 'resolved'), t.created_at desc), '[]'::json)
    from support_tickets t join cafes c on c.id = t.cafe_id);
end $$;

create or replace function public.admin_reply_ticket(p_ticket uuid, p_reply text, p_status text) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  perform need_admin();
  update support_tickets set admin_reply = p_reply, status = p_status, updated_at = now() where id = p_ticket;
end $$;

create or replace function public.admin_audit(p_limit int default 100) returns json language plpgsql stable security definer set search_path = public as $$
begin
  perform need_admin();
  return (select coalesce(json_agg(json_build_object('action', a.action, 'cafe', c.name, 'actor', u.email, 'details', a.details, 'created_at', a.created_at) order by a.created_at desc), '[]'::json)
    from (select * from audit_logs order by created_at desc limit least(p_limit, 500)) a left join cafes c on c.id = a.cafe_id left join auth.users u on u.id = a.actor);
end $$;

-- ---------- function permissions ----------
do $$
declare f record;
begin
  -- lock everything down first
  for f in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.prokind = 'f' loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
  end loop;
end $$;

-- helpers used inside RLS policies must be callable by signed-in users
grant execute on function public.is_platform_admin(), public.staff_role(uuid), public.has_role(uuid, text[]), public.is_staff(uuid),
  public.cafe_limits(uuid), public.cafe_feature(uuid, text), public.cafe_operational(uuid), public.setting_int(text, int),
  public.ist_today(), public.fy_label(date), public.clean_phone(text) to authenticated, anon;

-- anonymous customers (QR menu)
grant execute on function public.public_menu(text), public.place_order(text, text, text, jsonb, text, text),
  public.order_status(text), public.request_bill(text) to anon, authenticated;

-- signed-in cafe staff / owners
grant execute on function public.register_cafe(jsonb), public.create_staff_invite(uuid, text, text), public.join_cafe(text, text),
  public.my_cafes(), public.set_order_status(uuid, text, text),
  public.bill_orders(uuid, uuid[], numeric, text, boolean, jsonb),
  public.pos_checkout(uuid, jsonb, text, uuid, text, text, numeric, jsonb, boolean, text, boolean),
  public.add_payment(uuid, text, numeric, text), public.cancel_bill(uuid, text), public.adjust_stock(uuid, numeric, text, text),
  public.cafe_dashboard(uuid), public.cafe_reports(uuid, date, date), public.my_subscription(uuid) to authenticated;

-- company admins (each function checks is_platform_admin itself)
grant execute on function public.admin_overview(), public.admin_cafes(text), public.admin_update_cafe(uuid, text, int, text),
  public.admin_update_plan(text, int, int, text, text, jsonb, text[]), public.admin_plans(), public.admin_set_setting(text, jsonb),
  public.admin_tickets(), public.admin_reply_ticket(uuid, text, text), public.admin_audit(int) to authenticated;

-- apply_subscription_event / expire_overdue: service role only (edge functions, cron)
do $$ begin
  execute 'grant execute on function public.apply_subscription_event(uuid, text, text, text, text, text, timestamptz, numeric, jsonb), public.expire_overdue() to service_role';
exception when undefined_object then null; end $$;

-- >>>>>>>>>> 04_storage.sql
-- =====================================================================
-- CafeFlow · part 4: photo storage + kitchen edit guard. Safe to re-run.
-- =====================================================================

-- Kitchen staff may only switch items on/off (sold out), never change prices or details
create or replace function public.kitchen_item_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated') and staff_role(old.cafe_id) = 'kitchen' then
    if (to_jsonb(new) - 'is_available') is distinct from (to_jsonb(old) - 'is_available') then
      raise exception 'NOT_ALLOWED: kitchen staff can only mark items available or sold out';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists trg_kitchen_item_guard on public.items;
create trigger trg_kitchen_item_guard before update on public.items for each row execute function public.kitchen_item_guard();

-- Public buckets: menu photos and cafe logos (read by anyone, written only by that cafe's owner/manager)
do $$ begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('menu-images', 'menu-images', true, 2097152, array['image/jpeg','image/png','image/webp']),
           ('cafe-logos', 'cafe-logos', true, 1048576, array['image/jpeg','image/png','image/webp','image/svg+xml'])
    on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

    drop policy if exists cf_img_read on storage.objects;
    drop policy if exists cf_img_write on storage.objects;
    drop policy if exists cf_img_update on storage.objects;
    drop policy if exists cf_img_delete on storage.objects;
    create policy cf_img_read on storage.objects for select using (bucket_id in ('menu-images','cafe-logos'));
    -- first folder of the path must be the cafe id: <cafe_id>/<file>
    create policy cf_img_write on storage.objects for insert to authenticated with check (
      bucket_id in ('menu-images','cafe-logos') and public.has_role(((storage.foldername(name))[1])::uuid, array['owner','manager']));
    create policy cf_img_update on storage.objects for update to authenticated using (
      bucket_id in ('menu-images','cafe-logos') and public.has_role(((storage.foldername(name))[1])::uuid, array['owner','manager']));
    create policy cf_img_delete on storage.objects for delete to authenticated using (
      bucket_id in ('menu-images','cafe-logos') and public.has_role(((storage.foldername(name))[1])::uuid, array['owner','manager']));
  end if;
end $$;
