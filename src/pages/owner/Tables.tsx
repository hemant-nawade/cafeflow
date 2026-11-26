import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { Copy, Plus, Printer, QrCode, RefreshCw, Trash2 } from 'lucide-react'
import { Badge, Button, Card, Field, Input, Modal, PageHeader, PageLoader, Toggle, useToast } from '../../components/ui'
import { useCafe } from '../../lib/session'
import { useAsync } from '../../lib/hooks'
import { friendly, supabase } from '../../lib/supabase'
import { printTableQRs } from '../../lib/print'
import type { Table } from '../../lib/types'

const origin = () => window.location.origin

function QRImg({ token }: { token: string }) {
  const [src, setSrc] = useState('')
  useEffect(() => { QRCode.toDataURL(`${origin()}/t/${token}`, { margin: 1, width: 240, color: { dark: '#0F1F4A' } }).then(setSrc) }, [token])
  return src ? <img src={src} alt="QR" className="h-28 w-28 rounded-lg bg-white p-1" /> : <div className="h-28 w-28" />
}

export default function Tables() {
  const { cafe, limits } = useCafe()
  const toast = useToast()
  const [adding, setAdding] = useState(false)
  const [label, setLabel] = useState('')
  const [seats, setSeats] = useState('4')
  const [bulk, setBulk] = useState('')
  const { data, loading, reload } = useAsync(async () => {
    const { data } = await supabase.from('cafe_tables').select('*').eq('cafe_id', cafe.id).order('kind').order('sort').order('label')
    return (data ?? []) as Table[]
  }, [cafe.id])
  if (loading || !data) return <PageLoader />
  const dineIn = data.filter((t) => t.kind === 'dine_in')

  async function add() {
    const labels = bulk ? Array.from({ length: Number(bulk) }, (_, i) => `T${dineIn.length + i + 1}`) : [label.trim()]
    if (!labels[0]) return toast.error('Enter a table name')
    const rows = labels.map((l, i) => ({ cafe_id: cafe.id, label: l, seats: Number(seats || 4), sort: dineIn.length + i + 1 }))
    for (const r of rows) { const { error } = await supabase.from('cafe_tables').insert(r); if (error) { toast.error(friendly(error)); break } }
    setAdding(false); setLabel(''); setBulk(''); reload()
  }
  async function regenerate(t: Table) {
    if (!confirm(`Make a new QR for ${t.label}? The old printed QR will stop working.`)) return
    const token = Array.from(crypto.getRandomValues(new Uint8Array(12))).map((b) => b.toString(16).padStart(2, '0')).join('')
    const { error } = await supabase.from('cafe_tables').update({ qr_token: token }).eq('id', t.id)
    if (error) toast.error(friendly(error)); else { toast.success('New QR created — print it again'); reload() }
  }
  async function toggle(t: Table) {
    const { error } = await supabase.from('cafe_tables').update({ is_active: !t.is_active }).eq('id', t.id)
    if (error) toast.error(friendly(error)); else reload()
  }
  async function remove(t: Table) {
    if (!confirm(`Delete ${t.label}?`)) return
    const { error } = await supabase.from('cafe_tables').delete().eq('id', t.id)
    if (error) toast.error(friendly(error)); else reload()
  }

  return (
    <div>
      <PageHeader title="Tables & QR codes" subtitle={`${dineIn.length} of ${limits.tables} tables on your plan · each table has its own secret QR`}
        actions={<><Button variant="secondary" onClick={() => printTableQRs(cafe.name, data.filter((t) => t.is_active), origin())}><Printer className="h-4 w-4" />Print all QR</Button><Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" />Add table</Button></>} />
      <Card className="mb-4 flex items-start gap-3 p-4 text-sm">
        <QrCode className="mt-0.5 h-5 w-5 shrink-0 text-navy-600" />
        <p className="muted">Customers scan the QR on their table, enter name & mobile, and order. Orders wait for your staff to <b>Accept</b> — so nobody can order from home. If a QR is misused, tap <b>New QR</b> to cancel the old one.</p>
      </Card>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {data.map((t) => (
          <Card key={t.id} className={t.is_active ? 'p-4' : 'p-4 opacity-60'}>
            <div className="flex items-start justify-between">
              <div><p className="text-xl font-extrabold">{t.kind === 'takeaway' ? '🥡 Takeaway' : t.label}</p><p className="text-xs muted">{t.kind === 'takeaway' ? 'Counter / parcel QR' : `${t.seats} seats`}</p></div>
              {!t.is_active && <Badge>Off</Badge>}
            </div>
            <div className="my-3 flex justify-center"><QRImg token={t.qr_token} /></div>
            <div className="flex flex-wrap items-center gap-1">
              <Button size="sm" variant="ghost" onClick={() => printTableQRs(cafe.name, [t], origin())}><Printer className="h-4 w-4" /></Button>
              <Button size="sm" variant="ghost" onClick={() => { navigator.clipboard.writeText(`${origin()}/t/${t.qr_token}`); toast.success('Link copied') }}><Copy className="h-4 w-4" /></Button>
              <Button size="sm" variant="ghost" onClick={() => regenerate(t)}><RefreshCw className="h-4 w-4" />New QR</Button>
              <span className="flex-1" />
              <Toggle checked={t.is_active} onChange={() => toggle(t)} />
              {t.kind === 'dine_in' && <Button size="sm" variant="ghost" className="text-rose-600" onClick={() => remove(t)}><Trash2 className="h-4 w-4" /></Button>}
            </div>
          </Card>
        ))}
      </div>
      <Modal open={adding} onClose={() => setAdding(false)} title="Add table" footer={<Button onClick={add}>Add</Button>}>
        <div className="space-y-4">
          <Field label="Table name" hint="e.g. T9, Window 1, Rooftop 2"><Input value={label} onChange={(e) => setLabel(e.target.value)} disabled={Boolean(bulk)} /></Field>
          <Field label="…or add many at once" hint="Adds T1, T2… continuing your numbering"><Input type="number" min={1} max={30} value={bulk} onChange={(e) => setBulk(e.target.value)} placeholder="How many?" /></Field>
          <Field label="Seats"><Input type="number" value={seats} onChange={(e) => setSeats(e.target.value)} /></Field>
        </div>
      </Modal>
    </div>
  )
}
