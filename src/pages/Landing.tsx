import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { BarChart3, Check, ChefHat, Printer, QrCode, Receipt, ShieldCheck, Smartphone, Users, Zap } from 'lucide-react'
import { Logo } from '../components/ui'
import { supabase } from '../lib/supabase'
import { useSession } from '../lib/session'
import type { Plan } from '../lib/types'

const FALLBACK: Plan[] = [
  { tier: 'gold', name: 'Gold', monthly_price: 499, yearly_price: 4990, sort: 1, limits: {} as Plan['limits'], features: ['POS billing (GST & non-GST)', 'QR table ordering', 'Menu management', 'Kitchen display', '1 cafe outlet', 'Basic sales reports'] },
  { tier: 'premium', name: 'Premium', monthly_price: 999, yearly_price: 9990, sort: 2, limits: {} as Plan['limits'], features: ['Everything in Gold', 'Inventory & stock alerts', 'Staff accounts & roles (10)', 'Customer analytics', 'Advanced reports', 'WhatsApp bill sharing'] },
  { tier: 'diamond', name: 'Diamond', monthly_price: 1999, yearly_price: 19990, sort: 3, limits: {} as Plan['limits'], features: ['Everything in Premium', 'Up to 5 outlets', 'Advanced analytics', 'Custom branding on menu & bills', 'Priority support', 'Higher usage limits'] },
]

const FEATURES = [
  { icon: QrCode, title: 'QR table ordering', text: 'Customers scan, browse the menu and order from their phone. No app download.' },
  { icon: ChefHat, title: 'Kitchen display', text: 'Orders land on the kitchen screen instantly — New, Preparing, Ready. KOT printing too.' },
  { icon: Receipt, title: 'GST & non-GST billing', text: 'Tax invoice, bill of supply or simple receipt. CGST/SGST/IGST and round-off done for you.' },
  { icon: Printer, title: 'Thermal bill print', text: '58mm / 80mm / A4 printing with a UPI QR on the bill so guests can pay in seconds.' },
  { icon: BarChart3, title: 'Reports that matter', text: 'Daily sales, top items, payment modes, GST summary and profit after expenses.' },
  { icon: Users, title: 'Staff roles', text: 'Owner, manager, cashier, kitchen and waiter — everyone sees only what they need.' },
]

