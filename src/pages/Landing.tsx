import { Link } from 'react-router-dom'
import { ArrowRight, Factory, Recycle, Scissors, ShieldCheck, Sparkles, Users } from 'lucide-react'
import { Logo } from '../components/Logo.tsx'

const pillars = [
  {
    icon: Scissors,
    title: 'Repair',
    text: 'Fix bags, clothing and accessories through local artisans instead of replacing them.',
  },
  {
    icon: Recycle,
    title: 'Reuse',
    text: 'Manufacture with recovered fabric held in real workshop inventories, recorded by measured use.',
  },
  {
    icon: Factory,
    title: 'Produce',
    text: 'Access existing workshop machinery and skills without buying expensive equipment.',
  },
]

const steps = [
  'Describe what you need in plain language. AI structures it; you confirm every detail.',
  'A transparent engine filters workshops by capability, capacity and suitable material stock.',
  'Artisans submit real quotations. Compare them side by side and choose any feasible offer.',
  'Track fulfilment, confirm completion and see the recorded savings and material reuse.',
]

export function Landing() {
  return (
    <div className="min-h-screen bg-app">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5 sm:px-6">
        <Logo />
        <div className="flex items-center gap-2">
          <Link to="/signin" className="rounded-lg px-3 py-2 text-sm font-semibold text-forest hover:bg-mint">
            Sign in
          </Link>
          <Link to="/register" className="rounded-lg bg-action px-4 py-2 text-sm font-semibold text-white hover:bg-action-dark">
            Get started
          </Link>
        </div>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 lg:grid-cols-2 lg:py-20">
          <div>
            <p className="mb-3 inline-flex items-center gap-2 rounded-full bg-mint px-3 py-1 text-xs font-semibold text-forest">
              <Sparkles className="h-3.5 w-3.5" /> AI for Sustainability
            </p>
            <h1 className="text-4xl font-bold tracking-tight text-ink sm:text-5xl">
              Empowering People. <span className="text-forest">Preserving Resources.</span>
            </h1>
            <p className="mt-5 max-w-xl text-lg text-slate-600">
              SkillWorks connects customers and entrepreneurs with local artisans, existing workshop capacity and
              suitable recovered materials — so textiles, bags and accessories are repaired or made with fewer new
              resources.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/register?role=customer" className="inline-flex items-center gap-2 rounded-lg bg-action px-5 py-3 text-sm font-semibold text-white hover:bg-action-dark">
                I need something made or repaired <ArrowRight className="h-4 w-4" />
              </Link>
              <Link to="/register?role=artisan" className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-ink hover:bg-slate-50">
                I run a workshop
              </Link>
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">The problem</h2>
            <p className="mt-2 text-slate-700">
              Usable fabric offcuts and repairable products are discarded while small workshops sit under-used and
              entrepreneurs struggle to afford machinery.
            </p>
            <h2 className="mt-6 text-sm font-semibold uppercase tracking-wide text-slate-500">How SkillWorks works</h2>
            <ol className="mt-3 space-y-3">
              {steps.map((s, i) => (
                <li key={s} className="flex gap-3 text-sm text-slate-700">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-mint text-xs font-bold text-forest">{i + 1}</span>
                  {s}
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="border-y border-slate-200 bg-white">
          <div className="mx-auto grid max-w-6xl gap-6 px-4 py-12 sm:px-6 md:grid-cols-3">
            {pillars.map((p) => (
              <div key={p.title} className="rounded-xl border border-slate-200 p-5">
                <p.icon className="h-6 w-6 text-action" aria-hidden />
                <h3 className="mt-3 font-semibold text-ink">{p.title}</h3>
                <p className="mt-1 text-sm text-slate-600">{p.text}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto grid max-w-6xl gap-6 px-4 py-12 sm:px-6 md:grid-cols-2">
          <div className="flex gap-3">
            <ShieldCheck className="h-6 w-6 shrink-0 text-forest" aria-hidden />
            <p className="text-sm text-slate-600">
              Impact figures come only from confirmed, completed transactions and measured material use. Estimates are
              labelled as estimates; missing evidence is shown as unavailable.
            </p>
          </div>
          <div className="flex gap-3">
            <Users className="h-6 w-6 shrink-0 text-forest" aria-hidden />
            <p className="text-sm text-slate-600">
              Aligned with SDG 12 (responsible consumption and production), supporting SDG 8 and SDG 11.
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 py-6 text-center text-xs text-slate-500">
        SkillWorks — IEEE CS SYP TechX Uganda 2026 prototype. Demonstration data is clearly labelled.
      </footer>
    </div>
  )
}
