// Fake supabase-js used only for screenshot tests (vite --mode mock). Returns realistic demo data.
const CAFE = 'c0ffee00-0000-4000-8000-000000000001'
const now = Date.now()
const ago = (m: number) => new Date(now - m * 60000).toISOString()
const cafe = {
  id: CAFE, owner_id: 'u1', name: 'Brew Haven', slug: 'brew-haven', owner_name: 'Asha Mehta', phone: '9876543210', email: 'asha@brewhaven.in',
  address: 'Shop 4, FC Road', city: 'Pune', state: 'Maharashtra', state_code: '27', pincode: '411004', logo_url: null, brand_color: '#1E3A8A',
  gst_registered: true, gst_scheme: 'regular', gstin: '27ABCDE1234F1Z5', gst_rate: 5, prices_include_gst: true, default_sac: '996331',
  upi_id: 'brewhaven@okaxis', upi_name: 'Brew Haven', bill_footer: 'Thank you! Visit again ☕', invoice_prefix: 'BH',
  plan: 'trial', tier: 'diamond', billing_cycle: null, trial_ends_at: new Date(now + 3 * 864e5).toISOString(), current_period_end: null, grace_until: null, status: 'active', created_at: ago(9000),
}
const limits = { outlets: 5, staff: 1000, tables: 200, items: 5000, inventory: true, customer_analytics: true, advanced_reports: true, whatsapp: true, branding: true }
const cats = [
  { id: 'k1', cafe_id: CAFE, name: 'Hot Coffee', icon: '☕', sort: 1, is_active: true },
  { id: 'k2', cafe_id: CAFE, name: 'Cold Drinks', icon: '🧊', sort: 2, is_active: true },
  { id: 'k3', cafe_id: CAFE, name: 'Snacks', icon: '🥪', sort: 3, is_active: true },
  { id: 'k4', cafe_id: CAFE, name: 'Desserts', icon: '🍰', sort: 4, is_active: true },
]
const v = (id: string, item: string, n: string, p: number, s: number) => ({ id, item_id: item, name: n, price: p, sort: s })
const it = (id: string, cat: string, name: string, price: number, o: Record<string, unknown> = {}) => ({
  id, cafe_id: CAFE, category_id: cat, name, description: null, price, image_url: null, is_veg: true, is_available: true, is_featured: false, track_stock: false,
  stock_qty: 0, low_stock_at: 5, gst_rate: null, hsn_sac: null, prep_minutes: 8, sort: 0, item_variants: [], item_addons: [], ...o,
})
const items = [
  it('i1', 'k1', 'Cappuccino', 160, { is_featured: true, description: 'Espresso with steamed milk & velvety foam', item_variants: [v('v1', 'i1', 'Regular', 160, 1), v('v2', 'i1', 'Large', 200, 2)], item_addons: [{ id: 'a1', item_id: 'i1', name: 'Extra shot', price: 40, sort: 1 }, { id: 'a2', item_id: 'i1', name: 'Oat milk', price: 50, sort: 2 }] }),
  it('i2', 'k1', 'Cafe Latte', 170, { description: 'Smooth espresso with lots of milk', item_variants: [v('v3', 'i2', 'Regular', 170, 1), v('v4', 'i2', 'Large', 210, 2)] }),
  it('i3', 'k1', 'Americano', 140, { description: 'Espresso topped with hot water' }),
  it('i4', 'k1', 'Hazelnut Mocha', 210, { is_featured: true, description: 'Chocolate, hazelnut & espresso' }),
  it('i5', 'k2', 'Cold Coffee', 180, { is_featured: true, description: 'Classic blended cold coffee with ice cream', track_stock: true, stock_qty: 3 }),
  it('i6', 'k2', 'Iced Lemon Tea', 130, { description: 'Refreshing lemon iced tea' }),
  it('i7', 'k2', 'Mango Smoothie', 190, { is_available: false, description: 'Seasonal Alphonso mango' }),
  it('i8', 'k3', 'Veg Club Sandwich', 190, { description: 'Triple-decker with fresh veggies & cheese', prep_minutes: 12 }),
  it('i9', 'k3', 'Chicken Burger', 220, { is_veg: false, description: 'Grilled chicken patty, lettuce, mayo', prep_minutes: 15 }),
  it('i10', 'k3', 'Peri Peri Fries', 140, { description: 'Crispy fries with peri peri' }),
  it('i11', 'k4', 'Chocolate Brownie', 150, { description: 'Warm brownie, served with chocolate sauce' }),
]
const tables = [...Array.from({ length: 8 }, (_, i) => ({ id: 't' + (i + 1), cafe_id: CAFE, label: 'T' + (i + 1), kind: 'dine_in', seats: 4, qr_token: 'tok' + (i + 1) + 'a7f3c9e2b1d4', is_active: true, sort: i + 1 })),
  { id: 'tt', cafe_id: CAFE, label: 'Takeaway', kind: 'takeaway', seats: 0, qr_token: 'toktakeaway9e2b1d4', is_active: true, sort: 999 }]
