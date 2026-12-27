import { useCreateFolder } from '../hooks/useCreateFolder'
import Modal from './Modal'

type Props = {
  parentId: string | null
  locationName: string
  onCreated: () => void
  onClose: () => void
  onSessionExpired: () => void
}

export default function NewFolderDialog({
  parentId, locationName, onCreated, onClose, onSessionExpired,
}: Props) {
  const form = useCreateFolder({ parentId, onCreated, onSessionExpired })

  return (
    <Modal title="Crear carpeta" busy={form.pending} onClose={onClose}>
      <p className="modal-description">
        Carpeta de destino: <strong>{locationName}</strong>
      </p>
      <form aria-busy={form.pending} onSubmit={event => {
        event.preventDefault()
        void form.submit()
      }}>
        <label htmlFor="folder-name">Nombre de la carpeta</label>
        <input id="folder-name" name="name" data-autofocus
          required maxLength={255} autoComplete="off" disabled={form.pending}
          value={form.name} onChange={event => form.setName(event.target.value)} />
        {form.error && <p className="message error" role="alert">{form.error}</p>}
        <div className="modal-actions">
          <button className="secondary" type="button" disabled={form.pending} onClick={onClose}>
            Cancelar
          </button>
          <button className="primary" type="submit" disabled={form.pending}>
            {form.pending ? 'Creando…' : 'Crear carpeta'}
          </button>
        </div>
      </form>
    </Modal>
  )
}