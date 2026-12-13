import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { Store, UserRound } from 'lucide-react'
import { BrandLeaves } from '../components/BrandLeaves.tsx'
import { Logo } from '../components/Logo.tsx'
import { Alert, Button, Card, Field, Input, cx } from '../components/ui.tsx'
import { dashboardDestination, resendConfirmation, resetPassword, signIn, signUp, updatePassword, useAuth } from '../services/auth.tsx'
import { errorMessage, supabaseConfigured } from '../services/supabase.ts'
import type { UserRole } from '../types/app.ts'
import { registrationPath, safeAppDestination, signInPath } from '../utils/navigation.ts'

function AuthLayout({ title, children, footer }: { title: string; children: React.ReactNode; footer: React.ReactNode }) {
  return (
    <div className="relative isolate flex min-h-screen flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-app via-[#fffaf2] to-mint/35 px-4 py-8 sm:py-10">
      <BrandLeaves className="absolute -left-8 top-8 -z-10 h-40 w-40 text-leaf/20 sm:left-8" />
      <BrandLeaves className="absolute -bottom-12 -right-8 -z-10 h-44 w-44 rotate-180 text-orange/10 sm:right-8" />
      <Link to="/" className="mb-5">
        <Logo />
      </Link>
      <Card className="relative w-full max-w-md border-white/90 bg-white/90 p-5 backdrop-blur-sm sm:p-7">
        <h1 className="mb-5 text-2xl font-extrabold tracking-tight text-forest">{title}</h1>
        {!supabaseConfigured && (
          <div className="mb-4">
            <Alert kind="error" title="Backend not configured">
              Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.
            </Alert>
          </div>
        )}
        {children}
      </Card>
      <p className="mt-4 text-sm text-slate-600">{footer}</p>
    </div>
  )
}

export function SignInPage() {
  const { session } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const destination = safeAppDestination(params.get('next'))
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (session) return <Navigate to="/app" replace />

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const { data, error: err } = await signIn(email.trim(), password)
    setBusy(false)
    if (err) setError(errorMessage(err))
    else if (data.user) navigate(await dashboardDestination(data.user.id, destination))
  }

  return (
    <AuthLayout
      title="Sign in"
      footer={
        <>
          New to SkillWorks?{' '}
          <Link className="font-semibold text-forest hover:underline" to={registrationPath('customer', destination)}>
            Create an account
          </Link>
          <span aria-hidden="true"> · </span>
          <Link className="font-semibold text-forest hover:underline" to="/forgot-password">
            Forgot password?
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        {error && <Alert kind="error">{error}</Alert>}
        <Field label="Email" htmlFor="email">
          <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Password" htmlFor="password">
          <Input id="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <Button type="submit" loading={busy} disabled={!supabaseConfigured}>
          Sign in
        </Button>
      </form>
    </AuthLayout>
  )
}

