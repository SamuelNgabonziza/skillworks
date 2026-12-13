import { Link } from 'react-router-dom'
import { Inbox } from 'lucide-react'
import { useAuth } from '../../services/auth.tsx'
import { supabase } from '../../services/supabase.ts'
import { check, checkMaybe, displayNames, useLoader } from '../../services/api.ts'
import { Alert, Badge, Card, EmptyState, PageHeader, Spinner } from '../../components/ui.tsx'
import { RouteBadge, categoryLabels } from '../../components/status.tsx'
import { formatDate, formatUGX } from '../../utils/format.ts'

async function loadIncoming(ownerId: string) {
  const workshop = checkMaybe(await supabase.from('workshops').select('id').eq('owner_id', ownerId).maybeSingle())
  if (!workshop) return null
  const matches = check(await supabase.from('request_matches').select('request_id, route, score').eq('workshop_id', workshop.id).eq('eligible', true))
  const ids = [...new Set(matches.map((m) => m.request_id))]
  if (ids.length === 0) return { requests: [], matches, quoted: new Set<string>(), names: {} as Record<string, string> }
  const [requests, quotes] = await Promise.all([
    supabase.from('requests').select('id, title, customer_id, status, request_type, product_category, quantity, budget_ugx, deadline, created_at').in('id', ids).eq('status', 'open').order('created_at', { ascending: false }).then(check),
    supabase.from('quotations').select('request_id').eq('workshop_id', workshop.id).eq('status', 'submitted').then(check),
  ])
  const names = await displayNames(requests.map((r) => r.customer_id))
  return { requests, matches, quoted: new Set(quotes.map((q) => q.request_id)), names }
}

export default function Incoming() {
  const { profile } = useAuth()
  const { data, error, loading } = useLoader(() => loadIncoming(profile!.id), [profile?.id])
  return (
    <>
      <PageHeader title="Incoming requests" description="Open requests matched to your workshop's skills and available materials." />
      {error && <Alert kind="error">{error}</Alert>}
      {loading && !data ? (
        <Spinner />
      ) : data === null ? (
        <EmptyState icon={<Inbox className="h-6 w-6" />} title="Create your workshop first" description="Requests are matched to workshops by capability and inventory." action={<Link className="text-sm font-semibold text-forest hover:underline" to="/app/workshop">Open workshop profile</Link>} />
      ) : data && data.requests.length > 0 ? (
        <div className="grid gap-3">
          {data.requests.map((r) => (
            <Link key={r.id} to={`/app/incoming/${r.id}`}>
              <Card className="transition-all hover:-translate-y-0.5 hover:border-leaf/50 hover:shadow-md">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-extrabold text-forest">{r.title}</p>
                    <p className="text-sm text-slate-600">
                      {data.names[r.customer_id] ?? 'Customer'} · {r.request_type === 'repair' ? 'Repair' : 'Production'}
                      {r.product_category && ` · ${categoryLabels[r.product_category]}`}
                      {r.quantity && ` · ${r.quantity} units`}
                      {r.budget_ugx && ` · budget ${formatUGX(r.budget_ugx)}`}
                      {r.deadline && ` · due ${formatDate(r.deadline)}`}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {data.matches.filter((m) => m.request_id === r.id).map((m) => <RouteBadge key={m.route} route={m.route} />)}
                    {data.quoted.has(r.id) && <Badge tone="blue">Quoted</Badge>}
                  </div>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      ) : (
        <EmptyState icon={<Inbox className="h-6 w-6" />} title="No matched requests right now" description="Keep your capabilities and inventory up to date; new requests are matched when customers confirm them." />
      )}
    </>
  )
}
