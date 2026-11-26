import { useState } from 'react'
import { Check, Clock, Printer, X } from 'lucide-react'
import { Badge, Button, Input, cx, useToast } from './ui'
import { rpc } from '../lib/supabase'
import { inr, minutesSince } from '../lib/format'
import { printKOT } from '../lib/print'
import type { Order, Role } from '../lib/types'

export const statusMeta: Record<Order['status'], { label: string; color: string }> = {
  new: { label: 'New', color: 'red' }, accepted: { label: 'Accepted', color: 'blue' }, preparing: { label: 'Preparing', color: 'amber' },
  ready: { label: 'Ready', color: 'green' }, served: { label: 'Served', color: 'gray' }, cancelled: { label: 'Cancelled', color: 'gray' },
}

export async function changeStatus(id: string, status: string, reason?: string) {
  return rpc('set_order_status', { p_order: id, p_status: status, p_reason: reason ?? null })
}

export default function OrderCard({ order, role, onChange, big }: { order: Order; role: Role; onChange: () => void; big?: boolean }) {
  const [busy, setBusy] = useState<string | null>(null)
  const [cancelling, setCancelling] = useState(false)
  const [reason, setReason] = useState('')
  const toast = useToast()
  const age = minutesSince(order.created_at)
  const late = order.status !== 'ready' && order.status !== 'served' && age >= 20

  async function go(status: string) {
    setBusy(status)
    try {
      await changeStatus(order.id, status, status === 'cancelled' ? reason || 'Cancelled by staff' : undefined)
      if (status === 'accepted' && role !== 'kitchen' && localStorage.getItem('cf-autokot') === '1') printKOT(order)
      onChange()
    } catch (e) { toast.error((e as Error).message) } finally { setBusy(null); setCancelling(false) }
  }
  const isK = role === 'kitchen' || role === 'owner' || role === 'manager'
  const canCancel = ['owner', 'manager', 'cashier'].includes(role)

  return (
    <div className={cx('card overflow-hidden animate-pop-in', order.status === 'new' && 'ring-2 ring-rose-400/70', late && 'ring-2 ring-amber-400')}>
      <div className={cx('flex items-center justify-between gap-2 px-4 py-2.5', order.status === 'new' ? 'bg-rose-50 dark:bg-rose-500/10' : order.status === 'ready' ? 'bg-emerald-50 dark:bg-emerald-500/10' : 'bg-slate-50 dark:bg-white/5')}>
        <div className="flex min-w-0 items-center gap-2">
          <span className={cx('font-extrabold', big ? 'text-2xl' : 'text-lg')}>{order.order_type === 'takeaway' ? '🥡' : ''} {order.table_label ?? 'Counter'}</span>
          <span className="text-sm font-semibold muted">#{order.order_no}</span>
        </div>
        <span className={cx('flex items-center gap-1 text-xs font-semibold', late ? 'text-amber-600' : 'muted')}><Clock className="h-3.5 w-3.5" />{age}m</span>
      </div>
      <div className="px-4 py-3">
        <div className="mb-2 flex flex-wrap items-center gap-1.5 text-xs">
          <Badge color={statusMeta[order.status].color}>{statusMeta[order.status].label}</Badge>
          {order.source === 'qr' ? <Badge color="violet">QR</Badge> : <Badge>Counter</Badge>}
          {order.customer_name && <span className="truncate muted">{order.customer_name} · {order.customer_phone}</span>}
        </div>
        <ul className={cx('space-y-1', big ? 'text-[17px]' : 'text-[15px]')}>
          {order.order_items?.map((i) => (
            <li key={i.id} className="flex gap-2">
              <b className="w-7 shrink-0 tabular">{i.qty}×</b>
              <span className="min-w-0">
                <span className="font-medium">{i.name}</span>{i.variant && <span className="muted"> ({i.variant})</span>}
                {i.addons?.length > 0 && <span className="block text-xs muted">+ {i.addons.map((a) => a.name).join(', ')}</span>}
                {i.note && <span className="block text-xs font-semibold text-amber-700 dark:text-amber-300">» {i.note}</span>}
              </span>
            </li>
          ))}
        </ul>
        {order.note && <p className="mt-2 rounded-lg bg-amber-50 px-2.5 py-1.5 text-sm font-medium text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">Note: {order.note}</p>}
        {!big && <p className="mt-2 text-right text-sm font-bold tabular">{inr(order.subtotal)}</p>}
      </div>
      {cancelling ? (
        <div className="flex gap-2 border-t border-slate-100 p-3 dark:border-white/10">
          <Input autoFocus value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (e.g. item finished)" className="h-10 py-1" />
          <Button variant="danger" loading={busy === 'cancelled'} onClick={() => go('cancelled')}>Cancel</Button>
          <Button variant="ghost" onClick={() => setCancelling(false)}><X className="h-4 w-4" /></Button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2 border-t border-slate-100 p-3 dark:border-white/10">
          {order.status === 'new' && <Button className="flex-1" variant="success" loading={busy === 'accepted'} onClick={() => go('accepted')}><Check className="h-4 w-4" />Accept</Button>}
          {order.status === 'accepted' && isK && <Button className="flex-1" variant="warm" loading={busy === 'preparing'} onClick={() => go('preparing')}>Start preparing</Button>}
          {(order.status === 'accepted' || order.status === 'preparing') && isK && <Button className="flex-1" variant="success" loading={busy === 'ready'} onClick={() => go('ready')}>Mark ready</Button>}
          {['accepted', 'preparing', 'ready'].includes(order.status) && role !== 'kitchen' && <Button className="flex-1" variant={order.status === 'ready' ? 'primary' : 'secondary'} loading={busy === 'served'} onClick={() => go('served')}>Served</Button>}
          {order.status !== 'new' && <Button variant="ghost" onClick={() => printKOT(order)} title="Print KOT"><Printer className="h-4 w-4" /></Button>}
          {canCancel && !order.bill_id && order.status !== 'served' && <Button variant="ghost" className="text-rose-600" onClick={() => setCancelling(true)} title="Cancel order"><X className="h-4 w-4" /></Button>}
        </div>
      )}
    </div>
  )
}
