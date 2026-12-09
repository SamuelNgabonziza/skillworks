import { Link } from 'react-router-dom'
import { ClipboardList, PlusCircle, Store } from 'lucide-react'
import { useAuth } from '../services/auth.tsx'
import { Card, EmptyState, PageHeader } from '../components/ui.tsx'

export function Dashboard() {
  const { profile } = useAuth()
  if (!profile) return null
  const isArtisan = profile.role === 'artisan'
  return (
    <>
      <PageHeader
        title={`Welcome, ${profile.full_name}`}
        description={isArtisan ? 'Manage your workshop, materials, quotations and orders.' : 'Request repairs or production and track your orders.'}
      />
      <Card>
        {isArtisan ? (
          <EmptyState
            icon={<Store className="h-6 w-6" />}
            title="Set up your workshop"
            description="Register your capabilities, equipment and material inventory so suitable requests can reach you."
            action={<Link className="text-sm font-semibold text-forest hover:underline" to="/app/workshop">Open workshop profile</Link>}
          />
        ) : (
          <EmptyState
            icon={<PlusCircle className="h-6 w-6" />}
            title="Start a request"
            description="Describe what you need repaired or produced. You will review the structured requirements before anything is shared."
            action={<Link className="text-sm font-semibold text-forest hover:underline" to="/app/requests/new">Create a request</Link>}
          />
        )}
      </Card>
    </>
  )
}

export function NotYetAvailable({ title }: { title: string }) {
  return (
    <>
      <PageHeader title={title} />
      <EmptyState icon={<ClipboardList className="h-6 w-6" />} title="Coming in the next milestone" description="This section is part of Milestone B (core transaction)." />
    </>
  )
}
