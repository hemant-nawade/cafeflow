import { useMemo, useState } from 'react'
import { BellRing, ChefHat, ClipboardList, Receipt, Volume2, VolumeX } from 'lucide-react'
import { Badge, Button, Card, Empty, Field, Input, Modal, PageHeader, PageLoader, Segmented, Toggle, useToast } from '../../components/ui'
import OrderCard from '../../components/OrderCard'
import BillModal from '../../components/BillView'
import { useCafe } from '../../lib/session'
import { useLiveOrders } from '../../lib/hooks'
import { rpc } from '../../lib/supabase'
import { inr } from '../../lib/format'
import type { Order } from '../../lib/types'

type Group = { key: string; label: string; orders: Order[]; total: number; requested: boolean; type: string }

export default function Orders() {
  const { cafe, role } = useCafe()
  const [sound, setSound] = useState(() => localStorage.getItem('cf-sound') !== '0')
  const [autoKot, setAutoKot] = useState(() => localStorage.getItem('cf-autokot') === '1')
  const { orders, loading, reload } = useLiveOrders(cafe.id, { sound })
  const [tab, setTab] = useState<'live' | 'tables' | 'done'>('live')
  const [billFor, setBillFor] = useState<Group | null>(null)
  const [billId, setBillId] = useState<string | null>(null)
  const canBill = ['owner', 'manager', 'cashier'].includes(role)

  const fresh = orders.filter((o) => o.status === 'new')
  const kitchen = orders.filter((o) => o.status === 'accepted' || o.status === 'preparing')
  const ready = orders.filter((o) => o.status === 'ready')
  const done = orders.filter((o) => o.status === 'served' || o.status === 'cancelled').reverse()

  const groups = useMemo(() => {
    const m = new Map<string, Group>()
    for (const o of orders) {
      if (o.status === 'new' || o.status === 'cancelled' || o.bill_id) continue
      const key = o.table_id ?? 'counter-' + o.id
      const g = m.get(key) ?? { key, label: o.table_label ?? 'Counter', orders: [], total: 0, requested: false, type: o.order_type }
      g.orders.push(o); g.total += Number(o.subtotal); g.requested ||= o.bill_requested
      m.set(key, g)
    }
    return [...m.values()].sort((a, b) => Number(b.requested) - Number(a.requested))
  }, [orders])

  if (loading) return <PageLoader />

  const col = (title: string, icon: React.ReactNode, list: Order[], empty: string) => (
    <div className="min-w-0">
      <div className="mb-2 flex items-center gap-2 px-1"><span className="font-bold">{title}</span><Badge color={list.length ? 'blue' : 'gray'}>{list.length}</Badge></div>
      <div className="space-y-3">{list.length ? list.map((o) => <OrderCard key={o.id} order={o} role={role} onChange={reload} />) : <Card className="border-dashed"><Empty icon={icon} title={empty} /></Card>}</div>
    </div>
  )

  return (
    <div>
      <PageHeader title="Live orders" subtitle="QR orders appear here instantly. Accept them to send to the kitchen."
        actions={<>
          <Button variant="secondary" size="sm" onClick={() => { const v = !sound; setSound(v); localStorage.setItem('cf-sound', v ? '1' : '0') }}>{sound ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}{sound ? 'Sound on' : 'Muted'}</Button>
          <div className="hidden sm:block"><Toggle checked={autoKot} onChange={(v) => { setAutoKot(v); localStorage.setItem('cf-autokot', v ? '1' : '0') }} label="Auto-print KOT" /></div>
        </>} />
      <Segmented className="mb-4" value={tab} onChange={setTab} options={[
        { value: 'live', label: <>Orders {fresh.length > 0 && <span className="ml-1 rounded-full bg-rose-500 px-1.5 text-[11px] text-white">{fresh.length}</span>}</> },
        { value: 'tables', label: <>Tables & billing {groups.some((g) => g.requested) && <span className="ml-1 rounded-full bg-navy-600 px-1.5 text-[11px] text-white">!</span>}</> },
        { value: 'done', label: 'Completed' },
      ]} />

      {tab === 'live' && (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {col('New', <BellRing className="h-6 w-6" />, fresh, 'No new orders')}
          {col('In the kitchen', <ChefHat className="h-6 w-6" />, kitchen, 'Kitchen is clear')}
          {col('Ready to serve', <ClipboardList className="h-6 w-6" />, ready, 'Nothing waiting')}
        </div>
      )}

      {tab === 'tables' && (groups.length === 0 ? <Card><Empty icon={<Receipt className="h-6 w-6" />} title="No running tables" text="Accepted orders that are not billed yet show here, grouped by table." /></Card> : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {groups.map((g) => (
            <Card key={g.key} className={g.requested ? 'p-4 ring-2 ring-navy-500' : 'p-4'}>
              <div className="flex items-center justify-between">
                <span className="text-xl font-extrabold">{g.type === 'takeaway' ? '🥡 ' : ''}{g.label}</span>
                {g.requested && <Badge color="blue">Bill requested</Badge>}
              </div>
              <p className="mt-1 text-sm muted">{g.orders.length} order{g.orders.length > 1 ? 's' : ''} · {g.orders.reduce((n, o) => n + (o.order_items?.length ?? 0), 0)} items · {g.orders[0].customer_name ?? ''}</p>
              <ul className="mt-2 space-y-0.5 text-sm">
                {g.orders.flatMap((o) => o.order_items ?? []).slice(0, 6).map((i) => <li key={i.id} className="flex justify-between"><span className="truncate">{i.qty}× {i.name}</span><span className="tabular muted">{inr(i.line_total)}</span></li>)}
              </ul>
              <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 dark:border-white/10">
                <span className="text-lg font-bold tabular">{inr(g.total)}</span>
                {canBill ? <Button onClick={() => setBillFor(g)}><Receipt className="h-4 w-4" />Make bill</Button> : <span className="text-xs muted">Cashier will bill</span>}
              </div>
            </Card>
          ))}
        </div>
      ))}

      {tab === 'done' && (done.length === 0 ? <Card><Empty title="Nothing completed yet today" /></Card> : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{done.slice(0, 60).map((o) => <OrderCard key={o.id} order={o} role={role} onChange={reload} />)}</div>
      ))}

      <MakeBill group={billFor} cafeId={cafe.id} gst={cafe.gst_registered && cafe.gst_scheme === 'regular'} onClose={() => setBillFor(null)} onDone={(id) => { setBillFor(null); setBillId(id); reload() }} />
      <BillModal billId={billId} onClose={() => setBillId(null)} />
    </div>
  )
}

