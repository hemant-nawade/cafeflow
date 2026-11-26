import { useState } from 'react'
import { Download, Search, Users } from 'lucide-react'
import { Badge, Button, Card, Empty, Input, PageHeader, PageLoader } from '../../components/ui'
import { useCafe } from '../../lib/session'
import { useAsync } from '../../lib/hooks'
import { supabase } from '../../lib/supabase'
import { dateOnly, inr } from '../../lib/format'
import { downloadCSV } from './Bills'

interface Customer { id: string; name: string | null; phone: string; visits: number; total_spent: number; last_visit: string | null; created_at: string }

export default function Customers() {
  const { cafe, limits } = useCafe()
  const [q, setQ] = useState('')
  const { data, loading } = useAsync(async () => {
    const { data } = await supabase.from('customers').select('*').eq('cafe_id', cafe.id).order('total_spent', { ascending: false }).limit(2000)
    return (data ?? []) as Customer[]
  }, [cafe.id])
  if (loading || !data) return <PageLoader />
  const list = data.filter((c) => !q || c.phone.includes(q) || (c.name ?? '').toLowerCase().includes(q.toLowerCase()))
  const regulars = data.filter((c) => c.visits >= 3).length

  return (
    <div>
      <PageHeader title="Customers" subtitle={`${data.length} customers · ${regulars} regulars (3+ visits)`}
        actions={limits.customer_analytics && <Button variant="secondary" onClick={() => downloadCSV('customers.csv', [['Name', 'Phone', 'Visits', 'Total spent', 'Last visit'], ...data.map((c) => [c.name, c.phone, c.visits, c.total_spent, c.last_visit ? dateOnly(c.last_visit) : ''])])}><Download className="h-4 w-4" />Export</Button>} />
      <div className="relative mb-4"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><Input className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or mobile" /></div>
      {!limits.customer_analytics && <Card className="mb-4 p-4 text-sm">Visit history, top customers and export are on <b>Premium</b> and <b>Diamond</b>.</Card>}
      {list.length === 0 ? <Card><Empty icon={<Users className="h-6 w-6" />} title="No customers yet" text="Customers are saved automatically when they order by QR or you add a mobile number on a bill." /></Card> : (
        <Card className="overflow-hidden">
          {list.slice(0, 300).map((c, i) => (
            <div key={c.id} className="flex items-center gap-3 border-b border-slate-100 px-4 py-3 last:border-0 dark:border-white/5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-navy-50 text-sm font-bold text-navy-700 dark:bg-white/10 dark:text-navy-200">{(c.name ?? '?')[0]?.toUpperCase()}</span>
              <div className="min-w-0 flex-1"><p className="truncate font-semibold">{c.name ?? 'Guest'} {i < 3 && !q && c.visits > 0 && <Badge color="amber">Top</Badge>}</p><a href={`tel:${c.phone}`} className="text-sm muted">{c.phone}</a></div>
              {limits.customer_analytics && <div className="text-right text-sm"><p className="font-bold tabular">{inr(c.total_spent)}</p><p className="text-xs muted">{c.visits} visit{c.visits === 1 ? '' : 's'}{c.last_visit ? ' · ' + dateOnly(c.last_visit) : ''}</p></div>}
            </div>
          ))}
        </Card>
      )}
    </div>
  )
}
