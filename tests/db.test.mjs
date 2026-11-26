// CafeFlow database tests — run with: npm run test:db  (no Postgres install needed: uses PGlite in memory)
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import fs from 'node:fs'
import assert from 'node:assert/strict'

const STUB = `
do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
do $$ begin create role service_role nologin; exception when duplicate_object then null; end $$;
create schema if not exists auth; create schema if not exists extensions;
create table if not exists auth.users (id uuid primary key, email text);
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
grant usage on schema auth, extensions, public to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;`

const db = new PGlite({ extensions: { pgcrypto } })
await db.exec(STUB)
for (const f of ['01_tables.sql', '02_security.sql', '03_logic.sql', '04_storage.sql']) await db.exec(fs.readFileSync(new URL(`../supabase/${f}`, import.meta.url), 'utf8'))
for (const f of ['01_tables.sql', '02_security.sql', '03_logic.sql', '04_storage.sql']) await db.exec(fs.readFileSync(new URL(`../supabase/${f}`, import.meta.url), 'utf8')) // re-runnable

const U = { A: '11111111-1111-4111-8111-111111111111', B: '22222222-2222-4222-8222-222222222222', K: '33333333-3333-4333-8333-333333333333',
  W: '44444444-4444-4444-8444-444444444444', ADMIN: '55555555-5555-4555-8555-555555555555' }
await db.exec(`insert into auth.users values ('${U.A}','a@cafe.in'),('${U.B}','b@cafe.in'),('${U.K}','k@cafe.in'),('${U.W}','w@cafe.in'),('${U.ADMIN}','admin@co.in')`)

let passed = 0
const ok = (m) => { passed++; console.log('  ✓', m) }
async function as(who) {
  if (who === 'anon') await db.exec(`reset role; select set_config('request.uid', '', false); set role anon;`)
  else if (who === 'service') await db.exec(`reset role; select set_config('request.uid', '', false); set role service_role;`)
  else if (who === 'super') await db.exec(`reset role; select set_config('request.uid', '', false);`)
  else await db.exec(`reset role; select set_config('request.uid', '${U[who]}', false); set role authenticated;`)
}
const arr = (x) => ({ __pg: '{' + x.join(',') + '}' })
const val = (a) => (a && a.__pg ? a.__pg : a !== null && typeof a === 'object' && !(a instanceof Date) ? JSON.stringify(a) : a)
async function call(fn, ...args) {
  const ph = args.map((_, i) => `$${i + 1}`).join(', ')
  const r = await db.query(`select public.${fn}(${ph}) as r`, args.map(val))
  return r.rows[0].r
}
async function q(sql, params = []) { return (await db.query(sql, params)).rows }
async function fails(re, fn) { try { await fn() } catch (e) { assert.match(String(e.message), re); return } assert.fail('expected failure ' + re) }
const n = (x) => Number(x)

console.log('\nCafeFlow DB tests')

// ---------- registration ----------
await as('A')
const regA = await call('register_cafe', { name: 'Brew Haven', owner_name: 'Asha', phone: '9876543210', city: 'Pune', tables: 4 })
const cafeA = regA.cafe_id
assert.ok(cafeA); ok('cafe registration (non-GST) creates cafe, owner, tables, takeaway QR and starter menu')
assert.equal((await q(`select count(*) c from cafe_tables where cafe_id = $1`, [cafeA]))[0].c, 5)
assert.ok(n((await q(`select count(*) c from items where cafe_id = $1`, [cafeA]))[0].c) >= 8)
await as('B')
await fails(/INVALID_GSTIN/, () => call('register_cafe', { name: 'Bad GST', phone: '9876543211', gst_registered: true, gstin: '123' }))
ok('invalid GSTIN is rejected')
const regB = await call('register_cafe', { name: 'Chai Point Deluxe', phone: '9876543211', gst_registered: true, gstin: '27ABCDE1234F1Z5', state: 'Maharashtra', invoice_prefix: 'CPD' })
const cafeB = regB.cafe_id
assert.equal((await q(`select state_code from cafes where id = $1`, [cafeB]))[0].state_code, '27'); ok('GST cafe registered, state code taken from GSTIN')
await fails(/valid 10-digit/, () => call('register_cafe', { name: 'X', phone: '12' })); ok('form validation: phone required')

