import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { MessageCircle, Printer, XCircle } from 'lucide-react'
import { Badge, Button, Field, Input, Modal, Segmented, Spinner, useToast } from './ui'
import { rpc, supabase } from '../lib/supabase'
import { dateTime, inr, inr2, modeLabel, upiLink } from '../lib/format'
import { getPaper, printBill, setPaper, type PaperSize } from '../lib/print'
import type { Bill } from '../lib/types'
import { useSession } from '../lib/session'

export async function loadBill(id: string) {
  const { data, error } = await supabase.from('bills').select('*, bill_lines(*), bill_payments(*)').eq('id', id).single()
  if (error) throw error
  const b = data as Bill
  b.bill_payments?.sort((a, c) => a.created_at.localeCompare(c.created_at))
  return b
}

export const statusColor: Record<string, string> = { paid: 'green', partial: 'amber', unpaid: 'red', refunded: 'gray', cancelled: 'gray' }
const docName = { tax_invoice: 'Tax invoice', bill_of_supply: 'Bill of supply', receipt: 'Receipt' }

export function PaymentInput({ due, onPay, busy }: { due: number; onPay: (mode: string, amount: number, ref: string) => void; busy?: boolean }) {
  const [mode, setMode] = useState('cash')
  const [amount, setAmount] = useState(String(due))
  const [received, setReceived] = useState('')
  const [ref, setRef] = useState('')
  useEffect(() => { setAmount(String(due)) }, [due])
  const change = mode === 'cash' && Number(received) > Number(amount) ? Number(received) - Number(amount) : 0
  return (
    <div className="space-y-3">
      <Segmented value={mode} onChange={setMode} className="w-full [&>button]:flex-1" options={['cash', 'upi', 'card', 'other'].map((m) => ({ value: m, label: modeLabel[m] }))} />
      <div className="grid grid-cols-2 gap-3">
        <Field label="Amount"><Input type="number" inputMode="decimal" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
        {mode === 'cash'
          ? <Field label="Cash received" hint={change > 0 ? `Return ${inr2(change)}` : undefined}><Input type="number" inputMode="decimal" value={received} onChange={(e) => setReceived(e.target.value)} placeholder="optional" /></Field>
          : <Field label="Reference"><Input value={ref} onChange={(e) => setRef(e.target.value)} placeholder="UTR / last 4" /></Field>}
      </div>
      <div className="flex flex-wrap gap-2">
        {[due, Math.ceil(due / 100) * 100, Math.ceil(due / 500) * 500].filter((v, i, a) => v > 0 && a.indexOf(v) === i).map((v) => (
          <button key={v} type="button" onClick={() => (mode === 'cash' ? setReceived(String(v)) : setAmount(String(v)))} className="rounded-lg bg-slate-100 px-3 py-1.5 text-sm font-semibold dark:bg-white/10">{inr(v)}</button>
        ))}
      </div>
      <Button className="w-full" variant="success" loading={busy} disabled={!(Number(amount) > 0)} onClick={() => onPay(mode, Number(amount), ref)}>Record {modeLabel[mode]} payment {inr2(Number(amount) || 0)}</Button>
    </div>
  )
}

export function UpiQR({ upiId, name, amount, note }: { upiId: string; name: string; amount: number; note: string }) {
  const [src, setSrc] = useState('')
  useEffect(() => { QRCode.toDataURL(upiLink(upiId, name, amount, note), { margin: 1, width: 320, color: { dark: '#0F1F4A' } }).then(setSrc) }, [upiId, name, amount, note])
  return src ? <img src={src} alt="UPI QR" className="mx-auto h-44 w-44 rounded-xl bg-white p-2" /> : <div className="h-44" />
}

