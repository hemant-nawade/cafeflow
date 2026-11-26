import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { BarChart3, Bell, ChefHat, ClipboardList, CreditCard, LayoutDashboard, LifeBuoy, LogOut, Moon, MoreHorizontal, QrCode, Receipt, Settings, ShoppingBag, Sun, Users, UtensilsCrossed, Wallet, UserCog, X, ChevronsUpDown, Plus } from 'lucide-react'
import { useSession, useTheme } from '../lib/session'
import { roleLabel, tierLabel, dateOnly } from '../lib/format'
import { supabase } from '../lib/supabase'
import type { Role } from '../lib/types'
import { Badge, Logo, cx } from './ui'

type NavItem = { to: string; label: string; short?: string; icon: typeof LayoutDashboard; roles: Role[]; end?: boolean }
const ALL: Role[] = ['owner', 'manager', 'cashier', 'kitchen', 'waiter']
const NAV: NavItem[] = [
  { to: '/app', label: 'Dashboard', icon: LayoutDashboard, roles: ['owner', 'manager', 'cashier'], end: true },
  { to: '/app/orders', label: 'Live orders', short: 'Orders', icon: ClipboardList, roles: ['owner', 'manager', 'cashier', 'waiter'] },
  { to: '/app/pos', label: 'New bill (POS)', short: 'Bill', icon: ShoppingBag, roles: ['owner', 'manager', 'cashier'] },
  { to: '/app/kitchen', label: 'Kitchen', icon: ChefHat, roles: ALL },
  { to: '/app/bills', label: 'Bills', icon: Receipt, roles: ['owner', 'manager', 'cashier'] },
  { to: '/app/menu', label: 'Menu', icon: UtensilsCrossed, roles: ['owner', 'manager', 'kitchen'] },
  { to: '/app/tables', label: 'Tables & QR', short: 'Tables', icon: QrCode, roles: ['owner', 'manager'] },
  { to: '/app/customers', label: 'Customers', icon: Users, roles: ['owner', 'manager', 'cashier'] },
  { to: '/app/reports', label: 'Reports', icon: BarChart3, roles: ['owner', 'manager'] },
  { to: '/app/expenses', label: 'Expenses', icon: Wallet, roles: ['owner', 'manager'] },
  { to: '/app/staff', label: 'Staff', icon: UserCog, roles: ['owner', 'manager'] },
  { to: '/app/subscription', label: 'Subscription', icon: CreditCard, roles: ['owner', 'manager'] },
  { to: '/app/settings', label: 'Settings', icon: Settings, roles: ['owner', 'manager'] },
  { to: '/app/support', label: 'Help & support', icon: LifeBuoy, roles: ['owner', 'manager'] },
]

function useNewOrderCount(cafeId: string) {
  const [n, setN] = useState(0)
  useEffect(() => {
    const load = () => supabase.from('orders').select('id', { count: 'exact', head: true }).eq('cafe_id', cafeId).eq('status', 'new').then(({ count }) => setN(count ?? 0))
    load()
    const ch = supabase.channel('nav-' + cafeId).on('postgres_changes', { event: '*', schema: 'public', table: 'orders', filter: `cafe_id=eq.${cafeId}` }, load).subscribe()
    const t = setInterval(load, 30000)
    return () => { supabase.removeChannel(ch); clearInterval(t) }
  }, [cafeId])
  return n
}

