import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { lazy, Suspense, type ReactNode } from 'react'
import { AuthProvider, useAuth } from './services/auth.tsx'
import { AppShell } from './components/AppShell.tsx'
import { Alert, Spinner } from './components/ui.tsx'
import { Landing } from './pages/Landing.tsx'
import { RegisterPage, SignInPage } from './pages/AuthPages.tsx'
import { Dashboard } from './pages/Dashboard.tsx'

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
  if (loading) return <Spinner />
  if (!session) return <Navigate to="/signin" replace />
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

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/signin" element={<SignInPage />} />
          <Route path="/register" element={<RegisterPage />} />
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
