import { Link } from 'react-router-dom'
import { ArrowRight, Inbox, Leaf, Package, PlusCircle, Recycle, Store, Wallet } from 'lucide-react'
import type { ReactNode } from 'react'
import { useAuth } from '../services/auth.tsx'
import { supabase } from '../services/supabase.ts'
import { check, checkMaybe, useLoader } from '../services/api.ts'
import { Alert, Card, EmptyState, PageHeader, Spinner } from '../components/ui.tsx'
import type { ImpactRecord } from '../types/app.ts'
import { otherUnitTotals } from '../components/ImpactPanel.tsx'
import { formatPercent, formatQuantity, formatUGX } from '../utils/format.ts'

const ACTIVE = ['pending_acceptance', 'accepted', 'in_progress', 'ready_for_confirmation'] as const

/** Totals per unit, because recovered material in kg, metres and pieces cannot be added together. */
export function summarizeImpact(records: ImpactRecord[]) {
  const byUnit = new Map<string, { recovered: number; newUsed: number; baseline: number; reduction: number }>()
  for (const r of records) {
    if (!r.unit) continue
    const t = byUnit.get(r.unit) ?? { recovered: 0, newUsed: 0, baseline: 0, reduction: 0 }
    t.recovered += Number(r.recovered_material_qty)
    t.newUsed += Number(r.actual_new_material_qty)
    if (r.baseline_new_material_qty !== null && r.new_material_reduction_qty !== null) {
      t.baseline += Number(r.baseline_new_material_qty)
      t.reduction += Number(r.new_material_reduction_qty)
    }
    byUnit.set(r.unit, t)
    for (const o of otherUnitTotals(r)) {
      const u = byUnit.get(o.unit) ?? { recovered: 0, newUsed: 0, baseline: 0, reduction: 0 }
      u.recovered += o.recovered_qty
      u.newUsed += o.new_qty
      byUnit.set(o.unit, u)
    }
  }
  return {
    orders: records.length,
    savings: records.reduce((s, r) => s + (r.customer_savings_ugx ?? 0), 0),
    proceeds: records.reduce((s, r) => s + r.artisan_proceeds_ugx, 0),
    value: records.reduce((s, r) => s + r.order_value_ugx, 0),
    units: [...byUnit.entries()].map(([unit, t]) => ({ unit, ...t, reductionPct: t.baseline > 0 ? (t.reduction / t.baseline) * 100 : null })),
  }
}

async function loadDashboard(role: 'customer' | 'artisan', userId: string) {
  const [orders, impact] = await Promise.all([
    supabase.from('orders').select('id, status').then(check),
    supabase.from('impact_records').select('*').then(check),
  ])
  const active = orders.filter((o) => (ACTIVE as readonly string[]).includes(o.status)).length
  if (role === 'customer') {
    const requests = check(await supabase.from('requests').select('id, status').eq('customer_id', userId))
    return { active, impact: summarizeImpact(impact), open: requests.filter((r) => r.status === 'draft' || r.status === 'open').length, hasWorkshop: true, incoming: 0 }
  }
  const workshop = checkMaybe(await supabase.from('workshops').select('id').eq('owner_id', userId).maybeSingle())
  let incoming = 0
  if (workshop) {
    const matches = check(await supabase.from('request_matches').select('request_id').eq('workshop_id', workshop.id).eq('eligible', true))
    const ids = [...new Set(matches.map((m) => m.request_id))]
    if (ids.length) incoming = check(await supabase.from('requests').select('id').in('id', ids).eq('status', 'open')).length
  }
  return { active, impact: summarizeImpact(impact), open: 0, hasWorkshop: Boolean(workshop), incoming }
}

