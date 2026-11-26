import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Banknote, Check, ChefHat, Clock, Plus, Receipt, Smartphone, UtensilsCrossed } from 'lucide-react'
import { Button, Spinner, cx, useToast } from '../../components/ui'
import { UpiQR } from '../../components/BillView'
import { rpc } from '../../lib/supabase'
import { inr, inr2, timeOnly, upiLink } from '../../lib/format'
import { myOrders } from './CustomerMenu'

interface Status {
  order_no: number; status: string; table: string | null; order_type: string; subtotal: number; created_at: string; accepted_at: string | null; ready_at: string | null; served_at: string | null
  cancel_reason: string | null; bill_requested: boolean; eta_minutes: number | null
  cafe: { name: string; logo_url: string | null; phone: string | null }
  items: { name: string; variant: string | null; addons: { name: string }[]; qty: number; line_total: number }[]
  bill: { invoice_no: string; total: number; paid: number; payment_status: string; upi_id: string | null; upi_name: string } | null
}

const STEPS = [
  { key: 'new', label: 'Order sent', icon: Receipt },
  { key: 'accepted', label: 'Confirmed', icon: Check },
  { key: 'preparing', label: 'Preparing', icon: ChefHat },
  { key: 'ready', label: 'Ready', icon: UtensilsCrossed },
]
const rank: Record<string, number> = { new: 0, accepted: 1, preparing: 2, ready: 3, served: 4 }

