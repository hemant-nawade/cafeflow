import { useState } from 'react'
import { Button, Card, Field, Input, PageHeader, PageLoader, Toggle, useToast } from '../../components/ui'
import { useAsync } from '../../lib/hooks'
import { rpc, supabase } from '../../lib/supabase'
import { dateTime } from '../../lib/format'

interface Audit { action: string; cafe: string | null; actor: string | null; details: Record<string, unknown>; created_at: string }

export default function AdminSettings() {
  const toast = useToast()
  const { data, loading } = useAsync(async () => {
    const [s, a] = await Promise.all([supabase.from('platform_settings').select('key,value'), rpc<Audit[]>('admin_audit', { p_limit: 150 })])
    return { settings: Object.fromEntries((s.data ?? []).map((r: { key: string; value: unknown }) => [r.key, r.value])), audit: a }
  }, [])
  const [f, setF] = useState<Record<string, unknown> | null>(null)
  if (loading || !data) return <PageLoader />
  const v = f ?? data.settings
  const set = (k: string, val: unknown) => setF({ ...v, [k]: val })

  async function save() {
    try {
      for (const k of ['trial_days', 'grace_days', 'require_approval', 'support_email', 'support_phone']) {
        const val = k.endsWith('_days') ? Number(v[k]) : v[k]
        if (JSON.stringify(val) !== JSON.stringify(data!.settings[k])) await rpc('admin_set_setting', { p_key: k, p_value: val })
      }
      toast.success('Settings saved')
    } catch (e) { toast.error((e as Error).message) }
  }

  return (
    <div>
      <PageHeader title="Settings & audit log" />
      <Card className="mb-6 max-w-2xl space-y-4 p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Free trial days"><Input type="number" value={String(v.trial_days ?? 14)} onChange={(e) => set('trial_days', e.target.value)} /></Field>
          <Field label="Grace days after failed payment"><Input type="number" value={String(v.grace_days ?? 5)} onChange={(e) => set('grace_days', e.target.value)} /></Field>
          <Field label="Support email"><Input value={String(v.support_email ?? '')} onChange={(e) => set('support_email', e.target.value)} /></Field>
          <Field label="Support phone"><Input value={String(v.support_phone ?? '')} onChange={(e) => set('support_phone', e.target.value)} /></Field>
        </div>
        <Toggle checked={Boolean(v.require_approval)} onChange={(x) => set('require_approval', x)} label="New cafes need admin approval before going live" />
        <Button onClick={save}>Save settings</Button>
      </Card>
      <h3 className="mb-2 font-bold">Audit log (latest 150)</h3>
      <Card className="overflow-x-auto">
        <table className="w-full min-w-[700px] text-sm">
          <tbody>{data.audit.map((a, i) => (
            <tr key={i} className="border-b border-slate-100 last:border-0 dark:border-white/5"><td className="whitespace-nowrap p-3 text-xs muted">{dateTime(a.created_at)}</td><td className="font-medium">{a.action}</td><td>{a.cafe ?? '—'}</td><td className="text-xs muted">{a.actor ?? 'system'}</td><td className="max-w-[260px] truncate pr-3 font-mono text-xs muted">{JSON.stringify(a.details)}</td></tr>
          ))}</tbody>
        </table>
      </Card>
    </div>
  )
}