function MakeBill({ group, cafeId, gst, onClose, onDone }: { group: Group | null; cafeId: string; gst: boolean; onClose: () => void; onDone: (billId: string) => void }) {
  const [discount, setDiscount] = useState('')
  const [pct, setPct] = useState(false)
  const [gstin, setGstin] = useState('')
  const [interstate, setInterstate] = useState(false)
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  if (!group) return null
  const disc = pct ? Math.round(group.total * Number(discount || 0)) / 100 : Number(discount || 0)
  async function make() {
    setBusy(true)
    try {
      const r = await rpc<{ bill_id: string }>('bill_orders', { p_cafe: cafeId, p_order_ids: group!.orders.map((o) => o.id), p_discount: disc, p_customer_gstin: gstin || null, p_interstate: interstate, p_payments: [] })
      setDiscount(''); setGstin(''); setInterstate(false)
      onDone(r.bill_id)
    } catch (e) { toast.error((e as Error).message) } finally { setBusy(false) }
  }
  return (
    <Modal open onClose={onClose} title={`Bill · ${group.label}`} footer={<><Button variant="ghost" onClick={onClose}>Close</Button><Button loading={busy} onClick={make}>Create bill {inr(group.total - disc)}</Button></>}>
      <div className="space-y-4">
        <div className="rounded-xl bg-slate-50 p-3 text-sm dark:bg-white/5">
          {group.orders.flatMap((o) => o.order_items ?? []).map((i) => <div key={i.id} className="flex justify-between"><span>{i.qty}× {i.name}{i.variant ? ` (${i.variant})` : ''}</span><span className="tabular">{inr(i.line_total)}</span></div>)}
          <div className="mt-2 flex justify-between border-t border-slate-200 pt-2 font-bold dark:border-white/10"><span>Sub total</span><span>{inr(group.total)}</span></div>
        </div>
        <div className="grid grid-cols-[1fr_auto] items-end gap-2">
          <Field label="Discount"><Input type="number" inputMode="decimal" min={0} value={discount} onChange={(e) => setDiscount(e.target.value)} placeholder="0" /></Field>
          <Segmented value={pct ? 'p' : 'r'} onChange={(v) => setPct(v === 'p')} options={[{ value: 'r', label: '₹' }, { value: 'p', label: '%' }]} />
        </div>
        {gst && <>
          <Field label="Customer GSTIN (optional, for B2B)"><Input value={gstin} maxLength={15} onChange={(e) => setGstin(e.target.value.toUpperCase())} placeholder="Leave empty for walk-in" /></Field>
          <Toggle checked={interstate} onChange={setInterstate} label="Customer is from another state (charge IGST)" />
        </>}
        <p className="text-xs muted">After creating the bill you can take cash / UPI / card payment and print it.</p>
      </div>
    </Modal>
  )
}
