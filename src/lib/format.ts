export const inr = (n: number | string | null | undefined, decimals = false) =>
  '₹' + Number(n ?? 0).toLocaleString('en-IN', { minimumFractionDigits: decimals ? 2 : 0, maximumFractionDigits: decimals ? 2 : 0 })

export const inr2 = (n: number | string | null | undefined) => inr(n, true)

export const dateTime = (d: string | Date) =>
  new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' })

export const dateOnly = (d: string | Date) =>
  new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })

export const timeOnly = (d: string | Date) =>
  new Date(d).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' })

export function minutesSince(d: string | null | undefined) {
  if (!d) return 0
  return Math.max(0, Math.floor((Date.now() - new Date(d).getTime()) / 60000))
}

export const todayIST = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10)
export const daysAgoIST = (n: number) => new Date(Date.now() + 5.5 * 3600e3 - n * 864e5).toISOString().slice(0, 10)

export const roleLabel: Record<string, string> = { owner: 'Owner', manager: 'Manager', cashier: 'Cashier', kitchen: 'Kitchen', waiter: 'Waiter' }
export const tierLabel: Record<string, string> = { gold: 'Gold', premium: 'Premium', diamond: 'Diamond' }
export const modeLabel: Record<string, string> = { cash: 'Cash', upi: 'UPI', card: 'Card', other: 'Other' }

// Number → Indian words for the bill ("Three Hundred Forty Rupees Only")
export function amountInWords(num: number) {
  const a = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen']
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety']
  const two = (n: number) => (n < 20 ? a[n] : b[Math.floor(n / 10)] + (n % 10 ? ' ' + a[n % 10] : ''))
  const three = (n: number) => (n >= 100 ? a[Math.floor(n / 100)] + ' Hundred' + (n % 100 ? ' ' + two(n % 100) : '') : two(n))
  let n = Math.round(num)
  if (n === 0) return 'Zero Rupees Only'
  const parts: string[] = []
  const crore = Math.floor(n / 1e7); n %= 1e7
  const lakh = Math.floor(n / 1e5); n %= 1e5
  const th = Math.floor(n / 1e3); n %= 1e3
  if (crore) parts.push(three(crore) + ' Crore')
  if (lakh) parts.push(two(lakh) + ' Lakh')
  if (th) parts.push(two(th) + ' Thousand')
  if (n) parts.push(three(n))
  return parts.join(' ') + ' Rupees Only'
}

export function upiLink(upiId: string, name: string, amount: number, note: string) {
  const p = new URLSearchParams({ pa: upiId, pn: name, am: Number(amount).toFixed(2), cu: 'INR', tn: note })
  return 'upi://pay?' + p.toString()
}