function Stat({ icon, label, value, to }: { icon: ReactNode; label: string; value: string; to?: string }) {
  const body = (
    <Card className="h-full transition-colors hover:border-action">
      <div className="flex items-center gap-3">
        <div className="rounded-full bg-mint p-2 text-forest">{icon}</div>
        <div>
          <p className="text-xs text-slate-500">{label}</p>
          <p className="text-xl font-bold text-ink">{value}</p>
        </div>
      </div>
    </Card>
  )
  return to ? <Link to={to}>{body}</Link> : body
}

export function Dashboard() {
  const { profile } = useAuth()
  const { data, error, loading } = useLoader(() => loadDashboard(profile!.role, profile!.id), [profile?.id])
  if (!profile) return null
  const isArtisan = profile.role === 'artisan'
  return (
    <>
      <PageHeader
        title={`Welcome, ${profile.full_name}`}
        description={isArtisan ? 'Manage your workshop, materials, quotations and orders.' : 'Request repairs or production and track your orders.'}
        actions={!isArtisan && (
          <Link to="/app/requests/new" className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-action px-4 py-2 text-sm font-semibold text-white hover:bg-action-dark">
            <PlusCircle className="h-4 w-4" aria-hidden /> New request
          </Link>
        )}
      />
      {error && <Alert kind="error">{error}</Alert>}
      {loading && !data ? <Spinner /> : data && (
        <div className="flex flex-col gap-5">
          {isArtisan && !data.hasWorkshop && (
            <Card>
              <EmptyState
                icon={<Store className="h-6 w-6" />}
                title="Set up your workshop"
                description="Register your capabilities and material inventory so suitable requests can reach you."
                action={<Link className="text-sm font-semibold text-forest hover:underline" to="/app/workshop">Open workshop profile</Link>}
              />
            </Card>
          )}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {isArtisan
              ? <Stat icon={<Inbox className="h-5 w-5" />} label="Matched open requests" value={String(data.incoming)} to="/app/incoming" />
              : <Stat icon={<PlusCircle className="h-5 w-5" />} label="Open requests" value={String(data.open)} to="/app/requests" />}
            <Stat icon={<Package className="h-5 w-5" />} label="Active orders" value={String(data.active)} to="/app/orders" />
            <Stat icon={<Leaf className="h-5 w-5" />} label="Completed orders" value={String(data.impact.orders)} />
            {isArtisan
              ? <Stat icon={<Wallet className="h-5 w-5" />} label="Your proceeds" value={formatUGX(data.impact.proceeds)} />
              : <Stat icon={<Wallet className="h-5 w-5" />} label="Saved vs new materials" value={formatUGX(data.impact.savings)} />}
          </div>
          <Card>
            <h2 className="mb-1 flex items-center gap-2 text-lg font-semibold text-ink"><Recycle className="h-5 w-5 text-action" aria-hidden /> Circular impact</h2>
            <p className="mb-4 text-sm text-slate-600">Totals from completed orders only, using material use measured by artisans. SkillWorks does not estimate carbon or other indirect effects.</p>
            {data.impact.units.length === 0 ? (
              <p className="text-sm text-slate-500">
                No completed orders yet.{' '}
                <Link to={isArtisan ? '/app/incoming' : '/app/requests/new'} className="inline-flex items-center gap-1 font-semibold text-forest hover:underline">
                  {isArtisan ? 'View incoming requests' : 'Start a request'} <ArrowRight className="h-3 w-3" aria-hidden />
                </Link>
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {data.impact.units.map((u) => (
                  <div key={u.unit} className="rounded-lg border border-slate-200 p-4" data-testid="impact-total">
                    <p className="text-sm font-medium text-slate-600">Measured in {u.unit}</p>
                    <p className="mt-1 text-2xl font-bold text-forest">{formatQuantity(u.recovered, u.unit)} recovered</p>
                    <p className="text-sm text-slate-700">{formatQuantity(u.newUsed, u.unit)} new material used</p>
                    <p className="text-sm text-slate-700">{u.reductionPct === null ? 'No baseline provided' : `${formatPercent(u.reductionPct)} less new material than conventional baselines`}</p>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}
    </>
  )
}
