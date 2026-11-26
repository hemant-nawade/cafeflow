import { useState } from 'react'
import { Button, Card, Field, Input, PageHeader, PageLoader, Textarea, Toggle, useToast } from '../../components/ui'
import { useAsync } from '../../lib/hooks'
import { rpc } from '../../lib/supabase'
import type { Plan } from '../../lib/types'

const NUM = ['outlets', 'staff', 'tables', 'items'] as const
const FLAGS = ['inventory', 'customer_analytics', 'advanced_reports', 'whatsapp', 'branding'] as const

export default function AdminPlans() {
  const { data, loading, reload } = useAsync(() => rpc<Plan[]>('admin_plans'), [])
  if (loading || !data) return <PageLoader />
  return (
    <div>
      <PageHeader title="Plans & pricing" subtitle="Changes apply to all cafes instantly. Razorpay plan IDs come from Razorpay Dashboard → Subscriptions → Plans." />
      <div className="grid gap-4 lg:grid-cols-3">{data.map((p) => <PlanEditor key={p.tier} plan={p} onSaved={reload} />)}</div>
    </div>
  )
}

function PlanEditor({ plan, onSaved }: { plan: Plan; onSaved: () => void }) {
  const toast = useToast()
  const [p, setP] = useState(plan)
  const [features, setFeatures] = useState(plan.features.join('\n'))
  const [busy, setBusy] = useState(false)
  const lim = (k: string, v: unknown) => setP({ ...p, limits: { ...p.limits, [k]: v } })
  async function save() {
    setBusy(true)
    try {
      await rpc('admin_update_plan', { p_tier: p.tier, p_monthly: Number(p.monthly_price), p_yearly: Number(p.yearly_price), p_rzp_monthly: p.razorpay_plan_monthly ?? '', p_rzp_yearly: p.razorpay_plan_yearly ?? '', p_limits: p.limits, p_features: features.split('\n').map((s) => s.trim()).filter(Boolean) })
      toast.success(`${p.name} saved`); onSaved()
    } catch (e) { toast.error((e as Error).message) } finally { setBusy(false) }
  }
  return (
    <Card className="space-y-4 p-5">
      <h3 className="text-lg font-bold">{p.name}</h3>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Monthly ₹"><Input type="number" value={p.monthly_price} onChange={(e) => setP({ ...p, monthly_price: Number(e.target.value) })} /></Field>
        <Field label="Yearly ₹"><Input type="number" value={p.yearly_price} onChange={(e) => setP({ ...p, yearly_price: Number(e.target.value) })} /></Field>
        <Field label="Razorpay plan (monthly)"><Input value={p.razorpay_plan_monthly ?? ''} onChange={(e) => setP({ ...p, razorpay_plan_monthly: e.target.value })} placeholder="plan_..." /></Field>
        <Field label="Razorpay plan (yearly)"><Input value={p.razorpay_plan_yearly ?? ''} onChange={(e) => setP({ ...p, razorpay_plan_yearly: e.target.value })} placeholder="plan_..." /></Field>
        {NUM.map((k) => <Field key={k} label={`Max ${k}`}><Input type="number" value={p.limits[k]} onChange={(e) => lim(k, Number(e.target.value))} /></Field>)}
      </div>
      <div className="space-y-2">{FLAGS.map((k) => <Toggle key={k} checked={Boolean(p.limits[k])} onChange={(v) => lim(k, v)} label={k.replace('_', ' ')} />)}</div>
      <Field label="Features shown on pricing (one per line)"><Textarea rows={6} value={features} onChange={(e) => setFeatures(e.target.value)} /></Field>
      <Button className="w-full" loading={busy} onClick={save}>Save {p.name}</Button>
    </Card>
  )
}
