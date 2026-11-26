import { useState } from 'react'
import { Download, Receipt, Search } from 'lucide-react'
import { Badge, Button, Card, Empty, Input, PageHeader, PageLoader, Select } from '../../components/ui'
import BillModal, { statusColor } from '../../components/BillView'
import { useCafe } from '../../lib/session'
import { useAsync } from '../../lib/hooks'
import { supabase } from '../../lib/supabase'
import { daysAgoIST, dateTime, inr2, todayIST } from '../../lib/format'
import type { Bill } from '../../lib/types'

export function downloadCSV(name: string, rows: (string | number | null | undefined)[][]) {
  const csv = rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' }))
  a.download = name
  a.click()
}

export default function Bills() {
  const { cafe } = useCafe()
  const [from, setFrom] = useState(daysAgoIST(0))
  const [to, setTo] = useState(todayIST())
  const [status, setStatus] = useState('')
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const { data, loading, reload } = useAsync(async () => {
    let s = supabase.from('bills').select('id, invoice_no, doc_type, table_label, order_type, customer_name, customer_phone, customer_gstin, taxable_value, cgst, sgst, igst, discount, total, paid, payment_status, created_at')
      .eq('cafe_id', cafe.id).gte('created_at', `${from}T00:00:00+05:30`).lte('created_at', `${to}T23:59:59+05:30`).order('created_at', { ascending: false }).limit(1000)
    if (status) s = s.eq('payment_status', status)
    const { data, error } = await s
    if (error) throw error
    return data as Bill[]
  }, [cafe.id, from, to, status])

  const list = (data ?? []).filter((b) => !q || b.invoice_no.toLowerCase().includes(q.toLowerCase()) || (b.customer_phone ?? '').includes(q) || (b.customer_name ?? '').toLowerCase().includes(q.toLowerCase()))
  const valid = list.filter((b) => b.payment_status !== 'cancelled' && b.payment_status !== 'refunded')
  const total = valid.reduce((s, b) => s + Number(b.total), 0)

  function exportCsv() {
    downloadCSV(`bills_${from}_${to}.csv`, [
      ['Invoice', 'Date', 'Type', 'Table', 'Customer', 'Phone', 'Customer GSTIN', 'Discount', 'Taxable', 'CGST', 'SGST', 'IGST', 'Total', 'Paid', 'Status'],
      ...list.map((b) => [b.invoice_no, dateTime(b.created_at), b.doc_type, b.table_label, b.customer_name, b.customer_phone, b.customer_gstin, b.discount, b.taxable_value, b.cgst, b.sgst, b.igst, b.total, b.paid, b.payment_status]),
    ])
  }

  return (
    <div>
      <PageHeader title="Bills" subtitle={`${valid.length} bills · ${inr2(total)}`} actions={<Button variant="secondary" onClick={exportCsv} disabled={!list.length}><Download className="h-4 w-4" />Export CSV</Button>} />
      <Card className="mb-4 grid gap-3 p-3 sm:grid-cols-[1fr_auto_auto_auto]">
        <div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><Input className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Invoice no, name or phone" /></div>
        <Input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
        <Input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
        <Select value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All status</option><option value="paid">Paid</option><option value="unpaid">Unpaid</option><option value="partial">Partly paid</option><option value="refunded">Refunded</option><option value="cancelled">Cancelled</option></Select>
      </Card>
      {loading ? <PageLoader /> : list.length === 0 ? <Card><Empty icon={<Receipt className="h-6 w-6" />} title="No bills in this period" /></Card> : (
        <Card className="overflow-hidden">
          <div className="hidden grid-cols-[1.4fr_1fr_1.2fr_.8fr_.8fr] gap-3 border-b border-slate-100 px-4 py-2.5 text-xs font-semibold uppercase tracking-wide muted sm:grid dark:border-white/10"><span>Invoice</span><span>Table</span><span>Customer</span><span className="text-right">Total</span><span className="text-right">Status</span></div>
          {list.map((b) => (
            <button key={b.id} onClick={() => setOpen(b.id)} className="grid w-full grid-cols-2 gap-x-3 gap-y-0.5 border-b border-slate-100 px-4 py-3 text-left text-sm last:border-0 hover:bg-slate-50 sm:grid-cols-[1.4fr_1fr_1.2fr_.8fr_.8fr] sm:items-center dark:border-white/5 dark:hover:bg-white/5">
              <span><b className="tabular">{b.invoice_no}</b><span className="block text-xs muted">{dateTime(b.created_at)}</span></span>
              <span className="text-right sm:text-left">{b.order_type === 'takeaway' ? 'Takeaway' : b.table_label}</span>
              <span className="truncate muted">{b.customer_name ?? b.customer_phone ?? '—'}</span>
              <span className="text-right font-bold tabular">{inr2(b.total)}</span>
              <span className="col-span-2 text-right sm:col-span-1"><Badge color={statusColor[b.payment_status]}>{b.payment_status}</Badge></span>
            </button>
          ))}
        </Card>
      )}
      <BillModal billId={open} onClose={() => setOpen(null)} onChanged={reload} />
    </div>
  )
}
