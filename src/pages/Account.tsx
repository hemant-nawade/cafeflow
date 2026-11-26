import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Button, Card, Field, Input, Logo, useToast } from '../components/ui'
import { friendly, supabase } from '../lib/supabase'
import { useSession } from '../lib/session'

export default function Account() {
  const { session, signOut } = useSession()
  const [pw, setPw] = useState('')
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  async function save(e: FormEvent) {
    e.preventDefault()
    if (pw.length < 8) return toast.error('Password must be at least 8 characters')
    setBusy(true)
    const { error } = await supabase.auth.updateUser({ password: pw })
    setBusy(false)
    if (error) toast.error(friendly(error)); else { toast.success('Password updated'); setPw('') }
  }
  return (
    <div className="mx-auto max-w-md px-5 py-10">
      <Logo />
      <Card className="mt-6 p-6">
        <h1 className="text-xl font-bold">My account</h1>
        <p className="mt-1 text-sm muted">{session?.user.email}</p>
        <form onSubmit={save} className="mt-5 space-y-4">
          <Field label="New password"><Input type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
          <Button loading={busy} className="w-full">Update password</Button>
        </form>
        <div className="mt-5 flex justify-between text-sm"><Link to="/app" className="font-semibold text-navy-600">Go to dashboard →</Link><button onClick={signOut} className="muted">Log out</button></div>
      </Card>
    </div>
  )
}
