import { useEffect, useMemo, useState } from 'react'
import { Minus, Plus, Search, ShoppingCart, X, Printer, CheckCircle2, PencilLine } from 'lucide-react'
import { Badge, Button, Field, Input, Modal, PageLoader, Segmented, Select, Toggle, VegMark, cx, useToast } from '../../components/ui'
import BillModal, { loadBill } from '../../components/BillView'
import { useCafe } from '../../lib/session'
import { rpc, supabase } from '../../lib/supabase'
import { inr, inr2, modeLabel } from '../../lib/format'
import { printBill } from '../../lib/print'
import type { Addon, Category, Item, Table, Variant } from '../../lib/types'

type Line = { key: string; item_id?: string; name: string; variant?: Variant; addons: Addon[]; qty: number; unit: number; note?: string; custom?: boolean }

export default function POS() {
  const { cafe } = useCafe()
  const toast = useToast()
  const [cats, setCats] = useState<Category[]>([])
  const [items, setItems] = useState<Item[]>([])
  const [tables, setTables] = useState<Table[]>([])
  const [loading, setLoading] = useState(true)
  const [cat, setCat] = useState<string>('all')
  const [q, setQ] = useState('')
  const [cart, setCart] = useState<Line[]>([])
  const [pick, setPick] = useState<Item | null>(null)
  const [custom, setCustom] = useState(false)
  const [type, setType] = useState<'takeaway' | 'dine_in'>('takeaway')
  const [tableId, setTableId] = useState('')
  const [cname, setCname] = useState('')
  const [cphone, setCphone] = useState('')
  const [discount, setDiscount] = useState('')
  const [kitchen, setKitchen] = useState(() => localStorage.getItem('cf-pos-kitchen') !== '0')
  const [autoPrint, setAutoPrint] = useState(() => localStorage.getItem('cf-pos-print') !== '0')
  const [busy, setBusy] = useState<string | null>(null)
  const [mobileCart, setMobileCart] = useState(false)
  const [done, setDone] = useState<{ bill_id: string; invoice_no: string; total: number; mode: string } | null>(null)
  const [openBill, setOpenBill] = useState<string | null>(null)

  useEffect(() => {
    Promise.all([
      supabase.from('categories').select('*').eq('cafe_id', cafe.id).eq('is_active', true).order('sort'),
      supabase.from('items').select('*, item_variants(*), item_addons(*)').eq('cafe_id', cafe.id).order('sort'),
      supabase.from('cafe_tables').select('*').eq('cafe_id', cafe.id).eq('is_active', true).eq('kind', 'dine_in').order('sort'),
    ]).then(([c, i, t]) => { setCats((c.data ?? []) as Category[]); setItems((i.data ?? []) as Item[]); setTables((t.data ?? []) as Table[]); setLoading(false) })
  }, [cafe.id])

  const shown = useMemo(() => items.filter((i) => (cat === 'all' || i.category_id === cat) && (!q || i.name.toLowerCase().includes(q.toLowerCase()))), [items, cat, q])
  const subtotal = cart.reduce((s, l) => s + l.unit * l.qty, 0)
  const disc = Math.min(Number(discount || 0), subtotal)
  const gstExtra = cafe.gst_registered && cafe.gst_scheme === 'regular' && !cafe.prices_include_gst
  const estTotal = Math.round((subtotal - disc) * (gstExtra ? 1 + Number(cafe.gst_rate) / 100 : 1))
  const count = cart.reduce((s, l) => s + l.qty, 0)

  function add(it: Item, variant?: Variant, addons: Addon[] = [], note?: string) {
    const key = [it.id, variant?.id, ...addons.map((a) => a.id).sort(), note].join('|')
    const unit = Number(variant?.price ?? it.price) + addons.reduce((s, a) => s + Number(a.price), 0)
    setCart((c) => {
      const ex = c.find((l) => l.key === key)
      return ex ? c.map((l) => (l.key === key ? { ...l, qty: l.qty + 1 } : l)) : [...c, { key, item_id: it.id, name: it.name, variant, addons, qty: 1, unit, note }]
    })
  }
  function tap(it: Item) {
    if (!it.is_available || (it.track_stock && Number(it.stock_qty) <= 0)) return toast.error(`${it.name} is not available`)
    if ((it.item_variants?.length ?? 0) > 0 || (it.item_addons?.length ?? 0) > 0) setPick(it)
    else add(it)
  }
  const setQty = (key: string, d: number) => setCart((c) => c.flatMap((l) => (l.key !== key ? [l] : l.qty + d <= 0 ? [] : [{ ...l, qty: l.qty + d }])))
  const reset = () => { setCart([]); setDiscount(''); setCname(''); setCphone(''); setTableId(''); setMobileCart(false) }

  async function checkout(mode: string | null) {
    if (!cart.length) return
    if (type === 'dine_in' && !tableId) return toast.error('Choose a table')
    setBusy(mode ?? 'later')
    try {
      const payload = cart.map((l) => l.custom
        ? { custom_name: l.name, custom_price: l.unit, qty: l.qty, note: l.note }
        : { item_id: l.item_id, variant_id: l.variant?.id ?? null, addon_ids: l.addons.map((a) => a.id), qty: l.qty, note: l.note })
      const r = await rpc<{ bill_id: string; invoice_no: string; total: number }>('pos_checkout', {
        p_cafe: cafe.id, p_items: payload, p_order_type: type, p_table_id: type === 'dine_in' ? tableId : null,
        p_customer_name: cname || null, p_customer_phone: cphone || null, p_discount: disc, p_payments: [], p_send_to_kitchen: kitchen,
        p_customer_gstin: null, p_interstate: false,
      })
      if (mode) await rpc('add_payment', { p_bill: r.bill_id, p_mode: mode, p_amount: r.total, p_reference: null })
      if (autoPrint) printBill(await loadBill(r.bill_id))
      setDone({ ...r, mode: mode ?? 'later' })
      reset()
    } catch (e) { toast.error((e as Error).message) } finally { setBusy(null) }
  }

  if (loading) return <PageLoader />

  const cartPanel = (
    <div className="flex h-full flex-col">
      <div className="space-y-3 border-b border-slate-100 p-4 dark:border-white/10">
        <Segmented className="w-full [&>button]:flex-1" value={type} onChange={setType} options={[{ value: 'takeaway', label: 'Takeaway' }, { value: 'dine_in', label: 'Dine-in' }]} />
        {type === 'dine_in' && <Select value={tableId} onChange={(e) => setTableId(e.target.value)}><option value="">Choose table…</option>{tables.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</Select>}
        <div className="grid grid-cols-2 gap-2"><Input value={cname} onChange={(e) => setCname(e.target.value)} placeholder="Customer name" className="py-2" /><Input value={cphone} inputMode="numeric" maxLength={10} onChange={(e) => setCphone(e.target.value.replace(/\D/g, ''))} placeholder="Mobile (optional)" className="py-2" /></div>
      </div>
      <div className="scroll-thin flex-1 overflow-y-auto p-2">
        {cart.length === 0 ? <div className="flex h-full min-h-[140px] flex-col items-center justify-center text-center text-sm muted"><ShoppingCart className="mb-2 h-8 w-8 opacity-40" />Tap items to add them</div> : cart.map((l) => (
          <div key={l.key} className="flex items-center gap-2 rounded-xl px-2 py-2 hover:bg-slate-50 dark:hover:bg-white/5">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{l.name}{l.variant && <span className="font-normal muted"> ({l.variant.name})</span>}</p>
              {(l.addons.length > 0 || l.note) && <p className="truncate text-xs muted">{l.addons.map((a) => '+' + a.name).join(', ')} {l.note && '» ' + l.note}</p>}
              <p className="text-xs muted tabular">{inr2(l.unit)}</p>
            </div>
            <div className="flex items-center rounded-lg border border-slate-200 dark:border-white/15">
              <button onClick={() => setQty(l.key, -1)} className="p-1.5"><Minus className="h-3.5 w-3.5" /></button>
              <span className="w-6 text-center text-sm font-bold tabular">{l.qty}</span>
              <button onClick={() => setQty(l.key, 1)} className="p-1.5"><Plus className="h-3.5 w-3.5" /></button>
            </div>
            <span className="w-16 text-right text-sm font-bold tabular">{inr(l.unit * l.qty)}</span>
          </div>
        ))}
      </div>
      <div className="space-y-3 border-t border-slate-100 p-4 dark:border-white/10">
        <div className="flex items-center gap-2 text-sm"><span className="flex-1 muted">Discount ₹</span><Input type="number" inputMode="decimal" value={discount} onChange={(e) => setDiscount(e.target.value)} className="h-9 w-24 py-1 text-right" placeholder="0" /></div>
        <div className="flex items-center justify-between text-sm"><span className="muted">Items ({count})</span><span className="tabular">{inr2(subtotal)}</span></div>
        {gstExtra && <div className="flex items-center justify-between text-sm"><span className="muted">GST {Number(cafe.gst_rate)}% (approx)</span><span className="tabular">{inr2((subtotal - disc) * Number(cafe.gst_rate) / 100)}</span></div>}
        <div className="flex items-center justify-between text-xl font-extrabold"><span>Total</span><span className="tabular">{inr(estTotal)}</span></div>
        <div className="flex flex-wrap gap-x-4 gap-y-2"><Toggle checked={kitchen} onChange={(v) => { setKitchen(v); localStorage.setItem('cf-pos-kitchen', v ? '1' : '0') }} label="Send to kitchen" /><Toggle checked={autoPrint} onChange={(v) => { setAutoPrint(v); localStorage.setItem('cf-pos-print', v ? '1' : '0') }} label="Print bill" /></div>
        <div className="grid grid-cols-3 gap-2">
          {['cash', 'upi', 'card'].map((m) => <Button key={m} size="lg" variant={m === 'cash' ? 'success' : 'primary'} disabled={!cart.length} loading={busy === m} onClick={() => checkout(m)}>{modeLabel[m]}</Button>)}
        </div>
        <Button variant="secondary" className="w-full" disabled={!cart.length} loading={busy === 'later'} onClick={() => checkout(null)}>Save bill · pay later / split</Button>
      </div>
    </div>
  )

  return (
    <div className="grid gap-4 lg:h-[calc(100vh-5.5rem)] lg:grid-cols-[1fr_380px]">
      <div className="flex min-h-0 flex-col">
        <div className="mb-3 flex gap-2">
          <div className="relative flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search menu…" className="pl-9" /></div>
          <Button variant="secondary" onClick={() => setCustom(true)}><PencilLine className="h-4 w-4" /><span className="hidden sm:inline">Custom item</span></Button>
        </div>
        <div className="no-scrollbar mb-3 flex gap-2 overflow-x-auto">
          {[{ id: 'all', name: 'All', icon: '🍽️' }, ...cats].map((c) => (
            <button key={c.id} onClick={() => setCat(c.id)} className={cx('shrink-0 rounded-full border px-4 py-2 text-sm font-semibold transition', cat === c.id ? 'border-navy-700 bg-navy-700 text-white' : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-white/10 dark:bg-navy-900')}>{c.icon} {c.name}</button>
          ))}
        </div>
        <div className="scroll-thin grid flex-1 auto-rows-min grid-cols-2 gap-2.5 overflow-y-auto pb-24 sm:grid-cols-3 xl:grid-cols-4 lg:pb-2">
          {shown.map((it) => {
            const off = !it.is_available || (it.track_stock && Number(it.stock_qty) <= 0)
            const inCart = cart.filter((l) => l.item_id === it.id).reduce((s, l) => s + l.qty, 0)
            return (
              <button key={it.id} onClick={() => tap(it)} className={cx('card relative flex min-h-[92px] flex-col items-start p-3 text-left transition active:scale-[.98]', off ? 'opacity-45' : 'hover:border-navy-300 hover:shadow-md')}>
                {inCart > 0 && <span className="absolute right-2 top-2 flex h-6 min-w-6 items-center justify-center rounded-full bg-navy-700 px-1.5 text-xs font-bold text-white">{inCart}</span>}
                <span className="flex items-center gap-1.5"><VegMark veg={it.is_veg} />{off && <Badge color="red">Off</Badge>}</span>
                <span className="mt-1.5 line-clamp-2 pr-5 text-[14px] font-semibold leading-snug">{it.name}</span>
                <span className="mt-auto pt-1 text-sm font-bold text-navy-700 tabular dark:text-navy-200">{inr(it.price)}{(it.item_variants?.length ?? 0) > 0 && '+'}</span>
              </button>
            )
          })}
        </div>
      </div>
      <div className="card hidden min-h-0 overflow-hidden lg:block">{cartPanel}</div>

      {/* mobile cart button + sheet */}
      <button onClick={() => setMobileCart(true)} className={cx('fixed inset-x-3 bottom-[76px] z-20 flex items-center justify-between rounded-2xl bg-navy-700 px-5 py-3.5 font-bold text-white shadow-xl lg:hidden', !cart.length && 'hidden')}>
        <span className="flex items-center gap-2"><ShoppingCart className="h-5 w-5" />{count} item{count > 1 ? 's' : ''}</span><span>{inr(estTotal)} · Checkout →</span>
      </button>
      {mobileCart && (
        <div className="fixed inset-0 z-40 bg-slate-900/50 lg:hidden" onClick={() => setMobileCart(false)}>
          <div className="absolute inset-x-0 bottom-0 max-h-[92vh] overflow-hidden rounded-t-3xl bg-white animate-slide-up dark:bg-navy-900" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-4 pt-3"><span className="font-bold">Current bill</span><button onClick={() => setMobileCart(false)}><X className="h-5 w-5" /></button></div>
            <div className="h-[84vh]">{cartPanel}</div>
          </div>
        </div>
      )}

      <PickModal item={pick} onClose={() => setPick(null)} onAdd={(v, a, n) => { add(pick!, v, a, n); setPick(null) }} />
      <CustomModal open={custom} onClose={() => setCustom(false)} onAdd={(name, price) => { setCart((c) => [...c, { key: 'c' + Date.now(), name, unit: price, qty: 1, addons: [], custom: true }]); setCustom(false) }} />

      <Modal open={Boolean(done)} onClose={() => setDone(null)} title="Bill saved"
        footer={done && <><Button variant="secondary" onClick={async () => printBill(await loadBill(done.bill_id))}><Printer className="h-4 w-4" />Print again</Button><Button variant="secondary" onClick={() => { setOpenBill(done.bill_id); setDone(null) }}>Open bill</Button><Button onClick={() => setDone(null)}>New bill</Button></>}>
        {done && <div className="py-4 text-center">
          <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-500" />
          <p className="mt-3 text-3xl font-extrabold tabular">{inr2(done.total)}</p>
          <p className="mt-1 muted">{done.invoice_no} · {done.mode === 'later' ? 'Payment pending' : `Paid by ${modeLabel[done.mode]}`}</p>
        </div>}
      </Modal>
      <BillModal billId={openBill} onClose={() => setOpenBill(null)} />
    </div>
  )
}

function PickModal({ item, onClose, onAdd }: { item: Item | null; onClose: () => void; onAdd: (v: Variant | undefined, a: Addon[], note?: string) => void }) {
  const [v, setV] = useState<string>('')
  const [a, setA] = useState<string[]>([])
  const [note, setNote] = useState('')
  useEffect(() => { setV(item?.item_variants?.sort((x, y) => x.sort - y.sort)[0]?.id ?? ''); setA([]); setNote('') }, [item])
  if (!item) return null
  const variant = item.item_variants?.find((x) => x.id === v)
  const addons = item.item_addons?.filter((x) => a.includes(x.id)) ?? []
  const price = Number(variant?.price ?? item.price) + addons.reduce((s, x) => s + Number(x.price), 0)
  return (
    <Modal open onClose={onClose} title={item.name} footer={<Button className="w-full" size="lg" onClick={() => onAdd(variant, addons, note || undefined)}>Add · {inr(price)}</Button>}>
      {(item.item_variants?.length ?? 0) > 0 && <><p className="label">Size</p><div className="mb-4 grid grid-cols-2 gap-2">{item.item_variants!.map((x) => (
        <button key={x.id} onClick={() => setV(x.id)} className={cx('rounded-xl border p-3 text-left', v === x.id ? 'border-navy-600 bg-navy-50 dark:bg-navy-500/15' : 'border-slate-200 dark:border-white/10')}><b>{x.name}</b><span className="block text-sm muted">{inr(x.price)}</span></button>
      ))}</div></>}
      {(item.item_addons?.length ?? 0) > 0 && <><p className="label">Add-ons</p><div className="mb-4 space-y-2">{item.item_addons!.map((x) => (
        <label key={x.id} className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 dark:border-white/10"><input type="checkbox" className="h-4 w-4 accent-navy-700" checked={a.includes(x.id)} onChange={(e) => setA((s) => (e.target.checked ? [...s, x.id] : s.filter((i) => i !== x.id)))} /><span className="flex-1">{x.name}</span><span className="text-sm muted">+{inr(x.price)}</span></label>
      ))}</div></>}
      <Field label="Note for kitchen"><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. less sugar" /></Field>
    </Modal>
  )
}

function CustomModal({ open, onClose, onAdd }: { open: boolean; onClose: () => void; onAdd: (name: string, price: number) => void }) {
  const [name, setName] = useState('')
  const [price, setPrice] = useState('')
  useEffect(() => { if (open) { setName(''); setPrice('') } }, [open])
  return (
    <Modal open={open} onClose={onClose} title="Custom item" footer={<Button disabled={!name.trim() || !(Number(price) >= 0) || price === ''} onClick={() => onAdd(name.trim(), Number(price))}>Add to bill</Button>}>
      <div className="space-y-3"><Field label="Item name"><Input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Birthday cake" /></Field><Field label="Price ₹"><Input type="number" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} /></Field></div>
    </Modal>
  )
}
