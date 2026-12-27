import { useId } from 'react'
import type { RefObject } from 'react'
import { useDeleteResource } from '../hooks/useDeleteResource'
import type { DriveResource } from '../services/resources.service'
import Modal from './Modal'
import '../styles/deletion.css'

type Props = {
  resource: DriveResource
  fallbackFocusRef: RefObject<HTMLElement | null>
  onDeleted: () => void
  onClose: () => void
  onSessionExpired: () => void
}

export default function DeleteResourceDialog({
  resource, fallbackFocusRef, onDeleted, onClose, onSessionExpired,
}: Props) {
  const form = useDeleteResource({ resource, onDeleted, onSessionExpired })
  const descriptionId = useId()
  const folder = resource.type === 'folder'
  const finalStep = form.requiresSecondConfirmation && form.step === 2
  const title = finalStep ? 'Confirmación final' : folder ? 'Eliminar carpeta' : 'Eliminar archivo'
  const cancelButton = (
    <button className="secondary" type="button" data-autofocus
      disabled={form.pending} onClick={onClose}>Cancelar</button>
  )

  return (
    <Modal key={form.step} title={title} busy={form.pending} onClose={onClose}
      fallbackFocusRef={fallbackFocusRef} descriptionId={descriptionId}>
      <div id={descriptionId} className="deletion-description">
        <p>¿Quieres eliminar {folder ? 'la carpeta' : 'el archivo'} <strong>«{resource.name}»</strong>?</p>
        {form.requiresSecondConfirmation && <p>Este recurso pertenece a otra persona.</p>}
        {folder && <p>Se eliminarán también todos sus archivos y subcarpetas, incluidos los compartidos.</p>}
        <p>Su propietario y todas las personas con acceso perderán este recurso en CLONDRIVE.</p>
        <p className="deletion-warning">Esta acción no se puede deshacer.</p>
        {finalStep && <p>Confirma que entiendes las consecuencias antes de proceder.</p>}
      </div>
      {form.error && <p className="message error" role="alert">{form.error}</p>}
      <div className="modal-actions deletion-actions">
        {finalStep ? (
          <>
            <button className="primary delete-confirm" type="button" disabled={form.pending}
              onClick={event => {
                if (event.detail < 2) void form.confirm()
              }}>
              {form.pending ? 'Solicitando…' : 'Entiendo, proceder'}
            </button>
            {cancelButton}
          </>
        ) : (
          <>
            {cancelButton}
            <button className={form.requiresSecondConfirmation ? 'primary' : 'primary delete-confirm'}
              type="button" disabled={form.pending} onClick={() => void form.confirm()}>
              {form.pending ? 'Solicitando…' : form.requiresSecondConfirmation ? 'Continuar' : 'Eliminar'}
            </button>
          </>
        )}
      </div>
    </Modal>
  )
}