// ---------- auth / roles ----------
await as('A')
const kCode = await call('create_staff_invite', cafeA, 'kitchen', 'Chef Ravi')
const wCode = await call('create_staff_invite', cafeA, 'waiter', 'Waiter Sam')
await as('K'); await call('join_cafe', kCode, 'Ravi')
await as('W'); await call('join_cafe', wCode, 'Sam')
await fails(/invalid or expired/, () => call('join_cafe', wCode, 'Again')); ok('staff invite codes work once')
assert.equal((await call('my_cafes'))[0].role, 'waiter'); ok('staff sees their cafe and role')

// ---------- QR ordering ----------
const tokA = (await q(`select qr_token from cafe_tables where cafe_id = $1 and label = 'T1'`, [cafeA]))[0].qr_token
const cap = (await q(`select i.id, (select id from item_variants v where v.item_id = i.id and v.name = 'Large') large,
  (select id from item_addons a where a.item_id = i.id and a.name = 'Extra shot') shot from items i where cafe_id = $1 and name = 'Cappuccino'`, [cafeA]))[0]
const fries = (await q(`select id from items where cafe_id = $1 and name = 'French Fries'`, [cafeA]))[0].id
await as('anon')
const menu = await call('public_menu', tokA)
assert.equal(menu.cafe.name, 'Brew Haven'); assert.equal(menu.table.label, 'T1'); assert.ok(menu.items.length >= 8); ok('anonymous customer opens the table QR menu')
await fails(/INVALID_QR/, () => call('public_menu', 'nope')); ok('wrong QR token is rejected')
const client = 'client-token-abcdefghijklmnop'
const o1 = await call('place_order', tokA, 'Rahul', '+91 98200 11111',
  [{ item_id: cap.id, variant_id: cap.large, addon_ids: [cap.shot], qty: 2, price: 1 }, { item_id: fries, qty: 1 }], 'less sugar', client)
assert.equal(n(o1.subtotal), (200 + 40) * 2 + 120); ok('order priced on the server (Large + Extra shot), browser price ignored')
await fails(/Choose a size/, () => call('place_order', tokA, 'Rahul', '9820011111', [{ item_id: cap.id, qty: 1 }], null, client)); ok('size is required when an item has sizes')
await call('place_order', tokA, 'Rahul', '9820011111', [{ item_id: fries, qty: 1 }], null, client)
await call('place_order', tokA, 'Rahul', '9820011111', [{ item_id: fries, qty: 1 }], null, client)
await fails(/TOO_MANY_ORDERS/, () => call('place_order', tokA, 'Rahul', '9820011111', [{ item_id: fries, qty: 1 }], null, client)); ok('anti-spam: 4th order within 2 minutes blocked')
const st = await call('order_status', o1.tracking_token)
assert.equal(st.status, 'new'); assert.equal(st.items.length, 2); ok('customer can track the order')
await fails(/permission denied/, () => q(`select * from orders`)); ok('anonymous users cannot read the orders table directly')

// ---------- kitchen workflow ----------
const ord1 = (await (async () => { await as('super'); return q(`select id from orders where tracking_token = $1`, [o1.tracking_token]) })())[0].id
await as('K'); await fails(/NOT_ALLOWED/, () => call('set_order_status', ord1, 'served')); ok('kitchen cannot mark served before accepting')
await as('W'); await call('set_order_status', ord1, 'accepted'); ok('waiter accepts the QR order')
await fails(/NOT_ALLOWED/, () => call('set_order_status', ord1, 'ready')); ok('waiter cannot mark food ready')
await as('K'); await call('set_order_status', ord1, 'preparing'); await call('set_order_status', ord1, 'ready'); ok('kitchen moves order to preparing → ready')
await as('W'); await call('set_order_status', ord1, 'served')
await as('super'); const ts = (await q(`select accepted_at, preparing_at, ready_at, served_at from orders where id = $1`, [ord1]))[0]
assert.ok(ts.accepted_at && ts.preparing_at && ts.ready_at && ts.served_at); ok('every status change is time-stamped')
await as('K'); await fails(/NOT_ALLOWED/, () => call('set_order_status', ord1, 'preparing')); ok('served order cannot go back')

await as('K'); await q(`update items set is_available = false where id = $1`, [fries]); await q(`update items set is_available = true where id = $1`, [fries]); ok('kitchen can mark an item sold out')
await fails(/kitchen staff can only/, () => q(`update items set price = 1 where id = $1`, [fries])); ok('kitchen cannot change prices')

