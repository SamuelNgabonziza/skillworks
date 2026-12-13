import { useEffect, useId, useRef } from 'react'
import { Button } from './ui.tsx'

type Props = {
  open: boolean
  title: string
  description: string
  confirmLabel: string
  busy?: boolean
  onCancel: () => void
  onConfirm: () => void
}

export function ConfirmDialog({ open, title, description, confirmLabel, busy = false, onCancel, onConfirm }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const id = useId()

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) {
      dialog.showModal()
      dialog.querySelector<HTMLButtonElement>('[data-dialog-cancel]')?.focus()
    } else if (!open && dialog.open) {
      dialog.close()
    }
  }, [open])

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-description`}
      onCancel={(event) => {
        event.preventDefault()
        if (!busy) onCancel()
      }}
      className="w-[calc(100%-2rem)] max-w-md rounded-3xl border border-orange/20 bg-app p-0 text-ink shadow-[0_24px_70px_-24px_rgba(26,39,24,0.55)] backdrop:bg-ink/60"
    >
      <div className="p-5 sm:p-6">
        <h2 id={`${id}-title`} className="text-xl font-extrabold text-forest">{title}</h2>
        <p id={`${id}-description`} className="mt-2 text-sm leading-6 text-slate-600">{description}</p>
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="secondary" data-dialog-cancel disabled={busy} onClick={onCancel}>Cancel</Button>
          <Button type="button" variant="primary" loading={busy} onClick={onConfirm}>{confirmLabel}</Button>
        </div>
      </div>
    </dialog>
  )
}