export default function Landing() {
  const { session } = useSession()
  const [plans, setPlans] = useState<Plan[]>(FALLBACK)
  const [yearly, setYearly] = useState(false)
  useEffect(() => {
    supabase.from('plans_config').select('tier,name,monthly_price,yearly_price,features,sort,limits').order('sort').then(({ data }) => data?.length && setPlans(data as Plan[]))
  }, [])

  return (
    <div className="min-h-screen bg-white text-slate-800 dark:bg-navy-950 dark:text-slate-100">
      <header className="sticky top-0 z-20 border-b border-slate-100 bg-white/85 backdrop-blur dark:border-white/10 dark:bg-navy-950/85">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3">
          <Logo />
          <div className="flex items-center gap-2">
            <a href="#pricing" className="hidden rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 sm:block dark:text-slate-300 dark:hover:bg-white/5">Pricing</a>
            {session
              ? <Link to="/app" className="rounded-xl bg-navy-700 px-4 py-2 text-sm font-semibold text-white">Open dashboard</Link>
              : <><Link to="/login" className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/5">Log in</Link>
                <Link to="/login?mode=signup" className="rounded-xl bg-navy-700 px-4 py-2 text-sm font-semibold text-white hover:bg-navy-800">Start free trial</Link></>}
          </div>
        </div>
      </header>

      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute -top-40 right-[-10%] h-[520px] w-[520px] rounded-full bg-navy-200/50 blur-3xl dark:bg-navy-700/30" />
        <div className="pointer-events-none absolute -bottom-40 left-[-10%] h-[420px] w-[420px] rounded-full bg-cream-200/70 blur-3xl dark:bg-coffee-700/20" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-5 py-16 lg:grid-cols-2 lg:py-24">
          <div>
            <span className="chip bg-navy-50 text-navy-700 dark:bg-white/10 dark:text-navy-200"><Zap className="h-3.5 w-3.5" />Made for Indian cafes</span>
            <h1 className="mt-4 text-4xl font-extrabold leading-[1.08] tracking-tight text-slate-900 sm:text-5xl dark:text-white">
              QR orders, kitchen display & GST billing — <span className="text-navy-600 dark:text-navy-300">in one simple app.</span>
            </h1>
            <p className="mt-5 max-w-xl text-lg text-slate-600 dark:text-slate-300">Guests order from the table, the kitchen sees it instantly, and you print a clean bill with a UPI QR. Works on any phone, tablet or laptop.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/login?mode=signup" className="rounded-xl bg-navy-700 px-6 py-3.5 font-semibold text-white shadow-lg shadow-navy-900/20 hover:bg-navy-800">Start 14-day free trial</Link>
              <a href="#features" className="rounded-xl border border-slate-300 px-6 py-3.5 font-semibold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:text-slate-200 dark:hover:bg-white/5">See features</a>
            </div>
            <p className="mt-4 flex items-center gap-2 text-sm muted"><ShieldCheck className="h-4 w-4 text-emerald-600" />No card needed for the trial · Cancel anytime</p>
          </div>
          {/* product preview */}
          <div className="relative mx-auto w-full max-w-md">
            <div className="card rotate-[-2deg] p-4">
              <div className="mb-3 flex items-center justify-between"><span className="font-bold">Live orders</span><span className="chip bg-rose-50 text-rose-600">2 new</span></div>
              {[['T4', 'Cappuccino ×2, Veg Club Sandwich', 'New', 'bg-rose-50 text-rose-600'], ['T2', 'Cold Coffee, French Fries', 'Preparing', 'bg-amber-50 text-amber-700'], ['Takeaway', 'Cafe Latte (Large)', 'Ready', 'bg-emerald-50 text-emerald-700']].map(([t, items, s, c]) => (
                <div key={t} className="mb-2 flex items-center gap-3 rounded-xl border border-slate-100 p-3 dark:border-white/10">
                  <span className="flex h-10 w-12 items-center justify-center rounded-lg bg-navy-50 text-xs font-bold text-navy-700 dark:bg-white/10 dark:text-navy-200">{t}</span>
                  <span className="flex-1 truncate text-sm">{items}</span><span className={`chip ${c}`}>{s}</span>
                </div>
              ))}
            </div>
            <div className="card absolute -bottom-10 -right-2 w-48 rotate-[4deg] p-3 font-mono text-[10px] leading-tight sm:-right-8">
              <p className="text-center font-bold">BREW HAVEN</p><p className="text-center">TAX INVOICE</p><p className="my-1 border-t border-dashed" />
              <p className="flex justify-between"><span>Cappuccino x2</span><span>320.00</span></p><p className="flex justify-between"><span>CGST 2.5%</span><span>7.62</span></p>
              <p className="flex justify-between"><span>SGST 2.5%</span><span>7.62</span></p><p className="my-1 border-t border-dashed" /><p className="flex justify-between font-bold"><span>TOTAL</span><span>₹320</span></p>
              <div className="mx-auto mt-1 grid h-12 w-12 grid-cols-4 gap-px">{Array.from({ length: 16 }).map((_, i) => <span key={i} className={(i * 7) % 3 ? 'bg-slate-900 dark:bg-white' : ''} />)}</div>
            </div>
          </div>
        </div>
      </section>

      <section id="features" className="border-t border-slate-100 bg-slate-50 py-16 dark:border-white/10 dark:bg-navy-900/50">
        <div className="mx-auto max-w-6xl px-5">
          <h2 className="text-center text-3xl font-bold tracking-tight">Everything a cafe counter needs</h2>
          <p className="mx-auto mt-2 max-w-xl text-center muted">Built for busy evenings — fast, clear, and hard to get wrong.</p>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <div key={f.title} className="card p-5">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy-700 text-white"><f.icon className="h-5 w-5" /></span>
                <h3 className="mt-4 font-bold">{f.title}</h3><p className="mt-1 text-sm muted">{f.text}</p>
              </div>
            ))}
          </div>
          <div className="mt-10 grid gap-4 rounded-2xl bg-navy-800 p-6 text-white sm:grid-cols-3">
            {[['1', 'Sign up & add your menu', 'A starter menu is ready in seconds — edit prices and items.'], ['2', 'Print table QR codes', 'Stick them on tables. Customers order from their phone.'], ['3', 'Accept, cook, bill', 'Accept orders, track the kitchen, print the bill. Done.']].map(([n, t, d]) => (
              <div key={n}><span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 font-bold">{n}</span><p className="mt-3 font-semibold">{t}</p><p className="mt-1 text-sm text-navy-100">{d}</p></div>
            ))}
          </div>
        </div>
      </section>

      <section id="pricing" className="py-16">
        <div className="mx-auto max-w-6xl px-5">
          <h2 className="text-center text-3xl font-bold tracking-tight">Simple monthly pricing</h2>
          <p className="mt-2 text-center muted">14 days free on all features. Then pick a plan — renews automatically by UPI Autopay or card.</p>
          <div className="mt-6 flex justify-center">
            <div className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-white/5">
              <button onClick={() => setYearly(false)} className={`rounded-lg px-4 py-1.5 text-sm font-semibold ${!yearly ? 'bg-white shadow-sm dark:bg-navy-700' : 'muted'}`}>Monthly</button>
              <button onClick={() => setYearly(true)} className={`rounded-lg px-4 py-1.5 text-sm font-semibold ${yearly ? 'bg-white shadow-sm dark:bg-navy-700' : 'muted'}`}>Yearly <span className="text-emerald-600">2 months free</span></button>
            </div>
          </div>
          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {plans.map((p) => (
              <div key={p.tier} className={`card relative flex flex-col p-6 ${p.tier === 'premium' ? 'ring-2 ring-navy-600' : ''}`}>
                {p.tier === 'premium' && <span className="chip absolute -top-3 left-6 bg-navy-700 text-white">Most popular</span>}
                <h3 className="text-lg font-bold">{p.name}</h3>
                <p className="mt-2"><span className="text-4xl font-extrabold tracking-tight">₹{(yearly ? p.yearly_price : p.monthly_price).toLocaleString('en-IN')}</span><span className="muted">/{yearly ? 'year' : 'month'}</span></p>
                <p className="text-xs muted">+ GST as applicable</p>
                <ul className="mt-5 flex-1 space-y-2.5 text-sm">{p.features.map((f) => <li key={f} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />{f}</li>)}</ul>
                <Link to="/login?mode=signup" className={`mt-6 rounded-xl px-4 py-3 text-center font-semibold ${p.tier === 'premium' ? 'bg-navy-700 text-white hover:bg-navy-800' : 'border border-slate-300 hover:bg-slate-50 dark:border-white/15 dark:hover:bg-white/5'}`}>Start free trial</Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-100 py-8 dark:border-white/10">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 text-sm muted">
          <Logo className="text-base" /><span className="flex items-center gap-1.5"><Smartphone className="h-4 w-4" />Works in any browser — phone, tablet or PC</span><span>© {new Date().getFullYear()} CafeFlow</span>
        </div>
      </footer>
    </div>
  )
}
