import { useRef, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ImagePlus, Package, Sparkles, Wrench, X } from 'lucide-react'
import { useAuth } from '../../services/auth.tsx'
import { supabase } from '../../services/supabase.ts'
import { check, errorMessage, invokeFunction } from '../../services/api.ts'
import { Alert, Button, Card, Field, Input, PageHeader, Textarea } from '../../components/ui.tsx'
import { categoryLabels } from '../../components/status.tsx'
import { furnitureFeatureEnabled } from '../../config/features.ts'
import type { Database } from '../../types/database.types.ts'

const MAX_IMAGE_BYTES = 5 * 1024 * 1024
const MIME_EXTENSIONS: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }
type ProductCategory = Database['public']['Enums']['product_category']
const categories = (Object.keys(categoryLabels) as ProductCategory[]).filter((category) => furnitureFeatureEnabled || category !== 'furniture')
const categoryImages: Partial<Record<ProductCategory, { src: string; alt: string }>> = {
  bags: { src: '/images/bag-making.webp', alt: '' },
  clothing: { src: '/images/tailoring-uganda.webp', alt: '' },
  accessories: { src: '/images/woven-bag.webp', alt: '' },
  home_textiles: { src: '/images/tailor-workshop.webp', alt: '' },
  furniture: { src: '/images/timber-carpentry.webp', alt: '' },
}

