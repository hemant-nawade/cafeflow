import { useEffect, useState } from 'react'
import { ChefHat, Maximize2, Minimize2, Volume2, VolumeX } from 'lucide-react'
import OrderCard from '../../components/OrderCard'
import { Badge, Button, PageLoader, cx } from '../../components/ui'
import { useCafe } from '../../lib/session'
import { useLiveOrders } from '../../lib/hooks'
import { timeOnly } from '../../lib/format'

export default function Kitchen() {
  const { cafe, role } = useCafe()
  const [sound, setSound] = useState(() => localStorage.getItem('cf-sound') !== '0')
  const [full, setFull] = useState(false)
  const [now, setNow] = useState(new Date())
  const { orders, loading, reload } = useLiveOrders(cafe.id, { sound })
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 15000); return () => clearInterval(t) }, [])
  useEffect(() => {
    const f = () => setFull(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', f)
    return () => document.removeEventListener('fullscreenchange', f)
  }, [])

  if (loading) return <PageLoader />
  const cols = [
    { key: 'new', title: 'New', list: orders.filter((o) => o.status === 'new'), tone: 'bg-rose-500' },
    { key: 'cook', title: 'To cook', list: orders.filter((o) => o.status === 'accepted' || o.status === 'preparing'), tone: 'bg-amber-500' },
    { key: 'ready', title: 'Ready', list: orders.filter((o) => o.status === 'ready'), tone: 'bg-emerald-500' },
  ]
  // item totals across everything that still needs cooking
  const totals = new Map<string, number>()
  for (const o of cols[1].list) for (const i of o.order_items ?? []) { const k = i.name + (i.variant ? ` (${i.variant})` : ''); totals.set(k, (totals.get(k) ?? 0) + i.qty) }

  return (
    <div className={cx('min-h-[calc(100vh-7rem)] rounded-3xl bg-navy-950 p-3 text-white sm:p-4', full && 'fixed inset-0 z-50 overflow-y-auto rounded-none')}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10"><ChefHat className="h-5 w-5" /></span><div><p className="text-lg font-bold">Kitchen display</p><p className="text-xs text-navy-200">{cafe.name} · {timeOnly(now)}</p></div></div>
        <div className="flex gap-2">
          <Button size="sm" variant="secondary" className="!border-white/15 !bg-white/10 !text-white" onClick={() => { const v = !sound; setSound(v); localStorage.setItem('cf-sound', v ? '1' : '0') }}>{sound ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}</Button>
          <Button size="sm" variant="secondary" className="!border-white/15 !bg-white/10 !text-white" onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())}>{full ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}Full screen</Button>
        </div>
      </div>
      {totals.size > 0 && (
        <div className="no-scrollbar mb-4 flex gap-2 overflow-x-auto">
          {[...totals.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => <span key={k} className="shrink-0 rounded-full bg-white/10 px-3 py-1 text-sm"><b className="text-amber-300">{v}×</b> {k}</span>)}
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-3">
        {cols.map((c) => (
          <div key={c.key}>
            <div className="mb-2 flex items-center gap-2"><span className={cx('h-2.5 w-2.5 rounded-full', c.tone)} /><span className="font-bold">{c.title}</span><Badge className="!bg-white/10 !text-white">{c.list.length}</Badge></div>
            <div className="space-y-3 text-slate-800 dark:text-slate-100">
              {c.list.length === 0 ? <div className="rounded-2xl border border-dashed border-white/15 py-10 text-center text-sm text-navy-200">Empty</div>
                : c.list.map((o) => <OrderCard key={o.id} order={o} role={role} onChange={reload} big />)}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
