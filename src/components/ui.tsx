import { createContext, useCallback, useContext, useEffect, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { CheckCircle2, Loader2, X, AlertTriangle, Info } from 'lucide-react'

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success' | 'warm'
const variants: Record<Variant, string> = {
  primary: 'bg-navy-700 text-white hover:bg-navy-800 active:bg-navy-900 shadow-sm shadow-navy-900/20 dark:bg-navy-500 dark:hover:bg-navy-400',
  secondary: 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-50 dark:bg-white/5 dark:text-slate-100 dark:border-white/15 dark:hover:bg-white/10',
  ghost: 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10',
  danger: 'bg-rose-600 text-white hover:bg-rose-700',
  success: 'bg-emerald-600 text-white hover:bg-emerald-700',
  warm: 'bg-coffee-600 text-white hover:bg-coffee-700',
}

export function Button({ variant = 'primary', size = 'md', loading, className, children, disabled, ...p }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg'; loading?: boolean }) {
  const sizes = { sm: 'h-8 px-3 text-sm rounded-lg', md: 'h-10 px-4 text-[15px] rounded-xl', lg: 'h-12 px-5 text-base rounded-xl' }
  return (
    <button {...p} disabled={disabled || loading}
      className={cx('inline-flex select-none items-center justify-center gap-2 whitespace-nowrap font-semibold transition disabled:cursor-not-allowed disabled:opacity-50', sizes[size], variants[variant], className)}>
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  )
}

export function Field({ label, hint, error, children, className }: { label?: string; hint?: string; error?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cx('block', className)}>
      {label && <span className="label">{label}</span>}
      {children}
      {error ? <span className="mt-1 block text-xs text-rose-600">{error}</span> : hint && <span className="mt-1 block text-xs muted">{hint}</span>}
    </label>
  )
}
export const Input = ({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={cx('input', className)} />
export const Select = ({ className, children, ...p }: SelectHTMLAttributes<HTMLSelectElement>) => <select {...p} className={cx('input pr-8', className)}>{children}</select>
export const Textarea = ({ className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea {...p} className={cx('input min-h-[80px]', className)} />

export function Toggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label?: ReactNode; disabled?: boolean }) {
  return (
    <button type="button" disabled={disabled} onClick={() => onChange(!checked)} className="flex items-center gap-3 text-left disabled:opacity-50">
      <span className={cx('relative h-6 w-11 shrink-0 rounded-full transition', checked ? 'bg-navy-600' : 'bg-slate-300 dark:bg-white/20')}>
        <span className={cx('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all', checked ? 'left-[22px]' : 'left-0.5')} />
      </span>
      {label && <span className="text-sm">{label}</span>}
    </button>
  )
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cx('card', className)}>{children}</div>
}

const badgeColors: Record<string, string> = {
  blue: 'bg-navy-50 text-navy-700 dark:bg-navy-500/15 dark:text-navy-200',
  green: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  amber: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  red: 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300',
  gray: 'bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300',
  violet: 'bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300',
}
export const Badge = ({ color = 'gray', children, className }: { color?: keyof typeof badgeColors | string; children: ReactNode; className?: string }) =>
  <span className={cx('chip', badgeColors[color] ?? badgeColors.gray, className)}>{children}</span>

export const Spinner = ({ className }: { className?: string }) => <Loader2 className={cx('h-5 w-5 animate-spin text-navy-500', className)} />
export const PageLoader = () => <div className="flex h-[50vh] items-center justify-center"><Spinner className="h-7 w-7" /></div>

export function Empty({ icon, title, text, action }: { icon?: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      {icon && <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-navy-50 text-navy-600 dark:bg-white/5 dark:text-navy-200">{icon}</div>}
      <p className="font-semibold">{title}</p>
      {text && <p className="mt-1 max-w-sm text-sm muted">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-[22px] font-bold tracking-tight text-slate-900 dark:text-white">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function Modal({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 backdrop-blur-[2px] sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={cx('flex max-h-[92vh] w-full flex-col rounded-t-3xl bg-white shadow-2xl animate-slide-up dark:bg-navy-900 sm:rounded-2xl sm:animate-pop-in', wide ? 'sm:max-w-3xl' : 'sm:max-w-lg')}>
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-white/10">
          <h3 className="text-lg font-bold">{title}</h3>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10" aria-label="Close"><X className="h-5 w-5" /></button>
        </div>
        <div className="scroll-thin flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 px-5 py-3 dark:border-white/10">{footer}</div>}
      </div>
    </div>
  )
}

export function Stat({ label, value, icon, tone = 'blue', sub }: { label: string; value: ReactNode; icon?: ReactNode; tone?: 'blue' | 'green' | 'amber' | 'violet' | 'red'; sub?: ReactNode }) {
  const tones = { blue: 'bg-navy-50 text-navy-600 dark:bg-navy-500/15 dark:text-navy-200', green: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300', amber: 'bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300', violet: 'bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300', red: 'bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300' }
  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-2">
        <p className="text-[13px] font-medium muted">{label}</p>
        {icon && <span className={cx('flex h-8 w-8 items-center justify-center rounded-lg', tones[tone])}>{icon}</span>}
      </div>
      <p className="mt-1 text-2xl font-bold tracking-tight tabular">{value}</p>
      {sub && <p className="mt-0.5 text-xs muted">{sub}</p>}
    </Card>
  )
}

export function Segmented<T extends string>({ value, onChange, options, className }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; className?: string }) {
  return (
    <div className={cx('inline-flex rounded-xl bg-slate-100 p-1 dark:bg-white/5', className)}>
      {options.map((o) => (
        <button key={o.value} type="button" onClick={() => onChange(o.value)}
          className={cx('rounded-lg px-3 py-1.5 text-sm font-semibold transition', value === o.value ? 'bg-white text-navy-700 shadow-sm dark:bg-navy-700 dark:text-white' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white')}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function BarChart({ data, height = 160, format = (n: number) => String(n) }: { data: { label: string; value: number }[]; height?: number; format?: (n: number) => string }) {
  const max = Math.max(1, ...data.map((d) => d.value))
  return (
    <div className="flex items-end gap-1.5" style={{ height }}>
      {data.map((d, i) => (
        <div key={i} className="group flex h-full flex-1 flex-col items-center justify-end gap-1">
          <span className="text-[10px] font-semibold text-slate-500 opacity-0 transition group-hover:opacity-100 tabular">{format(d.value)}</span>
          <div className="w-full max-w-[38px] rounded-t-md bg-gradient-to-t from-navy-600 to-navy-400 transition-all dark:from-navy-500 dark:to-navy-300" style={{ height: `${Math.max(2, (d.value / max) * (height - 34))}px` }} title={`${d.label}: ${format(d.value)}`} />
          <span className="w-full truncate text-center text-[10px] muted">{d.label}</span>
        </div>
      ))}
    </div>
  )
}

export function Bars({ rows, format = (n: number) => String(n) }: { rows: { label: string; value: number }[]; format?: (n: number) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.value))
  return (
    <div className="space-y-2.5">
      {rows.map((r) => (
        <div key={r.label}>
          <div className="mb-1 flex justify-between text-sm"><span className="truncate pr-2">{r.label}</span><span className="font-semibold tabular">{format(r.value)}</span></div>
          <div className="h-2 rounded-full bg-slate-100 dark:bg-white/5"><div className="h-2 rounded-full bg-navy-500" style={{ width: `${(r.value / max) * 100}%` }} /></div>
        </div>
      ))}
    </div>
  )
}

// ---------- toasts ----------
type Toast = { id: number; kind: 'success' | 'error' | 'info'; text: string }
const ToastCtx = createContext<(kind: Toast['kind'], text: string) => void>(() => {})
export const useToast = () => {
  const push = useContext(ToastCtx)
  return { success: (t: string) => push('success', t), error: (t: string) => push('error', t), info: (t: string) => push('info', t) }
}
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([])
  const push = useCallback((kind: Toast['kind'], text: string) => {
    const id = Date.now() + Math.random()
    setItems((x) => [...x.slice(-2), { id, kind, text }])
    setTimeout(() => setItems((x) => x.filter((t) => t.id !== id)), kind === 'error' ? 5000 : 3000)
  }, [])
  const icon = { success: <CheckCircle2 className="h-5 w-5 text-emerald-500" />, error: <AlertTriangle className="h-5 w-5 text-rose-500" />, info: <Info className="h-5 w-5 text-navy-500" /> }
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-3 z-[60] flex flex-col items-center gap-2 px-3 print:hidden">
        {items.map((t) => (
          <div key={t.id} className="pointer-events-auto flex max-w-md items-start gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium shadow-lg animate-pop-in dark:border-white/10 dark:bg-navy-800">
            {icon[t.kind]}<span>{t.text}</span>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  )
}

export function Logo({ className, light }: { className?: string; light?: boolean }) {
  return (
    <span className={cx('inline-flex items-center gap-2 font-extrabold tracking-tight', className)}>
      <img src="/favicon.svg" alt="" className="h-8 w-8" />
      <span className={light ? 'text-white' : 'text-navy-800 dark:text-white'}>Cafe<span className="text-navy-500 dark:text-navy-300">Flow</span></span>
    </span>
  )
}

export function VegMark({ veg }: { veg: boolean }) {
  return (
    <span title={veg ? 'Veg' : 'Non-veg'} className={cx('inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] border-[1.5px]', veg ? 'border-emerald-600' : 'border-rose-700')}>
      <span className={cx('h-1.5 w-1.5 rounded-full', veg ? 'bg-emerald-600' : 'bg-rose-700')} />
    </span>
  )
}
