import QRCode from 'qrcode'
import type { Bill, Order } from './types'
import { amountInWords, dateTime, inr2, modeLabel, upiLink } from './format'

export type PaperSize = '58' | '80' | 'a4'
export const getPaper = (): PaperSize => (localStorage.getItem('cf-paper') as PaperSize) || '80'
export const setPaper = (p: PaperSize) => localStorage.setItem('cf-paper', p)

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
const money = (n: number) => Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

function printHtml(html: string) {
  const frame = document.createElement('iframe')
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'
  document.body.appendChild(frame)
  const doc = frame.contentDocument!
  doc.open(); doc.write(html); doc.close()
  const go = () => {
    frame.contentWindow!.focus()
    frame.contentWindow!.print()
    setTimeout(() => frame.remove(), 1500)
  }
  const imgs = Array.from(doc.images)
  if (imgs.length === 0) setTimeout(go, 50)
  else Promise.all(imgs.map((i) => (i.complete ? Promise.resolve() : new Promise((r) => { i.onload = r; i.onerror = r })))).then(() => setTimeout(go, 50))
}

const css = (paper: PaperSize) => {
  const w = paper === '58' ? '48mm' : paper === '80' ? '72mm' : '180mm'
  const fs = paper === '58' ? '11px' : paper === 'a4' ? '13px' : '12px'
  return `@page { size: ${paper === 'a4' ? 'A4' : `${paper}mm auto`}; margin: ${paper === 'a4' ? '12mm' : '2mm'} }
  * { box-sizing: border-box } body { margin: 0; font-family: 'Courier New', ui-monospace, monospace; color: #000; font-size: ${fs}; line-height: 1.35 }
  .w { width: ${w}; margin: 0 auto } .c { text-align: center } .r { text-align: right } .b { font-weight: 700 } .big { font-size: 1.35em }
  .hr { border-top: 1px dashed #000; margin: 5px 0 } table { width: 100%; border-collapse: collapse } td, th { padding: 1px 0; vertical-align: top }
  th { text-align: left; border-bottom: 1px dashed #000 } .logo { max-height: 48px; max-width: 60%; margin: 0 auto 4px; display: block; filter: grayscale(1) }
  .qr { width: ${paper === '58' ? '30mm' : '36mm'}; display: block; margin: 4px auto } .small { font-size: .88em }`
}

