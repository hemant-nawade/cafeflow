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
