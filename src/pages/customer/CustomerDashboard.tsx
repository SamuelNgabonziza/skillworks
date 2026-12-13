import { ArrowRight, BriefcaseBusiness, CheckCircle2, ClipboardList, Leaf, Package, Recycle, Shirt, Tag, Wrench } from 'lucide-react'
import { Link } from 'react-router-dom'
import { BrandLeaves } from '../../components/BrandLeaves.tsx'
import { useAuth } from '../../services/auth.tsx'
import { supabase } from '../../services/supabase.ts'
import { check, useLoader } from '../../services/api.ts'
import { Alert, Badge, Card, EmptyState, Spinner } from '../../components/ui.tsx'
import { categoryLabels, OrderStatus, RequestStatus } from '../../components/status.tsx'
import { furnitureFeatureEnabled } from '../../config/features.ts'
import { summarizeImpactRecords } from '../../domain/outcomes.ts'
import { formatDate, formatPercent, formatQuantity, formatUGX } from '../../utils/format.ts'
import { newRequestPath } from '../../utils/navigation.ts'

const categories = [
  { key: 'bags', image: '/images/bag-making.webp', icon: BriefcaseBusiness },
  { key: 'clothing', image: '/images/tailoring-uganda.webp', icon: Shirt },
  { key: 'accessories', image: '/images/woven-bag.webp', icon: Tag },
  { key: 'home_textiles', image: '/images/tailor-workshop.webp', icon: Package },
] as const

async function loadCustomerDashboard(userId: string) {
  const [requests, orders, impacts] = await Promise.all([
    supabase.from('requests')
      .select('id, title, status, request_type, product_category, quantity, created_at')
      .eq('customer_id', userId)
      .order('created_at', { ascending: false }),
    supabase.from('orders')
      .select('id, request_id, workshop_id, status, total_price_ugx, created_at')
      .eq('customer_id', userId)
      .order('created_at', { ascending: false }),
    supabase.from('impact_records').select('*').eq('customer_id', userId),
  ])
  const requestRows = check(requests)
  const orderRows = check(orders)
  const impactRows = check(impacts)
  const openRequestIds = requestRows.filter((request) => request.status === 'open').map((request) => request.id)
  const activeOrders = orderRows.filter((order) => !['completed', 'rejected', 'cancelled'].includes(order.status))
  const workshopIds = new Set(orderRows.map((order) => order.workshop_id))
  const [quotes, workshops] = await Promise.all([
    openRequestIds.length
      ? supabase.from('quotations')
        .select('id, request_id, workshop_id, total_price_ugx, expected_completion_date, created_at')
        .in('request_id', openRequestIds)
        .eq('status', 'submitted')
        .gte('valid_until', new Date().toISOString().slice(0, 10))
        .order('created_at', { ascending: false })
        .then(check)
      : Promise.resolve([]),
    workshopIds.size
      ? supabase.from('workshops').select('id, name').in('id', [...workshopIds]).then(check)
      : Promise.resolve([]),
  ])
  const missingWorkshopIds = [...new Set(quotes.map((quote) => quote.workshop_id).filter((id) => !workshopIds.has(id)))]
  const quoteWorkshops = missingWorkshopIds.length
    ? [...workshops, ...check(await supabase.from('workshops').select('id, name').in('id', missingWorkshopIds))]
    : workshops
  const workshopNames = Object.fromEntries(quoteWorkshops.map((workshop) => [workshop.id, workshop.name]))

  return {
    requests: requestRows,
    orders: orderRows,
    activeOrders,
    quotations: quotes,
    workshopNames,
    requestTitles: Object.fromEntries(requestRows.map((request) => [request.id, request.title])),
    impact: summarizeImpactRecords(impactRows),
  }
}