export async function printBill(bill: Bill, opts: { copy?: string } = {}) {
  const paper = getPaper()
  const s = bill.seller
  const title = bill.doc_type === 'tax_invoice' ? 'TAX INVOICE' : bill.doc_type === 'bill_of_supply' ? 'BILL OF SUPPLY' : 'RECEIPT'
  const due = Math.max(0, Number(bill.total) - Number(bill.paid))
  let qr = ''
  if (s.upi_id && due > 0 && bill.payment_status !== 'cancelled' && bill.payment_status !== 'refunded') {
    const data = await QRCode.toDataURL(upiLink(s.upi_id, s.upi_name || s.name, due, bill.invoice_no), { margin: 0, width: 300 })
    qr = `<div class="hr"></div><div class="c b">Scan to pay ${inr2(due)} by UPI</div><img class="qr" src="${data}"/><div class="c small">${esc(s.upi_id)}</div>`
  }
  const lines = (bill.bill_lines ?? []).map((l) => `<tr><td colspan="3">${esc(l.name)}</td></tr>
    <tr><td class="small">${l.qty} x ${money(l.unit_price)}${bill.doc_type === 'tax_invoice' ? ` <span>(${Number(l.gst_rate)}%)</span>` : ''}</td><td></td><td class="r">${money(l.line_total)}</td></tr>`).join('')
  const tax = bill.doc_type === 'tax_invoice'
    ? (Number(bill.igst) > 0
        ? `<tr><td>IGST</td><td class="r">${money(bill.igst)}</td></tr>`
        : `<tr><td>CGST</td><td class="r">${money(bill.cgst)}</td></tr><tr><td>SGST</td><td class="r">${money(bill.sgst)}</td></tr>`)
    : ''
  const payments = (bill.bill_payments ?? []).filter((p) => Number(p.amount) !== 0)
    .map((p) => `<tr><td>${Number(p.amount) < 0 ? 'Refund' : 'Paid'} (${esc(modeLabel[p.mode] ?? p.mode)})</td><td class="r">${money(p.amount)}</td></tr>`).join('')
  const status = bill.payment_status === 'cancelled' || bill.payment_status === 'refunded' ? `<div class="c b big">*** ${bill.payment_status.toUpperCase()} ***</div>` : ''

  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(bill.invoice_no)}</title><style>${css(paper)}</style></head><body><div class="w">
    ${s.logo_url ? `<img class="logo" src="${esc(s.logo_url)}" crossorigin="anonymous"/>` : ''}
    <div class="c b big">${esc(s.name)}</div>
    <div class="c small">${esc([s.address, s.city, s.pincode].filter(Boolean).join(', '))}</div>
    ${s.phone ? `<div class="c small">Ph: ${esc(s.phone)}</div>` : ''}
    ${s.gstin ? `<div class="c small b">GSTIN: ${esc(s.gstin)}</div>` : ''}
    ${s.scheme === 'composition' ? `<div class="c small">Composition taxable person, not eligible to collect tax on supplies</div>` : ''}
    <div class="hr"></div><div class="c b">${title}${opts.copy ? ` (${esc(opts.copy)})` : ''}</div>${status}
    <table><tr><td>No: <span class="b">${esc(bill.invoice_no)}</span></td></tr><tr><td>${esc(dateTime(bill.created_at))}</td></tr>
    <tr><td>${bill.order_type === 'takeaway' ? 'Takeaway' : 'Table: ' + esc(bill.table_label ?? '-')}</td></tr>
    ${bill.customer_name || bill.customer_phone ? `<tr><td>Customer: ${esc(bill.customer_name ?? '')} ${esc(bill.customer_phone ?? '')}</td></tr>` : ''}
    ${bill.customer_gstin ? `<tr><td>Cust. GSTIN: ${esc(bill.customer_gstin)}</td></tr>` : ''}
    ${bill.doc_type === 'tax_invoice' ? `<tr><td class="small">SAC: ${esc(s.sac)} · Place of supply: ${esc(s.state ?? '')}${bill.interstate ? ' (Inter-state)' : ''}</td></tr>` : ''}</table>
    <div class="hr"></div><table><tr><th>Item</th><th></th><th class="r">Amt</th></tr>${lines}</table><div class="hr"></div>
    <table><tr><td>Sub total</td><td class="r">${money(bill.subtotal)}</td></tr>
    ${Number(bill.discount) > 0 ? `<tr><td>Discount</td><td class="r">-${money(bill.discount)}</td></tr>` : ''}
    ${bill.doc_type === 'tax_invoice' ? `<tr><td>Taxable value</td><td class="r">${money(bill.taxable_value)}</td></tr>` : ''}
    ${tax}${Number(bill.round_off) !== 0 ? `<tr><td>Round off</td><td class="r">${money(bill.round_off)}</td></tr>` : ''}
    <tr><td class="b big">TOTAL</td><td class="r b big">₹${money(bill.total)}</td></tr></table>
    <div class="small">${esc(amountInWords(Number(bill.total)))}</div>
    ${bill.doc_type === 'tax_invoice' && s.prices_include_gst ? '<div class="small">Prices are inclusive of GST</div>' : ''}
    ${payments ? `<div class="hr"></div><table>${payments}${due > 0 ? `<tr><td class="b">Balance due</td><td class="r b">${money(due)}</td></tr>` : ''}</table>` : ''}
    ${qr}<div class="hr"></div><div class="c">${esc(s.footer || 'Thank you! Visit again ☕')}</div><div class="c small">Powered by CafeFlow</div><br/>
  </div></body></html>`
  printHtml(html)
}

// Kitchen Order Ticket
export function printKOT(order: Order) {
  const paper = getPaper() === 'a4' ? '80' : getPaper()
  const items = (order.order_items ?? []).map((i) => `<tr><td class="b big">${i.qty} x</td><td class="b big">${esc(i.name)}${i.variant ? ` (${esc(i.variant)})` : ''}
    ${i.addons?.length ? `<div class="small">+ ${esc(i.addons.map((a) => a.name).join(', '))}</div>` : ''}${i.note ? `<div class="small">» ${esc(i.note)}</div>` : ''}</td></tr>`).join('')
  printHtml(`<!doctype html><html><head><meta charset="utf-8"><title>KOT ${order.order_no}</title><style>${css(paper)}</style></head><body><div class="w">
    <div class="c b big">KOT #${order.order_no}</div><div class="c b">${order.order_type === 'takeaway' ? 'TAKEAWAY' : 'TABLE ' + esc(order.table_label ?? '')}</div>
    <div class="c small">${esc(dateTime(order.created_at))}${order.customer_name ? ' · ' + esc(order.customer_name) : ''}</div><div class="hr"></div>
    <table>${items}</table>${order.note ? `<div class="hr"></div><div class="b">Note: ${esc(order.note)}</div>` : ''}<div class="hr"></div><br/></div></body></html>`)
}

// A table-top QR card (A4: 2 per row) for every table
export async function printTableQRs(cafeName: string, tables: { label: string; kind: string; qr_token: string }[], origin: string) {
  const cards = await Promise.all(tables.map(async (t) => {
    const img = await QRCode.toDataURL(`${origin}/t/${t.qr_token}`, { margin: 1, width: 600, color: { dark: '#0F1F4A' } })
    return `<div class="card"><div class="brand">${esc(cafeName)}</div><div class="t">${t.kind === 'takeaway' ? 'Takeaway / Counter' : 'Table ' + esc(t.label)}</div>
      <img src="${img}"/><div class="s">Scan · Order · Relax</div><div class="h">Menu dekhein aur yahin se order karein</div></div>`
  }))
  printHtml(`<!doctype html><html><head><meta charset="utf-8"><title>Table QR codes</title><style>
    @page { size: A4; margin: 10mm } body { margin: 0; font-family: Inter, Arial, sans-serif; color: #0F1F4A }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8mm } .card { border: 2px solid #1E3A8A; border-radius: 6mm; padding: 7mm; text-align: center; break-inside: avoid }
    .brand { font-weight: 800; font-size: 18px; letter-spacing: .5px } .t { margin-top: 2mm; font-size: 26px; font-weight: 800; color: #1E3A8A }
    img { width: 58mm; height: 58mm; margin: 4mm auto; display: block } .s { font-weight: 700; font-size: 15px } .h { font-size: 12px; color: #475569; margin-top: 1mm }
  </style></head><body><div class="grid">${cards.join('')}</div></body></html>`)
}
