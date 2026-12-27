import { useEffect, useId, useRef } from 'react'
import type { ReactNode, RefObject } from 'react'
import '../styles/modal.css'

type Props = {
  title: string
  busy: boolean
  onClose: () => void
  children: ReactNode
  fallbackFocusRef?: RefObject<HTMLElement | null>
  descriptionId?: string
}

export default function Modal({
  title, busy, onClose, children, fallbackFocusRef, descriptionId,
}: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    const previousFocus = document.activeElement
    const fallbackFocus = fallbackFocusRef?.current
    dialog.showModal()
    dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    return () => {
      dialog.close()
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
        previousFocus.focus()
      } else if (fallbackFocus?.isConnected) {
        fallbackFocus.focus()
      }
    }
  }, [fallbackFocusRef])

  return (
    <dialog ref={dialogRef} className="app-modal" aria-labelledby={titleId}
      aria-describedby={descriptionId}
      aria-busy={busy} onCancel={event => {
        event.preventDefault()
        if (!busy) onClose()
      }}>
      <div className="modal-heading">
        <h2 id={titleId}>{title}</h2>
        <button className="modal-close" type="button" aria-label="Cerrar ventana"
          disabled={busy} onClick={onClose}>×</button>
      </div>
      {children}
    </dialog>
  )
}