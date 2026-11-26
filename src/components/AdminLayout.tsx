import { NavLink, Navigate, Outlet, useNavigate } from 'react-router-dom'
import { Building2, CreditCard, LayoutDashboard, LifeBuoy, LogOut, Moon, Settings, Store, Sun } from 'lucide-react'
import { useSession, useTheme } from '../lib/session'
import { Badge, Logo, PageLoader, cx } from './ui'

const NAV = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/admin/cafes', label: 'Cafes', icon: Building2 },
  { to: '/admin/plans', label: 'Plans & pricing', icon: CreditCard },
  { to: '/admin/tickets', label: 'Support tickets', icon: LifeBuoy },
  { to: '/admin/settings', label: 'Settings & audit', icon: Settings },
]

export default function AdminLayout() {
  const { ready, isAdmin, signOut, memberships } = useSession()
  const { dark, toggle } = useTheme()
  const nav = useNavigate()
  if (!ready) return <PageLoader />
  if (!isAdmin) return <Navigate to="/app" replace />
  return (
    <div className="min-h-screen lg:pl-60">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col bg-navy-950 text-white lg:flex">
        <div className="p-5"><Logo light /><Badge className="mt-2 !bg-violet-500/20 !text-violet-200">Company admin</Badge></div>
        <nav className="flex-1 space-y-0.5 px-3">
          {NAV.map((n) => <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => cx('flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium', isActive ? 'bg-white/15' : 'text-navy-200 hover:bg-white/5')}><n.icon className="h-4 w-4" />{n.label}</NavLink>)}
        </nav>
        <div className="space-y-1 p-3">
          {memberships.length > 0 && <button onClick={() => nav('/app')} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-navy-200 hover:bg-white/5"><Store className="h-4 w-4" />My cafe</button>}
          <button onClick={toggle} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-navy-200 hover:bg-white/5">{dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}Theme</button>
          <button onClick={signOut} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-navy-200 hover:bg-white/5"><LogOut className="h-4 w-4" />Log out</button>
        </div>
      </aside>
      <header className="no-scrollbar sticky top-0 z-20 flex gap-1 overflow-x-auto border-b border-slate-200 bg-white px-3 py-2 dark:border-white/10 dark:bg-navy-900 lg:hidden">
        {NAV.map((n) => <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => cx('shrink-0 rounded-lg px-3 py-1.5 text-sm font-semibold', isActive ? 'bg-navy-700 text-white' : 'muted')}>{n.label}</NavLink>)}
        <button onClick={signOut} className="shrink-0 px-3 text-sm muted">Log out</button>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-5 lg:px-8 lg:py-7"><Outlet /></main>
    </div>
  )
}
