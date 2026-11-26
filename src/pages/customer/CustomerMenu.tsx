import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ChevronRight, Clock, Minus, Plus, Search, ShoppingBag, Star, X } from 'lucide-react'
import { Button, Spinner, VegMark, cx, useToast } from '../../components/ui'
import { rpc } from '../../lib/supabase'
import { inr } from '../../lib/format'

interface PItem { id: string; category_id: string | null; name: string; description: string | null; price: number; image_url: string | null; is_veg: boolean; is_featured: boolean; prep_minutes: number; available: boolean; variants: { id: string; name: string; price: number }[]; addons: { id: string; name: string; price: number }[] }
interface PMenu { cafe: { name: string; logo_url: string | null; brand_color: string; address: string | null; city: string | null; phone: string | null; prices_include_gst: boolean; gst_registered: boolean; gst_rate: number; accepting: boolean }; table: { label: string; kind: string }; categories: { id: string; name: string; icon: string | null }[]; items: PItem[] }
type Line = { key: string; item: PItem; variant?: { id: string; name: string; price: number }; addons: { id: string; name: string; price: number }[]; qty: number; note?: string }

export function clientToken() {
  let t = localStorage.getItem('cf-client')
  if (!t) { t = Array.from(crypto.getRandomValues(new Uint8Array(16))).map((b) => b.toString(16).padStart(2, '0')).join(''); localStorage.setItem('cf-client', t) }
  return t
}
export function myOrders(): { tracking: string; token: string; no: number; at: number }[] {
  try { return JSON.parse(localStorage.getItem('cf-my-orders') || '[]') } catch { return [] }
}

