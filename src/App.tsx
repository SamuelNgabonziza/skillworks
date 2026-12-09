import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import type { ReactNode } from 'react'
import { AuthProvider, useAuth } from './services/auth.tsx'
import { AppShell } from './components/AppShell.tsx'
import { Alert, Spinner } from './components/ui.tsx'
import { Landing } from './pages/Landing.tsx'
import { RegisterPage, SignInPage } from './pages/AuthPages.tsx'
import { Dashboard, NotYetAvailable } from './pages/Dashboard.tsx'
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
  return <>{children}</>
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
            <Route path="requests/new" element={<RequireAuth role="customer"><NotYetAvailable title="New request" /></RequireAuth>} />
            <Route path="requests" element={<RequireAuth role="customer"><NotYetAvailable title="My requests" /></RequireAuth>} />
            <Route path="workshop" element={<RequireAuth role="artisan"><NotYetAvailable title="Workshop & materials" /></RequireAuth>} />
            <Route path="incoming" element={<RequireAuth role="artisan"><NotYetAvailable title="Incoming requests" /></RequireAuth>} />
            <Route path="orders" element={<NotYetAvailable title="Orders" />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
