import { useState } from 'react'
import { Copy, KeyRound, Plus, Trash2, UserCog } from 'lucide-react'
import { Badge, Button, Card, Field, Input, Modal, PageHeader, PageLoader, Select, Toggle, useToast } from '../../components/ui'
import { useCafe } from '../../lib/session'
import { useAsync } from '../../lib/hooks'
import { friendly, rpc, supabase } from '../../lib/supabase'
import { dateOnly, roleLabel } from '../../lib/format'

interface StaffRow { id: string; user_id: string; role: string; name: string | null; is_active: boolean; created_at: string }
interface Invite { code: string; role: string; name: string | null; expires_at: string; used_by: string | null }

const ROLE_HELP: Record<string, string> = {
  manager: 'Everything except billing plan & adding managers',
  cashier: 'POS, bills, payments, live orders, customers',
  kitchen: 'Kitchen screen + mark items sold out',
  waiter: 'Accept QR orders and mark them served',
}

export default function Staff() {
  const { cafe, role, limits } = useCafe()
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [newRole, setNewRole] = useState('cashier')
  const [name, setName] = useState('')
  const [code, setCode] = useState<string | null>(null)
  const { data, loading, reload } = useAsync(async () => {
    const [s, i] = await Promise.all([
      supabase.from('cafe_staff').select('*').eq('cafe_id', cafe.id).order('created_at'),
      supabase.from('staff_invites').select('*').eq('cafe_id', cafe.id).is('used_by', null).gt('expires_at', new Date().toISOString()).order('created_at', { ascending: false }),
    ])
    return { staff: (s.data ?? []) as StaffRow[], invites: (i.data ?? []) as Invite[] }
  }, [cafe.id])
  if (loading || !data) return <PageLoader />
  const used = data.staff.filter((s) => s.role !== 'owner' && s.is_active).length

  async function invite() {
    try { setCode(await rpc<string>('create_staff_invite', { p_cafe: cafe.id, p_role: newRole, p_name: name })); reload() }
    catch (e) { toast.error((e as Error).message) }
  }
  async function update(s: StaffRow, patch: Partial<StaffRow>) {
    const { error } = await supabase.from('cafe_staff').update(patch).eq('id', s.id)
    if (error) toast.error(friendly(error)); else reload()
  }
  async function remove(s: StaffRow) {
    if (!confirm(`Remove ${s.name ?? 'this staff member'} from ${cafe.name}?`)) return
    const { error } = await supabase.from('cafe_staff').delete().eq('id', s.id)
    if (error) toast.error(friendly(error)); else reload()
  }
  const share = (c: string) => `Join ${cafe.name} on CafeFlow:\n1. Open ${window.location.origin}/login?mode=signup\n2. Sign up with your email\n3. Choose "I'm staff" and enter code: ${c}`

  return (
    <div>
      <PageHeader title="Staff" subtitle={`${used} of ${limits.staff >= 1000 ? 'unlimited' : limits.staff} staff accounts used`} actions={<Button onClick={() => { setOpen(true); setCode(null); setName('') }}><Plus className="h-4 w-4" />Invite staff</Button>} />
      <Card className="overflow-hidden">
        {data.staff.map((s) => (
          <div key={s.id} className="flex flex-wrap items-center gap-3 border-b border-slate-100 px-4 py-3 last:border-0 dark:border-white/5">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-navy-50 font-bold text-navy-700 dark:bg-white/10 dark:text-navy-200"><UserCog className="h-5 w-5" /></span>
            <div className="min-w-0 flex-1"><p className="font-semibold">{s.name ?? 'Staff'} {!s.is_active && <Badge>Disabled</Badge>}</p><p className="text-xs muted">Joined {dateOnly(s.created_at)}</p></div>
            {s.role === 'owner' || role !== 'owner' ? <Badge color="blue">{roleLabel[s.role]}</Badge> : (
              <>
                <Select value={s.role} onChange={(e) => update(s, { role: e.target.value })} className="h-9 w-auto py-1 text-sm">{['manager', 'cashier', 'kitchen', 'waiter'].map((r) => <option key={r} value={r}>{roleLabel[r]}</option>)}</Select>
                <Toggle checked={s.is_active} onChange={(v) => update(s, { is_active: v })} />
                <button onClick={() => remove(s)} className="p-1.5 text-slate-400 hover:text-rose-500"><Trash2 className="h-4 w-4" /></button>
              </>
            )}
          </div>
        ))}
      </Card>
      {data.invites.length > 0 && (
        <>
          <h3 className="mb-2 mt-6 font-bold">Pending invite codes</h3>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {data.invites.map((i) => (
              <Card key={i.code} className="flex items-center gap-3 p-3">
                <KeyRound className="h-5 w-5 text-navy-500" />
                <div className="flex-1"><p className="font-mono text-lg font-bold tracking-widest">{i.code}</p><p className="text-xs muted">{roleLabel[i.role]}{i.name ? ' · ' + i.name : ''} · till {dateOnly(i.expires_at)}</p></div>
                <button onClick={() => { navigator.clipboard.writeText(share(i.code)); toast.success('Copied') }} className="p-1.5 text-slate-500"><Copy className="h-4 w-4" /></button>
                <button onClick={async () => { await supabase.from('staff_invites').delete().eq('code', i.code); reload() }} className="p-1.5 text-slate-400 hover:text-rose-500"><Trash2 className="h-4 w-4" /></button>
              </Card>
            ))}
          </div>
        </>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title="Invite staff" footer={!code && <Button onClick={invite}>Create invite code</Button>}>
        {code ? (
          <div className="text-center">
            <p className="text-sm muted">Share this code. It works once and expires in 7 days.</p>
            <p className="my-4 font-mono text-4xl font-extrabold tracking-[.3em] text-navy-700 dark:text-navy-200">{code}</p>
            <div className="flex justify-center gap-2">
              <Button variant="secondary" onClick={() => { navigator.clipboard.writeText(share(code)); toast.success('Copied') }}><Copy className="h-4 w-4" />Copy message</Button>
              <Button onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(share(code))}`, '_blank')}>Send on WhatsApp</Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <Field label="Name"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Ravi" /></Field>
            <Field label="Role" hint={ROLE_HELP[newRole]}><Select value={newRole} onChange={(e) => setNewRole(e.target.value)}>{(role === 'owner' ? ['manager', 'cashier', 'kitchen', 'waiter'] : ['cashier', 'kitchen', 'waiter']).map((r) => <option key={r} value={r}>{roleLabel[r]}</option>)}</Select></Field>
          </div>
        )}
      </Modal>
    </div>
  )
}
