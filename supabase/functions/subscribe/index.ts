// POST { cafe_id, tier: 'gold'|'premium'|'diamond', cycle: 'monthly'|'yearly' }
// Creates a Razorpay Subscription (UPI Autopay / card e-mandate). The owner approves the mandate once
// in Razorpay Checkout; after that every renewal is auto-debited and reported to the `razorpay-webhook` function.
// POST { cafe_id, action: 'cancel' } cancels at the end of the current period.
import { admin, caller, cors, json, rzp, env } from '../_shared/razorpay.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const user = await caller(req)
    const { cafe_id, tier, cycle, action } = await req.json()
    const db = admin()

    const { data: cafe } = await db.from('cafes').select('*').eq('id', cafe_id).single()
    if (!cafe || cafe.owner_id !== user.id) return json({ error: 'Only the cafe owner can manage the subscription' }, 403)

    if (action === 'cancel') {
      if (!cafe.razorpay_subscription_id) return json({ error: 'No active subscription' }, 400)
      await rzp(`/subscriptions/${cafe.razorpay_subscription_id}/cancel`, 'POST', { cancel_at_cycle_end: 1 })
      return json({ ok: true, message: 'Subscription will stop at the end of the current period.' })
    }

    if (!['gold', 'premium', 'diamond'].includes(tier) || !['monthly', 'yearly'].includes(cycle)) return json({ error: 'Choose a plan' }, 400)
    const { data: plan } = await db.from('plans_config').select('*').eq('tier', tier).single()
    const planId = cycle === 'yearly' ? plan?.razorpay_plan_yearly : plan?.razorpay_plan_monthly
    if (!planId) return json({ error: 'This plan is not set up yet. Ask support (admin must add the Razorpay plan id).' }, 400)

    // Changing plan: cancel the old mandate right away, the new one starts now
    if (cafe.razorpay_subscription_id && cafe.plan === 'active') {
      try { await rzp(`/subscriptions/${cafe.razorpay_subscription_id}/cancel`, 'POST', { cancel_at_cycle_end: 0 }) } catch (_) { /* already cancelled */ }
    }

    const sub = await rzp('/subscriptions', 'POST', {
      plan_id: planId,
      total_count: cycle === 'yearly' ? 10 : 120, // max renewals; mandate stays until cancelled
      quantity: 1,
      customer_notify: 1,
      notes: { cafe_id, tier, cycle, owner: user.email ?? '' },
    })

    await db.from('subscription_events').insert({ cafe_id, event_id: `created_${sub.id}`, event: 'subscription.created', status: sub.status, payload: { tier, cycle, sub: sub.id } })
    return json({ subscription_id: sub.id, key_id: env('RAZORPAY_KEY_ID'), short_url: sub.short_url, name: cafe.name, email: cafe.email, phone: cafe.phone })
  } catch (e) {
    return json({ error: (e as Error).message }, 400)
  }
})
