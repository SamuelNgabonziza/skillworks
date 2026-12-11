import { cx } from './ui.tsx'

export function BrandLeaves({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 120 120"
      className={cx('pointer-events-none', className)}
      fill="none"
      aria-hidden="true"
    >
      <path d="M18 98C49 76 72 49 98 15" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      <path d="M31 85C9 78 7 61 11 47c15 2 25 12 20 31ZM50 65C31 51 35 33 44 22c14 8 19 21 9 37ZM70 42c-4-20 9-33 23-38 9 14 8 28-8 39ZM37 80c4-20 21-27 36-25 2 16-6 28-26 31ZM57 59c10-18 28-19 41-12-3 16-15 25-35 22Z" fill="currentColor" />
    </svg>
  )
}
