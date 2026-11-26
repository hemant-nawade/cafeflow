import { useState } from 'react'
import { Check, CreditCard, ShieldCheck } from 'lucide-react'
import { Badge, Button, Card, PageHeader, PageLoader, Segmented, cx, useToast } from '../../components/ui'
import { useCafe, useSession } from '../../lib/session'
import { useAsync } from '../../lib/hooks'
import { rpc, supabase } from '../../lib/supabase'
import { dateOnly, dateTime, inr, tierLabel } from '../../lib/format'
import type { Limits, Plan, Tier } from '../../lib/types'

interface Sub {
  plan: string; tier: Tier; billing_cycle: string | null; trial_ends_at: string | null; current_period_end: string | null; grace_until: string | null
  operational: boolean; has_subscription: boolean; limits: Limits; usage: { tables: number; items: number; staff: number; outlets: number }
  plans: Plan[]; events: { event: string; amount: number | null; status: string; created_at: string }[]
}

declare global { interface Window { Razorpay?: new (o: Record<string, unknown>) => { open: () => void } } }

function loadCheckout() {
  return new Promise<void>((res, rej) => {
    if (window.Razorpay) return res()
    const s = document.createElement('script')
    s.src = 'https://checkout.razorpay.com/v1/checkout.js'
    s.onload = () => res(); s.onerror = () => rej(new Error('Could not load Razorpay. Check your internet.'))
    document.body.appendChild(s)
  })
}

