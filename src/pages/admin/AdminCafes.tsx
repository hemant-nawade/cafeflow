import { useState } from 'react'
import { Search } from 'lucide-react'
import { Badge, Button, Card, Field, Input, Modal, PageHeader, PageLoader, Select, useToast } from '../../components/ui'
import { useAsync } from '../../lib/hooks'
import { rpc } from '../../lib/supabase'
import { dateOnly, tierLabel } from '../../lib/format'

interface Row { id: string; name: string; slug: string; city: string | null; owner_name: string | null; owner_email: string | null; phone: string | null; plan: string; tier: string; billing_cycle: string | null; status: string; trial_ends_at: string | null; current_period_end: string | null; created_at: string; gst_registered: boolean; orders_30d: number }
const planColor: Record<string, string> = { trial: 'blue', active: 'green', past_due: 'amber', expired: 'red', cancelled: 'gray' }

export default function AdminCafes() {
  const toast = useToast()
  const [q, setQ] = useState('')
  const [search, setSearch] = useState('')
  const [sel, setSel] = useState<Row | null>(null)
  const [days, setDays] = useState('30')
  const [tier, setTier] = useState('gold')
  const [busy, setBusy] = useState(false)
  const { data, loading, reload } = useAsync(() => rpc<Row[]>('admin_cafes', { p_search: search || null }), [search])

  async function act(action: string) {
    if (!sel) return
    if (action === 'suspend' && !confirm(`Suspend ${sel.name}? Their staff and QR menu will stop working.`)) return
    setBusy(true)
    try { await rpc('admin_update_cafe', { p_cafe: sel.id, p_action: action, p_days: Number(days), p_tier: tier }); toast.success('Done'); setSel(null); reload() }
    catch (e) { toast.error((e as Error).message) } finally { setBusy(false) }
  }

  return (
    <div>
      <PageHeader title="Cafes" subtitle={`${data?.length ?? 0} cafes`} />
      <form onSubmit={(e) => { e.preventDefault(); setSearch(q) }} className="relative mb-4"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><Input className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, city or owner email — press Enter" /></form>
      {loading || !data ? <PageLoader /> : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-sm">
            <thead><tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wide muted dark:border-white/10"><th className="p-3">Cafe</th><th>Owner</th><th>Plan</th><th>Renews / ends</th><th>Orders 30d</th><th>Status</th><th /></tr></thead>
            <tbody>
              {data.map((c) => (
                <tr key={c.id} className="border-b border-slate-100 last:border-0 dark:border-white/5">
                  <td className="p-3"><b>{c.name}</b><span className="block text-xs muted">{c.city ?? '—'} · joined {dateOnly(c.created_at)}</span></td>
                  <td>{c.owner_name ?? '—'}<span className="block text-xs muted">{c.owner_email} · {c.phone}</span></td>
                  <td><Badge color={planColor[c.plan]}>{c.plan === 'trial' ? 'Trial' : `${tierLabel[c.tier]} · ${c.plan.replace('_', ' ')}`}</Badge></td>
                  <td className="text-xs">{c.plan === 'trial' ? c.trial_ends_at && dateOnly(c.trial_ends_at) : c.current_period_end ? dateOnly(c.current_period_end) : '—'}</td>
                  <td className="tabular">{c.orders_30d}</td>
                  <td><Badge color={c.status === 'active' ? 'green' : c.status === 'pending' ? 'amber' : 'red'}>{c.status}</Badge></td>
                  <td className="pr-3 text-right"><Button size="sm" variant="secondary" onClick={() => { setSel(c); setTier(c.tier) }}>Manage</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      <Modal open={Boolean(sel)} onClose={() => setSel(null)} title={sel?.name ?? ''}>
        {sel && (
          <div className="space-y-5">
            <div className="flex flex-wrap gap-2">
              {sel.status !== 'active' && <Button variant="success" loading={busy} onClick={() => act(sel.status === 'pending' ? 'approve' : 'activate')}>{sel.status === 'pending' ? 'Approve cafe' : 'Re-activate'}</Button>}
              {sel.status !== 'suspended' && <Button variant="danger" loading={busy} onClick={() => act('suspend')}>Suspend</Button>}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Days"><Input type="number" value={days} onChange={(e) => setDays(e.target.value)} /></Field>
              <Field label="Plan"><Select value={tier} onChange={(e) => setTier(e.target.value)}>{['gold', 'premium', 'diamond'].map((t) => <option key={t} value={t}>{tierLabel[t]}</option>)}</Select></Field>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" loading={busy} onClick={() => act('extend_trial')}>Extend trial by {days} days</Button>
              <Button loading={busy} onClick={() => act('grant')}>Give {tierLabel[tier]} for {days} days</Button>
              <Button variant="ghost" loading={busy} onClick={() => act('set_tier')}>Only change plan</Button>
            </div>
            <p className="text-xs muted">"Give" is for cafes that paid offline (cash / bank transfer) or a free gift. Every action is saved in the audit log.</p>
          </div>
        )}
      </Modal>
    </div>
  )
}
