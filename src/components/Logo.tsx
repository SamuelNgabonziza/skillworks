import { Recycle } from 'lucide-react'

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2 font-bold text-forest">
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-forest text-white">
        <Recycle className="h-5 w-5" aria-hidden />
      </span>
      {!compact && <span className="text-lg tracking-tight">SkillWorks</span>}
    </span>
  )
}