export default function Subscription() {
  const { cafe, role } = useCafe()
  const { reload: reloadSession } = useSession()
  const toast = useToast()
  const [yearly, setYearly] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const { data: s, loading, reload } = useAsync(() => rpc<Sub>('my_subscription', { p_cafe: cafe.id }), [cafe.id])
  if (loading || !s) return <PageLoader />
  const isOwner = role === 'owner'

  async function subscribe(tier: Tier) {
    setBusy(tier)
    try {
      const { data, error } = await supabase.functions.invoke('subscribe', { body: { cafe_id: cafe.id, tier, cycle: yearly ? 'yearly' : 'monthly' } })
      if (error || data?.error) throw new Error(data?.error ?? (await (error as { context?: Response })?.context?.json?.().catch(() => null))?.error ?? error?.message)
      await loadCheckout()
      const rz = new window.Razorpay!({
        key: data.key_id, subscription_id: data.subscription_id, name: 'CafeFlow', description: `${tierLabel[tier]} plan — ${yearly ? 'yearly' : 'monthly'} auto-renew`,
        prefill: { name: data.name, email: data.email, contact: data.phone }, theme: { color: '#1E3A8A' },
        handler: () => { toast.success('Payment received! Activating your plan…'); setTimeout(() => { reload(); reloadSession() }, 4000) },
        modal: { ondismiss: () => setBusy(null) },
      })
      rz.open()
    } catch (e) { toast.error((e as Error).message); setBusy(null) }
  }
  async function cancel() {
    if (!confirm('Stop auto-renewal? Your plan keeps working till the end of the current period.')) return
    setBusy('cancel')
    const { data, error } = await supabase.functions.invoke('subscribe', { body: { cafe_id: cafe.id, action: 'cancel' } })
    setBusy(null)
    if (error || data?.error) toast.error(data?.error ?? 'Could not cancel'); else { toast.success(data.message); reload() }
  }

  const statusText: Record<string, [string, string]> = {
    trial: ['Free trial', 'blue'], active: ['Active', 'green'], past_due: ['Payment failed', 'amber'], expired: ['Expired', 'red'], cancelled: ['Cancelled', 'gray'],
  }
  const [label, color] = statusText[s.plan] ?? [s.plan, 'gray']
  const usage = [
    ['Tables', s.usage.tables, s.limits.tables], ['Menu items', s.usage.items, s.limits.items], ['Staff', s.usage.staff, s.limits.staff], ['Outlets', s.usage.outlets, s.limits.outlets],
  ] as const

  return (
    <div>
      <PageHeader title="Subscription" subtitle="Plans renew automatically by UPI Autopay or card. Cancel anytime." />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <div className="flex flex-wrap items-center gap-2"><span className="text-xl font-bold">{s.plan === 'trial' ? 'Free trial (all Diamond features)' : `${tierLabel[s.tier]} plan`}</span><Badge color={color}>{label}</Badge>{s.billing_cycle && s.plan !== 'trial' && <Badge>{s.billing_cycle}</Badge>}</div>
          <p className="mt-1 text-sm muted">
            {s.plan === 'trial' && s.trial_ends_at && `Trial ends on ${dateOnly(s.trial_ends_at)}.`}
            {s.plan === 'active' && s.current_period_end && `Next auto-debit around ${dateOnly(s.current_period_end)}.`}
            {s.plan === 'past_due' && `Auto-debit failed. Razorpay will retry. Service continues till ${s.grace_until ? dateOnly(s.grace_until) : 'the grace period ends'}.`}
            {s.plan === 'cancelled' && s.current_period_end && `Auto-renew is off. Works till ${dateOnly(s.current_period_end)}.`}
            {s.plan === 'expired' && 'Billing and QR ordering are paused. Choose a plan below to continue — your data is safe.'}
          </p>
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {usage.map(([k, used, max]) => (
              <div key={k} className="rounded-xl bg-slate-50 p-3 dark:bg-white/5">
                <p className="text-xs muted">{k}</p><p className="font-bold tabular">{used} <span className="font-normal muted">/ {max >= 1000 ? '∞' : max}</span></p>
                <div className="mt-1.5 h-1.5 rounded-full bg-slate-200 dark:bg-white/10"><div className={cx('h-1.5 rounded-full', used / max > 0.9 ? 'bg-rose-500' : 'bg-navy-500')} style={{ width: `${Math.min(100, (used / Math.max(1, max)) * 100)}%` }} /></div>
              </div>
            ))}
          </div>
          {isOwner && s.has_subscription && s.plan === 'active' && <Button variant="ghost" className="mt-4 text-rose-600" loading={busy === 'cancel'} onClick={cancel}>Stop auto-renewal</Button>}
        </Card>
        <Card className="p-5">
          <h3 className="mb-3 font-bold">Payment history</h3>
          {s.events.filter((e) => e.event !== 'subscription.created').length === 0 ? <p className="text-sm muted">No payments yet.</p> : s.events.filter((e) => e.event !== 'subscription.created').slice(0, 8).map((e, i) => (
            <div key={i} className="flex justify-between border-b border-slate-100 py-2 text-sm last:border-0 dark:border-white/5"><span><span className="block font-medium">{e.event.replace('subscription.', '').replace('payment.', 'payment ')}</span><span className="text-xs muted">{dateTime(e.created_at)}</span></span>{e.amount ? <b>{inr(e.amount)}</b> : null}</div>
          ))}
        </Card>
      </div>

      <div className="mb-4 mt-8 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">Choose a plan</h2>
        <Segmented value={yearly ? 'y' : 'm'} onChange={(v) => setYearly(v === 'y')} options={[{ value: 'm', label: 'Monthly' }, { value: 'y', label: 'Yearly (2 months free)' }]} />
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {s.plans.map((p) => {
          const current = s.plan === 'active' && s.tier === p.tier && (s.billing_cycle === (yearly ? 'yearly' : 'monthly'))
          return (
            <Card key={p.tier} className={cx('flex flex-col p-5', p.tier === 'premium' && 'ring-2 ring-navy-600')}>
              <div className="flex items-center justify-between"><h3 className="text-lg font-bold">{p.name}</h3>{current && <Badge color="green">Current</Badge>}</div>
              <p className="mt-1"><span className="text-3xl font-extrabold">{inr(yearly ? p.yearly_price : p.monthly_price)}</span><span className="muted">/{yearly ? 'yr' : 'mo'}</span></p>
              <ul className="my-4 flex-1 space-y-2 text-sm">{p.features.map((f) => <li key={f} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />{f}</li>)}</ul>
              {isOwner ? <Button variant={p.tier === 'premium' ? 'primary' : 'secondary'} disabled={current} loading={busy === p.tier} onClick={() => subscribe(p.tier)}><CreditCard className="h-4 w-4" />{current ? 'Your plan' : s.plan === 'active' ? 'Switch to ' + p.name : 'Subscribe'}</Button>
                : <p className="text-center text-xs muted">Only the owner can change the plan</p>}
            </Card>
          )
        })}
      </div>
      <p className="mt-4 flex items-center gap-2 text-sm muted"><ShieldCheck className="h-4 w-4 text-emerald-600" />Secured by Razorpay. You approve a UPI Autopay / card mandate once; each renewal is debited automatically and you get a notification.</p>
    </div>
  )
}
