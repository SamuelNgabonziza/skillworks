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
      <path d="M14 51c6 7 11 15 15 25M44 26c4 9 7 19 7 30M90 10c-1 10-4 20-9 29M41 78c8-8 17-14 28-19M62 61c10-5 20-8 31-9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" opacity=".45" />
    </svg>
  )
}

export function BrandHorizon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 1440 150"
      preserveAspectRatio="none"
      className={cx('pointer-events-none', className)}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="brand-horizon-timber" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#b9783f" />
          <stop offset=".58" stopColor="#d7672b" />
          <stop offset="1" stopColor="#a8461f" />
        </linearGradient>
        <linearGradient id="brand-horizon-leaf" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#9cc63b" />
          <stop offset="1" stopColor="#4c851f" />
        </linearGradient>
      </defs>
      <path d="M0 94c112-43 203-20 316 19 76 26 122 22 194 37H0Z" fill="url(#brand-horizon-leaf)" />
      <path d="M0 123c82-37 137-23 204-9 73 15 108 21 174 36H0Z" fill="#d96832" />
      <path d="M285 150c122-25 192-96 313-88 89 6 127 48 226 88Z" fill="#245d25" />
      <path d="M488 150c132-64 203-80 326-48 61 16 111 42 190 48Z" fill="url(#brand-horizon-leaf)" />
      <path d="M760 150c118-45 222-67 348-49 124 18 210-39 332-51v100Z" fill="url(#brand-horizon-timber)" />
      <path d="M756 145c122-34 235-52 355-37 122 15 215-40 329-48M803 150c120-31 215-43 320-29 122 17 210-33 317-42M920 150c102-20 182-28 270-17 103 13 166-17 250-29" fill="none" stroke="#f4bd78" strokeWidth="2" opacity=".55" />
    </svg>
  )
}
