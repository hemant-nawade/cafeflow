import { useState } from 'react'
import { Badge, Button, Card, Empty, PageHeader, PageLoader, Select, Textarea, useToast } from '../../components/ui'
import { useAsync } from '../../lib/hooks'
import { rpc } from '../../lib/supabase'
import { dateTime } from '../../lib/format'

interface T { id: string; cafe: string; subject: string; message: string; status: string; priority: string; admin_reply: string | null; created_at: string }

export default function AdminTickets() {
  const { data, loading, reload } = useAsync(() => rpc<T[]>('admin_tickets'), [])
  if (loading || !data) return <PageLoader />
  return (
    <div className="max-w-3xl">
      <PageHeader title="Support tickets" subtitle={`${data.filter((t) => t.status !== 'resolved').length} open`} />
      {data.length === 0 ? <Card><Empty title="No tickets" /></Card> : data.map((t) => <TicketRow key={t.id} t={t} onSaved={reload} />)}
    </div>
  )
}

function TicketRow({ t, onSaved }: { t: T; onSaved: () => void }) {
  const toast = useToast()
  const [reply, setReply] = useState(t.admin_reply ?? '')
  const [status, setStatus] = useState(t.status === 'open' ? 'resolved' : t.status)
  const [busy, setBusy] = useState(false)
  async function save() {
    setBusy(true)
    try { await rpc('admin_reply_ticket', { p_ticket: t.id, p_reply: reply, p_status: status }); toast.success('Reply saved'); onSaved() }
    catch (e) { toast.error((e as Error).message) } finally { setBusy(false) }
  }
  return (
    <Card className="mb-3 p-4">
      <div className="flex flex-wrap items-center gap-2"><b>{t.subject}</b><Badge color={t.status === 'resolved' ? 'green' : 'amber'}>{t.status}</Badge>{t.priority === 'high' && <Badge color="red">Urgent</Badge>}<span className="ml-auto text-xs muted">{t.cafe} · {dateTime(t.created_at)}</span></div>
      <p className="mt-2 whitespace-pre-wrap text-sm">{t.message}</p>
      <Textarea className="mt-3" value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Reply to the cafe…" />
      <div className="mt-2 flex gap-2"><Select className="w-auto" value={status} onChange={(e) => setStatus(e.target.value)}><option value="in_progress">In progress</option><option value="resolved">Resolved</option><option value="open">Open</option></Select><Button loading={busy} onClick={save}>Save reply</Button></div>
    </Card>
  )
}
