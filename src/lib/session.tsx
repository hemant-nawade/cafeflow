import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { configured, rpc, supabase } from './supabase'
import type { Membership, Role } from './types'

interface Ctx {
  ready: boolean
  session: Session | null
  memberships: Membership[]
  current: Membership | null
  isAdmin: boolean
  selectCafe: (id: string) => void
  reload: () => Promise<void>
  can: (...roles: Role[]) => boolean
  signOut: () => Promise<void>
}

const SessionCtx = createContext<Ctx>(null as unknown as Ctx)
export const useSession = () => useContext(SessionCtx)
export const useCafe = () => {
  const c = useContext(SessionCtx).current
  if (!c) throw new Error('No cafe selected')
  return c
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)
  const [session, setSession] = useState<Session | null>(null)
  const [memberships, setMemberships] = useState<Membership[]>([])
  const [isAdmin, setIsAdmin] = useState(false)
  const [cafeId, setCafeId] = useState<string | null>(() => localStorage.getItem('cf-cafe'))

  const load = useCallback(async (s: Session | null) => {
    if (!s) { setMemberships([]); setIsAdmin(false); return }
    const [m, a] = await Promise.all([
      rpc<Membership[]>('my_cafes').catch(() => []),
      supabase.from('platform_admins').select('user_id').eq('user_id', s.user.id).maybeSingle(),
    ])
    setMemberships(m ?? [])
    setIsAdmin(Boolean(a.data))
  }, [])

  useEffect(() => {
    if (!configured) { setReady(true); return }
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session)
      await load(data.session)
      setReady(true)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s)
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED') load(s)
    })
    return () => sub.subscription.unsubscribe()
  }, [load])

  const current = useMemo(
    () => memberships.find((m) => m.cafe.id === cafeId) ?? memberships[0] ?? null,
    [memberships, cafeId],
  )

  const value: Ctx = {
    ready, session, memberships, current, isAdmin,
    selectCafe: (id) => { localStorage.setItem('cf-cafe', id); setCafeId(id) },
    reload: () => load(session),
    can: (...roles) => Boolean(current && roles.includes(current.role)),
    signOut: async () => { await supabase.auth.signOut(); localStorage.removeItem('cf-cafe'); setMemberships([]) },
  }
  return <SessionCtx.Provider value={value}>{children}</SessionCtx.Provider>
}

export function useTheme() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'))
  const toggle = () => {
    const next = !dark
    document.documentElement.classList.toggle('dark', next)
    try { localStorage.setItem('cf-theme', next ? 'dark' : 'light') } catch { /* private mode */ }
    setDark(next)
  }
  return { dark, toggle }
}
