import { Link } from 'react-router-dom'
import { Package } from 'lucide-react'
import { useAuth } from '../../services/auth.tsx'
import { supabase } from '../../services/supabase.ts'
import { check, displayNames, useLoader } from '../../services/api.ts'
import { Alert, Card, EmptyState, PageHeader, Spinner } from '../../components/ui.tsx'
import { OrderStatus, RouteBadge } from '../../components/status.tsx'
import { formatDate, formatUGX } from '../../utils/format.ts'
import type { Quotation } from '../../types/app.ts'

async function loadOrders() {
  const orders = check(await supabase.from('orders').select('id, request_id, customer_id, workshop_id, status, total_price_ugx, quotation_snapshot, created_at').order('created_at', { ascending: false }))
  const requestIds = [...new Set(orders.map((o) => o.request_id))]
  const workshopIds = [...new Set(orders.map((o) => o.workshop_id))]
  const [requests, workshops, names] = await Promise.all([
    requestIds.length ? supabase.from('requests').select('id, title').in('id', requestIds).then(check) : Promise.resolve([]),
    workshopIds.length ? supabase.from('workshops').select('id, name').in('id', workshopIds).then(check) : Promise.resolve([]),
    displayNames(orders.map((o) => o.customer_id)),
  ])
  return {
    orders,
    titles: Object.fromEntries(requests.map((r) => [r.id, r.title])) as Record<string, string>,
    workshops: Object.fromEntries(workshops.map((w) => [w.id, w.name])) as Record<string, string>,
    names,
  }
}

export default function OrdersList() {
  const { profile } = useAuth()
  const isArtisan = profile?.role === 'artisan'
  const { data, error, loading } = useLoader(loadOrders, [profile?.id])
  return (
    <>
      <PageHeader title="Orders" description={isArtisan ? 'Orders placed with your workshop.' : 'Orders placed with Service Providers.'} />
      {error && <Alert kind="error">{error}</Alert>}
      {loading && !data ? (
        <Spinner />
      ) : data && data.orders.length > 0 ? (
        <div className="grid gap-3">
          {data.orders.map((o) => {
            const q = (o.quotation_snapshot as { quotation: Quotation }).quotation
            return (
              <Link key={o.id} to={`/app/orders/${o.id}`}>
                <Card className="transition-all hover:-translate-y-0.5 hover:border-leaf/50 hover:shadow-md">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="font-extrabold text-forest">{data.titles[o.request_id] ?? 'Order'}</p>
                      <p className="text-sm text-slate-600">
                        {isArtisan ? data.names[o.customer_id] ?? 'Customer' : data.workshops[o.workshop_id] ?? 'Workshop'} · {formatUGX(o.total_price_ugx)} · placed {formatDate(o.created_at)}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1"><RouteBadge route={q.route} /><OrderStatus status={o.status} /></div>
                  </div>
                </Card>
              </Link>
            )
          })}
        </div>
      ) : (
        <EmptyState icon={<Package className="h-6 w-6" />} title="No orders yet" description={isArtisan ? 'Orders appear here when a customer accepts one of your quotations.' : 'Orders appear here when you accept a quotation.'} />
      )}
    </>
  )
}
