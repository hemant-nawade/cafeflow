export type Role = 'owner' | 'manager' | 'cashier' | 'kitchen' | 'waiter'
export type Tier = 'gold' | 'premium' | 'diamond'

export interface Limits {
  outlets: number; staff: number; tables: number; items: number
  inventory: boolean; customer_analytics: boolean; advanced_reports: boolean; whatsapp: boolean; branding: boolean
}

export interface Cafe {
  id: string; owner_id: string; name: string; slug: string; owner_name: string | null; phone: string | null; email: string | null
  address: string | null; city: string | null; state: string | null; state_code: string | null; pincode: string | null
  logo_url: string | null; brand_color: string
  gst_registered: boolean; gst_scheme: 'regular' | 'composition'; gstin: string | null; gst_rate: number; prices_include_gst: boolean; default_sac: string
  upi_id: string | null; upi_name: string | null; bill_footer: string | null; invoice_prefix: string
  plan: 'trial' | 'active' | 'past_due' | 'expired' | 'cancelled'; tier: Tier; billing_cycle: 'monthly' | 'yearly' | null
  trial_ends_at: string | null; current_period_end: string | null; grace_until: string | null
  status: 'pending' | 'active' | 'suspended'; created_at: string
}

export interface Membership { cafe: Cafe; role: Role; operational: boolean; limits: Limits }

export interface Category { id: string; cafe_id: string; name: string; icon: string | null; sort: number; is_active: boolean }
export interface Variant { id: string; item_id: string; name: string; price: number; sort: number }
export interface Addon { id: string; item_id: string; name: string; price: number; sort: number }
export interface Item {
  id: string; cafe_id: string; category_id: string | null; name: string; description: string | null; price: number; image_url: string | null
  is_veg: boolean; is_available: boolean; is_featured: boolean; track_stock: boolean; stock_qty: number; low_stock_at: number
  gst_rate: number | null; hsn_sac: string | null; prep_minutes: number; sort: number
  item_variants?: Variant[]; item_addons?: Addon[]
}

export interface Table { id: string; cafe_id: string; label: string; kind: 'dine_in' | 'takeaway'; seats: number; qr_token: string; is_active: boolean; sort: number }

export interface OrderItem { id: string; order_id: string; item_id: string | null; name: string; variant: string | null; addons: { name: string; price: number }[]; qty: number; unit_price: number; line_total: number; note: string | null }
export interface Order {
  id: string; cafe_id: string; table_id: string | null; table_label: string | null; order_no: number; source: 'qr' | 'pos'; order_type: 'dine_in' | 'takeaway'
  customer_name: string | null; customer_phone: string | null; status: 'new' | 'accepted' | 'preparing' | 'ready' | 'served' | 'cancelled'
  cancel_reason: string | null; note: string | null; subtotal: number; bill_requested: boolean; bill_id: string | null
  created_at: string; accepted_at: string | null; preparing_at: string | null; ready_at: string | null; served_at: string | null
  order_items?: OrderItem[]
}

export interface BillLine { id: string; name: string; hsn_sac: string | null; qty: number; unit_price: number; line_total: number; gst_rate: number; taxable: number; tax: number }
export interface BillPayment { id: string; mode: string; amount: number; reference: string | null; created_at: string }
export interface Seller { name: string; address: string | null; city: string | null; state: string | null; pincode: string | null; phone: string | null; gstin: string | null; scheme: string | null; logo_url: string | null; footer: string | null; upi_id: string | null; upi_name: string | null; prices_include_gst: boolean; sac: string }
export interface Bill {
  id: string; cafe_id: string; invoice_no: string; doc_type: 'tax_invoice' | 'bill_of_supply' | 'receipt'; table_label: string | null; order_type: string
  customer_name: string | null; customer_phone: string | null; customer_gstin: string | null; interstate: boolean
  subtotal: number; discount: number; taxable_value: number; cgst: number; sgst: number; igst: number; round_off: number; total: number; paid: number
  payment_status: 'unpaid' | 'partial' | 'paid' | 'refunded' | 'cancelled'; cancel_reason: string | null; seller: Seller; created_at: string
  bill_lines?: BillLine[]; bill_payments?: BillPayment[]
}

export interface Plan { tier: Tier; name: string; monthly_price: number; yearly_price: number; limits: Limits; features: string[]; sort: number; razorpay_plan_monthly?: string | null; razorpay_plan_yearly?: string | null }
