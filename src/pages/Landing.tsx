import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Check, Leaf, Menu, ShieldCheck, Store, Trees, Wrench, X } from 'lucide-react'
import { Logo } from '../components/Logo.tsx'
import { furnitureFeatureEnabled } from '../config/features.ts'
import { newRequestPath, registrationPath } from '../utils/navigation.ts'

type CategoryCard = {
  title: string
  detail: string
  image: string
  alt: string
  action: string | null
  extraImage?: string
}

const categories: CategoryCard[] = [
  {
    title: 'Furniture restoration',
    detail: furnitureFeatureEnabled ? 'Repair, restore and make' : 'Tables, chairs and timber',
    image: '/images/timber-carpentry.webp',
    alt: 'A carpenter working timber at an outdoor workshop in Uganda',
    action: furnitureFeatureEnabled ? newRequestPath('production', 'furniture') : null,
    extraImage: '/images/furniture-chair.webp',
  },
  {
    title: 'Bags',
    detail: 'Make or repair useful pieces',
    image: '/images/bag-making.webp',
    alt: 'A tailor stitching a leather bag on a sewing machine',
    action: newRequestPath('production', 'bags'),
  },
  {
    title: 'Clothing',
    detail: 'Mend, remake and reuse',
    image: '/images/tailoring-uganda.webp',
    alt: 'A woman sewing clothes outside her home in Uganda',
    action: newRequestPath('production', 'clothing'),
  },
  {
    title: 'Accessories',
    detail: 'Useful pieces made with care',
    image: '/images/woven-bag.webp',
    alt: 'A colorful woven fabric bag',
    action: newRequestPath('production', 'accessories'),
  },
  {
    title: 'Home textiles',
    detail: 'Repair, remake and reuse',
    image: '/images/tailor-workshop.webp',
    alt: 'A tailor sewing fabric in his workshop',
    action: newRequestPath('production', 'home_textiles'),
  },
]

const steps = [
  { title: 'Describe what you need', detail: 'Review the details before sharing.' },
  { title: 'Compare local options', detail: 'Check skills, materials and quotations.' },
  { title: 'Complete the work', detail: 'Track progress and confirm completion.' },
]

