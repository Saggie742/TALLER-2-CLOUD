import type { RefObject } from 'react'
import { useRenameResource } from '../hooks/useRenameResource'
import type { DriveResource } from '../services/resources.service'
import Modal from './Modal'

type Props = {
  resource: DriveResource
  fallbackFocusRef: RefObject<HTMLElement | null>
  onRenamed: () => void
  onClose: () => void
  onSessionExpired: () => void
}

export default function RenameResourceDialog({
  resource, fallbackFocusRef, onRenamed, onClose, onSessionExpired,
}: Props) {
  const form = useRenameResource({ resource, onRenamed, onSessionExpired })

  return (
    <Modal title="Cambiar nombre" busy={form.pending} onClose={onClose}
      fallbackFocusRef={fallbackFocusRef}>
      <p className="modal-description">
        Nombre actual: <strong>{resource.name}</strong>
      </p>
      <form aria-busy={form.pending} onSubmit={event => {
        event.preventDefault()
        void form.submit()
      }}>
        <label htmlFor="resource-name">Nuevo nombre</label>
        <input id="resource-name" name="name" data-autofocus
          required maxLength={255} autoComplete="off" disabled={form.pending}
          value={form.name} onChange={event => form.setName(event.target.value)} />
        {form.error && <p className="message error" role="alert">{form.error}</p>}
        <div className="modal-actions">
          <button className="secondary" type="button" disabled={form.pending} onClick={onClose}>
            Cancelar
          </button>
          <button className="primary" type="submit" disabled={form.pending}>
            {form.pending ? 'Guardando…' : 'Guardar nombre'}
          </button>
        </div>
      </form>
    </Modal>
  )
}