// ---------- non-GST billing ----------
await as('K'); await fails(/NOT_ALLOWED/, () => call('bill_orders', cafeA, arr([ord1]), 0, null, false, [])); ok('kitchen staff cannot make bills')
await as('A')
const billA = await call('bill_orders', cafeA, arr([ord1]), 20.4, null, false, [])
let b = (await q(`select * from bills where id = $1`, [billA.bill_id]))[0]
assert.equal(b.doc_type, 'receipt'); assert.equal(n(b.cgst) + n(b.sgst) + n(b.igst), 0); assert.equal(b.seller.gstin, null)
assert.equal(n(b.total), Math.round(600 - 20.4)); assert.equal(n(b.round_off), +(n(b.total) - (600 - 20.4)).toFixed(2))
ok('non-GST cafe: plain receipt, no GST, no GSTIN, discount + round-off')
await fails(/already billed|Only accepted, unbilled/, () => call('bill_orders', cafeA, arr([ord1]), 0, null, false, [])); ok('an order cannot be billed twice')
await fails(/more than the bill total/, () => call('add_payment', billA.bill_id, 'cash', 5000)); ok('over-payment rejected')
await call('add_payment', billA.bill_id, 'cash', 300); await call('add_payment', billA.bill_id, 'upi', n(b.total) - 300, 'UPI-REF-1')
b = (await q(`select * from bills where id = $1`, [billA.bill_id]))[0]
assert.equal(b.payment_status, 'paid'); ok('split payment cash + UPI marks the bill paid')
assert.equal((await q(`select visits from customers where cafe_id = $1 and phone = '9820011111'`, [cafeA]))[0].visits, 1); ok('customer database updated on payment')
await as('W'); await fails(/NOT_ALLOWED/, () => call('cancel_bill', billA.bill_id, 'mistake')); ok('only owner/manager can refund')
await as('A'); const ref = await call('cancel_bill', billA.bill_id, 'Customer complaint')
assert.equal(ref.status, 'refunded'); assert.equal(n((await q(`select sum(amount) s from bill_payments where bill_id = $1`, [billA.bill_id]))[0].s), 0)
ok('refund reverses payments and is logged'); assert.ok((await q(`select 1 from audit_logs where action = 'bill.cancelled'`)).length === 1)

// ---------- GST billing ----------
await as('B')
const latte = (await q(`select i.id, (select id from item_variants v where v.item_id = i.id and v.name = 'Regular') reg from items i where cafe_id = $1 and name = 'Cafe Latte'`, [cafeB]))[0]
const pos1 = await call('pos_checkout', cafeB, [{ item_id: latte.id, variant_id: latte.reg, qty: 2 }], 'takeaway', null, 'Neha', '9811100000', 0, [{ mode: 'cash', amount: 340 }], false, null, false)
b = (await q(`select * from bills where id = $1`, [pos1.bill_id]))[0]
const fy = (await q(`select fy_label(ist_today()) fy`))[0].fy
assert.equal(b.invoice_no, `CPD/${fy}/00001`); assert.equal(b.doc_type, 'tax_invoice'); assert.equal(b.seller.gstin, '27ABCDE1234F1Z5')
assert.equal(n(b.taxable_value), 323.81); assert.equal(n(b.cgst), 8.1); assert.equal(n(b.sgst), 8.09); assert.equal(n(b.total), 340); assert.equal(b.payment_status, 'paid')
ok('GST tax invoice (prices include 5% GST): taxable ₹323.81, CGST ₹8.10, SGST ₹8.09, total ₹340')
const line = (await q(`select hsn_sac, gst_rate from bill_lines where bill_id = $1`, [pos1.bill_id]))[0]
assert.equal(line.hsn_sac, '996331'); assert.equal(n(line.gst_rate), 5); ok('SAC 996331 and rate printed per line')
await db.exec(`reset role; update cafes set prices_include_gst = false where id = '${cafeB}'`)
await as('B')
const pos2 = await call('pos_checkout', cafeB, [{ custom_name: 'Birthday cake', custom_price: 500, qty: 1 }], 'takeaway', null, null, null, 0, [], false, '29ABCDE1234F1Z5', true)
b = (await q(`select * from bills where id = $1`, [pos2.bill_id]))[0]
assert.equal(b.invoice_no, `CPD/${fy}/00002`); assert.equal(n(b.igst), 25); assert.equal(n(b.cgst), 0); assert.equal(n(b.total), 525); assert.equal(b.customer_gstin, '29ABCDE1234F1Z5')
ok('GST exclusive pricing + inter-state → IGST ₹25, unique sequential invoice numbers, custom POS item')
await db.exec(`reset role; update cafes set gst_scheme = 'composition' where id = '${cafeB}'`)
await as('B')
const pos3 = await call('pos_checkout', cafeB, [{ item_id: latte.id, variant_id: latte.reg, qty: 1 }], 'takeaway', null, null, null, 0, [], false, null, false)
b = (await q(`select * from bills where id = $1`, [pos3.bill_id]))[0]
assert.equal(b.doc_type, 'bill_of_supply'); assert.equal(n(b.cgst) + n(b.sgst) + n(b.igst), 0); ok('composition scheme → Bill of Supply, no GST charged')
const rep = await call('cafe_reports', cafeB, '2020-01-01', '2099-12-31')
assert.equal(rep.gst.invoices, 2); assert.equal(n(rep.gst.igst), 25); ok('GST report totals by invoice type and rate')