const oi = (id: string, order: string, name: string, qty: number, price: number, o: Record<string, unknown> = {}) => ({ id, order_id: order, item_id: null, name, variant: null, addons: [], qty, unit_price: price, line_total: qty * price, note: null, ...o })
const ord = (id: string, no: number, table: string, status: string, m: number, its: ReturnType<typeof oi>[], o: Record<string, unknown> = {}) => ({
  id, cafe_id: CAFE, table_id: 't' + table.replace('T', ''), table_label: table, order_no: no, source: 'qr', order_type: 'dine_in', customer_name: 'Rahul', customer_phone: '9820011111',
  status, cancel_reason: null, note: null, subtotal: its.reduce((s, i) => s + i.line_total, 0), bill_requested: false, bill_id: null, created_at: ago(m), accepted_at: status !== 'new' ? ago(m - 1) : null,
  preparing_at: null, ready_at: null, served_at: null, order_items: its, ...o,
})
const orders = [
  ord('o1', 14, 'T4', 'new', 1, [oi('x1', 'o1', 'Cappuccino', 2, 240, { variant: 'Large', addons: [{ name: 'Extra shot', price: 40 }] }), oi('x2', 'o1', 'Veg Club Sandwich', 1, 190)], { customer_name: 'Priya', customer_phone: '9820033333', note: 'Less sugar please' }),
  ord('o2', 13, 'T2', 'preparing', 9, [oi('x3', 'o2', 'Cold Coffee', 2, 180), oi('x4', 'o2', 'Peri Peri Fries', 1, 140, { note: 'extra spicy' })]),
  ord('o3', 12, 'T6', 'accepted', 4, [oi('x5', 'o3', 'Hazelnut Mocha', 1, 210), oi('x6', 'o3', 'Chocolate Brownie', 1, 150)], { customer_name: 'Karan' }),
  ord('o4', 11, 'Takeaway', 'ready', 14, [oi('x7', 'o4', 'Cafe Latte', 1, 210, { variant: 'Large' })], { order_type: 'takeaway', table_id: 'tt', source: 'pos', customer_name: 'Neha' }),
  ord('o5', 10, 'T1', 'served', 32, [oi('x8', 'o5', 'Americano', 2, 140), oi('x9', 'o5', 'Chicken Burger', 1, 220)], { bill_requested: true, customer_name: 'Vikram' }),
]
const bill = {
  id: 'b1', cafe_id: CAFE, invoice_no: 'BH/26-27/00042', doc_type: 'tax_invoice', table_label: 'T1', order_type: 'dine_in', customer_name: 'Vikram', customer_phone: '9820044444', customer_gstin: null, interstate: false,
  subtotal: 500, discount: 0, taxable_value: 476.19, cgst: 11.91, sgst: 11.9, igst: 0, round_off: 0, total: 500, paid: 0, payment_status: 'unpaid', cancel_reason: null, created_at: ago(5),
  seller: { name: 'Brew Haven', address: 'Shop 4, FC Road', city: 'Pune', state: 'Maharashtra', pincode: '411004', phone: '9876543210', gstin: '27ABCDE1234F1Z5', scheme: 'regular', logo_url: null, footer: 'Thank you! Visit again ☕', upi_id: 'brewhaven@okaxis', upi_name: 'Brew Haven', prices_include_gst: true, sac: '996331' },
  bill_lines: [{ id: 'l1', name: 'Americano', hsn_sac: '996331', qty: 2, unit_price: 140, line_total: 280, gst_rate: 5, taxable: 266.67, tax: 13.33 }, { id: 'l2', name: 'Chicken Burger', hsn_sac: '996331', qty: 1, unit_price: 220, line_total: 220, gst_rate: 5, taxable: 209.52, tax: 10.48 }],
  bill_payments: [],
}
const bills = Array.from({ length: 9 }, (_, i) => ({ ...bill, id: 'b' + (i + 1), invoice_no: `BH/26-27/000${42 - i}`, total: [500, 340, 820, 210, 460, 1290, 180, 640, 375][i], payment_status: ['unpaid', 'paid', 'paid', 'paid', 'partial', 'paid', 'refunded', 'paid', 'paid'][i], created_at: ago(5 + i * 37), customer_name: ['Vikram', 'Neha', 'Priya', null, 'Karan', 'Office lunch', 'Sam', 'Riya', null][i], table_label: ['T1', 'Counter', 'T4', 'Counter', 'T2', 'T6', 'T3', 'T5', 'Counter'][i] }))
const days = ['Wed', 'Thu', 'Fri', 'Sat', 'Sun', 'Mon', 'Tue']
const RPC: Record<string, unknown> = {
  my_cafes: [{ cafe, role: 'owner', operational: true, limits }],
  cafe_dashboard: {
    sales_today: 14820, billed_today: 16240, orders_today: 47, bills_today: 39, kitchen_active: 2, new_orders: 1, ready_orders: 1, bill_requests: 1, unpaid_amount: 960, customers: 318,
    popular: [{ name: 'Cappuccino', qty: 86, amount: 15480 }, { name: 'Cold Coffee', qty: 64, amount: 11520 }, { name: 'Veg Club Sandwich', qty: 41, amount: 7790 }, { name: 'Peri Peri Fries', qty: 38, amount: 5320 }, { name: 'Hazelnut Mocha', qty: 27, amount: 5670 }],
    sales_7d: days.map((d, i) => ({ day: d, amount: [9800, 11200, 15400, 21800, 23900, 10200, 14820][i] })),
    hourly_today: [[8, 2], [9, 5], [10, 6], [11, 4], [12, 3], [13, 7], [14, 4], [15, 2], [16, 3], [17, 5], [18, 6]].map(([h, c]) => ({ hour: h, orders: c })),
    modes_today: [{ mode: 'upi', amount: 9120 }, { mode: 'cash', amount: 4300 }, { mode: 'card', amount: 1400 }], low_stock: [{ id: 'i5', name: 'Cold Coffee', stock_qty: 3 }],
  },
  cafe_reports: {
    from: '', to: '', advanced: true, customer_analytics: true, sales: 107120, bills: 286, cancelled_bills: 3, discounts: 2140, collected: 104980, expenses: 41200,
    daily: days.map((d, i) => ({ day: `${18 + i} Nov`, amount: [9800, 11200, 15400, 21800, 23900, 10200, 14820][i] })), by_mode: [{ mode: 'upi', amount: 61200 }, { mode: 'cash', amount: 33800 }, { mode: 'card', amount: 9980 }],
    gst: { taxable: 102019, cgst: 2550.5, sgst: 2550.5, igst: 0, invoices: 286, bills_of_supply: 0, receipts: 0, by_rate: [{ rate: 5, taxable: 102019, tax: 5101 }] },
    top_items: [{ name: 'Cappuccino', qty: 86, amount: 15480 }, { name: 'Cold Coffee', qty: 64, amount: 11520 }, { name: 'Veg Club Sandwich', qty: 41, amount: 7790 }, { name: 'Hazelnut Mocha', qty: 27, amount: 5670 }, { name: 'Peri Peri Fries', qty: 38, amount: 5320 }],
    by_category: [{ category: 'Hot Coffee', amount: 41200 }, { category: 'Cold Drinks', amount: 28800 }, { category: 'Snacks', amount: 26100 }, { category: 'Desserts', amount: 11020 }],
    by_hour: [[8, 12], [9, 30], [10, 41], [11, 28], [12, 22], [13, 36], [14, 25], [15, 14], [16, 20], [17, 33], [18, 39], [19, 31], [20, 18]].map(([h, c]) => ({ hour: h, orders: c })),
    expenses_by_category: [{ category: 'rent', amount: 18000 }, { category: 'ingredients', amount: 14200 }, { category: 'salary', amount: 7000 }, { category: 'electricity', amount: 2000 }],
    top_customers: [{ name: 'Priya', phone: '9820033333', visits: 14, spent: 6420 }, { name: 'Vikram', phone: '9820044444', visits: 9, spent: 4180 }], new_customers: 42, returning_customers: 96,
  },
  my_subscription: {
    plan: 'trial', tier: 'diamond', billing_cycle: null, trial_ends_at: cafe.trial_ends_at, current_period_end: null, grace_until: null, operational: true, has_subscription: false, limits,
    usage: { tables: 8, items: 11, staff: 3, outlets: 1 },
    plans: [
      { tier: 'gold', name: 'Gold', monthly_price: 499, yearly_price: 4990, sort: 1, limits, features: ['POS billing (GST & non-GST)', 'QR table ordering', 'Menu management', 'Kitchen display', '1 cafe outlet', 'Basic sales reports'] },
      { tier: 'premium', name: 'Premium', monthly_price: 999, yearly_price: 9990, sort: 2, limits, features: ['Everything in Gold', 'Inventory & stock alerts', 'Staff accounts & roles (10)', 'Customer analytics', 'Advanced reports', 'WhatsApp bill sharing'] },
      { tier: 'diamond', name: 'Diamond', monthly_price: 1999, yearly_price: 19990, sort: 3, limits, features: ['Everything in Premium', 'Up to 5 outlets', 'Advanced analytics', 'Custom branding on menu & bills', 'Priority support', 'Higher usage limits'] },
    ], events: [],
  },
  public_menu: {
    cafe: { name: 'Brew Haven', logo_url: null, brand_color: '#1E3A8A', address: 'Shop 4, FC Road', city: 'Pune', phone: '9876543210', prices_include_gst: true, gst_registered: true, gst_rate: 5, accepting: true },
    table: { label: 'T4', kind: 'dine_in' }, categories: cats.map(({ id, name, icon }) => ({ id, name, icon })),
    items: items.map((i) => ({ ...i, available: i.is_available && (!i.track_stock || i.stock_qty > 0), variants: i.item_variants, addons: i.item_addons })),
  },
  order_status: {
    order_no: 14, status: 'preparing', table: 'T4', order_type: 'dine_in', subtotal: 670, created_at: ago(6), accepted_at: ago(5), ready_at: null, served_at: null, cancel_reason: null, bill_requested: false, eta_minutes: 12,
    cafe: { name: 'Brew Haven', logo_url: null, phone: '9876543210' },
    items: [{ name: 'Cappuccino', variant: 'Large', addons: [{ name: 'Extra shot' }], qty: 2, line_total: 480 }, { name: 'Veg Club Sandwich', variant: null, addons: [], qty: 1, line_total: 190 }],
    bill: { invoice_no: 'BH/26-27/00043', total: 670, paid: 0, payment_status: 'unpaid', upi_id: 'brewhaven@okaxis', upi_name: 'Brew Haven' },
  },
  admin_overview: {
    cafes: 128, pending: 2, suspended: 1, by_plan: { trial: 31, active: 84, past_due: 5, expired: 6, cancelled: 2 }, by_tier: { gold: 41, premium: 36, diamond: 14 }, mrr: 91800,
    revenue_6m: ['Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov'].map((m, i) => ({ month: m, amount: [21000, 34500, 48900, 62000, 79400, 91800][i] })),
    signups_6m: ['Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov'].map((m, i) => ({ month: m, count: [8, 14, 19, 22, 31, 34][i] })), failed_payments_30d: 4, open_tickets: 3,
    recent_payments: [{ cafe: 'Brew Haven', event: 'subscription.charged', amount: 999, created_at: ago(40) }, { cafe: 'Chai Point Deluxe', event: 'subscription.charged', amount: 1999, created_at: ago(300) }, { cafe: 'Bean There', event: 'payment.failed', amount: 499, created_at: ago(900) }],
  },
}
function table(name: string): unknown[] {
  switch (name) {
    case 'categories': return cats
    case 'items': return items
    case 'cafe_tables': return tables
    case 'orders': return orders
    case 'bills': return bills
    case 'customers': return [{ id: 'cu1', name: 'Priya', phone: '9820033333', visits: 14, total_spent: 6420, last_visit: ago(60), created_at: ago(40000) }, { id: 'cu2', name: 'Vikram', phone: '9820044444', visits: 9, total_spent: 4180, last_visit: ago(5), created_at: ago(30000) }, { id: 'cu3', name: 'Neha', phone: '9811100000', visits: 2, total_spent: 690, last_visit: ago(2000), created_at: ago(9000) }]
    case 'plans_config': return (RPC.my_subscription as { plans: unknown[] }).plans
    case 'platform_admins': return [{ user_id: 'u1' }]
    case 'platform_settings': return [{ key: 'trial_days', value: 14 }, { key: 'grace_days', value: 5 }, { key: 'support_email', value: 'help@cafeflow.in' }, { key: 'support_phone', value: '9000000000' }, { key: 'require_approval', value: false }]
    default: return []
  }
}
class Q {
  name: string; one = false; isCount = false
  constructor(n: string) { this.name = n }
  select(_c?: string, o?: { head?: boolean; count?: string }) { if (o?.head) this.isCount = true; return this }
  eq() { return this } in() { return this } is() { return this } gt() { return this } gte() { return this } lte() { return this } or() { return this } order() { return this } limit() { return this } neq() { return this }
  insert() { return this } update() { return this } delete() { return this } upsert() { return this }
  maybeSingle() { this.one = true; return this } single() { this.one = true; return this }
  then(res: (v: unknown) => void) {
    const rows = table(this.name)
    if (this.isCount) return res({ count: this.name === 'orders' ? 1 : 0, error: null })
    if (this.one) return res({ data: this.name === 'bills' ? bill : rows[0] ?? null, error: null })
    res({ data: rows, error: null })
  }
}

export function createClient() {
  const session = { user: { id: 'u1', email: 'asha@brewhaven.in' }, access_token: 'x' }
  const noLogin = location.pathname.startsWith('/login') || location.search.includes('anon')
  return {
    auth: {
      getSession: async () => ({ data: { session: noLogin ? null : session } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      signInWithPassword: async () => ({ error: null }), signUp: async () => ({ data: {}, error: null }), signOut: async () => ({}), updateUser: async () => ({ error: null }), resetPasswordForEmail: async () => ({ error: null }),
    },
    rpc: async (fn: string) => ({ data: RPC[fn] ?? null, error: null }),
    from: (n: string) => new Q(n),
    channel: () => { const c = { on: () => c, subscribe: () => c }; return c },
    removeChannel: () => {},
    storage: { from: () => ({ upload: async () => ({ error: null }), getPublicUrl: () => ({ data: { publicUrl: '' } }) }) },
    functions: { invoke: async () => ({ data: null, error: null }) },
  }
}
