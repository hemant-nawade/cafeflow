import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const configured = Boolean(url && key)
export const supabase = createClient(url || 'https://example.supabase.co', key || 'public-anon-key', {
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