function SubscriptionBanner() {
  const { current } = useSession()
  const nav = useNavigate()
  if (!current) return null
  const c = current.cafe
  const isOM = current.role === 'owner' || current.role === 'manager'
  let msg: string | null = null, tone = 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/10 dark:text-amber-200 dark:border-amber-500/20'
  if (c.status === 'pending') msg = 'Your cafe is waiting for approval from CafeFlow. You can set up the menu meanwhile.'
  else if (c.status === 'suspended') { msg = 'This cafe is suspended. Please contact CafeFlow support.'; tone = 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-500/10 dark:text-rose-200 dark:border-rose-500/20' }
  else if (!current.operational) { msg = 'Your plan has ended — billing and QR orders are paused. Renew to continue.'; tone = 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-500/10 dark:text-rose-200 dark:border-rose-500/20' }
  else if (c.plan === 'past_due') msg = `Auto-debit failed. Please update your payment before ${c.grace_until ? dateOnly(c.grace_until) : 'the grace period ends'}.`
  else if (c.plan === 'trial' && c.trial_ends_at) {
    const days = Math.ceil((new Date(c.trial_ends_at).getTime() - Date.now()) / 864e5)
    if (days <= 5) msg = `Free trial ends in ${days} day${days === 1 ? '' : 's'}. Choose a plan to keep going.`
  }
  if (!msg) return null
  return (
    <div className={cx('mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium', tone)}>
      <span>{msg}</span>
      {isOM && c.status === 'active' && <button onClick={() => nav('/app/subscription')} className="rounded-lg bg-white/70 px-3 py-1 font-semibold dark:bg-white/10">View plans</button>}
    </div>
  )
}

export default function AppLayout() {
  const { current, memberships, selectCafe, signOut, session, isAdmin } = useSession()
  const { dark, toggle } = useTheme()
  const [more, setMore] = useState(false)
  const [switcher, setSwitcher] = useState(false)
  const loc = useLocation()
  const nav = useNavigate()
  const role = current!.role
  const items = NAV.filter((n) => n.roles.includes(role))
  const newCount = useNewOrderCount(current!.cafe.id)
  const fullBleed = loc.pathname.startsWith('/app/kitchen') || loc.pathname.startsWith('/app/pos')
  useEffect(() => { setMore(false); setSwitcher(false) }, [loc.pathname])

  const bottom = items.slice(0, 4)
  const rest = items.slice(4)
  const c = current!.cafe

  const link = (n: NavItem, compact = false) => (
    <NavLink key={n.to} to={n.to} end={n.end}
      className={({ isActive }) => cx(compact
        ? 'relative flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-semibold'
        : 'group flex items-center gap-3 rounded-xl px-3 py-2 text-[14px] font-medium transition',
        isActive ? (compact ? 'text-navy-700 dark:text-white' : 'bg-navy-700 text-white shadow-sm dark:bg-navy-600') : (compact ? 'text-slate-500' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/5'))}>
      <n.icon className={compact ? 'h-5 w-5' : 'h-[18px] w-[18px]'} />
      <span className={compact ? 'max-w-[72px] truncate' : ''}>{compact ? (n.short ?? n.label.split(' ')[0]) : n.label}</span>
      {n.to === '/app/orders' && newCount > 0 && (
        <span className={cx('rounded-full bg-rose-500 text-[10px] font-bold text-white', compact ? 'absolute right-[22%] top-1 px-1.5' : 'ml-auto px-2 py-0.5 animate-pulse2')}>{newCount}</span>
      )}
    </NavLink>
  )

  return (
    <div className="min-h-screen lg:pl-64">
      {/* sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-slate-200 bg-white dark:border-white/10 dark:bg-navy-900 lg:flex print:hidden">
        <div className="px-5 pb-3 pt-5"><Logo /></div>
        <button onClick={() => setSwitcher(true)} className="mx-3 mb-3 flex items-center gap-3 rounded-xl border border-slate-200 p-2.5 text-left hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-navy-100 font-bold text-navy-700 dark:bg-navy-500/20 dark:text-navy-200">{c.name[0]}</span>
          <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{c.name}</span><span className="block text-xs muted">{roleLabel[role]} · {c.plan === 'trial' ? 'Trial' : tierLabel[c.tier]}</span></span>
          <ChevronsUpDown className="h-4 w-4 text-slate-400" />
        </button>
        <nav className="scroll-thin flex-1 space-y-0.5 overflow-y-auto px-3">{items.map((n) => link(n))}</nav>
        <div className="space-y-1 border-t border-slate-200 p-3 dark:border-white/10">
          {isAdmin && <button onClick={() => nav('/admin')} className="w-full rounded-lg px-3 py-2 text-left text-sm font-medium text-violet-600 hover:bg-violet-50 dark:hover:bg-white/5">Company admin →</button>}
          <div className="flex items-center gap-2 px-1">
            <span className="min-w-0 flex-1 truncate text-xs muted">{session?.user.email}</span>
            <button onClick={toggle} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10" aria-label="Theme">{dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}</button>
            <button onClick={signOut} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10" aria-label="Log out"><LogOut className="h-4 w-4" /></button>
          </div>
        </div>
      </aside>

      {/* mobile top bar */}
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white/90 px-4 py-2.5 backdrop-blur dark:border-white/10 dark:bg-navy-900/90 lg:hidden print:hidden">
        <button onClick={() => setSwitcher(true)} className="flex min-w-0 items-center gap-2">
          <img src="/favicon.svg" className="h-8 w-8" alt="" />
          <span className="min-w-0 text-left"><span className="block truncate text-sm font-bold">{c.name}</span><span className="block text-[11px] muted">{roleLabel[role]}</span></span>
        </button>
        <div className="flex items-center gap-1">
          {newCount > 0 && role !== 'kitchen' && <button onClick={() => nav('/app/orders')} className="flex items-center gap-1 rounded-full bg-rose-500 px-2.5 py-1 text-xs font-bold text-white"><Bell className="h-3.5 w-3.5" />{newCount}</button>}
          <button onClick={toggle} className="rounded-lg p-2 text-slate-500" aria-label="Theme">{dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}</button>
        </div>
      </header>

      <main className={cx('mx-auto pb-24 lg:pb-8', fullBleed ? 'max-w-none px-3 pt-3 lg:px-5 lg:pt-5' : 'max-w-7xl px-4 pt-4 lg:px-8 lg:pt-7')}>
        <SubscriptionBanner />
        <Outlet />
      </main>

      {/* mobile bottom nav */}
      <nav className="fixed inset-x-0 bottom-0 z-30 flex border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur dark:border-white/10 dark:bg-navy-900/95 lg:hidden print:hidden">
        {bottom.map((n) => link(n, true))}
        {rest.length > 0 && <button onClick={() => setMore(true)} className="flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-semibold text-slate-500"><MoreHorizontal className="h-5 w-5" />More</button>}
      </nav>

      {more && (
        <div className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden" onClick={() => setMore(false)}>
          <div className="absolute inset-x-0 bottom-0 rounded-t-3xl bg-white p-4 pb-8 animate-slide-up dark:bg-navy-900" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between"><span className="font-bold">More</span><button onClick={() => setMore(false)}><X className="h-5 w-5" /></button></div>
            <div className="grid grid-cols-3 gap-2">
              {rest.map((n) => (
                <NavLink key={n.to} to={n.to} className="flex flex-col items-center gap-1.5 rounded-2xl bg-slate-50 p-3 text-center text-xs font-semibold dark:bg-white/5"><n.icon className="h-5 w-5 text-navy-600 dark:text-navy-300" />{n.label}</NavLink>
              ))}
              {isAdmin && <NavLink to="/admin" className="flex flex-col items-center gap-1.5 rounded-2xl bg-violet-50 p-3 text-xs font-semibold text-violet-700"><Settings className="h-5 w-5" />Company admin</NavLink>}
              <button onClick={signOut} className="flex flex-col items-center gap-1.5 rounded-2xl bg-rose-50 p-3 text-xs font-semibold text-rose-600 dark:bg-rose-500/10"><LogOut className="h-5 w-5" />Log out</button>
            </div>
          </div>
        </div>
      )}

      {switcher && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/40 p-4 pt-20" onClick={() => setSwitcher(false)}>
          <div className="w-full max-w-sm rounded-2xl bg-white p-3 shadow-2xl animate-pop-in dark:bg-navy-900" onClick={(e) => e.stopPropagation()}>
            <p className="px-2 pb-2 text-xs font-semibold uppercase tracking-wide muted">Your cafes</p>
            {memberships.map((m) => (
              <button key={m.cafe.id} onClick={() => { selectCafe(m.cafe.id); setSwitcher(false); nav('/app') }}
                className={cx('flex w-full items-center gap-3 rounded-xl p-2.5 text-left hover:bg-slate-50 dark:hover:bg-white/5', m.cafe.id === c.id && 'bg-navy-50 dark:bg-white/5')}>
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-navy-100 font-bold text-navy-700 dark:bg-navy-500/20 dark:text-navy-200">{m.cafe.name[0]}</span>
                <span className="flex-1"><span className="block text-sm font-semibold">{m.cafe.name}</span><span className="text-xs muted">{m.cafe.city ?? ''} · {roleLabel[m.role]}</span></span>
                {m.cafe.id === c.id && <Badge color="blue">Open</Badge>}
              </button>
            ))}
            <button onClick={() => nav('/setup?add=1')} className="mt-1 flex w-full items-center gap-2 rounded-xl p-2.5 text-sm font-semibold text-navy-600 hover:bg-slate-50 dark:text-navy-300 dark:hover:bg-white/5"><Plus className="h-4 w-4" />Add outlet / join a cafe</button>
            <button onClick={signOut} className="flex w-full items-center gap-2 rounded-xl p-2.5 text-sm font-semibold text-slate-500 hover:bg-slate-50 dark:hover:bg-white/5"><LogOut className="h-4 w-4" />Log out</button>
          </div>
        </div>
      )}
    </div>
  )
}
