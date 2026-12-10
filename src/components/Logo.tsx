export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5 font-extrabold text-forest">
      <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-forest text-white shadow-sm">
        <svg viewBox="0 0 32 32" className="h-6 w-6" fill="none" aria-hidden="true">
          <path d="M24.7 11.1A9.9 9.9 0 0 0 7.8 7.6" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
          <path d="m6.2 4.8 1.2 4.8 4.8-1.2M7.3 20.9a9.9 9.9 0 0 0 16.9 3.5" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
          <path d="m25.8 27.2-1.2-4.8-4.8 1.2" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M15.9 22.8c-3.1-1.7-4.8-4.4-3.6-7.3 2.2.1 3.8 1.4 4.7 3.3 1-3.3 3.2-4.5 5.3-4.2.5 3.8-1.6 7.1-6.4 8.2Z" fill="#DCE7CC" />
        </svg>
      </span>
      {!compact && <span className="text-xl tracking-tight">SkillWorks</span>}
    </span>
  )
}
