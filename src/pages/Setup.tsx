import { useState, type FormEvent } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { Coffee, KeyRound, LogOut, Store } from 'lucide-react'
import { Button, Card, Field, Input, Logo, Segmented, Select, Toggle, useToast } from '../components/ui'
import { rpc } from '../lib/supabase'
import { useSession } from '../lib/session'

const STATES = ['Andhra Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu & Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Tamil Nadu', 'Telangana', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal', 'Other']

export default function Setup() {
  const { memberships, reload, selectCafe, signOut, session, ready } = useSession()
  const [params] = useSearchParams()
  const [tab, setTab] = useState<'create' | 'join'>('create')
  const [busy, setBusy] = useState(false)
  const [f, setF] = useState({ name: '', owner_name: '', phone: '', city: '', state: 'Maharashtra', address: '', pincode: '', tables: '8', gst_registered: false, gst_scheme: 'regular', gstin: '', upi_id: '', starter_menu: true })
  const [code, setCode] = useState('')
  const [staffName, setStaffName] = useState('')
  const toast = useToast()
  const nav = useNavigate()
  const set = (k: keyof typeof f, v: unknown) => setF((x) => ({ ...x, [k]: v }))

  if (ready && memberships.length > 0 && !params.get('add')) return <Navigate to="/app" replace />

  async function create(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      const r = await rpc<{ cafe_id: string }>('register_cafe', { p: { ...f, tables: Number(f.tables), gstin: f.gstin.toUpperCase() } })
      selectCafe(r.cafe_id)
      await reload()
      toast.success('Your cafe is ready! 14-day free trial started.')
      nav('/app', { replace: true })
    } catch (err) { toast.error((err as Error).message) } finally { setBusy(false) }
  }
  async function join(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      const r = await rpc<{ cafe_id: string }>('join_cafe', { p_code: code.trim(), p_name: staffName })
      selectCafe(r.cafe_id)
      await reload()
      toast.success('You have joined the cafe')
      nav('/app', { replace: true })
    } catch (err) { toast.error((err as Error).message) } finally { setBusy(false) }
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-navy-50 to-white px-4 py-8 dark:from-navy-950 dark:to-navy-950">
      <div className="mx-auto max-w-2xl">
        <div className="flex items-center justify-between"><Logo /><button onClick={signOut} className="flex items-center gap-1 text-sm muted"><LogOut className="h-4 w-4" />Log out</button></div>
        <h1 className="mt-8 text-2xl font-bold tracking-tight">{memberships.length ? 'Add another outlet or join a cafe' : 'Set up your cafe'}</h1>
        <p className="mt-1 text-sm muted">Signed in as {session?.user.email}</p>
        <Segmented className="mt-5" value={tab} onChange={setTab} options={[{ value: 'create', label: <span className="flex items-center gap-1.5"><Store className="h-4 w-4" />I own a cafe</span> }, { value: 'join', label: <span className="flex items-center gap-1.5"><KeyRound className="h-4 w-4" />I'm staff</span> }]} />

        {tab === 'create' ? (
          <Card className="mt-4 p-5 sm:p-6">
            <form onSubmit={create} className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Cafe name *" className="sm:col-span-2"><Input required value={f.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Brew Haven" /></Field>
                <Field label="Owner name"><Input value={f.owner_name} onChange={(e) => set('owner_name', e.target.value)} /></Field>
                <Field label="Mobile number *"><Input required inputMode="numeric" maxLength={14} value={f.phone} onChange={(e) => set('phone', e.target.value)} placeholder="98XXXXXXXX" /></Field>
                <Field label="Address" className="sm:col-span-2"><Input value={f.address} onChange={(e) => set('address', e.target.value)} placeholder="Shop no, street, area" /></Field>
                <Field label="City"><Input value={f.city} onChange={(e) => set('city', e.target.value)} /></Field>
                <Field label="State"><Select value={f.state} onChange={(e) => set('state', e.target.value)}>{STATES.map((s) => <option key={s}>{s}</option>)}</Select></Field>
                <Field label="Pincode"><Input inputMode="numeric" maxLength={6} value={f.pincode} onChange={(e) => set('pincode', e.target.value)} /></Field>
                <Field label="How many tables?" hint="A QR code is created for each. Takeaway QR is extra."><Input type="number" min={0} max={30} value={f.tables} onChange={(e) => set('tables', e.target.value)} /></Field>
              </div>
              <div className="rounded-2xl border border-slate-200 p-4 dark:border-white/10">
                <Toggle checked={f.gst_registered} onChange={(v) => set('gst_registered', v)} label={<span><b>My cafe is GST registered</b><span className="block text-xs muted">Off = simple receipts without GST</span></span>} />
                {f.gst_registered && (
                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    <Field label="GSTIN *"><Input required value={f.gstin} maxLength={15} onChange={(e) => set('gstin', e.target.value.toUpperCase())} placeholder="27ABCDE1234F1Z5" className="uppercase" /></Field>
                    <Field label="GST scheme" hint="Restaurants usually charge 5% (regular)"><Select value={f.gst_scheme} onChange={(e) => set('gst_scheme', e.target.value)}><option value="regular">Regular (charge GST)</option><option value="composition">Composition (no GST on bill)</option></Select></Field>
                  </div>
                )}
              </div>
              <Field label="UPI ID for payments (optional)" hint="Shown as a QR on bills and on the customer's phone. You can add it later."><Input value={f.upi_id} onChange={(e) => set('upi_id', e.target.value.trim())} placeholder="yourcafe@okaxis" /></Field>
              <Toggle checked={f.starter_menu} onChange={(v) => set('starter_menu', v)} label="Add a starter menu (coffee, cold drinks, snacks) that I can edit" />
              <Button type="submit" size="lg" className="w-full" loading={busy}><Coffee className="h-5 w-5" />Create my cafe</Button>
            </form>
          </Card>
        ) : (
          <Card className="mt-4 p-5 sm:p-6">
            <form onSubmit={join} className="space-y-4">
              <p className="text-sm muted">Ask the cafe owner or manager to open <b>Staff → Invite</b> and share the 6-letter code with you.</p>
              <Field label="Invite code"><Input required value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={6} placeholder="AB12CD" className="text-center text-2xl font-bold tracking-[.4em] uppercase" /></Field>
              <Field label="Your name"><Input value={staffName} onChange={(e) => setStaffName(e.target.value)} /></Field>
              <Button type="submit" size="lg" className="w-full" loading={busy}>Join cafe</Button>
            </form>
          </Card>
        )}
      </div>
    </div>
  )
}
