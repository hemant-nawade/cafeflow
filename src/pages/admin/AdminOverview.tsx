import { AlertTriangle, Building2, IndianRupee, LifeBuoy, TrendingUp } from 'lucide-react'
import { BarChart, Bars, Card, PageHeader, PageLoader, Stat } from '../../components/ui'
import { useAsync } from '../../lib/hooks'
import { rpc } from '../../lib/supabase'
import { dateTime, inr, tierLabel } from '../../lib/format'

interface Ov {
  cafes: number; pending: number; suspended: number; by_plan: Record<string, number>; by_tier: Record<string, number>; mrr: number
  revenue_6m: { month: string; amount: number }[]; signups_6m: { month: string; count: number }[]; failed_payments_30d: number; open_tickets: number
  recent_payments: { cafe: string | null; event: string; amount: number | null; created_at: string }[]
}

export default function AdminOverview() {
  const { data: d, loading } = useAsync(() => rpc<Ov>('admin_overview'), [])
  if (loading || !d) return <PageLoader />
  const paying = (d.by_plan.active ?? 0) + (d.by_plan.past_due ?? 0)
  return (
    <div>
      <PageHeader title="Company overview" subtitle="All cafes using CafeFlow" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Monthly recurring revenue" value={inr(d.mrr)} icon={<IndianRupee className="h-4 w-4" />} tone="green" sub={`${paying} paying cafes`} />
        <Stat label="Total cafes" value={d.cafes} icon={<Building2 className="h-4 w-4" />} sub={`${d.by_plan.trial ?? 0} on trial · ${d.pending} pending`} />
        <Stat label="Failed payments (30d)" value={d.failed_payments_30d} icon={<AlertTriangle className="h-4 w-4" />} tone={d.failed_payments_30d ? 'red' : 'violet'} sub={`${d.by_plan.past_due ?? 0} past due`} />
        <Stat label="Open tickets" value={d.open_tickets} icon={<LifeBuoy className="h-4 w-4" />} tone="amber" sub={`${d.suspended} suspended cafes`} />
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2"><h3 className="mb-4 flex items-center gap-2 font-bold"><TrendingUp className="h-4 w-4" />Subscription revenue (6 months)</h3><BarChart data={d.revenue_6m.map((m) => ({ label: m.month, value: Number(m.amount) }))} format={(n) => inr(n)} height={190} /></Card>
        <Card className="p-5"><h3 className="mb-4 font-bold">Plans</h3>
          <Bars rows={['gold', 'premium', 'diamond'].map((t) => ({ label: tierLabel[t], value: d.by_tier[t] ?? 0 }))} format={(n) => `${n} cafes`} />
          <div className="mt-5"><Bars rows={Object.entries(d.by_plan).map(([k, v]) => ({ label: k.replace('_', ' '), value: v }))} format={(n) => String(n)} /></div>
        </Card>
        <Card className="p-5"><h3 className="mb-4 font-bold">New signups</h3><BarChart data={d.signups_6m.map((m) => ({ label: m.month, value: m.count }))} height={150} /></Card>
        <Card className="p-5 lg:col-span-2">
          <h3 className="mb-3 font-bold">Recent subscription activity</h3>
          {d.recent_payments.length === 0 ? <p className="text-sm muted">Nothing yet.</p> : d.recent_payments.map((p, i) => (
            <div key={i} className="flex justify-between border-b border-slate-100 py-2 text-sm last:border-0 dark:border-white/5"><span><b>{p.cafe ?? '—'}</b> <span className="muted">{p.event}</span><span className="block text-xs muted">{dateTime(p.created_at)}</span></span>{p.amount ? <b>{inr(p.amount)}</b> : null}</div>
          ))}
        </Card>
      </div>
    </div>
  )
}
