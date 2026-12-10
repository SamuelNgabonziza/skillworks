import { useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ImagePlus, Sparkles } from 'lucide-react'
import { useAuth } from '../../services/auth.tsx'
import { supabase } from '../../services/supabase.ts'
import { check, errorMessage, invokeFunction } from '../../services/api.ts'
import { Alert, Button, Card, Field, Input, PageHeader, Select, Textarea } from '../../components/ui.tsx'
import { categoryLabels } from '../../components/status.tsx'
import { furnitureFeatureEnabled } from '../../config/features.ts'
import type { Database } from '../../types/database.types.ts'

const MAX_IMAGE_BYTES = 5 * 1024 * 1024
type ProductCategory = Database['public']['Enums']['product_category']
const categories = (Object.keys(categoryLabels) as ProductCategory[]).filter((category) => furnitureFeatureEnabled || category !== 'furniture')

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

  async function submit(mode: 'ai' | 'manual', e?: FormEvent) {
    e?.preventDefault()
    if (!profile) return
    if (title.trim().length < 3) return setError('Give your request a title of at least 3 characters.')
    if (description.trim().length < 10) return setError('Describe what you need in at least 10 characters.')
    if (file && (!file.type.startsWith('image/') || file.size > MAX_IMAGE_BYTES)) return setError('The image must be a JPEG, PNG or WebP file under 5 MB.')
    setError(null)
    setBusy(mode)
    try {
      let imagePath: string | null = null
      if (file) {
        imagePath = `${profile.id}/${crypto.randomUUID()}.${file.name.split('.').pop()?.toLowerCase() ?? 'jpg'}`
        check(await supabase.storage.from('request-images').upload(imagePath, file, { contentType: file.type }))
      }
      const request = check(
        await supabase
          .from('requests')
          .insert({
            customer_id: profile.id,
            title: title.trim(),
            raw_description: description.trim(),
            request_type: requestType,
            product_category: productCategory || null,
            location_district: district.trim() || null,
            reference_image_path: imagePath,
          })
          .select('id')
          .single(),
      )
      if (mode === 'manual') return navigate(`/app/requests/${request.id}`, { state: { manual: true } })
      try {
        await invokeFunction('extract-requirements', { request_id: request.id })
        navigate(`/app/requests/${request.id}`, { state: { extracted: true } })
      } catch (aiError) {
        navigate(`/app/requests/${request.id}`, { state: { aiError: errorMessage(aiError) } })
      }
    } catch (err) {
      setError(errorMessage(err))
      setBusy(null)
    }
  }

  return (
    <>
      <PageHeader title="New request" description="Describe what you need. You will review and confirm the structured requirements before any Service Provider sees them." />
      <Card className="max-w-3xl">
        <form className="flex flex-col gap-4" onSubmit={(e) => submit('ai', e)}>
          {error && <Alert kind="error">{error}</Alert>}
          <Field label="Title" htmlFor="nr-title">
            <Input id="nr-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={140} placeholder="e.g. 20 branded reusable bags" required />
          </Field>
          <Field label="What do you need?" htmlFor="nr-description" hint="Include quantity, size, colour, materials, budget and deadline if you know them.">
            <Textarea
              id="nr-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={4000}
              rows={6}
              placeholder="We need 20 navy tote bags made from recovered canvas, or help restoring an existing wooden chair. Include dimensions, materials, budget and deadline if known."
              required
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Request type" htmlFor="nr-type">
              <Select id="nr-type" value={requestType} onChange={(e) => setRequestType(e.target.value as 'production' | 'repair')}>
                <option value="production">Production (make new items)</option>
                <option value="repair">Repair (fix an existing item)</option>
              </Select>
            </Field>
            <Field label="Product category (optional)" htmlFor="nr-category">
              <Select id="nr-category" value={productCategory} onChange={(e) => setProductCategory(e.target.value as ProductCategory | '')}>
                <option value="">Choose after extraction</option>
                {categories.map((category) => <option key={category} value={category}>{categoryLabels[category]}</option>)}
              </Select>
            </Field>
            <Field label="Your district (optional)" htmlFor="nr-district">
              <Input id="nr-district" value={district} onChange={(e) => setDistrict(e.target.value)} maxLength={80} placeholder="e.g. Kampala" />
            </Field>
          </div>
          <Field label="Reference image (optional)" htmlFor="nr-image" hint="Private: visible only to you and the AI extraction service. JPEG, PNG or WebP up to 5 MB.">
            <label htmlFor="nr-image" className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-300 px-3 py-3 text-sm text-slate-600 hover:bg-slate-50">
              <ImagePlus className="h-4 w-4" aria-hidden />
              {file ? file.name : 'Choose an image'}
            </label>
            <input id="nr-image" type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </Field>
          <div className="flex flex-col gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
            <Button type="button" variant="secondary" loading={busy === 'manual'} disabled={busy !== null} onClick={() => submit('manual')}>
              Enter details manually
            </Button>
            <Button type="submit" loading={busy === 'ai'} disabled={busy !== null}>
              <Sparkles className="h-4 w-4" aria-hidden />
              {busy === 'ai' ? 'Extracting requirements…' : 'Extract requirements with AI'}
            </Button>
          </div>
        </form>
      </Card>
    </>
  )
}
