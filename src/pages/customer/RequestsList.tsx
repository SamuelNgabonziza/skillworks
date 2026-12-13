import { Link } from 'react-router-dom'
import { ClipboardList, PlusCircle } from 'lucide-react'
import { supabase } from '../../services/supabase.ts'
import { check, useLoader } from '../../services/api.ts'
import { useAuth } from '../../services/auth.tsx'
import { Alert, Card, EmptyState, PageHeader, Spinner } from '../../components/ui.tsx'
import { RequestStatus, categoryLabels } from '../../components/status.tsx'
import { formatDate, formatUGX } from '../../utils/format.ts'

export default function RequestsList() {
  const { profile } = useAuth()
  const { data, error, loading } = useLoader(
    async () => check(await supabase.from('requests').select('id, title, status, request_type, product_category, quantity, budget_ugx, created_at').eq('customer_id', profile!.id).order('created_at', { ascending: false })),
    [profile?.id],
  )
  const newLink = (
    <Link to="/app/requests/new" className="inline-flex min-h-11 items-center gap-2 rounded-2xl bg-action px-4 py-2 text-sm font-extrabold text-white shadow-sm transition hover:bg-action-dark">
      <PlusCircle className="h-4 w-4" aria-hidden /> New request
    </Link>
  )
  return (
    <>
      <PageHeader title="My requests" description="Your production and repair requests." actions={newLink} />
      {error && <Alert kind="error">{error}</Alert>}
      {loading && !data ? (
        <Spinner />
      ) : data && data.length > 0 ? (
        <div className="grid gap-3">
          {data.map((r) => (
            <Link key={r.id} to={`/app/requests/${r.id}`} className="block">
              <Card className="transition-all hover:-translate-y-0.5 hover:border-leaf/50 hover:shadow-md">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-semibold text-ink">{r.title}</p>
                    <p className="text-sm text-slate-600">
                      {r.request_type === 'repair' ? 'Repair' : 'Production'}
                      {r.product_category && ` · ${categoryLabels[r.product_category]}`}
                      {r.quantity && ` · ${r.quantity} units`}
                      {r.budget_ugx && ` · ${formatUGX(r.budget_ugx)}`} · {formatDate(r.created_at)}
                    </p>
                  </div>
                  <RequestStatus status={r.status} />
                </div>
              </Card>
            </Link>
          ))}
        </div>
      ) : (
        <EmptyState icon={<ClipboardList className="h-6 w-6" />} title="No requests yet" description="Create a request to find a local Service Provider who can repair or make what you need." action={newLink} />
      )}
    </>
  )
}
