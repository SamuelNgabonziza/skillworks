import { Leaf, Recycle, Wallet } from 'lucide-react'
import type { ImpactRecord } from '../types/app.ts'
import { formatPercent, formatQuantity, formatUGX } from '../utils/format.ts'
import { materialBreakdownForImpact, materialTotalsForImpact, type MaterialUnitTotal } from '../domain/outcomes.ts'
import { furnitureFeatureEnabled } from '../config/features.ts'

function Metric({ label, value, note, highlight }: { label: string; value: string; note?: string; highlight?: boolean }) {
  return (
    <div className="rounded-xl border border-white bg-white/90 p-3 shadow-[0_6px_18px_-16px_rgba(53,61,37,0.7)] ring-1 ring-forest/[0.04]">
      <p className="text-xs text-slate-500">{label}</p>
      <p className={`text-lg font-bold ${highlight ? 'text-forest' : 'text-ink'}`}>{value}</p>
      {note && <p className="text-xs text-slate-500">{note}</p>}
    </div>
  )
}

export function ImpactPanel({ impact }: { impact: ImpactRecord }) {
  const materialTotals = materialTotalsForImpact(impact)
  const materialBreakdown = materialBreakdownForImpact(impact)
  return (
    <section className="rounded-3xl border border-leaf/20 bg-gradient-to-br from-mint/70 via-white/90 to-orange/[0.04] p-4 shadow-[0_14px_34px_-28px_rgba(53,61,37,0.65)] sm:p-5" data-testid="impact">
      <h2 className="mb-1 flex items-center gap-2 text-lg font-semibold text-forest"><Leaf className="h-5 w-5" aria-hidden /> {impact.is_demo ? 'Demonstration outcome' : 'Customer-confirmed transaction outcome'}</h2>
      <p className="mb-4 text-sm text-slate-700">
        {impact.is_demo
          ? 'Illustrative demonstration data only; this is not evidence of a verified real-world environmental achievement.'
          : `Material use was recorded as ${impact.provenance} by the Service Provider and completion was confirmed by the customer. These records are not independently audited.`}
      </p>
      {furnitureFeatureEnabled && impact.product_category === 'furniture' && impact.request_type === 'repair' && (
        <p className="mb-4 rounded-xl border border-leaf/20 bg-white/85 p-3 text-sm font-bold text-forest">Completed furniture repair confirmed by the customer.</p>
      )}
      <h3 className="mb-2 flex items-center gap-1 text-sm font-semibold text-ink"><Recycle className="h-4 w-4" aria-hidden /> Materials</h3>
      {materialTotals.length === 0 ? (
        <p className="mb-4 text-sm text-slate-600">No material quantities are recorded; no material impact is claimed.</p>
      ) : (
        <div className="mb-4 grid gap-3 sm:grid-cols-2">
          {materialTotals.map((total) => (
            <div key={total.unit} className="rounded-2xl border border-white bg-white/80 p-3 shadow-sm sm:p-4" data-testid="impact-unit">
              <h4 className="mb-2 text-sm font-semibold text-ink">Quantities in {total.unit}</h4>
              <div className="grid gap-3 sm:grid-cols-2">
                <Metric label="Recovered material used" value={formatQuantity(total.recovered_qty, total.unit)} highlight />
                <Metric label="New material used" value={formatQuantity(total.new_qty, total.unit)} />
                <Metric label="Comparable baseline" value={total.baseline_new_qty === null ? 'Not provided' : formatQuantity(total.baseline_new_qty, total.unit)} />
                <Metric
                  label={total.reduction_qty !== null && total.reduction_qty < 0 ? 'Above-baseline new material' : 'New-material reduction'}
                  value={total.reduction_pct === null ? 'Unavailable' : formatPercent(Math.abs(total.reduction_pct))}
                  note={reductionNote(total)}
                  highlight={total.reduction_pct !== null && total.reduction_pct > 0}
                />
              </div>
              {materialBreakdown.some((row) => row.unit === total.unit) && (
                <ul className="mt-3 border-t border-slate-100 pt-2 text-sm text-slate-600">
                  {materialBreakdown.filter((row) => row.unit === total.unit).map((row) => (
                    <li key={`${row.material_type}-${row.unit}`}>
                      {row.material_type.replace(/_/g, ' ')}: {formatQuantity(row.recovered_qty, row.unit)} recovered,
                      {' '}{formatQuantity(row.new_qty, row.unit)} new
                      {row.baseline_new_qty === null
                        ? ' · no comparable baseline'
                        : ` · ${formatQuantity(row.baseline_new_qty, row.unit)} comparable new baseline`}
                      {row.reduction_pct !== null && (
                        row.reduction_pct < 0
                          ? ` · ${formatPercent(Math.abs(row.reduction_pct))} above comparable baseline`
                          : ` · ${formatPercent(row.reduction_pct)} less new`
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      )}
      <h3 className="mb-2 flex items-center gap-1 text-sm font-semibold text-ink"><Wallet className="h-4 w-4" aria-hidden /> Money</h3>
      <p className="mb-3 text-xs text-slate-600">Quoted and calculated estimates only. SkillWorks does not process payments or collect commissions.</p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Metric label="Agreed order value (not payment)" value={formatUGX(impact.order_value_ugx)} />
        <Metric
          label="Estimated customer savings"
          value={impact.customer_savings_ugx === null ? 'No comparison' : formatUGX(impact.customer_savings_ugx)}
          note={impact.comparable_conventional_price_ugx === null ? undefined : `Compared with quote of ${formatUGX(impact.comparable_conventional_price_ugx)}`}
          highlight={impact.customer_savings_ugx !== null && impact.customer_savings_ugx > 0}
        />
        <Metric label="Estimated provider proceeds before costs" value={formatUGX(impact.artisan_proceeds_ugx)} highlight />
        <Metric label={`Estimated platform commission (${formatPercent(Number(impact.commission_rate) * 100)}; not collected)`} value={formatUGX(impact.commission_ugx)} />
      </div>
    </section>
  )
}

function reductionNote(total: MaterialUnitTotal): string {
  if (total.reduction_qty === null) return 'No comparable baseline'
  if (total.baseline_new_qty === 0) return `${formatQuantity(total.new_qty, total.unit)} used against a zero baseline; percentage unavailable`
  if (total.reduction_qty < 0) return `${formatQuantity(Math.abs(total.reduction_qty), total.unit)} more new material than baseline`
  return `${formatQuantity(total.reduction_qty, total.unit)} less new material`
}
