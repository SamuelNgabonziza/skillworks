import { useState, type ButtonHTMLAttributes, type HTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { AlertCircle, CheckCircle2, Eye, EyeOff, Info, Loader2, WifiOff } from 'lucide-react'

export function cx(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ')
}

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'
const variants: Record<Variant, string> = {
  primary: 'bg-action text-white shadow-[0_5px_14px_-7px_rgba(174,58,8,0.75)] hover:bg-action-dark hover:shadow-md disabled:bg-slate-200 disabled:text-slate-700 disabled:shadow-none',
  secondary: 'border border-leaf/35 bg-white/90 text-forest hover:border-leaf/60 hover:bg-mint/50 disabled:border-slate-300 disabled:bg-slate-100 disabled:text-slate-600',
  ghost: 'text-forest hover:bg-mint/70 disabled:text-slate-600',
  danger: 'border border-red-200 bg-white text-red-700 hover:bg-red-50 disabled:border-slate-300 disabled:bg-slate-100 disabled:text-slate-600',
}

export function Button({
  variant = 'primary',
  loading = false,
  className,
  children,
  disabled,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; loading?: boolean }) {
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      className={cx(
        'inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl px-5 py-2.5 text-sm font-extrabold transition-all disabled:cursor-not-allowed',
        variants[variant],
        className,
      )}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
      {children}
    </button>
  )
}

export function Card({ children, className, ...rest }: HTMLAttributes<HTMLElement>) {
  return <section {...rest} className={cx('rounded-2xl border border-white/90 bg-white/90 p-4 shadow-[0_10px_28px_-24px_rgba(53,61,37,0.55)] ring-1 ring-forest/[0.035] sm:p-5', className)}>{children}</section>
}

export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-forest sm:text-[1.75rem]">{title}</h1>
        {description && <p className="mt-1 text-sm leading-6 text-slate-600">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

export function Field({ label, hint, error, children, htmlFor }: { label: string; hint?: string; error?: string; children: ReactNode; htmlFor: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-sm font-bold text-ink">
        {label}
      </label>
      {children}
      {hint && !error && <p className="text-xs text-slate-500">{hint}</p>}
      {error && <p className="text-xs text-red-700">{error}</p>}
    </div>
  )
}

const inputBase =
  'w-full rounded-xl border border-slate-300/90 bg-white/90 px-3 py-2.5 text-sm text-ink placeholder:text-slate-500 focus:border-leaf focus:outline-none focus:ring-2 focus:ring-mint disabled:bg-slate-100'

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cx(inputBase, props.className)} />
}
export function PasswordInput(props: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  const [visible, setVisible] = useState(false)
  return (
    <div className="relative">
      <input {...props} type={visible ? 'text' : 'password'} className={cx(inputBase, 'pr-12', props.className)} />
      <button
        type="button"
        onClick={() => setVisible(!visible)}
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-pressed={visible}
        aria-controls={props.id}
        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-xl text-slate-500 transition hover:text-forest focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-leaf"
      >
        {visible ? <EyeOff className="h-5 w-5" aria-hidden="true" /> : <Eye className="h-5 w-5" aria-hidden="true" />}
      </button>
    </div>
  )
}
export function Textarea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={cx(inputBase, 'min-h-28', props.className)} />
}
export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={cx(inputBase, props.className)} />
}

type Tone = 'neutral' | 'green' | 'amber' | 'red' | 'blue'
const tones: Record<Tone, string> = {
  neutral: 'bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-300/50',
  green: 'bg-mint text-forest ring-1 ring-inset ring-leaf/20',
  amber: 'bg-amber-100 text-amber-900 ring-1 ring-inset ring-amber-300/50',
  red: 'bg-red-100 text-red-800 ring-1 ring-inset ring-red-200/70',
  blue: 'bg-sky-100 text-sky-900 ring-1 ring-inset ring-sky-200/70',
}
export function Badge({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={cx('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold', tones[tone])}>{children}</span>
}

type AlertKind = 'error' | 'success' | 'info' | 'offline'
export function Alert({ kind = 'info', title, children }: { kind?: AlertKind; title?: string; children?: ReactNode }) {
  const styles: Record<AlertKind, string> = {
    error: 'border-red-200 bg-red-50 text-red-800',
    success: 'border-leaf/25 bg-mint/70 text-forest',
    info: 'border-sky-200 bg-sky-50 text-sky-950',
    offline: 'border-amber-300 bg-amber-50 text-amber-950',
  }
  const Icon = { error: AlertCircle, success: CheckCircle2, info: Info, offline: WifiOff }[kind]
  return (
    <div role={kind === 'error' ? 'alert' : 'status'} className={cx('flex gap-3 rounded-2xl border p-3 text-sm', styles[kind])}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <div>
        {title && <p className="font-semibold">{title}</p>}
        {children}
      </div>
    </div>
  )
}

export function Spinner({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex items-center gap-2 py-8 text-sm text-slate-600" role="status">
      <Loader2 className="h-5 w-5 animate-spin text-action" aria-hidden />
      {label}
    </div>
  )
}

export function EmptyState({ icon, title, description, action }: { icon: ReactNode; title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-leaf/30 bg-white/75 px-6 py-10 text-center">
      <div className="mb-3 rounded-2xl bg-mint p-3 text-forest">{icon}</div>
      <p className="font-extrabold text-forest">{title}</p>
      {description && <p className="mt-1 max-w-md text-sm text-slate-600">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}
