import { useState } from 'react'
import { Download, Lock } from 'lucide-react'
import { BarChart, Bars, Button, Card, Input, PageHeader, PageLoader, Segmented, Stat } from '../../components/ui'
import { useCafe } from '../../lib/session'
import { useAsync } from '../../lib/hooks'
import { rpc } from '../../lib/supabase'
import { daysAgoIST, inr, inr2, modeLabel, todayIST } from '../../lib/format'
import { downloadCSV } from './Bills'

interface Rep {
  sales: number; bills: number; cancelled_bills: number; discounts: number; collected: number; expenses: number; advanced: boolean; customer_analytics: boolean
  daily: { day: string; amount: number }[]; by_mode: { mode: string; amount: number }[]
  gst: { taxable: number; cgst: number; sgst: number; igst: number; invoices: number; bills_of_supply: number; receipts: number; by_rate: { rate: number; taxable: number; tax: number }[] }
  top_items: { name: string; qty: number; amount: number }[]; by_category: { category: string; amount: number }[] | null; by_hour: { hour: number; orders: number }[] | null
  expenses_by_category: { category: string; amount: number }[]; top_customers: { name: string; phone: string; visits: number; spent: number }[] | null
  new_customers: number | null; returning_customers: number | null
}

export default function Reports() {
  const { cafe } = useCafe()
  const [range, setRange] = useState('7')
  const [from, setFrom] = useState(daysAgoIST(6))
  const [to, setTo] = useState(todayIST())
  const { data: r, loading } = useAsync(() => rpc<Rep>('cafe_reports', { p_cafe: cafe.id, p_from: from, p_to: to }), [cafe.id, from, to])
  const pick = (v: string) => { setRange(v); if (v !== 'c') { setFrom(daysAgoIST(Number(v) - 1)); setTo(todayIST()) } }
  const gstOn = cafe.gst_registered

  return (
    <div>
      <PageHeader title="Reports" subtitle={`${from} to ${to}`} actions={r && <Button variant="secondary" onClick={() => downloadCSV(`sales_${from}_${to}.csv`, [['Day', 'Sales'], ...r.daily.map((d) => [d.day, d.amount]), [], ['Item', 'Qty', 'Amount'], ...r.top_items.map((i) => [i.name, i.qty, i.amount]), [], ['GST rate', 'Taxable', 'Tax'], ...(r.gst.by_rate ?? []).map((g) => [g.rate, g.taxable, g.tax])])}><Download className="h-4 w-4" />Export</Button>} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Segmented value={range} onChange={pick} options={[{ value: '1', label: 'Today' }, { value: '7', label: '7 days' }, { value: '30', label: '30 days' }, { value: 'c', label: 'Custom' }]} />
        {range === 'c' && <><Input type="date" className="w-auto" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /><Input type="date" className="w-auto" value={to} min={from} onChange={(e) => setTo(e.target.value)} /></>}
      </div>
      {loading || !r ? <PageLoader /> : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Sales" value={inr(r.sales)} tone="green" sub={`${r.bills} bills · avg ${inr(r.bills ? r.sales / r.bills : 0)}`} />
            <Stat label="Collected" value={inr(r.collected)} sub={`Discounts ${inr(r.discounts)}`} />
            <Stat label="Expenses" value={inr(r.expenses)} tone="amber" />
            <Stat label="Profit (sales − expenses)" value={inr(Number(r.sales) - Number(r.expenses))} tone={Number(r.sales) - Number(r.expenses) >= 0 ? 'violet' : 'red'} sub={`${r.cancelled_bills} cancelled bills`} />
          </div>
          <div className="mt-4 grid gap-4 lg:grid-cols-3">
            <Card className="p-5 lg:col-span-2"><h3 className="mb-4 font-bold">Daily sales</h3><BarChart data={r.daily.slice(-31).map((d) => ({ label: d.day.split(' ')[0], value: Number(d.amount) }))} format={(n) => inr(n)} height={200} /></Card>
            <Card className="p-5"><h3 className="mb-4 font-bold">Payment modes</h3>{r.by_mode.length ? <Bars rows={r.by_mode.map((m) => ({ label: modeLabel[m.mode] ?? m.mode, value: Number(m.amount) }))} format={(n) => inr(n)} /> : <p className="text-sm muted">No payments</p>}</Card>
            <Card className="p-5"><h3 className="mb-4 font-bold">Top items</h3>{r.top_items.length ? <Bars rows={r.top_items.map((i) => ({ label: `${i.name} (${Number(i.qty)})`, value: Number(i.amount) }))} format={(n) => inr(n)} /> : <p className="text-sm muted">No sales</p>}</Card>
            {gstOn && (
              <Card className="p-5">
                <h3 className="mb-3 font-bold">GST summary</h3>
                <div className="space-y-1.5 text-sm tabular">
                  <Row k="Taxable value" v={inr2(r.gst.taxable)} /><Row k="CGST" v={inr2(r.gst.cgst)} /><Row k="SGST" v={inr2(r.gst.sgst)} /><Row k="IGST" v={inr2(r.gst.igst)} />
                  <Row k="Total tax" v={inr2(Number(r.gst.cgst) + Number(r.gst.sgst) + Number(r.gst.igst))} bold />
                  <Row k="Tax invoices / Bills of supply" v={`${r.gst.invoices} / ${r.gst.bills_of_supply}`} />
                  {(r.gst.by_rate ?? []).filter((g) => Number(g.rate) > 0).map((g) => <Row key={g.rate} k={`@ ${Number(g.rate)}%`} v={`${inr2(g.taxable)} → ${inr2(g.tax)}`} />)}
                </div>
                <p className="mt-3 text-xs muted">Share this with your CA for GSTR-1 / GSTR-3B. Export gives the full list.</p>
              </Card>
            )}
            <Card className="p-5"><h3 className="mb-4 font-bold">Expenses</h3>{r.expenses_by_category.length ? <Bars rows={r.expenses_by_category.map((e) => ({ label: e.category, value: Number(e.amount) }))} format={(n) => inr(n)} /> : <p className="text-sm muted">No expenses added</p>}</Card>
            {r.advanced ? <>
              <Card className="p-5"><h3 className="mb-4 font-bold">By category</h3>{r.by_category?.length ? <Bars rows={r.by_category.map((c) => ({ label: c.category, value: Number(c.amount) }))} format={(n) => inr(n)} /> : <p className="text-sm muted">—</p>}</Card>
              <Card className="p-5 lg:col-span-2"><h3 className="mb-4 font-bold">Busy hours</h3><BarChart data={Array.from({ length: 16 }, (_, i) => i + 8).map((h) => ({ label: `${h > 12 ? h - 12 : h}${h >= 12 ? 'p' : 'a'}`, value: r.by_hour?.find((x) => x.hour === h)?.orders ?? 0 }))} height={150} format={(n) => `${n} orders`} /></Card>
            </> : <Locked text="Category-wise sales and busy hours are on Premium & Diamond." />}
            {r.customer_analytics ? (
              <Card className="p-5">
                <h3 className="mb-1 font-bold">Customers</h3><p className="mb-3 text-sm muted">{r.new_customers} new · {r.returning_customers} returning</p>
                {r.top_customers?.slice(0, 6).map((c) => <Row key={c.phone} k={`${c.name ?? 'Guest'} (${c.visits})`} v={inr(c.spent)} />)}
              </Card>
            ) : <Locked text="Customer analytics are on Premium & Diamond." />}
          </div>
        </>
      )}
    </div>
  )
}
const Row = ({ k, v, bold }: { k: string; v: string; bold?: boolean }) => <div className={`flex justify-between gap-2 ${bold ? 'font-bold' : ''}`}><span className="muted">{k}</span><span>{v}</span></div>
const Locked = ({ text }: { text: string }) => <Card className="flex items-center gap-3 p-5 text-sm muted"><Lock className="h-5 w-5 shrink-0" />{text}</Card>