export default function CustomerMenu() {
  const { token = '' } = useParams()
  const nav = useNavigate()
  const toast = useToast()
  const [menu, setMenu] = useState<PMenu | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [cat, setCat] = useState('')
  const [q, setQ] = useState('')
  const [vegOnly, setVegOnly] = useState(false)
  const [cart, setCart] = useState<Line[]>(() => { try { return JSON.parse(sessionStorage.getItem('cf-cart-' + token) || '[]') } catch { return [] } })
  const [pick, setPick] = useState<PItem | null>(null)
  const [checkout, setCheckout] = useState(false)
  const [name, setName] = useState(() => localStorage.getItem('cf-name') || '')
  const [phone, setPhone] = useState(() => localStorage.getItem('cf-phone') || '')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const sections = useRef<Record<string, HTMLElement | null>>({})

  useEffect(() => { rpc<PMenu>('public_menu', { p_token: token }).then(setMenu).catch((e) => setErr(e.message)) }, [token])
  useEffect(() => { sessionStorage.setItem('cf-cart-' + token, JSON.stringify(cart)) }, [cart, token])

  const brand = menu?.cafe.brand_color || '#1E3A8A'
  const items = useMemo(() => (menu?.items ?? []).filter((i) => (!vegOnly || i.is_veg) && (!q || i.name.toLowerCase().includes(q.toLowerCase()))), [menu, q, vegOnly])
  const featured = items.filter((i) => i.is_featured && i.available)
  const count = cart.reduce((s, l) => s + l.qty, 0)
  const unit = (l: Line) => Number(l.variant?.price ?? l.item.price) + l.addons.reduce((s, a) => s + Number(a.price), 0)
  const total = cart.reduce((s, l) => s + unit(l) * l.qty, 0)
  const recent = myOrders().filter((o) => o.token === token && Date.now() - o.at < 6 * 3600e3)

  function add(item: PItem, variant?: Line['variant'], addons: Line['addons'] = [], noteTxt?: string) {
    const key = [item.id, variant?.id, ...addons.map((a) => a.id).sort(), noteTxt].join('|')
    setCart((c) => (c.some((l) => l.key === key) ? c.map((l) => (l.key === key ? { ...l, qty: Math.min(50, l.qty + 1) } : l)) : [...c, { key, item, variant, addons, qty: 1, note: noteTxt }]))
  }
  const qtyOf = (id: string) => cart.filter((l) => l.item.id === id).reduce((s, l) => s + l.qty, 0)
  const change = (key: string, d: number) => setCart((c) => c.flatMap((l) => (l.key !== key ? [l] : l.qty + d <= 0 ? [] : [{ ...l, qty: Math.min(50, l.qty + d) }])))
  function tap(i: PItem) { if (!i.available) return; if (i.variants.length || i.addons.length) setPick(i); else add(i) }
  function minus(i: PItem) { const l = [...cart].reverse().find((x) => x.item.id === i.id); if (l) change(l.key, -1) }

  async function place() {
    const ph = phone.replace(/\D/g, '').slice(-10)
    if (!name.trim()) return toast.error('Please enter your name')
    if (!/^[6-9]\d{9}$/.test(ph)) return toast.error('Please enter a valid 10-digit mobile number')
    setBusy(true)
    try {
      const r = await rpc<{ tracking_token: string; order_no: number }>('place_order', {
        p_token: token, p_name: name.trim(), p_phone: ph, p_note: note || null, p_client_token: clientToken(),
        p_items: cart.map((l) => ({ item_id: l.item.id, variant_id: l.variant?.id ?? null, addon_ids: l.addons.map((a) => a.id), qty: l.qty, note: l.note })),
      })
      localStorage.setItem('cf-name', name.trim()); localStorage.setItem('cf-phone', ph)
      localStorage.setItem('cf-my-orders', JSON.stringify([{ tracking: r.tracking_token, token, no: r.order_no, at: Date.now() }, ...myOrders()].slice(0, 20)))
      setCart([]); sessionStorage.removeItem('cf-cart-' + token)
      nav(`/o/${r.tracking_token}`)
    } catch (e) { toast.error((e as Error).message) } finally { setBusy(false) }
  }

  if (err) return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-cream-50 p-8 text-center text-slate-800">
      <span className="text-5xl">☕</span><p className="mt-4 text-lg font-bold">Sorry!</p><p className="mt-1 max-w-xs text-slate-600">{err}</p>
    </div>
  )
  if (!menu) return <div className="flex min-h-screen items-center justify-center bg-cream-50"><Spinner className="h-8 w-8 text-coffee-600" /></div>

  const groups = [
    ...menu.categories.map((c) => ({ ...c, items: items.filter((i) => i.category_id === c.id) })),
    { id: 'other', name: 'More', icon: '🍽️', items: items.filter((i) => !i.category_id || !menu.categories.some((c) => c.id === i.category_id)) },
  ].filter((g) => g.items.length)

  return (
    <div className="min-h-screen bg-cream-50 pb-28 text-slate-800">
      {/* header */}
      <header className="relative overflow-hidden px-5 pb-6 pt-7 text-white" style={{ background: `linear-gradient(135deg, ${brand}, #0F1F4A)` }}>
        <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/10" />
        <div className="relative flex items-center gap-3">
          {menu.cafe.logo_url ? <img src={menu.cafe.logo_url} alt="" className="h-14 w-14 rounded-2xl bg-white object-contain p-1" /> : <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/15 text-2xl">☕</span>}
          <div className="min-w-0"><h1 className="truncate text-xl font-extrabold">{menu.cafe.name}</h1><p className="truncate text-sm text-white/75">{[menu.cafe.address, menu.cafe.city].filter(Boolean).join(', ')}</p></div>
        </div>
        <div className="relative mt-4 inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1.5 text-sm font-semibold backdrop-blur">{menu.table.kind === 'takeaway' ? '🥡 Takeaway order' : `🪑 Table ${menu.table.label}`}</div>
      </header>

      {!menu.cafe.accepting && <div className="mx-4 mt-4 rounded-2xl bg-amber-100 p-3 text-center text-sm font-medium text-amber-900">Online ordering is paused right now. Please order at the counter.</div>}
      {recent.length > 0 && (
        <button onClick={() => nav(`/o/${recent[0].tracking}`)} className="mx-4 mt-4 flex w-[calc(100%-2rem)] items-center justify-between rounded-2xl border border-coffee-500/20 bg-white px-4 py-3 text-left shadow-sm">
          <span className="text-sm"><b>Your order #{recent[0].no}</b><span className="block text-slate-500">Track status · ask for bill · pay</span></span><ChevronRight className="h-5 w-5 text-coffee-600" />
        </button>
      )}

      {/* search + categories */}
      <div className="sticky top-0 z-10 bg-cream-50/95 px-4 pb-2 pt-3 backdrop-blur">
        <div className="flex gap-2">
          <div className="relative flex-1"><Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search coffee, snacks…" className="w-full rounded-2xl border border-cream-200 bg-white py-3 pl-10 pr-3 text-[15px] outline-none focus:border-coffee-500" /></div>
          <button onClick={() => setVegOnly(!vegOnly)} className={cx('flex items-center gap-1.5 rounded-2xl border px-3 text-sm font-semibold', vegOnly ? 'border-emerald-600 bg-emerald-50 text-emerald-700' : 'border-cream-200 bg-white')}><VegMark veg />Veg</button>
        </div>
        <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto">
          {groups.map((g) => (
            <button key={g.id} onClick={() => { setCat(g.id); sections.current[g.id]?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }}
              className={cx('shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition', cat === g.id ? 'text-white' : 'bg-white text-slate-700 shadow-sm')} style={cat === g.id ? { background: brand } : undefined}>{g.icon} {g.name}</button>
          ))}
        </div>
      </div>

      <main className="px-4">
        {featured.length > 0 && !q && (
          <section className="mt-3">
            <h2 className="mb-2 flex items-center gap-1.5 text-lg font-extrabold"><Star className="h-5 w-5 fill-amber-400 text-amber-400" />Bestsellers</h2>
            <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-2">
              {featured.map((i) => (
                <button key={i.id} onClick={() => tap(i)} className="w-40 shrink-0 overflow-hidden rounded-2xl bg-white text-left shadow-sm">
                  <div className="flex h-24 items-center justify-center bg-cream-100 text-4xl">{i.image_url ? <img src={i.image_url} alt="" className="h-full w-full object-cover" loading="lazy" /> : '☕'}</div>
                  <div className="p-2.5"><p className="line-clamp-1 text-sm font-bold">{i.name}</p><p className="text-sm font-semibold text-coffee-600">{inr(i.price)}</p></div>
                </button>
              ))}
            </div>
          </section>
        )}
        {groups.map((g) => (
          <section key={g.id} ref={(el) => { sections.current[g.id] = el }} className="scroll-mt-36 pt-4">
            <h2 className="mb-2 text-lg font-extrabold">{g.icon} {g.name}</h2>
            <div className="divide-y divide-cream-200 overflow-hidden rounded-3xl bg-white shadow-sm">
              {g.items.map((i) => {
                const n = qtyOf(i.id)
                return (
                  <div key={i.id} className={cx('flex gap-3 p-4', !i.available && 'opacity-50')}>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5"><VegMark veg={i.is_veg} />{i.is_featured && <span className="text-xs font-bold text-amber-600">★ Bestseller</span>}</div>
                      <p className="mt-1 font-bold leading-snug">{i.name}</p>
                      <p className="mt-0.5 font-semibold">{inr(i.variants[0]?.price ?? i.price)}{i.variants.length > 1 && <span className="text-xs font-normal text-slate-500"> onwards</span>}</p>
                      {i.description && <p className="mt-1 line-clamp-2 text-sm text-slate-500">{i.description}</p>}
                      <p className="mt-1 flex items-center gap-1 text-xs text-slate-400"><Clock className="h-3 w-3" />~{i.prep_minutes} min</p>
                    </div>
                    <div className="relative flex w-28 shrink-0 flex-col items-center">
                      <div className="flex h-24 w-28 items-center justify-center overflow-hidden rounded-2xl bg-cream-100 text-3xl">{i.image_url ? <img src={i.image_url} alt="" className="h-full w-full object-cover" loading="lazy" /> : '☕'}</div>
                      {!i.available ? <span className="-mt-4 rounded-xl bg-white px-3 py-1.5 text-xs font-bold text-slate-500 shadow">Sold out</span>
                        : n === 0 ? <button disabled={!menu.cafe.accepting} onClick={() => tap(i)} className="-mt-4 rounded-xl border bg-white px-6 py-1.5 text-sm font-extrabold shadow disabled:opacity-50" style={{ color: brand, borderColor: brand + '55' }}>ADD</button>
                        : <div className="-mt-4 flex items-center rounded-xl text-sm font-extrabold text-white shadow" style={{ background: brand }}><button onClick={() => minus(i)} className="px-2.5 py-1.5"><Minus className="h-4 w-4" /></button><span className="w-5 text-center">{n}</span><button onClick={() => tap(i)} className="px-2.5 py-1.5"><Plus className="h-4 w-4" /></button></div>}
                      {(i.variants.length > 0 || i.addons.length > 0) && i.available && <span className="mt-1 text-[10px] text-slate-400">customisable</span>}
                    </div>
                  </div>
                )
              })}
            </div>
          </section>
        ))}
        <p className="py-8 text-center text-xs text-slate-400">{menu.cafe.gst_registered ? (menu.cafe.prices_include_gst ? 'Prices include GST' : `GST ${Number(menu.cafe.gst_rate)}% extra`) : ''} · Powered by CafeFlow</p>
      </main>

      {count > 0 && (
        <button onClick={() => setCheckout(true)} className="fixed inset-x-4 bottom-4 z-20 flex items-center justify-between rounded-2xl px-5 py-4 font-bold text-white shadow-2xl animate-pop-in" style={{ background: brand }}>
          <span className="flex items-center gap-2"><ShoppingBag className="h-5 w-5" />{count} item{count > 1 ? 's' : ''} · {inr(total)}</span><span className="flex items-center">View cart<ChevronRight className="h-5 w-5" /></span>
        </button>
      )}

      {pick && <Customise item={pick} brand={brand} onClose={() => setPick(null)} onAdd={(v, a, n) => { add(pick, v, a, n); setPick(null) }} />}

      {checkout && (
        <Sheet onClose={() => setCheckout(false)} title="Your order">
          <div className="space-y-2">
            {cart.map((l) => (
              <div key={l.key} className="flex items-center gap-3">
                <VegMark veg={l.item.is_veg} />
                <div className="min-w-0 flex-1"><p className="truncate font-semibold">{l.item.name}{l.variant && <span className="font-normal text-slate-500"> · {l.variant.name}</span>}</p>{(l.addons.length > 0 || l.note) && <p className="truncate text-xs text-slate-500">{l.addons.map((a) => '+' + a.name).join(', ')} {l.note}</p>}</div>
                <div className="flex items-center rounded-lg border border-cream-200"><button className="p-1.5" onClick={() => change(l.key, -1)}><Minus className="h-3.5 w-3.5" /></button><span className="w-5 text-center text-sm font-bold">{l.qty}</span><button className="p-1.5" onClick={() => change(l.key, 1)}><Plus className="h-3.5 w-3.5" /></button></div>
                <span className="w-14 text-right text-sm font-bold">{inr(unit(l) * l.qty)}</span>
              </div>
            ))}
          </div>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Any request for the kitchen? (less sugar, no onion…)" className="mt-4 w-full rounded-2xl border border-cream-200 p-3 text-sm outline-none focus:border-coffee-500" rows={2} />
          <div className="mt-4 rounded-2xl bg-cream-100 p-4">
            <p className="mb-3 text-sm font-semibold">Your details (so we can call your name)</p>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" className="mb-2 w-full rounded-xl border border-cream-200 bg-white px-3 py-3 outline-none focus:border-coffee-500" autoComplete="name" />
            <input value={phone} onChange={(e) => setPhone(e.target.value.replace(/[^\d+ ]/g, ''))} placeholder="Mobile number" inputMode="tel" maxLength={14} className="w-full rounded-xl border border-cream-200 bg-white px-3 py-3 outline-none focus:border-coffee-500" autoComplete="tel" />
          </div>
          <div className="mt-4 flex justify-between text-lg font-extrabold"><span>Item total</span><span>{inr(total)}</span></div>
          <p className="text-xs text-slate-500">{menu.cafe.gst_registered && !menu.cafe.prices_include_gst ? `+ GST ${Number(menu.cafe.gst_rate)}% on the final bill. ` : ''}Pay at the end — cash or UPI.</p>
          <Button size="lg" className="mt-4 w-full !rounded-2xl !text-base" style={{ background: brand }} loading={busy} disabled={!menu.cafe.accepting} onClick={place}>Place order · {inr(total)}</Button>
        </Sheet>
      )}
    </div>
  )
}

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-30 bg-slate-900/50" onClick={onClose}>
      <div className="absolute inset-x-0 bottom-0 max-h-[90vh] overflow-y-auto rounded-t-[28px] bg-white p-5 pb-8 text-slate-800 animate-slide-up" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between"><h3 className="text-lg font-extrabold">{title}</h3><button onClick={onClose} className="rounded-full bg-slate-100 p-1.5"><X className="h-5 w-5" /></button></div>
        {children}
      </div>
    </div>
  )
}

