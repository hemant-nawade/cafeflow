import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from './supabase'
import type { Order } from './types'

export function beep() {
  try {
    const ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)()
    const play = (f: number, t: number) => {
      const o = ctx.createOscillator(), g = ctx.createGain()
      o.frequency.value = f; o.type = 'sine'
      g.gain.setValueAtTime(0.0001, ctx.currentTime + t)
      g.gain.exponentialRampToValueAtTime(0.35, ctx.currentTime + t + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.25)
      o.connect(g).connect(ctx.destination); o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.3)
    }
    play(880, 0); play(1175, 0.18); play(1568, 0.36)
    setTimeout(() => ctx.close(), 1200)
  } catch { /* audio blocked until the user taps once */ }
}

// Live list of today's open orders (and recently finished ones), kept in sync with Supabase Realtime.
export function useLiveOrders(cafeId: string, opts: { sound?: boolean } = {}) {
  const [orders, setOrders] = useState<Order[]>([])
  const [loading, setLoading] = useState(true)
  const known = useRef<Set<string> | null>(null)

  const load = useCallback(async () => {
    const since = new Date(Date.now() - 18 * 3600e3).toISOString()
    const { data } = await supabase.from('orders').select('*, order_items(*)').eq('cafe_id', cafeId)
      .or(`status.in.(new,accepted,preparing,ready),and(created_at.gte.${since},status.in.(served,cancelled))`)
      .order('created_at', { ascending: true }).limit(300)
    const list = (data ?? []) as Order[]
    if (known.current && opts.sound && list.some((o) => o.status === 'new' && !known.current!.has(o.id))) beep()
    known.current = new Set(list.map((o) => o.id))
    setOrders(list)
    setLoading(false)
  }, [cafeId, opts.sound])

  useEffect(() => {
    load()
    let t: ReturnType<typeof setTimeout> | undefined
    const debounced = () => { clearTimeout(t); t = setTimeout(load, 250) }
    const ch = supabase.channel('orders-' + cafeId + Math.random())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders', filter: `cafe_id=eq.${cafeId}` }, debounced)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'order_items', filter: `cafe_id=eq.${cafeId}` }, debounced)
      .subscribe()
    const poll = setInterval(load, 20000) // safety net if realtime drops on a weak connection
    const tick = setInterval(() => setOrders((x) => [...x]), 30000) // refresh "x min ago"
    return () => { supabase.removeChannel(ch); clearInterval(poll); clearInterval(tick); clearTimeout(t) }
  }, [cafeId, load])

  return { orders, loading, reload: load }
}

export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const run = useCallback(async () => {
    setLoading(true)
    try { setData(await fn()); setError(null) } catch (e) { setError((e as Error).message) } finally { setLoading(false) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  useEffect(() => { run() }, [run])
  return { data, loading, error, reload: run, setData }
}