// ---------- tenant isolation ----------
await as('B')
assert.equal((await q(`select count(*) c from orders where cafe_id = $1`, [cafeA]))[0].c, 0)
assert.equal((await q(`select count(*) c from bills where cafe_id = $1`, [cafeA]))[0].c, 0)
assert.equal((await q(`select count(*) c from customers where cafe_id = $1`, [cafeA]))[0].c, 0)
assert.equal((await q(`select count(*) c from cafes where id = $1`, [cafeA]))[0].c, 0); ok('cafe B cannot see cafe A orders, bills, customers or profile')
await q(`update items set price = 1 where cafe_id = $1`, [cafeA])
await as('super'); assert.equal(n((await q(`select min(price) p from items where cafe_id = $1`, [cafeA]))[0].p) > 1, true); ok('cafe B cannot edit cafe A menu')
await as('B'); await fails(/NOT_ALLOWED|Order not found/, () => call('set_order_status', ord1, 'cancelled', 'x')); ok('cafe B cannot touch cafe A orders')
await fails(/NOT_ALLOWED/, () => call('cafe_dashboard', cafeA)); ok('cafe B cannot open cafe A dashboard')

// ---------- subscription: limits, events, expiry ----------
await as('A')
await q(`update cafes set plan = 'active', tier = 'gold' where id = $1`, [cafeA])
assert.equal((await q(`select plan from cafes where id = $1`, [cafeA]))[0].plan, 'trial'); ok('owner cannot upgrade their own plan from the browser')
await fails(/permission denied/, () => call('apply_subscription_event', cafeA, 'subscription.charged', 'evt_x', 'diamond', 'monthly', 'sub_x', null, 1999, {})); ok('only the payment server can apply subscription events')
await as('service')
assert.equal(await call('apply_subscription_event', cafeA, 'subscription.charged', 'evt_1', 'gold', 'monthly', 'sub_A', new Date(Date.now() + 30 * 864e5).toISOString(), 499, {}), 'applied')
assert.equal(await call('apply_subscription_event', cafeA, 'subscription.charged', 'evt_1', 'gold', 'monthly', 'sub_A', null, 499, {}), 'duplicate'); ok('webhook events are idempotent')
await as('super'); let c = (await q(`select plan, tier from cafes where id = $1`, [cafeA]))[0]
assert.deepEqual([c.plan, c.tier], ['active', 'gold']); ok('subscription.charged activates the Gold plan')
await as('A')
await fails(/PLAN_LIMIT/, () => q(`update items set track_stock = true where cafe_id = $1 and name = 'French Fries'`, [cafeA])); ok('Gold plan: inventory is blocked in the database')
for (let i = 5; i <= 15; i++) await q(`insert into cafe_tables (cafe_id, label) values ($1, $2)`, [cafeA, 'T' + i])
await fails(/PLAN_LIMIT/, () => q(`insert into cafe_tables (cafe_id, label) values ($1, 'T99')`, [cafeA])); ok('Gold plan: table limit (15) enforced')
await fails(/PLAN_LIMIT/, () => call('register_cafe', { name: 'Brew Haven 2', phone: '9876543210' })); ok('Gold plan: second outlet blocked')
const s3 = await call('create_staff_invite', cafeA, 'cashier', 'Extra')
await as('B'); await fails(/PLAN_LIMIT/, () => call('join_cafe', s3, 'Extra')); ok('Gold plan: staff limit (2) enforced')
await as('service'); await call('apply_subscription_event', cafeA, 'subscription.halted', 'evt_2', null, null, 'sub_A', null, null, {})
assert.equal(await call('apply_subscription_event', cafeA, 'subscription.cancelled', 'evt_old', null, null, 'sub_OLD', null, null, {}), 'stale'); ok('webhook for an old replaced subscription is ignored')
  await as('super'); c = (await q(`select plan, grace_until, cafe_operational(id) op from cafes where id = $1`, [cafeA]))[0]