function Customise({ item, brand, onClose, onAdd }: { item: PItem; brand: string; onClose: () => void; onAdd: (v: Line['variant'], a: Line['addons'], note?: string) => void }) {
  const [v, setV] = useState(item.variants[0]?.id ?? '')
  const [a, setA] = useState<string[]>([])
  const [note, setNote] = useState('')
  const variant = item.variants.find((x) => x.id === v)
  const addons = item.addons.filter((x) => a.includes(x.id))
  const price = Number(variant?.price ?? item.price) + addons.reduce((s, x) => s + Number(x.price), 0)
  return (
    <Sheet title={item.name} onClose={onClose}>
      {item.variants.length > 0 && <><p className="mb-2 text-sm font-bold">Choose size</p><div className="mb-4 space-y-2">{item.variants.map((x) => (
        <label key={x.id} className={cx('flex items-center gap-3 rounded-2xl border p-3', v === x.id ? 'border-coffee-500 bg-cream-50' : 'border-cream-200')}><input type="radio" checked={v === x.id} onChange={() => setV(x.id)} className="h-4 w-4 accent-coffee-600" /><span className="flex-1 font-medium">{x.name}</span><span className="font-semibold">{inr(x.price)}</span></label>
      ))}</div></>}
      {item.addons.length > 0 && <><p className="mb-2 text-sm font-bold">Add extra</p><div className="mb-4 space-y-2">{item.addons.map((x) => (
        <label key={x.id} className={cx('flex items-center gap-3 rounded-2xl border p-3', a.includes(x.id) ? 'border-coffee-500 bg-cream-50' : 'border-cream-200')}><input type="checkbox" checked={a.includes(x.id)} onChange={(e) => setA((s) => (e.target.checked ? [...s, x.id] : s.filter((i) => i !== x.id)))} className="h-4 w-4 accent-coffee-600" /><span className="flex-1 font-medium">{x.name}</span><span className="text-sm">+{inr(x.price)}</span></label>
      ))}</div></>}
      <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (optional)" className="w-full rounded-xl border border-cream-200 px-3 py-3 text-sm outline-none" />
      <Button size="lg" className="mt-4 w-full !rounded-2xl" style={{ background: brand }} onClick={() => onAdd(variant, addons, note || undefined)}>Add item · {inr(price)}</Button>
    </Sheet>
  )
}
