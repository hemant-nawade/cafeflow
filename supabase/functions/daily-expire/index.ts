// Marks ended trials / unpaid subscriptions as expired. Schedule daily (Supabase Dashboard → Edge Functions → Cron,
// or pg_cron). Also runs every time the super admin opens the overview.
import { admin, json } from '../_shared/razorpay.ts'

Deno.serve(async () => {
  const { data, error } = await admin().rpc('expire_overdue')
  if (error) return json({ error: error.message }, 500)
  return json({ expired: data })
})