assert.equal(c.plan, 'past_due'); assert.ok(c.grace_until); assert.equal(c.op, true); ok('failed renewal → past_due with grace period (still working)')
await db.exec(`update cafes set grace_until = now() - interval '1 hour' where id = '${cafeA}'`)
await as('anon'); await fails(/SUBSCRIPTION_INACTIVE/, () => call('place_order', tokA, 'Late', '9820022222', [{ item_id: fries, qty: 1 }], null, 'client-token-zzzzzzzzzzzzzzzz')); ok('after grace: QR orders blocked')
await as('A'); await fails(/SUBSCRIPTION_INACTIVE/, () => call('pos_checkout', cafeA, [{ item_id: fries, qty: 1 }], 'takeaway', null, null, null, 0, [], false, null, false)); ok('after grace: POS billing blocked')
await as('super'); await db.exec(`update cafes set plan = 'trial', trial_ends_at = now() - interval '1 day' where id = '${cafeB}'`)
await as('service'); assert.ok(await call('expire_overdue') >= 1)
await as('super'); assert.equal((await q(`select plan from cafes where id = $1`, [cafeB]))[0].plan, 'expired'); ok('trial expiry marks the cafe expired')

// ---------- inventory (Premium) ----------
await as('service'); await call('apply_subscription_event', cafeA, 'subscription.charged', 'evt_3', 'premium', 'monthly', 'sub_A', new Date(Date.now() + 30 * 864e5).toISOString(), 999, {})
await as('A')
assert.equal(n(await call('adjust_stock', fries, 3, 'purchase', 'bought potatoes')), 3); ok('Premium: stock purchase entry')
await as('anon')
const s1 = await call('place_order', tokA, 'Priya', '9820033333', [{ item_id: fries, qty: 2 }], null, 'client-token-pppppppppppppppp')
const s2 = await call('place_order', tokA, 'Priya', '9820033333', [{ item_id: fries, qty: 2 }], null, 'client-token-pppppppppppppppp')
await as('super'); const [i1, i2] = (await q(`select id from orders where tracking_token in ($1, $2) order by order_no`, [s1.tracking_token, s2.tracking_token])).map((r) => r.id)
await as('A'); await call('set_order_status', i1, 'accepted')
assert.equal(n((await q(`select stock_qty from items where id = $1`, [fries]))[0].stock_qty), 1); ok('accepting an order deducts stock')
await fails(/OUT_OF_STOCK/, () => call('set_order_status', i2, 'accepted')); ok('cannot accept when stock is short')
await call('set_order_status', i1, 'cancelled', 'customer left')
assert.equal(n((await q(`select stock_qty from items where id = $1`, [fries]))[0].stock_qty), 3); ok('cancelling an accepted order returns stock')

// ---------- super admin ----------
await as('A'); await fails(/platform admins only/, () => call('admin_overview')); ok('cafe owners cannot open the company admin panel')
await as('super'); await db.exec(`insert into platform_admins (user_id, name) values ('${U.ADMIN}', 'Ops')`)
await as('ADMIN')
const ov = await call('admin_overview')
assert.equal(ov.cafes, 2); assert.equal(n(ov.mrr), 999); ok('admin overview: cafes, MRR from active subscriptions')
assert.equal((await call('admin_cafes', 'brew')).length, 1); ok('admin can search cafes')
await call('admin_update_cafe', cafeA, 'suspend', null, null)
await as('anon'); await fails(/CAFE_UNAVAILABLE/, () => call('public_menu', tokA)); ok('suspended cafe: QR menu closed')
await as('ADMIN'); await call('admin_update_cafe', cafeA, 'activate', null, null)
await call('admin_update_plan', 'gold', 549, 5490, 'plan_test_m', 'plan_test_y', null, null)
assert.equal((await q(`select monthly_price from plans_config where tier = 'gold'`))[0].monthly_price, 549); ok('admin can change plan pricing')
assert.ok((await call('admin_audit', 50)).length > 3); ok('audit log records actions')

console.log(`\nALL ${passed} TESTS PASSED ✅\n`)