export function Landing() {
  const [menuOpen, setMenuOpen] = useState(false)
  const closeMenu = () => setMenuOpen(false)
  const customerSignUp = registrationPath('customer')
  const providerSignUp = registrationPath('artisan')

  return (
    <div className="min-h-screen bg-app">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-app/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link to="/" aria-label="SkillWorks home" onClick={closeMenu}><Logo /></Link>

          <nav className="hidden items-center gap-6 md:flex" aria-label="Main navigation">
            <a className="text-sm font-bold text-slate-700 transition hover:text-forest" href="#categories">What we support</a>
            <a className="text-sm font-bold text-slate-700 transition hover:text-forest" href="#how-it-works">How it works</a>
            <Link className="text-sm font-bold text-slate-700 transition hover:text-forest" to={providerSignUp}>For Service Providers</Link>
          </nav>

          <div className="hidden items-center gap-2 md:flex">
            <Link to="/signin" className="rounded-xl px-3 py-2 text-sm font-bold text-forest transition hover:bg-sage">Sign in</Link>
            <Link to={customerSignUp} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-action px-4 py-2 text-sm font-bold text-white transition hover:bg-action-dark">
              Get started <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>

          <button
            type="button"
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-300 bg-white text-forest md:hidden"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
            aria-controls="mobile-navigation"
            onClick={() => setMenuOpen(!menuOpen)}
          >
            {menuOpen ? <X className="h-5 w-5" aria-hidden /> : <Menu className="h-5 w-5" aria-hidden />}
          </button>
        </div>

        <nav id="mobile-navigation" className="grid gap-1 border-t border-slate-200 bg-app px-4 py-3 md:hidden" aria-label="Mobile navigation" hidden={!menuOpen}>
          <a onClick={closeMenu} className="rounded-lg px-3 py-3 text-sm font-bold text-ink hover:bg-sage" href="#categories">What we support</a>
          <a onClick={closeMenu} className="rounded-lg px-3 py-3 text-sm font-bold text-ink hover:bg-sage" href="#how-it-works">How it works</a>
          <Link onClick={closeMenu} className="rounded-lg px-3 py-3 text-sm font-bold text-ink hover:bg-sage" to={providerSignUp}>For Service Providers</Link>
          <div className="mt-1 grid grid-cols-2 gap-2 border-t border-slate-200 pt-3">
            <Link onClick={closeMenu} className="rounded-xl border border-slate-300 bg-white px-4 py-3 text-center text-sm font-bold text-forest" to="/signin">Sign in</Link>
            <Link onClick={closeMenu} className="rounded-xl bg-action px-4 py-3 text-center text-sm font-bold text-white" to={customerSignUp}>Get started</Link>
          </div>
        </nav>
      </header>

      <main>
        <section className="mx-auto grid max-w-7xl items-center gap-6 px-4 pb-8 pt-6 sm:px-6 sm:pb-10 sm:pt-8 lg:grid-cols-[0.95fr_1.05fr] lg:gap-10 lg:px-8">
          <div>
            <p className="mb-3 inline-flex items-center gap-2 rounded-full border border-leaf/25 bg-sage px-3 py-1.5 text-xs font-extrabold uppercase tracking-wide text-forest">
              <Leaf className="h-4 w-4" aria-hidden /> Repair. Reuse. Make with care.
            </p>
            <h1 className="max-w-xl text-[2.65rem] font-extrabold leading-[1.05] tracking-tight text-forest sm:text-5xl lg:text-[3.5rem]">
              Give things a longer life.
            </h1>
            <p className="mt-4 max-w-xl text-base leading-7 text-slate-600">
              Find local skills for repairs and useful new work. Furniture restoration and responsible timber use lead our conservation focus; bags, clothing, accessories and textiles belong here too.
            </p>
            {!furnitureFeatureEnabled && (
              <p className="mt-2 text-sm font-semibold text-slate-600">Furniture tools are being prepared. Other supported requests are available now.</p>
            )}
            <div className="mt-5 flex flex-col gap-2 sm:flex-row">
              <Link to={registrationPath('customer', newRequestPath('production'))} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-action px-5 py-3 text-sm font-extrabold text-white transition hover:bg-action-dark">
                Make something <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
              <Link to={registrationPath('customer', newRequestPath('repair'))} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-forest/20 bg-white px-5 py-3 text-sm font-extrabold text-forest transition hover:bg-sage">
                Repair something <Wrench className="h-4 w-4" aria-hidden />
              </Link>
            </div>
            <p className="mt-3 flex items-center gap-2 text-sm font-semibold text-slate-600">
              <Check className="h-4 w-4 shrink-0 text-leaf" aria-hidden />
              Choose a category and review every request before sharing it.
            </p>
          </div>

          <div className="relative overflow-hidden rounded-[1.5rem] border border-white bg-white p-2 shadow-[0_20px_55px_-35px_rgba(36,69,42,0.55)] sm:rounded-[2rem] sm:p-2.5">
            <img
              src="/images/furniture-workshop.webp"
              alt="A young carpenter measuring timber in a Ugandan workshop"
              className="aspect-[1.3] w-full rounded-[1.1rem] object-cover object-[42%_center] sm:aspect-[1.55] sm:rounded-[1.5rem]"
              fetchPriority="high"
              width="1400"
              height="900"
            />
            <span className="absolute bottom-4 left-4 inline-flex items-center gap-2 rounded-full bg-white/95 px-3 py-2 text-xs font-bold text-forest shadow-sm sm:bottom-5 sm:left-5">
              <Trees className="h-4 w-4" aria-hidden /> Illustration · repair and reuse
            </span>
          </div>
        </section>

        <section id="categories" className="scroll-mt-20 border-y border-slate-200 bg-white py-7 sm:py-9">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-forest">One community, many skills</p>
                <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-forest sm:text-3xl">What would you like to work on?</h2>
              </div>
              <p className="max-w-md text-sm leading-5 text-slate-600">Choose a starting point. You can change the category in your request.</p>
            </div>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
              {categories.map((category) => {
                const content = (
                  <>
                    <span className="relative block">
                      <img src={category.image} alt={category.alt} className="aspect-[4/3] w-full object-cover" loading="lazy" decoding="async" />
                      {category.extraImage && (
                        <img src={category.extraImage} alt="A wooden chair" className="absolute bottom-2 right-2 h-14 w-16 rounded-lg border-2 border-white object-cover shadow-md sm:h-16 sm:w-20" loading="lazy" decoding="async" />
                      )}
                    </span>
                    <span className="flex min-h-[4.5rem] items-center justify-between gap-2 p-3 sm:p-4">
                      <span>
                        <span className="block text-sm font-extrabold text-forest sm:text-base">{category.title}</span>
                        <span className="mt-0.5 block text-xs text-slate-600 sm:text-sm">{category.detail}</span>
                      </span>
                      {category.action
                        ? <ArrowRight className="h-4 w-4 shrink-0 text-leaf" aria-hidden />
                        : <span className="shrink-0 rounded-full bg-sage px-2 py-1 text-[0.65rem] font-bold text-forest">In preparation</span>}
                    </span>
                  </>
                )
                const className = `overflow-hidden rounded-2xl border bg-white text-left shadow-sm transition ${
                  category.action ? 'border-slate-200 hover:-translate-y-0.5 hover:border-leaf/50 hover:shadow-md' : 'border-sage'
                }`
                return category.action
                  ? <Link key={category.title} to={registrationPath('customer', category.action)} className={className}>{content}</Link>
                  : <article key={category.title} aria-disabled="true" className={className}>{content}</article>
              })}
            </div>
            <p className="mt-3 text-xs text-slate-500">Photos are illustrative and do not represent current listings or completed SkillWorks work.</p>
          </div>
        </section>

        <section id="how-it-works" className="scroll-mt-20 border-b border-slate-200 py-8 sm:py-10">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-forest">Clear from start to finish</p>
                <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-forest sm:text-3xl">Simple steps. Work you can follow.</h2>
              </div>
              <Link to={customerSignUp} className="inline-flex min-h-10 items-center gap-1 text-sm font-extrabold text-forest hover:underline">
                Start a request <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            </div>
            <ol className="grid gap-3 sm:grid-cols-3">
              {steps.map((step, index) => (
                <li key={step.title} className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sage text-sm font-extrabold text-forest">0{index + 1}</span>
                  <span>
                    <span className="block font-extrabold text-forest">{step.title}</span>
                    <span className="mt-0.5 block text-sm text-slate-600">{step.detail}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="mx-auto grid max-w-7xl gap-3 px-4 py-8 sm:grid-cols-2 sm:px-6 sm:py-10 lg:px-8">
          <div className="rounded-2xl bg-forest p-5 text-white sm:p-6">
            <div className="flex items-center gap-2 text-sage"><ShieldCheck className="h-5 w-5" aria-hidden /><p className="text-xs font-extrabold uppercase tracking-wide">Impact with evidence</p></div>
            <h2 className="mt-3 text-xl font-extrabold">No made-up numbers.</h2>
            <p className="mt-2 text-sm leading-6 text-white/85">Material claims come from recorded quantities. Repair counts come from completed, customer-confirmed orders.</p>
          </div>
          <div id="for-providers" className="scroll-mt-20 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
            <div className="flex items-center gap-2 text-forest"><Store className="h-5 w-5" aria-hidden /><p className="text-xs font-extrabold uppercase tracking-wide">For local workshops</p></div>
            <h2 className="mt-3 text-xl font-extrabold text-forest">Put your skills and materials to work.</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">Join SkillWorks as a Service Provider and share what your workshop can do.</p>
            <Link to={providerSignUp} className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-xl border border-forest/20 px-4 py-2 text-sm font-extrabold text-forest transition hover:bg-sage">
              Join as a Service Provider <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
          <p className="text-xs text-slate-500 sm:col-span-2">SkillWorks does not estimate trees saved, carbon avoided or other indirect environmental effects.</p>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white">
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
