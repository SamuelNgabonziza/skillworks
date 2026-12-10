import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { Store, UserRound } from 'lucide-react'
import { Logo } from '../components/Logo.tsx'
import { Alert, Button, Card, Field, Input, cx } from '../components/ui.tsx'
import { signIn, signUp, useAuth } from '../services/auth.tsx'
import { errorMessage, supabaseConfigured } from '../services/supabase.ts'
import type { UserRole } from '../types/app.ts'
import { registrationPath, safeAppDestination, signInPath } from '../utils/navigation.ts'

function AuthLayout({ title, children, footer }: { title: string; children: React.ReactNode; footer: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-app px-4 py-10">
      <Link to="/" className="mb-6">
        <Logo />
      </Link>
      <Card className="w-full max-w-md">
        <h1 className="mb-5 text-xl font-bold text-ink">{title}</h1>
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

  if (session) return <Navigate to={destination} replace />

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const { error: err } = await signIn(email.trim(), password)
    setBusy(false)
    if (err) setError(errorMessage(err))
    else navigate(destination)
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

  if (session) return <Navigate to={destination} replace />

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
    else if (data.session) navigate(destination)
    else setInfo('Check your email to confirm your account, then sign in.')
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
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-ink">I am a</legend>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {roles.map((r) => (
              <label
                key={r.value}
                className={cx(
                  'flex cursor-pointer flex-col gap-1 rounded-lg border p-3 text-sm',
                  role === r.value ? 'border-action bg-mint' : 'border-slate-300 bg-white hover:bg-slate-50',
                )}
              >
                <input type="radio" name="role" value={r.value} checked={role === r.value} onChange={() => setRole(r.value)} className="sr-only" />
                <span className="flex items-center gap-2 font-semibold text-ink">
                  <r.icon className="h-4 w-4 text-forest" /> {r.label}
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
