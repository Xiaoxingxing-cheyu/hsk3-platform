/** Accessible modal dialog: closes on Escape / backdrop click. */
import { useEffect, useRef } from 'react'
import { Bi } from './Bi.jsx'

export function Modal({ open, titleRu, titleEn, titleZh, onClose, children, footer }) {
  const ref = useRef(null)

  useEffect(() => {
    if (!open) return
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.()
    }
    document.addEventListener('keydown', onKey)
    ref.current?.focus()
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.()
      }}
    >
      <div className="modal" role="dialog" aria-modal="true" tabIndex={-1} ref={ref}>
        <h3>
          <Bi ru={titleRu} en={titleEn} zh={titleZh} />
        </h3>
        {children}
        {footer ? <div className="modal__actions">{footer}</div> : null}
      </div>
    </div>
  )
}