export function CustomerDashboard() {
  const { profile } = useAuth()
  const { data, error, loading, reload } = useLoader(
    () => loadCustomerDashboard(profile!.id),
    [profile?.id],
  )

  if (!profile) return null

  return (
    <div className="space-y-5">
      <section className="relative isolate overflow-hidden rounded-3xl bg-forest text-white shadow-[0_16px_34px_-24px_rgba(23,73,31,0.8)]">
        <img
          src="/images/furniture-workshop.webp"
          alt=""
          className="absolute inset-0 -z-20 h-full w-full object-cover opacity-30"
        />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-forest via-forest/90 to-forest/40" />
        <BrandLeaves className="absolute right-8 top-1 h-32 w-32 text-white/15" />
        <div className="relative grid gap-5 p-5 sm:p-7 lg:grid-cols-[1fr_auto] lg:items-end">
          <div className="max-w-2xl">
            <p className="mb-1 text-xs font-extrabold uppercase tracking-[0.16em] text-[#e8edbd]">Your SkillWorks home</p>
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Welcome, {profile.full_name.split(' ')[0]}.</h1>
            <p className="mt-1 text-sm text-white/85">Make something useful. Give what you own a longer life.</p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Link to={newRequestPath('production')} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl bg-action px-4 py-2.5 text-sm font-extrabold text-white shadow-sm hover:bg-action-dark focus-visible:outline-white">
              <Package className="h-4 w-4" aria-hidden /> Make something
            </Link>
            <Link to={newRequestPath('repair')} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl border border-white/60 bg-white/95 px-4 py-2.5 text-sm font-extrabold text-forest hover:bg-mint focus-visible:outline-white">
              <Wrench className="h-4 w-4" aria-hidden /> Repair something
            </Link>
          </div>
        </div>
      </section>

      {error && <Alert kind="error" title="Could not refresh your dashboard">{error}</Alert>}
      {loading && !data ? <Spinner label="Loading your requests and activity…" /> : data && (
        <>
          <section aria-labelledby="category-title">
            <div className="mb-2 flex items-end justify-between gap-3">
              <div>
                <h2 id="category-title" className="text-lg font-extrabold text-ink">Start with a category</h2>
                <p className="text-xs text-slate-600">Choose what you want to make or repair.</p>
              </div>
              <Link to="/app/requests" className="shrink-0 text-sm font-bold text-forest hover:underline">My requests</Link>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {categories.map(({ key, image, icon: Icon }) => (
                <Link
                  key={key}
                  to={newRequestPath('production', key)}
                  className="group relative min-h-28 overflow-hidden rounded-2xl border border-slate-200 bg-white focus-visible:outline-forest"
                >
                  <img src={image} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform group-hover:scale-105" />
                  <div className="absolute inset-0 bg-gradient-to-t from-ink/85 via-ink/20 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 p-3 text-white">
                    <span className="flex items-center gap-1.5 text-sm font-extrabold">{categoryLabels[key]} <Icon className="h-4 w-4" aria-hidden /></span>
                    <ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
                  </div>
                </Link>
              ))}
              {!furnitureFeatureEnabled && (
                <div className="relative flex min-h-28 items-end overflow-hidden rounded-2xl border border-slate-200 bg-timber/15 p-3">
                  <img src="/images/timber-carpentry.webp" alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover opacity-45" />
                  <div className="absolute inset-0 bg-gradient-to-t from-ink/80 to-transparent" />
                  <div className="relative flex w-full items-end justify-between gap-2 text-white">
                    <span className="text-sm font-extrabold">Furniture restoration</span>
                    <Badge tone="neutral">In testing</Badge>
                  </div>
                </div>
              )}
            </div>
          </section>

          <section aria-label="Your activity" className="grid grid-cols-2 gap-2 lg:grid-cols-4">
            <ActivityMetric icon={<ClipboardList className="h-4 w-4" />} label="Active requests" value={data.requests.filter((request) => request.status === 'draft' || request.status === 'open').length} to="/app/requests" />
            <ActivityMetric icon={<CheckCircle2 className="h-4 w-4" />} label="New quotations" value={data.quotations.length} to="/app/requests" />
            <ActivityMetric icon={<Package className="h-4 w-4" />} label="Active orders" value={data.activeOrders.length} to="/app/orders" />
            <ActivityMetric icon={<Leaf className="h-4 w-4" />} label="Completed orders" value={data.orders.filter((order) => order.status === 'completed').length} to="/app/orders" />
          </section>

          <div className="grid gap-4 xl:grid-cols-[1.3fr_1fr]">
            <Card className="p-4 sm:p-5">
              <div className="mb-3 flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-extrabold text-ink">Quotations to review</h2>
                  <p className="text-xs text-slate-600">Submitted prices from matched Service Providers.</p>
                </div>
                <Badge tone={data.quotations.length ? 'green' : 'neutral'}>{data.quotations.length}</Badge>
              </div>
              {data.quotations.length === 0 ? (
                <EmptyState
                  icon={<CheckCircle2 className="h-5 w-5" />}
                  title="No quotations waiting"
                  description={data.requests.some((request) => request.status === 'open') ? 'We’ll show new quotations here.' : 'Confirm a request to receive quotations.'}
                  action={<Link to={data.requests.some((request) => request.status === 'open') ? '/app/requests' : '/app/requests/new'} className="text-sm font-bold text-forest hover:underline">{data.requests.some((request) => request.status === 'open') ? 'View requests' : 'Start a request'}</Link>}
                />
              ) : (
                <ul className="divide-y divide-slate-200">
                  {data.quotations.slice(0, 3).map((quote) => (
                    <li key={quote.id}>
                      <Link to={`/app/requests/${quote.request_id}#quotations`} className="flex min-h-14 items-center justify-between gap-3 py-2 hover:text-forest">
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-bold">{data.requestTitles[quote.request_id] ?? 'Your request'}</span>
                          <span className="block truncate text-xs text-slate-600">{data.workshopNames[quote.workshop_id] ?? 'Service Provider'} · ready {formatDate(quote.expected_completion_date)}</span>
                        </span>
                        <span className="shrink-0 text-right">
                          <span className="block font-extrabold text-forest">{formatUGX(quote.total_price_ugx)}</span>
                          <span className="text-xs font-semibold">Compare <ArrowRight className="inline h-3 w-3" aria-hidden /></span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              {data.quotations.length > 3 && <Link to="/app/requests" className="mt-2 inline-flex text-sm font-bold text-forest hover:underline">See all {data.quotations.length} quotations</Link>}
            </Card>

            <Card className="p-4 sm:p-5">
              <div className="mb-3 flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-extrabold text-ink">Your orders</h2>
                  <p className="text-xs text-slate-600">Follow the latest work.</p>
                </div>
                <Link to="/app/orders" className="text-sm font-bold text-forest hover:underline">All orders</Link>
              </div>
              {data.activeOrders.length === 0 ? (
                <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">No active orders right now.</p>
              ) : (
                <ul className="divide-y divide-slate-200">
                  {data.activeOrders.slice(0, 3).map((order) => (
                    <li key={order.id}>
                      <Link to={`/app/orders/${order.id}`} className="flex min-h-14 items-center justify-between gap-3 py-2">
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-bold">{data.requestTitles[order.request_id] ?? 'Your order'}</span>
                          <span className="text-xs text-slate-600">{formatUGX(order.total_price_ugx)}</span>
                        </span>
                        <OrderStatus status={order.status} />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              {data.requests.filter((request) => request.status === 'open' || request.status === 'draft').length > 0 && (
                <div className="mt-3 border-t border-slate-200 pt-2">
                  <p className="mb-1 text-xs font-extrabold uppercase tracking-wide text-slate-500">Open requests</p>
                  <ul className="space-y-1">
                    {data.requests.filter((request) => request.status === 'open' || request.status === 'draft').slice(0, 2).map((request) => (
                      <li key={request.id}>
                        <Link to={`/app/requests/${request.id}`} className="flex items-center justify-between gap-2 py-1 text-sm hover:text-forest">
                          <span className="truncate font-semibold">{request.title}</span><RequestStatus status={request.status} />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </Card>
          </div>

          <CustomerImpact summary={data.impact.customerConfirmed} demoSummary={data.impact.demonstration} />
          <button type="button" onClick={() => void reload()} className="mx-auto block min-h-10 rounded-lg px-3 text-sm font-bold text-forest hover:bg-mint">Refresh activity</button>
        </>
      )}
    </div>
  )
}

function ActivityMetric({ icon, label, value, to }: { icon: React.ReactNode; label: string; value: number; to: string }) {
  return (
    <Link to={to} className="flex min-h-16 items-center gap-2 rounded-2xl border border-white bg-white/90 px-3 py-2 shadow-[0_8px_20px_-18px_rgba(53,61,37,0.65)] ring-1 ring-forest/[0.04] transition hover:-translate-y-0.5 hover:border-leaf/50">
      <span className="rounded-xl bg-mint p-2 text-forest">{icon}</span>
      <span className="min-w-0">
        <span className="block text-xl font-extrabold leading-tight text-forest">{value}</span>
        <span className="block truncate text-xs font-bold text-slate-600">{label}</span>
      </span>
    </Link>
  )
}

function CustomerImpact({ summary, demoSummary }: { summary: ReturnType<typeof summarizeImpactRecords>['customerConfirmed']; demoSummary: ReturnType<typeof summarizeImpactRecords>['demonstration'] }) {
  const comparableReduction = summary.units
    .filter((unit) => unit.comparable_orders > 0)
    .map((unit) => unit.reduction_pct === null
      ? `${unit.unit}: unavailable`
      : unit.reduction_pct < 0
        ? `${formatPercent(Math.abs(unit.reduction_pct))} more new (${unit.unit})`
        : `${formatPercent(unit.reduction_pct)} less new (${unit.unit})`)
    .join(' · ')
  return (
    <Card className="overflow-hidden border-sage bg-gradient-to-r from-sage/60 to-white p-4 sm:p-5" data-testid="customer-impact">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-extrabold text-ink"><Recycle className="h-5 w-5 text-forest" aria-hidden /> Your recorded impact</h2>
          <p className="mt-0.5 text-xs text-slate-600">From your customer-confirmed completed orders. No tree or carbon estimates.</p>
        </div>
        <Link to="/app/orders" className="text-sm font-bold text-forest hover:underline">Order history <ArrowRight className="inline h-3 w-3" aria-hidden /></Link>
      </div>
      {summary.orders === 0 ? (
        <p className="mt-3 text-sm text-slate-700">Completed material use will appear here after an order is confirmed.</p>
      ) : (
        <>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <ImpactMetric label="Completed orders" value={String(summary.orders)} />
            <ImpactMetric label="Estimated savings" value={summary.savings_orders ? formatUGX(summary.savings_ugx) : 'Unavailable'} />
            <ImpactMetric label="Recovered material" value={unitTotals(summary.units, 'recovered_qty')} />
            <ImpactMetric label="Comparable new-material change" value={comparableReduction || 'Unavailable'} />
          </div>
          {summary.units.length > 0 && (
            <p className="mt-2 text-xs text-slate-600">
              {summary.units.map((unit) => `${formatQuantity(unit.recovered_qty, unit.unit)} recovered`).join(' · ')}
              {' '}· quantities remain separated by unit. Customer confirmation does not independently audit records.
            </p>
          )}
        </>
      )}
      {demoSummary.orders > 0 && (
        <p className="mt-3 rounded-lg bg-white/80 p-2 text-xs text-slate-600">
          Demonstration data is shown separately: {demoSummary.orders} demo order(s), illustrative and not verified real-world outcomes.
        </p>
      )}
    </Card>
  )
}

function unitTotals(units: Array<{ unit: string; recovered_qty: number }>, key: 'recovered_qty') {
  return units.length ? units.map((unit) => formatQuantity(unit[key], unit.unit)).join(' · ') : 'Unavailable'
}

function ImpactMetric({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0 rounded-xl bg-white/85 px-3 py-2"><p className="text-[11px] font-bold text-slate-500">{label}</p><p className="mt-0.5 truncate text-sm font-extrabold text-forest">{value}</p></div>
}