export default function TrackOrder() {
  const { tracking = '' } = useParams()
  const toast = useToast()
  const [s, setS] = useState<Status | null>(null)
  const [missing, setMissing] = useState(false)
  const [pay, setPay] = useState<'upi' | 'cash' | null>(null)
  const tableToken = myOrders().find((o) => o.tracking === tracking)?.token

  const load = useCallback(() => rpc<Status | null>('order_status', { p_tracking: tracking }).then((r) => (r ? setS(r) : setMissing(true))).catch(() => {}), [tracking])
  useEffect(() => {
    load()
    const t = setInterval(() => document.visibilityState === 'visible' && load(), 6000)
    return () => clearInterval(t)
  }, [load])

  if (missing) return <div className="flex min-h-screen items-center justify-center bg-cream-50 p-8 text-center">Order not found.</div>
  if (!s) return <div className="flex min-h-screen items-center justify-center bg-cream-50"><Spinner className="h-8 w-8 text-coffee-600" /></div>

  const r = rank[s.status] ?? 0
  const due = s.bill ? Math.max(0, Number(s.bill.total) - Number(s.bill.paid)) : 0
  const cancelled = s.status === 'cancelled'
  const headline = cancelled ? 'Order cancelled' : s.status === 'new' ? 'Waiting for the cafe to confirm…' : s.status === 'accepted' ? 'Order confirmed!' : s.status === 'preparing' ? 'Your food is being prepared' : s.status === 'ready' ? 'Your order is ready! 🎉' : 'Enjoy your meal! 😊'

  async function askBill() {
    try { await rpc('request_bill', { p_tracking: tracking }); toast.success('The staff has been told. Your bill is coming.'); load() } catch (e) { toast.error((e as Error).message) }
  }

  return (
    <div className="min-h-screen bg-cream-50 pb-10 text-slate-800">
      <header className="bg-gradient-to-br from-navy-700 to-navy-900 px-5 pb-16 pt-6 text-white">
        <div className="flex items-center gap-3">
          {s.cafe.logo_url ? <img src={s.cafe.logo_url} alt="" className="h-11 w-11 rounded-xl bg-white object-contain p-1" /> : <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/15 text-xl">☕</span>}
          <div><p className="font-bold">{s.cafe.name}</p><p className="text-sm text-white/70">{s.order_type === 'takeaway' ? 'Takeaway' : `Table ${s.table}`} · Order #{s.order_no}</p></div>
        </div>
        <p className="mt-6 text-2xl font-extrabold leading-tight">{headline}</p>
        {!cancelled && s.status !== 'served' && s.status !== 'ready' && s.eta_minutes && r >= 1 && <p className="mt-1 flex items-center gap-1.5 text-sm text-white/80"><Clock className="h-4 w-4" />Usually ready in about {s.eta_minutes} min</p>}
      </header>

      <main className="-mt-10 space-y-4 px-4">
        {!cancelled && (
          <div className="rounded-3xl bg-white p-5 shadow-sm">
            <div className="flex items-start justify-between">
              {STEPS.map((st, i) => {
                const done = r >= i, active = r === i
                return (
                  <div key={st.key} className="relative flex flex-1 flex-col items-center text-center">
                    {i > 0 && <span className={cx('absolute right-1/2 top-5 h-1 w-full -translate-y-1/2 rounded', r >= i ? 'bg-emerald-500' : 'bg-slate-200')} />}
                    <span className={cx('relative z-10 flex h-10 w-10 items-center justify-center rounded-full', done ? 'bg-emerald-500 text-white' : 'bg-slate-100 text-slate-400', active && 'animate-pulse2')}><st.icon className="h-5 w-5" /></span>
                    <span className={cx('mt-2 text-xs font-semibold', done ? 'text-slate-800' : 'text-slate-400')}>{st.label}</span>
                  </div>
                )
              })}
            </div>
            {s.status === 'new' && <p className="mt-4 rounded-xl bg-amber-50 p-3 text-center text-sm text-amber-800">The staff will confirm your order in a moment.</p>}
          </div>
        )}
        {cancelled && <div className="rounded-3xl bg-rose-50 p-5 text-center text-rose-800 shadow-sm"><p className="font-semibold">{s.cancel_reason || 'This order was cancelled by the cafe.'}</p><p className="mt-1 text-sm">Please speak to the staff{s.cafe.phone ? ` or call ${s.cafe.phone}` : ''}.</p></div>}

        <div className="rounded-3xl bg-white p-5 shadow-sm">
          <p className="mb-3 font-bold">Your items</p>
          {s.items.map((i, k) => <div key={k} className="flex justify-between py-1 text-sm"><span>{i.qty} × {i.name}{i.variant ? ` (${i.variant})` : ''}{i.addons?.length ? <span className="text-slate-500"> + {i.addons.map((a) => a.name).join(', ')}</span> : null}</span><span className="font-semibold">{inr(i.line_total)}</span></div>)}
          <div className="mt-2 flex justify-between border-t border-cream-200 pt-2 font-bold"><span>Item total</span><span>{inr(s.subtotal)}</span></div>
          <p className="mt-2 text-xs text-slate-400">Ordered at {timeOnly(s.created_at)}</p>
        </div>

        {/* bill & payment */}
        {!cancelled && (s.bill ? (
          <div className="rounded-3xl bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between"><p className="font-bold">Your bill</p><span className="text-xs text-slate-500">{s.bill.invoice_no}</span></div>
            {s.bill.payment_status === 'paid' ? (
              <div className="mt-3 rounded-2xl bg-emerald-50 p-4 text-center text-emerald-800"><Check className="mx-auto h-8 w-8" /><p className="mt-1 font-bold">Paid {inr2(s.bill.total)} — thank you!</p><p className="text-sm">Visit again ☕</p></div>
            ) : (
              <>
                <p className="mt-1 text-3xl font-extrabold">{inr2(due)}</p>
                <p className="text-sm text-slate-500">Total {inr2(s.bill.total)}{Number(s.bill.paid) > 0 ? ` · paid ${inr2(s.bill.paid)}` : ''}</p>
                <p className="mb-2 mt-4 text-sm font-semibold">How would you like to pay?</p>
                <div className="grid grid-cols-2 gap-2">
                  {s.bill.upi_id && <button onClick={() => setPay('upi')} className={cx('flex flex-col items-center gap-1 rounded-2xl border p-4 font-semibold', pay === 'upi' ? 'border-navy-600 bg-navy-50' : 'border-cream-200')}><Smartphone className="h-6 w-6 text-navy-600" />UPI</button>}
                  <button onClick={() => setPay('cash')} className={cx('flex flex-col items-center gap-1 rounded-2xl border p-4 font-semibold', pay === 'cash' ? 'border-emerald-600 bg-emerald-50' : 'border-cream-200', !s.bill.upi_id && 'col-span-2')}><Banknote className="h-6 w-6 text-emerald-600" />Cash at counter</button>
                </div>
                {pay === 'upi' && s.bill.upi_id && (
                  <div className="mt-4 text-center">
                    <a href={upiLink(s.bill.upi_id, s.bill.upi_name, due, s.bill.invoice_no)} className="block rounded-2xl bg-navy-700 py-3.5 font-bold text-white">Pay {inr2(due)} with PhonePe / GPay / Paytm</a>
                    <p className="my-3 text-xs text-slate-500">or scan from another phone</p>
                    <UpiQR upiId={s.bill.upi_id} name={s.bill.upi_name} amount={due} note={s.bill.invoice_no} />
                    <p className="mt-2 text-xs text-slate-500">{s.bill.upi_id}</p>
                    <p className="mt-3 rounded-xl bg-amber-50 p-2.5 text-xs text-amber-800">After paying, show the payment screen to the staff. Your bill is marked paid once they confirm.</p>
                  </div>
                )}
                {pay === 'cash' && <p className="mt-4 rounded-2xl bg-emerald-50 p-4 text-center text-sm text-emerald-800">Please pay <b>{inr2(due)}</b> at the counter while leaving. Thank you!</p>}
              </>
            )}
          </div>
        ) : r >= 1 && (
          <div className="rounded-3xl bg-white p-5 text-center shadow-sm">
            {s.bill_requested ? <p className="font-semibold text-navy-700">✓ Bill requested. The staff will bring it shortly.</p>
              : <><p className="mb-3 text-sm text-slate-500">Done eating? Ask for the bill — pay by UPI or cash.</p><Button size="lg" className="w-full !rounded-2xl" onClick={askBill}><Receipt className="h-5 w-5" />Ask for bill</Button></>}
          </div>
        ))}

        {tableToken && !s.bill && !cancelled && <Link to={`/t/${tableToken}`} className="flex items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-coffee-500/30 py-4 font-bold text-coffee-700"><Plus className="h-5 w-5" />Order something more</Link>}
        <p className="pt-2 text-center text-xs text-slate-400">This page updates by itself · Powered by CafeFlow</p>
      </main>
    </div>
  )
}