export function RegisterPage() {
  const { session } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const destination = safeAppDestination(params.get('next'))
  const [role, setRole] = useState<UserRole>(params.get('role') === 'artisan' ? 'artisan' : 'customer')
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [resendBusy, setResendBusy] = useState(false)
  const [registeredEmail, setRegisteredEmail] = useState<string | null>(null)

  if (session) return <Navigate to="/app" replace />

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (password.length < 8) {
      setError('Password must be at least 8 characters.')
      return
    }
    setBusy(true)
    const { data, error: err } = await signUp({ email: email.trim(), password, fullName: fullName.trim(), role })
    setBusy(false)
    if (err) setError(errorMessage(err))
    else if (data.session && data.user) navigate(await dashboardDestination(data.user.id, destination))
    else {
      setRegisteredEmail(email.trim())
      setInfo('Check your email to confirm your account, then sign in.')
    }
  }

  async function resend() {
    if (!registeredEmail) return
    setResendBusy(true)
    setError(null)
    setInfo(null)
    const { error: err } = await resendConfirmation(registeredEmail)
    setResendBusy(false)
    if (err) setError(errorMessage(err))
    else setInfo('A new confirmation email was sent. Check your inbox and spam folder.')
  }

  const roles: Array<{ value: UserRole; label: string; text: string; icon: typeof Store }> = [
    { value: 'customer', label: 'Customer / entrepreneur', text: 'Request production or repairs', icon: UserRound },
    { value: 'artisan', label: 'Service Provider / workshop', text: 'Offer skills, capacity and materials', icon: Store },
  ]

  return (
    <AuthLayout
      title="Create your account"
      footer={
        <>
          Already registered?{' '}
          <Link className="font-semibold text-forest hover:underline" to={signInPath(destination)}>
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        {error && <Alert kind="error">{error}</Alert>}
        {info && <Alert kind="success">{info}</Alert>}
        {registeredEmail && (
          <Button type="button" variant="secondary" loading={resendBusy} onClick={resend}>
            Resend confirmation email
          </Button>
        )}
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-ink">I am a</legend>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {roles.map((r) => (
              <label
                key={r.value}
                className={cx(
                  'flex cursor-pointer flex-col gap-2 rounded-2xl border p-3 text-sm transition sm:p-4 focus-within:ring-2 focus-within:ring-leaf/40',
                  role === r.value ? 'border-leaf/70 bg-mint/70 shadow-sm' : 'border-slate-200 bg-white/80 hover:border-leaf/50 hover:bg-slate-50',
                )}
              >
                <input type="radio" name="role" value={r.value} checked={role === r.value} onChange={() => setRole(r.value)} className="sr-only" />
                <span className="flex items-center gap-2 font-extrabold text-forest">
                  <span className="rounded-xl bg-white/80 p-2 text-forest shadow-sm"><r.icon className="h-4 w-4" aria-hidden /></span> {r.label}
                </span>
                <span className="text-xs text-slate-600">{r.text}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <Field label="Full name" htmlFor="fullName">
          <Input id="fullName" required maxLength={120} autoComplete="name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
        </Field>
        <Field label="Email" htmlFor="email">
          <Input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Password" htmlFor="password" hint="At least 8 characters.">
          <Input id="password" type="password" required autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <Button type="submit" loading={busy} disabled={!supabaseConfigured}>
          Create account
        </Button>
      </form>
    </AuthLayout>
  )
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setInfo(null)
    const { error: err } = await resetPassword(email.trim())
    setBusy(false)
    if (err) setError(errorMessage(err))
    else setInfo('If an account exists for this email, a password-reset link has been sent.')
  }

  return (
    <AuthLayout
      title="Reset your password"
      footer={
        <Link className="font-semibold text-forest hover:underline" to="/signin">
          Back to sign in
        </Link>
      }
    >
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        {error && <Alert kind="error">{error}</Alert>}
        {info && <Alert kind="success">{info}</Alert>}
        <p className="text-sm text-slate-600">Enter the email address for your SkillWorks account.</p>
        <Field label="Email" htmlFor="reset-email">
          <Input id="reset-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Button type="submit" loading={busy} disabled={!supabaseConfigured}>
          Send reset link
        </Button>
      </form>
    </AuthLayout>
  )
}

export function ResetPasswordPage() {
  const { session, signOut } = useAuth()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (password.length < 8) {
      setError('Password must be at least 8 characters.')
      return
    }
    if (password !== confirmation) {
      setError('Passwords do not match.')
      return
    }
    setBusy(true)
    const { error: err } = await updatePassword(password)
    setBusy(false)
    if (err) setError(errorMessage(err))
    else {
      await signOut()
      navigate('/signin')
    }
  }

  return (
    <AuthLayout
      title="Choose a new password"
      footer={
        <Link className="font-semibold text-forest hover:underline" to="/signin">
          Back to sign in
        </Link>
      }
    >
      {!session ? (
        <Alert kind="error" title="Reset link unavailable">
          Open a current password-reset link from your email, or request a new one.
        </Alert>
      ) : (
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          {error && <Alert kind="error">{error}</Alert>}
          <Field label="New password" htmlFor="new-password" hint="At least 8 characters.">
            <Input id="new-password" type="password" required autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          <Field label="Confirm password" htmlFor="confirm-password">
            <Input id="confirm-password" type="password" required autoComplete="new-password" value={confirmation} onChange={(e) => setConfirmation(e.target.value)} />
          </Field>
          <Button type="submit" loading={busy}>
            Update password
          </Button>
        </form>
      )}
    </AuthLayout>
  )
}
