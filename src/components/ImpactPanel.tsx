import { Leaf, Recycle, Wallet } from 'lucide-react'
import type { ImpactRecord } from '../types/app.ts'
import { formatPercent, formatQuantity, formatUGX } from '../utils/format.ts'

function Metric({ label, value, note, highlight }: { label: string; value: string; note?: string; highlight?: boolean }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3">
      <p className="text-xs text-slate-500">{label}</p>
      <p className={`text-lg font-bold ${highlight ? 'text-forest' : 'text-ink'}`}>{value}</p>
      {note && <p className="text-xs text-slate-500">{note}</p>}
    </div>
  )
}

/** Outcomes recorded at completion from measured material usage; nothing here is estimated. */
export function ImpactPanel({ impact, viewer }: { impact: ImpactRecord; viewer: 'customer' | 'artisan' }) {
  const unit = impact.unit
  const otherUnits = otherUnitTotals(impact)
  const baseline = impact.baseline_new_material_qty === null ? null : Number(impact.baseline_new_material_qty)
  return (
    <section className="rounded-xl border border-green-200 bg-mint/40 p-5" data-testid="impact">
      <h2 className="mb-1 flex items-center gap-2 text-lg font-semibold text-forest"><Leaf className="h-5 w-5" aria-hidden /> Verified outcome</h2>
      <p className="mb-4 text-sm text-slate-700">Recorded when the customer confirmed completion, from the materials the artisan measured.</p>
      <h3 className="mb-2 flex items-center gap-1 text-sm font-semibold text-ink"><Recycle className="h-4 w-4" aria-hidden /> Materials</h3>
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Metric label="Recovered material used" value={formatQuantity(Number(impact.recovered_material_qty), unit)} highlight />
        <Metric label="New material used" value={formatQuantity(Number(impact.actual_new_material_qty), unit)} />
        <Metric label="Conventional baseline" value={baseline === null ? 'Not provided' : formatQuantity(baseline, unit)} />
        <Metric
          label="New-material reduction"
          value={impact.new_material_reduction_pct === null ? 'Not claimed' : formatPercent(Number(impact.new_material_reduction_pct))}
          note={impact.new_material_reduction_qty === null ? 'No baseline' : `${formatQuantity(Number(impact.new_material_reduction_qty), unit)} less new material`}
          highlight={impact.new_material_reduction_pct !== null}
        />
      </div>
      {otherUnits.length > 0 && (
        <p className="-mt-2 mb-4 text-sm text-slate-700" data-testid="impact-other-units">
          Also measured, reported separately without conversion:{' '}
          {otherUnits.map((u) => `${formatQuantity(u.recovered_qty, u.unit)} recovered, ${formatQuantity(u.new_qty, u.unit)} new`).join('; ')}.
        </p>
      )}
      <h3 className="mb-2 flex items-center gap-1 text-sm font-semibold text-ink"><Wallet className="h-4 w-4" aria-hidden /> Money</h3>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Metric label="Order value" value={formatUGX(impact.order_value_ugx)} />
        {viewer === 'customer' ? (
          <Metric
            label="Saved vs new materials"
            value={impact.customer_savings_ugx === null ? 'No comparison' : formatUGX(impact.customer_savings_ugx)}
            note={impact.comparable_conventional_price_ugx === null ? undefined : `New-material quote: ${formatUGX(impact.comparable_conventional_price_ugx)}`}
            highlight={impact.customer_savings_ugx !== null && impact.customer_savings_ugx > 0}
          />
        ) : (
          <Metric label="Your proceeds" value={formatUGX(impact.artisan_proceeds_ugx)} highlight />
        )}
        <Metric label={`Platform commission (${formatPercent(Number(impact.commission_rate) * 100)})`} value={formatUGX(impact.commission_ugx)} />
        <Metric label={viewer === 'customer' ? 'Paid to local artisan' : 'Customer saving'} value={viewer === 'customer' ? formatUGX(impact.artisan_proceeds_ugx) : impact.customer_savings_ugx === null ? 'No comparison' : formatUGX(impact.customer_savings_ugx)} />
      </div>
    </section>
  )
}

/** Measured material in units other than the comparison unit; never converted into it. */
export function otherUnitTotals(impact: Pick<ImpactRecord, 'other_units'>): { unit: string; recovered_qty: number; new_qty: number }[] {
  const raw = Array.isArray(impact.other_units) ? impact.other_units : []
  return raw.flatMap((u) => (u && typeof u === 'object' && !Array.isArray(u) && typeof u.unit === 'string'
    ? [{ unit: u.unit, recovered_qty: Number(u.recovered_qty ?? 0), new_qty: Number(u.new_qty ?? 0) }]
    : []))
}
