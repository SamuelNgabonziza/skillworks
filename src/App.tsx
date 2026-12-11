import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { lazy, Suspense, useEffect, type ReactNode } from 'react'
import { AuthProvider, useAuth } from './services/auth.tsx'
import { AppShell } from './components/AppShell.tsx'
import { Alert, Spinner } from './components/ui.tsx'
import { Landing } from './pages/Landing.tsx'
import { RegisterPage, ResetPasswordPage, SignInPage, ForgotPasswordPage } from './pages/AuthPages.tsx'
import { Dashboard } from './pages/Dashboard.tsx'
import { signInPath } from './utils/navigation.ts'

const NewRequest = lazy(() => import('./pages/customer/NewRequest.tsx'))
const RequestsList = lazy(() => import('./pages/customer/RequestsList.tsx'))
const RequestDetail = lazy(() => import('./pages/customer/RequestDetail.tsx'))
const WorkshopPage = lazy(() => import('./pages/artisan/Workshop.tsx'))
const Incoming = lazy(() => import('./pages/artisan/Incoming.tsx'))
const IncomingDetail = lazy(() => import('./pages/artisan/IncomingDetail.tsx'))
const OrdersList = lazy(() => import('./pages/orders/OrdersList.tsx'))
const OrderDetail = lazy(() => import('./pages/orders/OrderDetail.tsx'))
import type { UserRole } from './types/app.ts'

function RequireAuth({ children, role }: { children: ReactNode; role?: UserRole }) {
  const { session, profile, loading } = useAuth()
  const location = useLocation()
  if (loading) return <Spinner />
  if (!session) return <Navigate to={signInPath(`${location.pathname}${location.search}${location.hash}`)} replace />
  if (!profile)
    return (
      <div className="p-6">
        <Spinner label="Loading your profile…" />
      </div>
    )
  if (role && profile.role !== role)
    return <Alert kind="error" title="Not available">This page is only available to {role} accounts.</Alert>
  return <Suspense fallback={<Spinner />}>{children}</Suspense>
}

function RouteMetadata() {
  const { pathname } = useLocation()
  useEffect(() => {
    const privateRoute = pathname === '/app' || pathname.startsWith('/app/')
    const authRoute = pathname === '/signin' || pathname === '/register'
      || pathname === '/forgot-password' || pathname === '/reset-password'
    document.title = pathname === '/'
      ? 'SkillWorks — Local making, repair and resource conservation'
      : pathname === '/signin'
        ? 'Sign in | SkillWorks'
        : pathname === '/register'
          ? 'Create an account | SkillWorks'
          : pathname === '/forgot-password'
            ? 'Reset password | SkillWorks'
            : pathname === '/reset-password'
              ? 'Choose a new password | SkillWorks'
          : 'Private workspace | SkillWorks'

    const robots = document.querySelector<HTMLMetaElement>('meta[name="robots"]')
    if (privateRoute || authRoute) {
      const meta = robots ?? document.createElement('meta')
      meta.name = 'robots'
      meta.content = 'noindex, nofollow'
      if (!robots) document.head.append(meta)
    } else {
      robots?.remove()
    }
  }, [pathname])
  return null
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <RouteMetadata />
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/signin" element={<SignInPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route
            path="/app"
            element={
              <RequireAuth>
                <AppShell />
              </RequireAuth>
            }
          >
            <Route index element={<Dashboard />} />
            <Route path="requests/new" element={<RequireAuth role="customer"><NewRequest /></RequireAuth>} />
            <Route path="requests" element={<RequireAuth role="customer"><RequestsList /></RequireAuth>} />
            <Route path="requests/:id" element={<RequireAuth role="customer"><RequestDetail /></RequireAuth>} />
            <Route path="workshop" element={<RequireAuth role="artisan"><WorkshopPage /></RequireAuth>} />
            <Route path="incoming" element={<RequireAuth role="artisan"><Incoming /></RequireAuth>} />
            <Route path="incoming/:id" element={<RequireAuth role="artisan"><IncomingDetail /></RequireAuth>} />
            <Route path="orders" element={<RequireAuth><OrdersList /></RequireAuth>} />
            <Route path="orders/:id" element={<RequireAuth><OrderDetail /></RequireAuth>} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
