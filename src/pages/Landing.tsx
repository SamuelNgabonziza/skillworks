import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  Check,
  ClipboardCheck,
  Leaf,
  Menu,
  PencilLine,
  ShieldCheck,
  Store,
  UsersRound,
  Wrench,
  X,
} from 'lucide-react'
import { BrandHorizon, BrandLeaves } from '../components/BrandLeaves.tsx'
import { Logo } from '../components/Logo.tsx'
import { furnitureFeatureEnabled } from '../config/features.ts'
import { newRequestPath, registrationPath } from '../utils/navigation.ts'

type CategoryCard = {
  title: string
  detail: string
  image: string
  alt: string
  action: string | null
  overlay: string
  extraImage?: string
}

const categories: CategoryCard[] = [
  {
    title: 'Furniture restoration',
    detail: furnitureFeatureEnabled ? 'Repair, restore and make' : 'Tables, chairs and timber',
    image: '/images/timber-carpentry.webp',
    alt: 'A carpenter working timber at an outdoor workshop in Uganda',
    action: furnitureFeatureEnabled ? newRequestPath('production', 'furniture') : null,
    overlay: 'from-[#17491f]/95 via-[#315b24]/65 to-transparent',
    extraImage: '/images/furniture-chair.webp',
  },
  {
    title: 'Bags',
    detail: 'Make or repair useful pieces',
    image: '/images/bag-making.webp',
    alt: 'A tailor stitching a leather bag on a sewing machine',
    action: newRequestPath('production', 'bags'),
    overlay: 'from-[#c84b0e]/95 via-[#a84b20]/75 to-transparent',
  },
  {
    title: 'Clothing',
    detail: 'Mend, remake and reuse',
    image: '/images/tailoring-uganda.webp',
    alt: 'A woman sewing clothes outside her home in Uganda',
    action: newRequestPath('production', 'clothing'),
    overlay: 'from-[#705032]/95 via-[#765335]/65 to-transparent',
  },
  {
    title: 'Accessories',
    detail: 'Useful pieces made with care',
    image: '/images/woven-bag.webp',
    alt: 'A colorful woven fabric bag',
    action: newRequestPath('production', 'accessories'),
    overlay: 'from-[#765020]/95 via-[#856027]/65 to-transparent',
  },
  {
    title: 'Home textiles',
    detail: 'Repair, remake and reuse',
    image: '/images/tailor-workshop.webp',
    alt: 'A tailor sewing fabric in his workshop',
    action: newRequestPath('production', 'home_textiles'),
    overlay: 'from-[#315c2b]/95 via-[#466a2c]/65 to-transparent',
  },
]

const steps = [
  { title: 'Choose a category', detail: 'Tell us what you need.', icon: ClipboardCheck },
  { title: 'Review your request', detail: 'Check the details before sharing.', icon: PencilLine },
  { title: 'Meet skilled people', detail: 'Compare local options and quotations.', icon: UsersRound },
]

