import { useId } from 'react'
import type { RefObject } from 'react'
import { useResourcePermissions } from '../hooks/useResourcePermissions'
import type { DriveResource } from '../services/resources.service'
import Modal from './Modal'
import '../styles/permissions.css'

type Props = {
  resource: DriveResource
  fallbackFocusRef: RefObject<HTMLElement | null>
  onClose: () => void
  onSessionExpired: () => void
}

export default function ShareResourceDialog({
  resource, fallbackFocusRef, onClose, onSessionExpired,
}: Props) {
  const form = useResourcePermissions(resource.id, onSessionExpired)
  const descriptionId = useId()
  const listTitleId = useId()

  return (
    <Modal title={resource.type === 'folder' ? 'Compartir carpeta' : 'Compartir archivo'}
      busy={form.busy} onClose={onClose} fallbackFocusRef={fallbackFocusRef}
      descriptionId={descriptionId}>
      <p id={descriptionId} className="modal-description">
        <strong>«{resource.name}»</strong><br />
        Escribe el nombre de un usuario registrado.
        {resource.type === 'folder' && ' El permiso también se aplica a sus archivos y subcarpetas.'}
      </p>
      <form className="permission-form" onSubmit={event => {
        event.preventDefault()
        void form.save()
      }}>
        <label htmlFor="share-username">Usuario existente</label>
        <input id="share-username" name="username" data-autofocus
          autoComplete="off" autoCapitalize="none" spellCheck={false}
          required maxLength={50} disabled={form.busy}
          value={form.username} onChange={event => form.setUsername(event.target.value)} />
        <label htmlFor="share-role">Permiso</label>
        <select id="share-role" disabled={form.busy} value={form.role}
          aria-describedby="share-role-help"
          onChange={event => form.setRole(event.target.value === 'edit' ? 'edit' : 'read')}>
          <option value="read">Lectura</option>
          <option value="edit">Edición</option>
        </select>
        <p id="share-role-help" className="permission-note">
          {form.role === 'edit'
            ? 'Edición permite abrir, descargar, renombrar y eliminar.'
            : 'Lectura permite abrir carpetas y descargar archivos.'}
        </p>
        {form.error && <p className="message error" role="alert">{form.error}</p>}
        {form.notice && <p className="message success" role="status">{form.notice}</p>}
        <button className="primary" type="submit"
          disabled={form.busy || form.loading || Boolean(form.loadError)}>
          {form.saving ? 'Guardando…' : 'Guardar permiso'}
        </button>
      </form>

      <section className="permissions-section" aria-labelledby={listTitleId}>
        <h3 id={listTitleId}>Permisos directos</h3>
        <p className="permission-note">
          Para cambiar un permiso, escribe nuevamente el mismo usuario.
          Quitar un permiso directo conserva cualquier acceso heredado de una carpeta superior.
          Siempre se aplica el nivel de permiso más alto.
        </p>
        {form.loading ? (
          <p role="status">Cargando permisos…</p>
        ) : form.loadError ? (
          <div>
            <p className="message error" role="alert">{form.loadError}</p>
            <button className="text-button" type="button" onClick={form.reload}>Reintentar permisos</button>
          </div>
        ) : form.permissions.length === 0 ? (
          <p className="permission-note">Sin permisos directos.</p>
        ) : (
          <ul className="permission-list" aria-label="Personas con acceso directo">
            {form.permissions.map(permission => (
              <li key={permission.userId}>
                <div className="permission-person">
                  <strong>{permission.username}</strong>
                  <span className="access-label">{permission.role === 'edit' ? 'Edición' : 'Lectura'}</span>
                </div>
                <button className="secondary" type="button" disabled={form.busy}
                  aria-label={`Quitar permiso de ${permission.username}`}
                  onClick={event => {
                    if (event.detail < 2) void form.revoke(permission)
                  }}>
                  {form.revokingId === permission.userId ? 'Quitando…' : 'Quitar'}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <div className="modal-actions">
        <button className="secondary" type="button" disabled={form.busy} onClick={onClose}>Cerrar</button>
      </div>
    </Modal>
  )
}