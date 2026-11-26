import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { lazy, Suspense, type ReactNode } from 'react'
import { SessionProvider, useSession } from './lib/session'
import { configured } from './lib/supabase'
import { PageLoader, ToastProvider } from './components/ui'
const AppLayout = lazy(() => import('./components/AppLayout'))
const AdminLayout = lazy(() => import('./components/AdminLayout'))
const Landing = lazy(() => import('./pages/Landing'))
const Auth = lazy(() => import('./pages/Auth'))
const Setup = lazy(() => import('./pages/Setup'))
import NotConfigured from './pages/NotConfigured'
const Account = lazy(() => import('./pages/Account'))
const Dashboard = lazy(() => import('./pages/owner/Dashboard'))
const Orders = lazy(() => import('./pages/owner/Orders'))
const Kitchen = lazy(() => import('./pages/owner/Kitchen'))
const POS = lazy(() => import('./pages/owner/POS'))
const Bills = lazy(() => import('./pages/owner/Bills'))
const Menu = lazy(() => import('./pages/owner/Menu'))
const Tables = lazy(() => import('./pages/owner/Tables'))
const Customers = lazy(() => import('./pages/owner/Customers'))
const Reports = lazy(() => import('./pages/owner/Reports'))
const Expenses = lazy(() => import('./pages/owner/Expenses'))
const Staff = lazy(() => import('./pages/owner/Staff'))
const Settings = lazy(() => import('./pages/owner/Settings'))
const Subscription = lazy(() => import('./pages/owner/Subscription'))
const Support = lazy(() => import('./pages/owner/Support'))
const CustomerMenu = lazy(() => import('./pages/customer/CustomerMenu'))
const TrackOrder = lazy(() => import('./pages/customer/TrackOrder'))
const AdminOverview = lazy(() => import('./pages/admin/AdminOverview'))
const AdminCafes = lazy(() => import('./pages/admin/AdminCafes'))
const AdminPlans = lazy(() => import('./pages/admin/AdminPlans'))
const AdminTickets = lazy(() => import('./pages/admin/AdminTickets'))
const AdminSettings = lazy(() => import('./pages/admin/AdminSettings'))
import type { Role } from './lib/types'

function NeedLogin({ children }: { children: ReactNode }) {
  const { ready, session } = useSession()
  const loc = useLocation()
  if (!ready) return <PageLoader />
  if (!session) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname)}`} replace />
  return <>{children}</>
}

function NeedCafe({ children }: { children: ReactNode }) {
  const { ready, current, isAdmin } = useSession()
  if (!ready) return <PageLoader />
  if (!current) return <Navigate to={isAdmin ? '/admin' : '/setup'} replace />
  return <>{children}</>
}

function Only({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { current } = useSession()
  if (!current || !roles.includes(current.role)) return <Navigate to="/app" replace />
  return <>{children}</>
}

function Home() {
  const { current } = useSession()
  if (current?.role === 'kitchen') return <Navigate to="/app/kitchen" replace />
  if (current?.role === 'waiter') return <Navigate to="/app/orders" replace />
  return <Dashboard />
}

const OM: Role[] = ['owner', 'manager']
const BILLING: Role[] = ['owner', 'manager', 'cashier']

export default function App() {
  if (!configured) return <NotConfigured />
  return (
    <ToastProvider>
      <SessionProvider>
        <BrowserRouter>
          <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/login" element={<Auth />} />
            <Route path="/t/:token" element={<CustomerMenu />} />
            <Route path="/o/:tracking" element={<TrackOrder />} />
            <Route path="/account" element={<NeedLogin><Account /></NeedLogin>} />
            <Route path="/setup" element={<NeedLogin><Setup /></NeedLogin>} />
            <Route path="/app" element={<NeedLogin><NeedCafe><AppLayout /></NeedCafe></NeedLogin>}>
              <Route index element={<Home />} />
              <Route path="orders" element={<Only roles={['owner', 'manager', 'cashier', 'waiter']}><Orders /></Only>} />
              <Route path="kitchen" element={<Kitchen />} />
              <Route path="pos" element={<Only roles={BILLING}><POS /></Only>} />
              <Route path="bills" element={<Only roles={BILLING}><Bills /></Only>} />
              <Route path="customers" element={<Only roles={BILLING}><Customers /></Only>} />
              <Route path="menu" element={<Only roles={[...OM, 'kitchen']}><Menu /></Only>} />
              <Route path="tables" element={<Only roles={OM}><Tables /></Only>} />
              <Route path="reports" element={<Only roles={OM}><Reports /></Only>} />
              <Route path="expenses" element={<Only roles={OM}><Expenses /></Only>} />
              <Route path="staff" element={<Only roles={OM}><Staff /></Only>} />
              <Route path="settings" element={<Only roles={OM}><Settings /></Only>} />
              <Route path="subscription" element={<Only roles={OM}><Subscription /></Only>} />
              <Route path="support" element={<Only roles={OM}><Support /></Only>} />
            </Route>
            <Route path="/admin" element={<NeedLogin><AdminLayout /></NeedLogin>}>
              <Route index element={<AdminOverview />} />
              <Route path="cafes" element={<AdminCafes />} />
              <Route path="plans" element={<AdminPlans />} />
              <Route path="tickets" element={<AdminTickets />} />
              <Route path="settings" element={<AdminSettings />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          </Suspense>
        </BrowserRouter>
      </SessionProvider>
    </ToastProvider>
  )
}
