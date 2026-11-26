import { useState, type FormEvent } from 'react'
import { Navigate, useNavigate, useSearchParams, Link } from 'react-router-dom'
import { ArrowLeft, Mail } from 'lucide-react'
import { Button, Field, Input, Logo, Segmented, useToast } from '../components/ui'
import { friendly, supabase } from '../lib/supabase'
import { useSession } from '../lib/session'

export default function Auth() {
  const [params] = useSearchParams()
  const { session, ready } = useSession()
  const [mode, setMode] = useState<'login' | 'signup' | 'reset'>(params.get('mode') === 'signup' ? 'signup' : 'login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState<string | null>(null)
  const toast = useToast()
  const nav = useNavigate()
  const next = params.get('next') || '/app'

  if (ready && session) return <Navigate to={next} replace />

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
        if (error) throw error
        nav(next, { replace: true })
      } else if (mode === 'signup') {
        if (password.length < 8) throw new Error('Password must be at least 8 characters')
        const { data, error } = await supabase.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: window.location.origin + '/setup' } })
        if (error) throw error
        if (data.session) nav('/setup', { replace: true })
        else setSent('We sent a confirmation link to your email. Open it, then log in.')
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin + '/account' })
        if (error) throw error
        setSent('Password reset link sent. Check your inbox (and spam).')
      }
    } catch (err) {
      toast.error(friendly(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-navy-800 p-10 text-white lg:flex lg:flex-col">
        <div className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-navy-500/40 blur-3xl" />
        <Logo light />
        <div className="relative mt-auto max-w-md">
          <p className="text-3xl font-bold leading-tight">"Orders from tables come straight to the kitchen. Billing takes 10 seconds now."</p>
          <p className="mt-4 text-navy-200">Run your cafe counter, kitchen and accounts from one screen.</p>
        </div>
      </div>
      <div className="flex flex-col px-5 py-6 sm:px-10">
        <Link to="/" className="flex items-center gap-1 text-sm font-medium muted"><ArrowLeft className="h-4 w-4" />Home</Link>
        <div className="m-auto w-full max-w-sm py-10">
          <div className="lg:hidden"><Logo /></div>
          <h1 className="mt-6 text-2xl font-bold tracking-tight">{mode === 'signup' ? 'Create your account' : mode === 'reset' ? 'Reset password' : 'Welcome back'}</h1>
          <p className="mt-1 text-sm muted">{mode === 'signup' ? '14-day free trial. No card needed.' : mode === 'reset' ? 'We will email you a reset link.' : 'Log in to your cafe. Staff use the same login page.'}</p>
          {mode !== 'reset' && <Segmented className="mt-6 w-full [&>button]:flex-1" value={mode} onChange={(v) => { setMode(v); setSent(null) }} options={[{ value: 'login', label: 'Log in' }, { value: 'signup', label: 'Sign up' }]} />}
          {sent ? (
            <div className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-200">
              <Mail className="mb-2 h-5 w-5" />{sent}
              <button className="mt-3 block font-semibold underline" onClick={() => { setMode('login'); setSent(null) }}>Back to log in</button>
            </div>
          ) : (
            <form onSubmit={submit} className="mt-6 space-y-4">
              <Field label="Email"><Input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@cafe.com" /></Field>
              {mode !== 'reset' && <Field label="Password" hint={mode === 'signup' ? 'At least 8 characters' : undefined}>
                <Input type="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
              </Field>}
              <Button type="submit" size="lg" className="w-full" loading={busy}>{mode === 'signup' ? 'Create account' : mode === 'reset' ? 'Send reset link' : 'Log in'}</Button>
              {mode === 'login' && <button type="button" onClick={() => setMode('reset')} className="block w-full text-center text-sm font-medium text-navy-600 dark:text-navy-300">Forgot password?</button>}
              {mode === 'reset' && <button type="button" onClick={() => setMode('login')} className="block w-full text-center text-sm font-medium text-navy-600">Back to log in</button>}
            </form>
          )}
          <p className="mt-8 text-center text-xs muted">Staff member? Ask your owner for an invite code, sign up, and enter the code on the next screen.</p>
        </div>
      </div>
    </div>
  )
}
