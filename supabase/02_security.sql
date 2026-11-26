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
