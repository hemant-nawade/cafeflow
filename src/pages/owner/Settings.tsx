import { useState } from 'react'
import { Lock, Save } from 'lucide-react'
import { Button, Card, Field, Input, PageHeader, Segmented, Select, Textarea, Toggle, useToast } from '../../components/ui'
import { useCafe, useSession } from '../../lib/session'
import { friendly, supabase } from '../../lib/supabase'
import { getPaper, setPaper, type PaperSize } from '../../lib/print'
import type { Cafe } from '../../lib/types'

export default function Settings() {
  const { cafe, limits } = useCafe()
  const { reload } = useSession()
  const toast = useToast()
  const [f, setF] = useState<Cafe>(cafe)
  const [busy, setBusy] = useState(false)
  const [paper, setP] = useState<PaperSize>(getPaper())
  const set = <K extends keyof Cafe>(k: K, v: Cafe[K]) => setF((x) => ({ ...x, [k]: v }))

  async function save() {
    setBusy(true)
    const { error } = await supabase.from('cafes').update({
      name: f.name, owner_name: f.owner_name, phone: f.phone, email: f.email, address: f.address, city: f.city, state: f.state, pincode: f.pincode,
      gst_registered: f.gst_registered, gst_scheme: f.gst_scheme, gstin: f.gst_registered ? (f.gstin ?? '').toUpperCase() : null, gst_rate: Number(f.gst_rate),
      prices_include_gst: f.prices_include_gst, default_sac: f.default_sac, upi_id: f.upi_id || null, upi_name: f.upi_name || null, bill_footer: f.bill_footer || null,
      invoice_prefix: (f.invoice_prefix || 'INV').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) || 'INV', logo_url: f.logo_url, brand_color: f.brand_color,
    }).eq('id', cafe.id)
    setBusy(false)
    if (error) toast.error(friendly(error)); else { toast.success('Settings saved'); reload() }
  }
  async function uploadLogo(file: File) {
    const path = `${cafe.id}/logo-${Date.now()}.${file.name.split('.').pop() || 'png'}`
    const { error } = await supabase.storage.from('cafe-logos').upload(path, file, { upsert: true, contentType: file.type })
    if (error) return toast.error(friendly(error))
    set('logo_url', supabase.storage.from('cafe-logos').getPublicUrl(path).data.publicUrl)
  }

  return (
    <div className="max-w-3xl">
      <PageHeader title="Settings" actions={<Button loading={busy} onClick={save}><Save className="h-4 w-4" />Save changes</Button>} />
      <div className="space-y-4">
        <Card className="p-5">
          <h3 className="mb-4 font-bold">Cafe details (printed on bills)</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Cafe name"><Input value={f.name} onChange={(e) => set('name', e.target.value)} /></Field>
            <Field label="Owner name"><Input value={f.owner_name ?? ''} onChange={(e) => set('owner_name', e.target.value)} /></Field>
            <Field label="Phone"><Input value={f.phone ?? ''} onChange={(e) => set('phone', e.target.value)} /></Field>
            <Field label="Email"><Input value={f.email ?? ''} onChange={(e) => set('email', e.target.value)} /></Field>
            <Field label="Address" className="sm:col-span-2"><Input value={f.address ?? ''} onChange={(e) => set('address', e.target.value)} /></Field>
            <Field label="City"><Input value={f.city ?? ''} onChange={(e) => set('city', e.target.value)} /></Field>
            <div className="grid grid-cols-2 gap-3"><Field label="State"><Input value={f.state ?? ''} onChange={(e) => set('state', e.target.value)} /></Field><Field label="Pincode"><Input value={f.pincode ?? ''} onChange={(e) => set('pincode', e.target.value)} /></Field></div>
          </div>
          <div className="mt-4 flex items-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-white/10">{f.logo_url ? <img src={f.logo_url} className="h-full w-full object-contain" alt="" /> : <span className="text-xs muted">Logo</span>}</div>
            <label className="cursor-pointer text-sm font-semibold text-navy-600 dark:text-navy-300">Upload logo<input type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && uploadLogo(e.target.files[0])} /></label>
            {f.logo_url && <button className="text-sm text-rose-500" onClick={() => set('logo_url', null)}>Remove</button>}
          </div>
        </Card>

        <Card className="p-5">
          <h3 className="mb-4 font-bold">GST</h3>
          <Toggle checked={f.gst_registered} onChange={(v) => set('gst_registered', v)} label="Cafe is GST registered" />
          {f.gst_registered ? (
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label="GSTIN"><Input value={f.gstin ?? ''} maxLength={15} onChange={(e) => set('gstin', e.target.value.toUpperCase())} className="uppercase" /></Field>
              <Field label="Scheme"><Select value={f.gst_scheme} onChange={(e) => set('gst_scheme', e.target.value as Cafe['gst_scheme'])}><option value="regular">Regular — tax invoice with GST</option><option value="composition">Composition — bill of supply, no GST</option></Select></Field>
              {f.gst_scheme === 'regular' && <>
                <Field label="Default GST rate %" hint="Restaurants / cafes: usually 5%"><Select value={String(Number(f.gst_rate))} onChange={(e) => set('gst_rate', Number(e.target.value))}>{[0, 5, 12, 18].map((r) => <option key={r} value={r}>{r}%</option>)}</Select></Field>
                <Field label="SAC code"><Input value={f.default_sac} onChange={(e) => set('default_sac', e.target.value)} /></Field>
                <div className="sm:col-span-2"><p className="label">Menu prices</p><Segmented value={f.prices_include_gst ? 'inc' : 'exc'} onChange={(v) => set('prices_include_gst', v === 'inc')} options={[{ value: 'inc', label: 'Include GST (₹160 = final price)' }, { value: 'exc', label: 'GST added on top' }]} /></div>
              </>}
            </div>
          ) : <p className="mt-2 text-sm muted">Bills print as a simple "Receipt" with no GST.</p>}
        </Card>

        <Card className="p-5">
          <h3 className="mb-4 font-bold">Payments & bill</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="UPI ID" hint="PhonePe / GPay / Paytm business UPI. A QR with the exact amount is printed on bills."><Input value={f.upi_id ?? ''} onChange={(e) => set('upi_id', e.target.value.trim())} placeholder="yourcafe@ybl" /></Field>
            <Field label="Name shown in UPI app"><Input value={f.upi_name ?? ''} onChange={(e) => set('upi_name', e.target.value)} placeholder={f.name} /></Field>
            <Field label="Invoice number prefix" hint={`Bills look like ${(f.invoice_prefix || 'INV').toUpperCase()}/26-27/00001`}><Input value={f.invoice_prefix} maxLength={8} onChange={(e) => set('invoice_prefix', e.target.value.toUpperCase())} /></Field>
            <Field label="Printer paper (this device)"><Select value={paper} onChange={(e) => { setP(e.target.value as PaperSize); setPaper(e.target.value as PaperSize) }}><option value="58">58 mm thermal</option><option value="80">80 mm thermal</option><option value="a4">A4 / normal printer</option></Select></Field>
            <Field label="Bill footer" className="sm:col-span-2"><Textarea value={f.bill_footer ?? ''} onChange={(e) => set('bill_footer', e.target.value)} placeholder="Thank you! Visit again ☕  ·  Follow us @yourcafe" /></Field>
          </div>
        </Card>

        <Card className="p-5">
          <h3 className="mb-1 flex items-center gap-2 font-bold">Branding {!limits.branding && <Lock className="h-4 w-4 muted" />}</h3>
          <p className="mb-3 text-sm muted">{limits.branding ? 'Your colour is used on the customer QR menu.' : 'Custom colour on the customer menu is part of Diamond.'}</p>
          <div className="flex items-center gap-3"><input type="color" disabled={!limits.branding} value={f.brand_color} onChange={(e) => set('brand_color', e.target.value)} className="h-10 w-16 cursor-pointer rounded-lg border border-slate-200 disabled:opacity-40" /><span className="font-mono text-sm">{f.brand_color}</span></div>
        </Card>
        <Button size="lg" loading={busy} onClick={save} className="w-full sm:w-auto"><Save className="h-4 w-4" />Save changes</Button>
      </div>
    </div>
  )
}
