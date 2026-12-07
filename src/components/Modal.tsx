import { useEffect, useId, useRef, type ReactNode } from 'react'

interface Props {
  title: string
  children: ReactNode
  // Called when Escape is pressed. Omit it on a dialog that sits underneath another one.
  onEscape?: () => void
  // Style the dialog as a warning
  tone?: 'default' | 'warning'
}

// Minimal accessible modal: dimmed overlay, focus moves into the dialog, Escape handled by the caller.
// Clicking the overlay deliberately does nothing so entered values are not lost by accident.
export function Modal({ title, children, onEscape, tone = 'default' }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const titleId = useId()

  useEffect(() => {
    // Keep focus on a field that already grabbed it (e.g. autoFocus); otherwise focus the dialog itself
    if (!ref.current?.contains(document.activeElement)) ref.current?.focus()
  }, [])

  useEffect(() => {
    if (!onEscape) return
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onEscape()
    }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [onEscape])

  useEffect(() => {
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = previous }
  }, [])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`bg-white rounded-lg shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col outline-none border-t-4
          ${tone === 'warning' ? 'border-red-700' : 'border-[#FFCD00]'}`}
      >
        <h2 id={titleId} className="px-6 pt-5 pb-3 text-lg font-semibold text-gray-900">{title}</h2>
        {children}
      </div>
    </div>
  )
}
