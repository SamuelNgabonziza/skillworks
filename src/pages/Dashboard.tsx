import { Link } from 'react-router-dom'
import { ArrowRight, Inbox, Leaf, Package, PlusCircle, Recycle, Store, Wallet } from 'lucide-react'
import type { ReactNode } from 'react'
import { useAuth } from '../services/auth.tsx'
import { supabase } from '../services/supabase.ts'
import { check, checkMaybe, useLoader } from '../services/api.ts'
import { Alert, Card, EmptyState, PageHeader, Spinner } from '../components/ui.tsx'
import { formatPercent, formatQuantity, formatUGX } from '../utils/format.ts'
import { summarizeImpactRecords, type ImpactGroupSummary } from '../domain/outcomes.ts'
import { furnitureFeatureEnabled } from '../config/features.ts'
import { CustomerDashboard } from './customer/CustomerDashboard.tsx'

const ACTIVE = ['pending_acceptance', 'accepted', 'in_progress', 'ready_for_confirmation'] as const

async function loadDashboard(role: 'customer' | 'artisan', userId: string) {
  const [orders, impact] = await Promise.all([
    supabase.from('orders').select('id, status').then(check),
    supabase.from('impact_records').select('*').then(check),
  ])
  const active = orders.filter((o) => (ACTIVE as readonly string[]).includes(o.status)).length
  if (role === 'customer') {
    const requests = check(await supabase.from('requests').select('id, status').eq('customer_id', userId))
    return { active,     impact: summarizeImpactRecords(impact), open: requests.filter((r) => r.status === 'draft' || r.status === 'open').length, hasWorkshop: true, incoming: 0 }
  }
  const workshop = checkMaybe(await supabase.from('workshops').select('id').eq('owner_id', userId).maybeSingle())
  let incoming = 0
  if (workshop) {
    const matches = check(await supabase.from('request_matches').select('request_id').eq('workshop_id', workshop.id).eq('eligible', true))
    const ids = [...new Set(matches.map((m) => m.request_id))]
    if (ids.length) incoming = check(await supabase.from('requests').select('id').in('id', ids).eq('status', 'open')).length
  }
  return { active, impact: summarizeImpactRecords(impact), open: 0, hasWorkshop: Boolean(workshop), incoming }
}

function Stat({ icon, label, value, note, to }: { icon: ReactNode; label: string; value: string; note?: string; to?: string }) {
  const body = (
    <Card className="h-full transition-colors hover:border-action">
      <div className="flex items-center gap-3">
        <div className="rounded-2xl bg-mint p-2.5 text-forest">{icon}</div>
        <div>
          <p className="text-xs text-slate-500">{label}</p>
          <p className="text-xl font-bold text-ink">{value}</p>
          {note && <p className="text-xs text-slate-500">{note}</p>}
        </div>
      </div>
    </Card>
  )
  return to ? <Link to={to}>{body}</Link> : body
}

export function Dashboard() {
  const { profile } = useAuth()
  if (!profile) return null
  return profile.role === 'customer' ? <CustomerDashboard /> : <ProviderDashboard />
}

function ProviderDashboard() {
  const { profile } = useAuth()
  if (!profile) return null
  const { data, error, loading } = useLoader(() => loadDashboard(profile!.role, profile!.id), [profile?.id])
  const isArtisan = profile.role === 'artisan'
  return (
    <>
      <PageHeader
        title={`Welcome, ${profile.full_name}`}
        description="Manage your workshop, materials, quotations and orders."
        actions={
          <div className="flex flex-wrap gap-2">
            <Link to="/app/incoming" className="inline-flex min-h-11 items-center gap-2 rounded-2xl bg-action px-4 py-2 text-sm font-extrabold text-white shadow-sm transition hover:bg-action-dark">
              <Inbox className="h-4 w-4" aria-hidden /> Incoming requests
            </Link>
            <Link to="/app/workshop" className="inline-flex min-h-11 items-center gap-2 rounded-2xl border border-leaf/30 bg-white/90 px-4 py-2 text-sm font-extrabold text-forest transition hover:bg-mint/60">
              <Store className="h-4 w-4" aria-hidden /> Workshop & materials
            </Link>
          </div>
        }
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
            <Stat icon={<Leaf className="h-5 w-5" />} label="Customer-confirmed orders" value={String(data.impact.customerConfirmed.orders)} />
            {isArtisan
              ? <Stat icon={<Wallet className="h-5 w-5" />} label="Estimated provider proceeds" value={formatUGX(data.impact.customerConfirmed.proceeds_ugx)} note="Before costs; no payment processed." />
              : <Stat icon={<Wallet className="h-5 w-5" />} label="Estimated savings" value={formatUGX(data.impact.customerConfirmed.savings_ugx)} note="Versus comparable quotes; no payment processed." />}
          </div>
          <ImpactSummaryCard
            title="Customer-confirmed outcomes"
            note="Non-demo completed orders. Customer confirmation does not independently audit the Service Provider's material records."
            summary={data.impact.customerConfirmed}
            emptyAction={<Link to={isArtisan ? '/app/incoming' : '/app/requests/new'} className="inline-flex items-center gap-1 font-semibold text-forest hover:underline">
              {isArtisan ? 'View incoming requests' : 'Start a request'} <ArrowRight className="h-3 w-3" aria-hidden />
            </Link>}
          />
          {data.impact.demonstration.orders > 0 && (
            <ImpactSummaryCard
              title="Demonstration outcomes"
              note="Illustrative demo transactions only; these figures are not verified real-world environmental achievements."
              summary={data.impact.demonstration}
            />
          )}
          <p className="text-sm text-slate-500"><Recycle className="mr-1 inline h-4 w-4" aria-hidden /> Repair and reuse can extend product life and may reduce demand for new materials. SkillWorks does not estimate carbon or other indirect effects.</p>
        </div>
      )}
    </>
  )
}