export function Landing() {
  const [menuOpen, setMenuOpen] = useState(false)
  const closeMenu = () => setMenuOpen(false)
  const customerSignUp = registrationPath('customer')
  const providerSignUp = registrationPath('artisan')

  return (
    <div className="min-h-screen bg-app">
      <header className="sticky top-0 z-30 border-b border-orange/10 bg-app/95 shadow-[0_3px_18px_-15px_rgba(23,73,31,0.5)] backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link to="/" aria-label="SkillWorks home" onClick={closeMenu}><Logo /></Link>

          <nav className="hidden items-center gap-6 md:flex" aria-label="Main navigation">
            <a className="text-sm font-extrabold text-slate-700 transition hover:text-forest" href="#categories">What we support</a>
            <a className="text-sm font-extrabold text-slate-700 transition hover:text-forest" href="#how-it-works">How it works</a>
            <Link className="text-sm font-extrabold text-slate-700 transition hover:text-forest" to={providerSignUp}>For Service Providers</Link>
          </nav>

          <div className="hidden items-center gap-2 md:flex">
            <Link to="/signin" className="rounded-xl px-3 py-2 text-sm font-extrabold text-forest transition hover:bg-mint/70">Sign in</Link>
            <Link to={customerSignUp} className="inline-flex min-h-11 items-center gap-2 rounded-2xl bg-action px-4 py-2 text-sm font-extrabold text-white shadow-[0_5px_14px_-7px_rgba(174,58,8,0.75)] transition hover:bg-action-dark">
              Get started <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>

          <button
            type="button"
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-300 bg-white/80 text-forest md:hidden"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
            aria-controls="mobile-navigation"
            onClick={() => setMenuOpen(!menuOpen)}
          >
            {menuOpen ? <X className="h-5 w-5" aria-hidden /> : <Menu className="h-5 w-5" aria-hidden />}
          </button>
        </div>

        <nav id="mobile-navigation" className="grid gap-1 border-t border-slate-200 bg-app px-4 py-3 md:hidden" aria-label="Mobile navigation" hidden={!menuOpen}>
          <a onClick={closeMenu} className="rounded-lg px-3 py-3 text-sm font-bold text-ink hover:bg-mint/70" href="#categories">What we support</a>
          <a onClick={closeMenu} className="rounded-lg px-3 py-3 text-sm font-bold text-ink hover:bg-mint/70" href="#how-it-works">How it works</a>
          <Link onClick={closeMenu} className="rounded-lg px-3 py-3 text-sm font-bold text-ink hover:bg-mint/70" to={providerSignUp}>For Service Providers</Link>
          <div className="mt-1 grid grid-cols-2 gap-2 border-t border-slate-200 pt-3">
            <Link onClick={closeMenu} className="rounded-xl border border-slate-300 bg-white px-4 py-3 text-center text-sm font-extrabold text-forest" to="/signin">Sign in</Link>
            <Link onClick={closeMenu} className="rounded-xl bg-action px-4 py-3 text-center text-sm font-extrabold text-white" to={customerSignUp}>Get started</Link>
          </div>
        </nav>
      </header>

      <main>
        <section className="relative isolate overflow-hidden">
          <div className="absolute inset-0 -z-20 bg-gradient-to-br from-[#fffaf0] via-app to-[#f6eedc]" />
          <BrandLeaves className="absolute -left-20 top-3 -z-10 hidden h-36 w-36 text-[#5b941c]/85 min-[1360px]:block" />
          <BrandLeaves className="absolute -right-14 top-[48%] -z-10 hidden h-28 w-28 rotate-12 text-[#72a923]/80 xl:block" />
          <div className="absolute -bottom-14 -left-12 -z-10 h-40 w-72 rounded-[50%] bg-mint/65 blur-2xl" aria-hidden />
          <div className="absolute -bottom-20 right-[30%] -z-10 h-36 w-72 rounded-[50%] bg-orange/10 blur-2xl" aria-hidden />
          <BrandHorizon className="absolute inset-x-0 bottom-0 -z-10 h-20 w-full sm:h-24 lg:h-28" />

          <div className="mx-auto grid max-w-7xl items-center gap-5 px-4 pt-4 pb-3 sm:px-6 sm:gap-6 sm:pt-5 sm:pb-4 lg:grid-cols-[0.95fr_1.05fr] lg:gap-10 lg:px-8 lg:pt-4 lg:pb-6">
            <div className="relative">
              <p className="mb-3 inline-flex items-center gap-2 rounded-full border border-leaf/25 bg-mint px-3 py-1.5 text-xs font-extrabold uppercase tracking-wide text-forest">
                <Leaf className="h-4 w-4" aria-hidden /> Repair. Reuse. Make with care.
              </p>
              <h1 className="max-w-xl text-[2.75rem] font-extrabold leading-[1.02] tracking-tight text-forest sm:text-5xl lg:text-[3.75rem]">
                Give things a longer life.
              </h1>
              <svg className="mt-1 h-3 w-28 sm:w-36" viewBox="0 0 144 14" fill="none" aria-hidden="true">
                <path d="M4 10C38 3 87 2 137 8" stroke="#c84b0e" strokeWidth="5" strokeLinecap="round" />
              </svg>
              <p className="mt-4 max-w-xl text-base leading-7 text-slate-700">
                Find local skills for repairs and useful new work. Furniture restoration and responsible timber use lead our conservation focus; bags, clothing, accessories and textiles belong here too.
              </p>
              {!furnitureFeatureEnabled && (
                <p className="mt-2 text-sm font-bold text-slate-600">Furniture tools are being prepared. Other supported requests are available now.</p>
              )}
              <div className="mt-5 flex flex-col gap-2 sm:flex-row">
                <Link to={registrationPath('customer', newRequestPath('production'))} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-gradient-to-br from-[#4f9415] to-forest px-5 py-3 text-sm font-extrabold text-white shadow-[0_8px_18px_-8px_rgba(23,73,31,0.8)] transition hover:brightness-110">
                  Make something <ArrowRight className="h-4 w-4" aria-hidden />
                </Link>
                <Link to={registrationPath('customer', newRequestPath('repair'))} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-forest/30 bg-white/75 px-5 py-3 text-sm font-extrabold text-forest transition hover:border-leaf hover:bg-mint/60">
                  Repair something <Wrench className="h-4 w-4" aria-hidden />
                </Link>
              </div>
              <p className="mt-3 flex items-center gap-2 text-sm font-semibold text-slate-700">
                <Check className="h-4 w-4 shrink-0 text-leaf" aria-hidden />
                Review every request before sharing it.
              </p>
            </div>

            <figure className="relative rounded-[2rem] border-[6px] border-white bg-white p-1.5 shadow-[0_22px_55px_-32px_rgba(48,65,35,0.65)] sm:border-[8px]">
              <img
                src="/images/furniture-workshop.webp"
                alt="A young carpenter measuring timber in a Ugandan workshop"
                className="aspect-[1.5] w-full rounded-[1.45rem] object-cover object-[42%_center] sm:aspect-[1.55] sm:rounded-[1.5rem]"
                fetchPriority="high"
                width="1400"
                height="900"
              />
              <figcaption className="absolute bottom-4 left-4 inline-flex items-center gap-2 rounded-full border border-leaf/15 bg-white/95 px-3 py-2 text-xs font-extrabold text-forest shadow-sm sm:bottom-5 sm:left-5">
                <Leaf className="h-4 w-4 text-leaf" aria-hidden /> Illustrative workshop photography
              </figcaption>
            </figure>
          </div>
        </section>

        <section id="categories" className="scroll-mt-20 border-y border-orange/10 bg-white/70 py-8 sm:py-10">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-action">One community, many skills</p>
                <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-forest sm:text-3xl">What would you like to work on?</h2>
              </div>
              <p className="max-w-md text-sm leading-5 text-slate-600">Choose a starting point. You can change the category in your request.</p>
            </div>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
              {categories.map((category) => {
                const content = (
                  <>
                    <img src={category.image} alt={category.alt} className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]" loading="lazy" decoding="async" />
                    <span className={`absolute inset-0 bg-gradient-to-r ${category.overlay}`} aria-hidden />
                    {category.extraImage && (
                      <img src={category.extraImage} alt="A wooden chair" className="absolute right-3 top-3 h-12 w-14 rounded-xl border-2 border-white/90 object-cover shadow-md sm:h-14 sm:w-16" loading="lazy" decoding="async" />
                    )}
                    <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-3 text-left text-white sm:p-4">
                      <span>
                        <span className="block text-sm font-extrabold leading-tight sm:text-base">{category.title}</span>
                        <span className="mt-1 block text-xs text-white/90 sm:text-sm">{category.detail}</span>
                      </span>
                      {category.action
                        ? <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-forest shadow-sm transition group-hover:bg-mint"><ArrowRight className="h-4 w-4" aria-hidden /></span>
                        : <span className="shrink-0 rounded-full bg-white/90 px-2 py-1 text-[0.65rem] font-bold text-forest">In preparation</span>}
                    </span>
                  </>
                )
                const className = `group relative aspect-[1.2] overflow-hidden rounded-2xl border bg-forest text-left shadow-[0_10px_22px_-18px_rgba(23,73,31,0.65)] transition ${
                  category.action ? 'border-white hover:-translate-y-0.5 hover:shadow-lg' : 'border-sage'
                }`
                return category.action
                  ? <Link key={category.title} to={registrationPath('customer', category.action)} className={className}>{content}</Link>
                  : <article key={category.title} aria-disabled="true" className={className}>{content}</article>
              })}
            </div>
            <p className="mt-3 text-xs text-slate-500">Photos are illustrative and do not represent current listings or completed SkillWorks work.</p>
          </div>
        </section>

        <section id="how-it-works" className="scroll-mt-20 px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-action">Clear from start to finish</p>
                <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-forest sm:text-3xl">Simple steps. Work you can follow.</h2>
              </div>
              <Link to={customerSignUp} className="inline-flex min-h-10 items-center gap-1 text-sm font-extrabold text-forest hover:underline">
                Start a request <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            </div>
            <ol className="grid gap-3 rounded-3xl border border-orange/10 bg-white/80 p-3 shadow-[0_12px_30px_-26px_rgba(53,61,37,0.55)] sm:grid-cols-3 sm:p-4">
              {steps.map((step, index) => {
                const Icon = step.icon
                return (
                  <li key={step.title} className="flex items-center gap-3 rounded-2xl px-3 py-3 sm:px-4">
                    <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${index === 1 ? 'bg-orange/10 text-action' : 'bg-mint text-forest'}`}>
                      <Icon className="h-6 w-6" aria-hidden />
                    </span>
                    <span>
                      <span className="block font-extrabold text-forest">{index + 1}. {step.title}</span>
                      <span className="mt-0.5 block text-sm text-slate-600">{step.detail}</span>
                    </span>
                  </li>
                )
              })}
            </ol>
          </div>
        </section>

        <section className="mx-auto grid max-w-7xl gap-3 px-4 pb-8 sm:grid-cols-2 sm:px-6 sm:pb-10 lg:px-8">
          <div className="relative isolate overflow-hidden rounded-3xl bg-forest p-5 text-white sm:p-6">
            <BrandLeaves className="absolute -right-4 -top-5 -z-10 h-36 w-36 text-white/10" />
            <div className="flex items-center gap-2 text-sage"><ShieldCheck className="h-5 w-5" aria-hidden /><p className="text-xs font-extrabold uppercase tracking-wide">Impact with evidence</p></div>
            <h2 className="mt-3 text-xl font-extrabold">Clear, recorded outcomes.</h2>
            <p className="mt-2 max-w-md text-sm leading-6 text-white/90">Material claims come from recorded quantities. Repair counts come from completed, customer-confirmed orders.</p>
          </div>
          <div id="for-providers" className="scroll-mt-20 rounded-3xl border border-orange/15 bg-white/85 p-5 shadow-[0_10px_26px_-22px_rgba(53,61,37,0.55)] sm:p-6">
            <div className="flex items-center gap-2 text-forest"><Store className="h-5 w-5" aria-hidden /><p className="text-xs font-extrabold uppercase tracking-wide">For local workshops</p></div>
            <h2 className="mt-3 text-xl font-extrabold text-forest">Put your skills and materials to work.</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">Join SkillWorks as a Service Provider and share what your workshop can do.</p>
            <Link to={providerSignUp} className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-2xl border border-forest/25 bg-mint/50 px-4 py-2 text-sm font-extrabold text-forest transition hover:bg-mint">
              Join as a Service Provider <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
          <p className="text-xs text-slate-500 sm:col-span-2">SkillWorks does not estimate trees saved, carbon avoided or other indirect environmental effects.</p>
        </section>
      </main>

      <footer className="border-t border-orange/10 bg-white/75">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-6 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
          <div>
            <Logo />
            <p className="mt-1 text-sm text-slate-600">Empowering people. Preserving resources.</p>
          </div>
          <nav className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-bold text-slate-600" aria-label="Footer">
            <Link className="hover:text-forest" to="/signin">Sign in</Link>
            <Link className="hover:text-forest" to={customerSignUp}>Create an account</Link>
            <Link className="hover:text-forest" to={providerSignUp}>Service Providers</Link>
          </nav>
          <p className="text-xs text-slate-500">SkillWorks · IEEE CS SYP TechX Uganda 2026</p>
        </div>
      </footer>
    </div>
  )
}
