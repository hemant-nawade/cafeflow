import { useState } from 'react'
import { Plus, Trash2, Wallet } from 'lucide-react'
import { Button, Card, Empty, Field, Input, Modal, PageHeader, PageLoader, Select, useToast } from '../../components/ui'
import { useCafe } from '../../lib/session'
import { useAsync } from '../../lib/hooks'
import { friendly, supabase } from '../../lib/supabase'
import { dateOnly, daysAgoIST, inr, todayIST } from '../../lib/format'

const CATS = ['ingredients', 'rent', 'salary', 'electricity', 'gas', 'maintenance', 'marketing', 'other']
interface Exp { id: string; category: string; amount: number; spent_on: string; note: string | null }

export default function Expenses() {
  const { cafe } = useCafe()
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [f, setF] = useState({ category: 'ingredients', amount: '', spent_on: todayIST(), note: '' })
  const { data, loading, reload } = useAsync(async () => {
    const { data } = await supabase.from('expenses').select('*').eq('cafe_id', cafe.id).gte('spent_on', daysAgoIST(90)).order('spent_on', { ascending: false })
    return (data ?? []) as Exp[]
  }, [cafe.id])
  if (loading || !data) return <PageLoader />
  const month = todayIST().slice(0, 7)
  const thisMonth = data.filter((e) => e.spent_on.startsWith(month)).reduce((s, e) => s + Number(e.amount), 0)

  async function save() {
    if (!(Number(f.amount) > 0)) return toast.error('Enter amount')
    const { error } = await supabase.from('expenses').insert({ cafe_id: cafe.id, ...f, amount: Number(f.amount), note: f.note || null })
    if (error) toast.error(friendly(error)); else { setOpen(false); setF({ ...f, amount: '', note: '' }); reload() }
  }
  async function remove(id: string) {
    if (!confirm('Delete this expense?')) return
    const { error } = await supabase.from('expenses').delete().eq('id', id)
    if (error) toast.error(friendly(error)); else reload()
  }
  return (
    <div>
      <PageHeader title="Expenses" subtitle={`This month: ${inr(thisMonth)} · used for profit in Reports`} actions={<Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" />Add expense</Button>} />
      {data.length === 0 ? <Card><Empty icon={<Wallet className="h-6 w-6" />} title="No expenses yet" text="Add milk, rent, salary etc. to see your real profit." /></Card> : (
        <Card className="overflow-hidden">
          {data.map((e) => (
            <div key={e.id} className="flex items-center gap-3 border-b border-slate-100 px-4 py-3 last:border-0 dark:border-white/5">
              <div className="flex-1"><p className="font-semibold capitalize">{e.category}</p><p className="text-sm muted">{dateOnly(e.spent_on)}{e.note ? ' · ' + e.note : ''}</p></div>
              <span className="font-bold tabular">{inr(e.amount)}</span>
              <button onClick={() => remove(e.id)} className="p-1.5 text-slate-400 hover:text-rose-500"><Trash2 className="h-4 w-4" /></button>
            </div>
          ))}
        </Card>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title="Add expense" footer={<Button onClick={save}>Save</Button>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Type"><Select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{CATS.map((c) => <option key={c} value={c} className="capitalize">{c[0].toUpperCase() + c.slice(1)}</option>)}</Select></Field>
          <Field label="Amount ₹"><Input autoFocus type="number" inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
          <Field label="Date"><Input type="date" value={f.spent_on} max={todayIST()} onChange={(e) => setF({ ...f, spent_on: e.target.value })} /></Field>
          <Field label="Note"><Input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="e.g. 20L milk" /></Field>
        </div>
      </Modal>
    </div>
  )
}