function ImpactSummaryCard({ title, note, summary, emptyAction }: { title: string; note: string; summary: ImpactGroupSummary; emptyAction?: ReactNode }) {
  return (
    <Card>
      <h2 className="mb-1 flex items-center gap-2 text-lg"><Recycle className="h-5 w-5 text-action" aria-hidden /> {title}</h2>
      <p className="mb-4 text-sm text-slate-600">{note}</p>
      {summary.orders === 0 ? (
        <p className="text-sm text-slate-500">No completed orders to report yet. {emptyAction}</p>
      ) : (
        <>
          <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <SummaryMetric label={`Estimated customer savings (${summary.savings_orders} comparable orders)`} value={formatUGX(summary.savings_ugx)} />
            <SummaryMetric label="Estimated provider proceeds before costs" value={formatUGX(summary.proceeds_ugx)} />
            <SummaryMetric label="Estimated platform commission (not collected)" value={formatUGX(summary.commission_ugx)} />
            {furnitureFeatureEnabled && <SummaryMetric label="Completed furniture repairs" value={String(summary.completed_furniture_repairs)} />}
          </div>
          <p className="mb-3 text-xs text-slate-500">{summary.orders} completed order(s). SkillWorks does not process payments.</p>
          {summary.units.length === 0 ? (
            <p className="text-sm text-slate-500">No material quantities are available; no material impact is claimed.</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {summary.units.map((unit) => (
                <div key={unit.unit} className="rounded-2xl border border-slate-200/80 bg-white/70 p-4" data-testid="impact-total">
                  <p className="text-sm font-medium text-slate-600">Quantities in {unit.unit}</p>
                  <p className="mt-1 text-2xl font-bold text-forest">{formatQuantity(unit.recovered_qty, unit.unit)} recovered</p>
                  <p className="text-sm text-slate-700">{formatQuantity(unit.new_qty, unit.unit)} new material used</p>
                  <ul className="my-1 text-xs text-slate-600">
                    {summary.material_breakdown.filter((row) => row.unit === unit.unit).map((row) => (
                      <li key={`${row.material_type}-${row.unit}`}>
                        {row.material_type.replace(/_/g, ' ')}: {formatQuantity(row.recovered_qty, row.unit)} recovered,
                        {' '}{formatQuantity(row.new_qty, row.unit)} new
                        {row.reduction_pct === null
                          ? row.comparable_orders === 0
                            ? ' · no type-comparable baseline'
                            : row.comparable_orders < row.orders_with_type
                              ? ` · comparison withheld (${row.comparable_orders}/${row.orders_with_type} comparable orders)`
                              : ' · zero baseline; percentage unavailable'
                          : row.reduction_pct < 0
                            ? ` · ${formatPercent(Math.abs(row.reduction_pct))} above baseline across ${row.comparable_orders} comparable order(s)`
                            : ` · ${formatPercent(row.reduction_pct)} less new across ${row.comparable_orders} comparable order(s)`}
                      </li>
                    ))}
                  </ul>
                  <p className="text-sm text-slate-700">
                    {unit.comparable_orders === 0
                      ? 'No comparable baseline reported'
                      : unit.comparable_orders < unit.orders_with_unit
                        ? `Aggregate comparison withheld; ${unit.comparable_orders} of ${unit.orders_with_unit} orders have a comparable baseline`
                      : unit.reduction_pct === null
                        ? 'Baseline is zero; percentage unavailable'
                        : unit.reduction_pct < 0
                          ? `${formatPercent(Math.abs(unit.reduction_pct))} more new material than the baseline across ${unit.comparable_orders} comparable order(s)`
                          : `${formatPercent(unit.reduction_pct)} less new material across ${unit.comparable_orders} comparable order(s)`}
                  </p>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </Card>
  )
}

function SummaryMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-white bg-slate-50/80 p-3 ring-1 ring-forest/[0.04]">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="text-lg font-bold text-ink">{value}</p>
    </div>
  )
}
