import { Badge } from './ui.tsx'
import type { Database } from '../types/database.types.ts'
import { PRODUCT_CATEGORY_LABELS } from '../../supabase/functions/_shared/catalog.ts'

type Enums = Database['public']['Enums']

const requestTones: Record<Enums['request_status'], Parameters<typeof Badge>[0]['tone']> = {
  draft: 'neutral', open: 'blue', ordered: 'amber', completed: 'green', cancelled: 'red',
}
const requestLabels: Record<Enums['request_status'], string> = {
  draft: 'Draft', open: 'Open for quotations', ordered: 'Ordered', completed: 'Completed', cancelled: 'Cancelled',
}
export function RequestStatus({ status }: { status: Enums['request_status'] }) {
  return <Badge tone={requestTones[status]}>{requestLabels[status]}</Badge>
}

export const orderLabels: Record<Enums['order_status'], string> = {
  pending_acceptance: 'Awaiting Service Provider', accepted: 'Accepted', in_progress: 'In progress',
  ready_for_confirmation: 'Ready for confirmation', completed: 'Completed', rejected: 'Declined', cancelled: 'Cancelled',
}
const orderTones: Record<Enums['order_status'], Parameters<typeof Badge>[0]['tone']> = {
  pending_acceptance: 'amber', accepted: 'blue', in_progress: 'blue', ready_for_confirmation: 'amber',
  completed: 'green', rejected: 'red', cancelled: 'red',
}
export function OrderStatus({ status }: { status: Enums['order_status'] }) {
  return <Badge tone={orderTones[status]}>{orderLabels[status]}</Badge>
}

export const routeLabels: Record<Enums['fulfilment_route'], string> = {
  repair: 'Repair', recovered_production: 'Recovered materials', new_production: 'New materials',
}
export function RouteBadge({ route }: { route: Enums['fulfilment_route'] }) {
  return <Badge tone={route === 'new_production' ? 'neutral' : 'green'}>{routeLabels[route]}</Badge>
}

export const categoryLabels: Record<Enums['product_category'], string> = {
  ...PRODUCT_CATEGORY_LABELS,
}
export const preferenceLabels: Record<Enums['material_preference'], string> = {
  prefer_recovered: 'Prefer recovered materials', recovered_only: 'Recovered materials only',
  new_only: 'New materials only', no_preference: 'No preference',
}
