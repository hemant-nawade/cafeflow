import { useState } from 'react'
import { LifeBuoy, Send } from 'lucide-react'
import { Badge, Button, Card, Empty, Field, Input, PageHeader, PageLoader, Select, Textarea, useToast } from '../../components/ui'
import { useCafe } from '../../lib/session'
import { useAsync } from '../../lib/hooks'
import { friendly, supabase } from '../../lib/supabase'
import { dateTime } from '../../lib/format'

interface Ticket { id: string; subject: string; message: string; status: string; priority: string; admin_reply: string | null; created_at: string }

export default function Support() {
  const { cafe } = useCafe()
  const toast = useToast()
  const [f, setF] = useState({ subject: '', message: '', priority: 'normal' })
  const [busy, setBusy] = useState(false)
  const { data, loading, reload } = useAsync(async () => {
    const [t, s] = await Promise.all([
      supabase.from('support_tickets').select('*').eq('cafe_id', cafe.id).order('created_at', { ascending: false }),
      supabase.from('platform_settings').select('key,value').in('key', ['support_email', 'support_phone']),
    ])
    const contact = Object.fromEntries((s.data ?? []).map((r: { key: string; value: unknown }) => [r.key, String(r.value ?? '')]))
    return { tickets: (t.data ?? []) as Ticket[], contact }
  }, [cafe.id])
  if (loading || !data) return <PageLoader />

  async function send() {
    if (!f.subject.trim() || !f.message.trim()) return toast.error('Write a subject and message')
    setBusy(true)
    const { error } = await supabase.from('support_tickets').insert({ cafe_id: cafe.id, ...f })
    setBusy(false)
    if (error) toast.error(friendly(error)); else { toast.success('Sent! We will reply here.'); setF({ subject: '', message: '', priority: 'normal' }); reload() }
  }
  const color = { open: 'amber', in_progress: 'blue', resolved: 'green' } as Record<string, string>

  return (
    <div className="max-w-3xl">
      <PageHeader title="Help & support" subtitle={[data.contact.support_email, data.contact.support_phone].filter(Boolean).join(' · ') || 'Raise a ticket and the CafeFlow team will reply here.'} />
      <Card className="mb-6 space-y-4 p-5">
        <div className="grid gap-4 sm:grid-cols-[1fr_160px]"><Field label="Subject"><Input value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} placeholder="e.g. Printer not printing" /></Field><Field label="Priority"><Select value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value })}><option value="normal">Normal</option><option value="high">Urgent</option></Select></Field></div>
        <Field label="Message"><Textarea value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} placeholder="Tell us what happened…" /></Field>
        <Button loading={busy} onClick={send}><Send className="h-4 w-4" />Send</Button>
      </Card>
      {data.tickets.length === 0 ? <Card><Empty icon={<LifeBuoy className="h-6 w-6" />} title="No tickets yet" /></Card> : data.tickets.map((t) => (
        <Card key={t.id} className="mb-3 p-4">
          <div className="flex flex-wrap items-center gap-2"><b>{t.subject}</b><Badge color={color[t.status]}>{t.status.replace('_', ' ')}</Badge>{t.priority === 'high' && <Badge color="red">Urgent</Badge>}<span className="ml-auto text-xs muted">{dateTime(t.created_at)}</span></div>
          <p className="mt-2 whitespace-pre-wrap text-sm">{t.message}</p>
          {t.admin_reply && <div className="mt-3 rounded-xl bg-navy-50 p-3 text-sm dark:bg-white/5"><p className="mb-1 text-xs font-semibold text-navy-700 dark:text-navy-200">CafeFlow team</p><p className="whitespace-pre-wrap">{t.admin_reply}</p></div>}
        </Card>
      ))}
    </div>
  )
}
