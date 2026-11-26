import { configProblem } from '../lib/supabase'

export default function NotConfigured() {
  return (
    <div className="mx-auto max-w-xl px-6 py-16">
      <h1 className="text-2xl font-bold">CafeFlow is not connected yet</h1>
      {configProblem && <p className="mt-3 rounded-xl bg-rose-50 p-3 text-sm font-medium text-rose-700">{configProblem}</p>}
      <p className="mt-3 text-sm muted">On Vercel: Project → Settings → Environment Variables → fix the value → Deployments → Redeploy.</p>
      <p className="mt-3 muted">Create a file named <code className="rounded bg-slate-100 px-1.5 dark:bg-white/10">.env</code> in the project folder (copy <code>.env.example</code>) and fill in your Supabase URL and anon key, then restart <code>npm run dev</code>.</p>
      <pre className="mt-4 overflow-x-auto rounded-xl bg-navy-950 p-4 text-sm text-navy-100">{`VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJ...`}</pre>
      <p className="mt-4 text-sm muted">Full steps are in <b>docs/SETUP.md</b>.</p>
    </div>
  )
}
