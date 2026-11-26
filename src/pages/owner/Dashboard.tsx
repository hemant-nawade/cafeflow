import { Link } from 'react-router-dom'
import { AlertTriangle, BellRing, ChefHat, ClipboardList, IndianRupee, Receipt, ShoppingBag, Users } from 'lucide-react'
import { BarChart, Bars, Button, Card, PageHeader, PageLoader, Stat } from '../../components/ui'
import { useCafe } from '../../lib/session'
import { useAsync } from '../../lib/hooks'
import { rpc } from '../../lib/supabase'
import { inr, modeLabel } from '../../lib/format'

interface Dash {
  sales_today: number; billed_today: number; orders_today: number; bills_today: number; kitchen_active: number; new_orders: number; ready_orders: number
  bill_requests: number; unpaid_amount: number; customers: number
  popular: { name: string; qty: number; amount: number }[]; sales_7d: { day: string; amount: number }[]
  hourly_today: { hour: number; orders: number }[]; modes_today: { mode: string; amount: number }[]; low_stock: { id: string; name: string; stock_qty: number }[]
}

export default function Dashboard() {
  const { cafe, role } = useCafe()
  const { data: d, loading } = useAsync(() => rpc<Dash>('cafe_dashboard', { p_cafe: cafe.id }), [cafe.id])
  if (loading || !d) return <PageLoader />
  const hour = new Date().getHours()
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
  const hours = Array.from({ length: 16 }, (_, i) => i + 8).map((h) => ({ label: h > 12 ? `${h - 12}p` : `${h}${h === 12 ? 'p' : 'a'}`, value: d.hourly_today.find((x) => x.hour === h)?.orders ?? 0 }))

  return (
    <div>
      <PageHeader title={`${greet}${cafe.owner_name && role === 'owner' ? ', ' + cafe.owner_name.split(' ')[0] : ''} 👋`} subtitle="Here is how your cafe is doing today."
        actions={<><Link to="/app/pos"><Button><ShoppingBag className="h-4 w-4" />New bill</Button></Link><Link to="/app/orders"><Button variant="secondary"><ClipboardList className="h-4 w-4" />Live orders</Button></Link></>} />

      {(d.new_orders > 0 || d.bill_requests > 0 || d.ready_orders > 0) && (
        <div className="mb-5 grid gap-3 sm:grid-cols-3">
          {d.new_orders > 0 && <Link to="/app/orders" className="flex items-center gap-3 rounded-2xl bg-rose-500 p-4 text-white shadow-soft animate-pulse2"><BellRing className="h-6 w-6" /><span><b className="text-lg">{d.new_orders}</b> new order{d.new_orders > 1 ? 's' : ''} waiting to be accepted</span></Link>}
          {d.ready_orders > 0 && <Link to="/app/orders" className="flex items-center gap-3 rounded-2xl bg-emerald-600 p-4 text-white shadow-soft"><ChefHat className="h-6 w-6" /><span><b className="text-lg">{d.ready_orders}</b> ready to serve</span></Link>}
          {d.bill_requests > 0 && <Link to="/app/orders" className="flex items-center gap-3 rounded-2xl bg-navy-700 p-4 text-white shadow-soft"><Receipt className="h-6 w-6" /><span><b className="text-lg">{d.bill_requests}</b> table{d.bill_requests > 1 ? 's' : ''} asked for the bill</span></Link>}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Collected today" value={inr(d.sales_today)} icon={<IndianRupee className="h-4 w-4" />} tone="green" sub={`${inr(d.billed_today)} billed`} />
        <Stat label="Orders today" value={d.orders_today} icon={<ClipboardList className="h-4 w-4" />} sub={`${d.bills_today} bills`} />
        <Stat label="In the kitchen" value={d.kitchen_active} icon={<ChefHat className="h-4 w-4" />} tone="amber" sub={`${d.ready_orders} ready`} />
        <Stat label="Unpaid bills" value={inr(d.unpaid_amount)} icon={<Receipt className="h-4 w-4" />} tone={d.unpaid_amount > 0 ? 'red' : 'violet'} sub={`${d.customers} customers saved`} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between"><h3 className="font-bold">Last 7 days</h3><span className="text-sm muted">Collected</span></div>
          <BarChart data={d.sales_7d.map((x) => ({ label: x.day, value: Number(x.amount) }))} format={(n) => inr(n)} height={190} />
        </Card>
        <Card className="p-5">
          <h3 className="mb-4 font-bold">Popular this week</h3>
          {d.popular.length ? <Bars rows={d.popular.map((p) => ({ label: p.name, value: Number(p.qty) }))} format={(n) => `${n} sold`} /> : <p className="text-sm muted">No orders yet. Share your table QR codes!</p>}
        </Card>
        <Card className="p-5 lg:col-span-2">
          <h3 className="mb-4 font-bold">Rush hours today</h3>
          <BarChart data={hours} height={150} format={(n) => `${n} orders`} />
        </Card>
        <Card className="p-5">
          <h3 className="mb-4 font-bold">Payments today</h3>
          {d.modes_today.length ? <Bars rows={d.modes_today.map((m) => ({ label: modeLabel[m.mode] ?? m.mode, value: Number(m.amount) }))} format={(n) => inr(n)} /> : <p className="text-sm muted">No payments yet today.</p>}
          {d.low_stock.length > 0 && (
            <div className="mt-5 rounded-xl bg-amber-50 p-3 text-sm dark:bg-amber-500/10">
              <p className="mb-1 flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-200"><AlertTriangle className="h-4 w-4" />Low stock</p>
              {d.low_stock.slice(0, 5).map((i) => <p key={i.id} className="flex justify-between"><span>{i.name}</span><b>{Number(i.stock_qty)}</b></p>)}
            </div>
          )}
        </Card>
      </div>
      {d.customers === 0 && d.orders_today === 0 && (
        <Card className="mt-4 flex flex-wrap items-center justify-between gap-3 p-5">
          <div className="flex items-center gap-3"><Users className="h-8 w-8 text-navy-500" /><div><p className="font-bold">Getting started</p><p className="text-sm muted">1. Check your menu & prices · 2. Print table QR codes · 3. Take your first order</p></div></div>
          <div className="flex gap-2"><Link to="/app/menu"><Button variant="secondary">Edit menu</Button></Link><Link to="/app/tables"><Button>Print QR codes</Button></Link></div>
        </Card>
      )}
    </div>
  )
}