export default function BillModal({ billId, onClose, onChanged }: { billId: string | null; onClose: () => void; onChanged?: () => void }) {
  const [bill, setBill] = useState<Bill | null>(null)
  const [busy, setBusy] = useState(false)
  const [cancel, setCancel] = useState(false)
  const [reason, setReason] = useState('')
  const [paper, setP] = useState<PaperSize>(getPaper())
  const { can, current } = useSession()
  const toast = useToast()

  useEffect(() => { setBill(null); setCancel(false); if (billId) loadBill(billId).then(setBill).catch((e) => toast.error(e.message)) }, [billId]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!billId) return null
  const due = bill ? Math.max(0, Number(bill.total) - Number(bill.paid)) : 0
  const closed = bill && (bill.payment_status === 'cancelled' || bill.payment_status === 'refunded')

  async function pay(mode: string, amount: number, ref: string) {
    setBusy(true)
    try {
      await rpc('add_payment', { p_bill: billId, p_mode: mode, p_amount: amount, p_reference: ref || null })
      const b = await loadBill(billId!); setBill(b); onChanged?.()
      toast.success(b.payment_status === 'paid' ? 'Bill fully paid ✓' : 'Payment recorded')
    } catch (e) { toast.error((e as Error).message) } finally { setBusy(false) }
  }
  async function doCancel() {
    setBusy(true)
    try {
      await rpc('cancel_bill', { p_bill: billId, p_reason: reason })
      setBill(await loadBill(billId!)); onChanged?.(); setCancel(false); toast.success('Bill cancelled')
    } catch (e) { toast.error((e as Error).message) } finally { setBusy(false) }
  }
  function whatsapp() {
    if (!bill) return
    const lines = (bill.bill_lines ?? []).map((l) => `${l.qty} x ${l.name} — ${inr2(l.line_total)}`).join('\n')
    const text = `*${bill.seller.name}*\n${docName[bill.doc_type]} ${bill.invoice_no}\n${dateTime(bill.created_at)}\n\n${lines}\n\n*Total: ${inr2(bill.total)}*${due > 0 && bill.seller.upi_id ? `\nPay by UPI: ${bill.seller.upi_id}` : ''}\n\nThank you! 🙏`
    const phone = bill.customer_phone ? '91' + bill.customer_phone : ''
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(text)}`, '_blank')
  }

  return (
    <Modal open onClose={onClose} title={bill ? `${docName[bill.doc_type]} · ${bill.invoice_no}` : 'Bill'} wide
      footer={bill && <>
        <div className="mr-auto flex items-center gap-2">
          <select value={paper} onChange={(e) => { setP(e.target.value as PaperSize); setPaper(e.target.value as PaperSize) }} className="input h-10 w-auto py-0 text-sm"><option value="58">58mm</option><option value="80">80mm</option><option value="a4">A4</option></select>
        </div>
        {current?.limits.whatsapp && <Button variant="secondary" onClick={whatsapp}><MessageCircle className="h-4 w-4" />WhatsApp</Button>}
        <Button onClick={() => printBill(bill)}><Printer className="h-4 w-4" />Print bill</Button>
      </>}>
      {!bill ? <div className="flex justify-center py-10"><Spinner /></div> : (
        <div className="grid gap-5 md:grid-cols-[1fr_300px]">
          <div>
            <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
              <Badge color={statusColor[bill.payment_status]}>{bill.payment_status.toUpperCase()}</Badge>
              <span className="muted">{dateTime(bill.created_at)} · {bill.order_type === 'takeaway' ? 'Takeaway' : `Table ${bill.table_label ?? ''}`}</span>
            </div>
            {(bill.customer_name || bill.customer_phone) && <p className="mb-3 text-sm">Customer: <b>{bill.customer_name}</b> {bill.customer_phone}</p>}
            <div className="rounded-xl border border-slate-200 dark:border-white/10">
              {bill.bill_lines?.map((l) => (
                <div key={l.id} className="flex justify-between gap-3 border-b border-slate-100 px-3 py-2 text-sm last:border-0 dark:border-white/5">
                  <span><span className="font-medium">{l.name}</span><span className="block text-xs muted">{l.qty} × {inr2(l.unit_price)}{bill.doc_type === 'tax_invoice' ? ` · GST ${Number(l.gst_rate)}%` : ''}</span></span>
                  <span className="font-semibold tabular">{inr2(l.line_total)}</span>
                </div>
              ))}
            </div>
            <div className="mt-3 space-y-1 text-sm tabular">
              <Row k="Sub total" v={inr2(bill.subtotal)} />
              {Number(bill.discount) > 0 && <Row k="Discount" v={'-' + inr2(bill.discount)} />}
              {bill.doc_type === 'tax_invoice' && <Row k="Taxable value" v={inr2(bill.taxable_value)} />}
              {Number(bill.cgst) > 0 && <Row k="CGST" v={inr2(bill.cgst)} />}
              {Number(bill.sgst) > 0 && <Row k="SGST" v={inr2(bill.sgst)} />}
              {Number(bill.igst) > 0 && <Row k="IGST" v={inr2(bill.igst)} />}
              {Number(bill.round_off) !== 0 && <Row k="Round off" v={inr2(bill.round_off)} />}
              <div className="flex justify-between border-t border-slate-200 pt-2 text-lg font-bold dark:border-white/10"><span>Total</span><span>{inr2(bill.total)}</span></div>
            </div>
            {bill.bill_payments && bill.bill_payments.length > 0 && (
              <div className="mt-4 space-y-1 text-sm">
                <p className="font-semibold">Payments</p>
                {bill.bill_payments.map((p) => <Row key={p.id} k={`${Number(p.amount) < 0 ? 'Refund' : modeLabel[p.mode]} · ${dateTime(p.created_at)}${p.reference ? ' · ' + p.reference : ''}`} v={inr2(p.amount)} />)}
              </div>
            )}
            {bill.cancel_reason && <p className="mt-3 rounded-lg bg-slate-100 p-2 text-sm dark:bg-white/5">Cancelled: {bill.cancel_reason}</p>}
          </div>
          <div className="space-y-4">
            {!closed && due > 0 && (
              <div className="rounded-2xl bg-slate-50 p-4 dark:bg-white/5">
                <p className="text-sm muted">Balance due</p><p className="mb-3 text-3xl font-extrabold tabular">{inr2(due)}</p>
                {bill.seller.upi_id && <div className="mb-3 text-center"><UpiQR upiId={bill.seller.upi_id} name={bill.seller.upi_name || bill.seller.name} amount={due} note={bill.invoice_no} /><p className="mt-1 text-xs muted">Customer can scan to pay {bill.seller.upi_id}</p></div>}
                <PaymentInput due={due} onPay={pay} busy={busy} />
              </div>
            )}
            {!closed && due === 0 && <div className="rounded-2xl bg-emerald-50 p-4 text-center font-semibold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">✓ Fully paid</div>}
            {!closed && can('owner', 'manager') && (cancel ? (
              <div className="space-y-2 rounded-2xl border border-rose-200 p-3 dark:border-rose-500/30">
                <Field label="Reason for cancelling / refund"><Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. wrong item" /></Field>
                <div className="flex gap-2"><Button variant="ghost" onClick={() => setCancel(false)}>Back</Button><Button variant="danger" className="flex-1" loading={busy} disabled={!reason.trim()} onClick={doCancel}>{Number(bill.paid) > 0 ? `Refund ${inr(bill.paid)} & cancel` : 'Cancel bill'}</Button></div>
              </div>
            ) : <button onClick={() => setCancel(true)} className="flex w-full items-center justify-center gap-1.5 text-sm font-semibold text-rose-600"><XCircle className="h-4 w-4" />Cancel / refund bill</button>)}
          </div>
        </div>
      )}
    </Modal>
  )
}
const Row = ({ k, v }: { k: string; v: string }) => <div className="flex justify-between gap-3"><span className="muted">{k}</span><span>{v}</span></div>
