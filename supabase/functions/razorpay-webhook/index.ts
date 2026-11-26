// Razorpay → CafeFlow. Set the webhook URL in Razorpay Dashboard → Settings → Webhooks:
//   https://<project>.supabase.co/functions/v1/razorpay-webhook
// Events: subscription.authenticated, activated, charged, pending, halted, cancelled, completed, paused, resumed, payment.failed
// Deploy with --no-verify-jwt (Razorpay does not send a Supabase token; we verify Razorpay's signature instead).
import { admin, env, hmacHex, json, safeEqual } from '../_shared/razorpay.ts'

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405)
  const raw = await req.text()
  const signature = req.headers.get('x-razorpay-signature') ?? ''
  const expected = await hmacHex(env('RAZORPAY_WEBHOOK_SECRET'), raw)
  if (!safeEqual(signature, expected)) return json({ error: 'bad signature' }, 401)

  const body = JSON.parse(raw)
  const event: string = body.event
  const eventId = req.headers.get('x-razorpay-event-id') ?? `${event}_${body.created_at}`
  const sub = body.payload?.subscription?.entity
  const pay = body.payload?.payment?.entity
  const notes = sub?.notes ?? pay?.notes ?? {}
  const db = admin()

  let cafeId: string | null = notes.cafe_id ?? null
  if (!cafeId && sub?.id) {
    const { data } = await db.from('cafes').select('id').eq('razorpay_subscription_id', sub.id).maybeSingle()
    cafeId = data?.id ?? null
  }
  if (!cafeId && pay?.subscription_id) {
    const { data } = await db.from('cafes').select('id').eq('razorpay_subscription_id', pay.subscription_id).maybeSingle()
    cafeId = data?.id ?? null
  }

  const periodEnd = sub?.current_end ? new Date(sub.current_end * 1000).toISOString() : null
  const amount = pay?.amount ? pay.amount / 100 : null

  const { data, error } = await db.rpc('apply_subscription_event', {
    p_cafe: cafeId, p_event: event, p_event_id: eventId, p_tier: notes.tier ?? null, p_cycle: notes.cycle ?? null,
    p_sub_id: sub?.id ?? pay?.subscription_id ?? null, p_period_end: periodEnd, p_amount: amount,
    p_payload: { event, sub_status: sub?.status, payment_id: pay?.id, method: pay?.method, error: pay?.error_description },
  })
  if (error) return json({ error: error.message }, 500) // Razorpay retries on non-2xx
  return json({ ok: true, result: data })
})