export default function NewRequest() {
  const { profile } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [requestType, setRequestType] = useState<'production' | 'repair'>(() => searchParams.get('type') === 'repair' ? 'repair' : 'production')
  const [productCategory, setProductCategory] = useState<ProductCategory | ''>(() => (
    categories.find((category) => category === searchParams.get('category')) ?? ''
  ))
  const [district, setDistrict] = useState(profile?.location_district ?? '')
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState<'ai' | 'manual' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const submissionInFlight = useRef(false)

  async function submit(mode: 'ai' | 'manual', e?: FormEvent) {
    e?.preventDefault()
    if (submissionInFlight.current || !profile) return
    if (title.trim().length < 3) return setError('Give your request a title of at least 3 characters.')
    if (description.trim().length < 10) return setError('Describe what you need in at least 10 characters.')
    if (file && (!MIME_EXTENSIONS[file.type] || file.size > MAX_IMAGE_BYTES))
      return setError('Choose a JPEG, PNG or WebP image under 5 MB.')

    submissionInFlight.current = true
    setError(null)
    setBusy(mode)
    try {
      let imagePath: string | null = null
      if (file) {
        imagePath = `${profile.id}/${crypto.randomUUID()}.${MIME_EXTENSIONS[file.type]}`
        check(await supabase.storage.from('request-images').upload(imagePath, file, { contentType: file.type }))
      }
      const request = check(
        await supabase.from('requests').insert({
          customer_id: profile.id,
          title: title.trim(),
          raw_description: description.trim(),
          request_type: requestType,
          product_category: productCategory || null,
          location_district: district.trim() || null,
          reference_image_path: imagePath,
        }).select('id').single(),
      )
      if (mode === 'manual') {
        navigate(`/app/requests/${request.id}`, { state: { manual: true } })
        return
      }
      try {
        await invokeFunction('extract-requirements', { request_id: request.id })
        navigate(`/app/requests/${request.id}`, { state: { extracted: true } })
      } catch (aiError) {
        navigate(`/app/requests/${request.id}`, { state: { aiError: errorMessage(aiError) } })
      }
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      submissionInFlight.current = false
      setBusy(null)
    }
  }

  return (
    <>
      <PageHeader title="Tell us what you need" description="Describe the work so we can find suitable local skills and materials." />
      <div className="mx-auto max-w-4xl">
        <div className="mb-4 flex flex-wrap items-center gap-2 text-xs font-extrabold uppercase tracking-wide text-slate-500" aria-label="Request steps">
          <span className="rounded-full bg-action px-3 py-1.5 text-white shadow-sm">1 · Describe</span>
          <span aria-hidden>→</span><span>2 · Review</span>
          <span aria-hidden>→</span><span>3 · Compare</span>
        </div>
        <Card className="p-4 sm:p-6">
          <form className="flex flex-col gap-5" onSubmit={(e) => submit('ai', e)}>
            {error && <Alert kind="error">{error}</Alert>}
            <fieldset disabled={busy !== null} className="min-w-0">
              <legend className="mb-2 text-sm font-extrabold text-ink">What would you like to do?</legend>
              <div className="grid grid-cols-2 gap-2">
                {([
                  { value: 'production', label: 'Make something', icon: Package },
                  { value: 'repair', label: 'Repair something', icon: Wrench },
                ] as const).map(({ value, label, icon: Icon }) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={requestType === value}
                    onClick={() => setRequestType(value)}
                    className={`flex min-h-14 items-center justify-center gap-2 rounded-2xl border px-3 py-2 text-sm font-extrabold shadow-sm transition-colors ${requestType === value ? 'border-leaf bg-mint/80 text-forest ring-2 ring-leaf/25' : 'border-slate-200 bg-white/90 text-slate-700 hover:border-leaf/60 hover:bg-slate-50'}`}
                  >
                    <Icon className="h-5 w-5" aria-hidden />{label}
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset disabled={busy !== null} className="min-w-0">
              <legend className="mb-2 text-sm font-extrabold text-ink">Choose a category</legend>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {categories.map((category) => {
                  const image = categoryImages[category]
                  const selected = productCategory === category
                  return (
                    <button
                      key={category}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setProductCategory(category)}
                      className={`group overflow-hidden rounded-2xl border text-left shadow-sm transition ${selected ? 'border-action ring-2 ring-orange/25 shadow-md' : 'border-white hover:-translate-y-0.5 hover:border-leaf/60 hover:shadow-md'}`}
                    >
                      {image && <img src={image.src} alt={image.alt} loading="lazy" className="h-16 w-full object-cover transition-transform group-hover:scale-[1.03] sm:h-20" />}
                      <span className={`block px-2.5 py-2 text-sm font-extrabold ${selected ? 'bg-mint text-forest' : 'bg-white/90 text-ink'}`}>{categoryLabels[category]}</span>
                    </button>
                  )
                })}
              </div>
              {!furnitureFeatureEnabled && <p className="mt-2 text-xs text-slate-500">Furniture request tools are being verified and are not available yet.</p>}
            </fieldset>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Short title" htmlFor="nr-title" hint="A few words that describe the work.">
                <Input id="nr-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={140} placeholder="e.g. Repair my wooden chair" required disabled={busy !== null} />
              </Field>
              <Field label="Your district (optional)" htmlFor="nr-district">
                <Input id="nr-district" value={district} onChange={(e) => setDistrict(e.target.value)} maxLength={80} placeholder="e.g. Kampala" disabled={busy !== null} />
              </Field>
            </div>
            <Field label="Describe what you need" htmlFor="nr-description" hint="Tell us what it is, what needs doing, and any size, material, budget or deadline you know.">
              <Textarea
                id="nr-description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={4000}
                rows={4}
                disabled={busy !== null}
                placeholder={requestType === 'repair' ? 'What is damaged or worn? What would you like repaired?' : 'What would you like made? Include quantity, size, colour or material if known.'}
                required
              />
            </Field>

            <details className="rounded-2xl border border-orange/15 bg-app/70 px-3 py-2">
              <summary className="cursor-pointer py-1 text-sm font-extrabold text-forest">Add a reference image or more details</summary>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Field label="Reference image (optional)" htmlFor="nr-image" hint="Private to you and the AI extraction service. JPEG, PNG or WebP up to 5 MB.">
                  <label htmlFor="nr-image" className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-700 hover:bg-slate-50">
                    <ImagePlus className="h-4 w-4 shrink-0" aria-hidden />
                    <span className="truncate">{file ? file.name : 'Choose an image'}</span>
                  </label>
                  <input id="nr-image" type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onClick={(e) => { e.currentTarget.value = '' }} onChange={(e) => setFile(e.target.files?.[0] ?? null)} disabled={busy !== null} />
                  {file && <button type="button" className="mt-1 inline-flex min-h-9 items-center gap-1 text-xs font-bold text-forest hover:underline disabled:text-slate-400" onClick={() => setFile(null)} disabled={busy !== null}><X className="h-3 w-3" aria-hidden /> Remove image</button>}
                </Field>
              </div>
            </details>

            <div className="flex flex-col gap-2 border-t border-slate-200 pt-4 sm:flex-row sm:justify-end">
              <Button type="button" variant="secondary" loading={busy === 'manual'} disabled={busy !== null} onClick={() => submit('manual')}>
                Continue with manual entry
              </Button>
              <Button type="submit" loading={busy === 'ai'} disabled={busy !== null}>
                <Sparkles className="h-4 w-4" aria-hidden />{busy === 'ai' ? 'Extracting requirements…' : 'Extract with AI'}
              </Button>
            </div>
            <p className="text-center text-xs text-slate-500">AI suggestions are not shared until you review and confirm them. You can always edit details manually.</p>
          </form>
        </Card>
      </div>
    </>
  )
}
