import { useState, type ComponentType } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { ClipboardList, LayoutDashboard, LogOut, Menu, Package, PlusCircle, Store, Wrench, X } from 'lucide-react'
import { useAuth } from '../services/auth.tsx'
import { Logo } from './Logo.tsx'
import { Alert, cx } from './ui.tsx'
import { useOnline } from '../utils/useOnline.ts'

interface NavItem {
  to: string
  label: string
  icon: ComponentType<{ className?: string }>
}

const customerNav: NavItem[] = [
  { to: '/app', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/app/requests/new', label: 'New request', icon: PlusCircle },
  { to: '/app/requests', label: 'My requests', icon: ClipboardList },
  { to: '/app/orders', label: 'Orders', icon: Package },
]

const artisanNav: NavItem[] = [
  { to: '/app', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/app/workshop', label: 'Workshop & materials', icon: Store },
  { to: '/app/incoming', label: 'Incoming requests', icon: Wrench },
  { to: '/app/orders', label: 'Orders', icon: Package },
]

export function AppShell() {
  const { profile, signOut } = useAuth()
  const navigate = useNavigate()
  const online = useOnline()
  const [open, setOpen] = useState(false)
  const nav = profile?.role === 'artisan' ? artisanNav : customerNav

  const links = (
    <nav className="flex flex-col gap-1" aria-label="Main">
      {nav.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.to === '/app' || item.to === '/app/requests'}
          onClick={() => setOpen(false)}
          className={({ isActive }) =>
            cx(
              'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium',
              isActive ? 'bg-mint text-forest' : 'text-slate-700 hover:bg-slate-100',
            )
          }
        >
          <item.icon className="h-4 w-4" />
          {item.label}
        </NavLink>
      ))}
    </nav>
  )

  const userBlock = (
    <div className="border-t border-slate-200 pt-4">
      <p className="truncate text-sm font-semibold text-ink">{profile?.full_name}</p>
      <p className="text-xs text-slate-500">{profile?.role === 'artisan' ? 'Service Provider' : 'Customer'}</p>
      <button
        type="button"
        onClick={() => {
          navigate('/', { replace: true })
          void signOut()
        }}
        className="mt-3 flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-red-700"
      >
        <LogOut className="h-4 w-4" /> Sign out
      </button>
    </div>
  )

  return (
    <div className="min-h-screen lg:flex">
      <aside className="hidden w-64 shrink-0 flex-col justify-between border-r border-slate-200 bg-white p-4 lg:flex lg:sticky lg:top-0 lg:h-screen">
        <div className="flex flex-col gap-6">
          <Logo />
          {links}
        </div>
        {userBlock}
      </aside>

      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
        <Logo />
        <button type="button" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} onClick={() => setOpen(!open)} className="rounded-lg p-2 hover:bg-slate-100">
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </header>
      {open && (
        <div className="fixed inset-x-0 top-[57px] z-10 flex flex-col gap-4 border-b border-slate-200 bg-white p-4 shadow-lg lg:hidden">
          {links}
          {userBlock}
        </div>
      )}

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        {!online && (
          <div className="mb-4">
            <Alert kind="offline" title="You are offline">
              Changes cannot be saved until your connection returns.
            </Alert>
          </div>
        )}
        <Outlet />
      </main>
    </div>
  )
}
