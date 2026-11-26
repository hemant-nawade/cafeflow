import { createClient } from '@supabase/supabase-js'

const clean = (v: unknown) => String(v ?? '').trim().replace(/^['"]|['"]$/g, '').trim()
const url = clean(import.meta.env.VITE_SUPABASE_URL).replace(/\/+$/, '')
const key = clean(import.meta.env.VITE_SUPABASE_ANON_KEY)

// Tell the setup screen exactly what is wrong instead of showing a blank page
export const configProblem: string | null = !url
  ? 'VITE_SUPABASE_URL is missing'
  : !/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url)
    ? `VITE_SUPABASE_URL looks wrong: "${url.slice(0, 60)}". It should look like https://xxxx.supabase.co`
    : !key
      ? 'VITE_SUPABASE_ANON_KEY is missing'
      : /\s/.test(key) || key.length < 30
        ? 'VITE_SUPABASE_ANON_KEY looks wrong (it has spaces or is too short). Paste the anon / publishable key again.'
        : null

export const configured = configProblem === null
export const supabase = createClient(configured ? url : 'https://example.supabase.co', configured ? key : 'public-anon-key', {
  auth: { persistSession: true, autoRefreshToken: true },
})

// Turn database errors into short, human messages
export function friendly(e: unknown): string {
  const raw = (e as { message?: string })?.message ?? String(e)
  const m = raw.replace(/^(PLAN_LIMIT|SUBSCRIPTION_INACTIVE|NOT_ALLOWED|INVALID_GSTIN|INVALID_QR|CAFE_UNAVAILABLE|TOO_MANY_ORDERS|ITEM_UNAVAILABLE|OUT_OF_STOCK|EMPTY_CART):\s*/, '')
  if (/Invalid login credentials/i.test(m)) return 'Wrong email or password.'
  if (/Failed to fetch|NetworkError/i.test(m)) return 'No internet connection. Please try again.'
  if (/User already registered/i.test(m)) return 'This email already has an account. Please log in.'
  if (/duplicate key.*label/i.test(m)) return 'A table with this name already exists.'
  if (/row-level security|permission denied/i.test(m)) return 'You do not have permission to do this.'
  return m
}

export async function rpc<T = unknown>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw new Error(friendly(error))
  return data as T
}
