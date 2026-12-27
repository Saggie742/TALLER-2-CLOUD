import type { DriveResource } from '../services/resources.service'

type Props = {
  resources: DriveResource[]
  onOpenFolder: (resource: DriveResource) => void
  onRename: (resource: DriveResource) => void
  onDownload: (resource: DriveResource) => void
  onDelete: (resource: DriveResource) => void
  onShare: (resource: DriveResource) => void
  downloadingId: string | null
}

const accessLabels = { owner: 'Propietario', read: 'Lectura', edit: 'Edición' }
const dateFormatter = new Intl.DateTimeFormat('es-CL', {
  dateStyle: 'medium',
  timeStyle: 'short',
})

function ResourceIcon({ type }: { type: DriveResource['type'] }) {
  return (
    <svg className={`resource-icon ${type}`} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      {type === 'folder' ? (
        <path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />
      ) : (
        <path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9Zm0 0v6h6M8 13h8m-8 4h5" />
      )}
    </svg>
  )
}

export default function ResourceList({
  resources, onOpenFolder, onRename, onDownload, onDelete, onShare, downloadingId,
}: Props) {
  return (
    <div className="resource-table-scroll">
      <table className="resource-table" aria-label="Archivos y carpetas">
        <thead>
          <tr>
            <th scope="col">Nombre</th>
            <th scope="col">Tipo</th>
            <th scope="col">Modificado</th>
            <th scope="col">Acceso</th>
            <th scope="col">Acciones</th>
          </tr>
        </thead>
        <tbody>
          {resources.map(resource => (
            <tr key={resource.id}>
              <td>
                {resource.type === 'folder' ? (
                  <button type="button" className="resource-name folder-button"
                    onClick={() => onOpenFolder(resource)}>
                    <ResourceIcon type={resource.type} />
                    <span>{resource.name}</span>
                  </button>
                ) : (
                  <span className="resource-name">
                    <ResourceIcon type={resource.type} />
                    <span>{resource.name}</span>
                  </span>
                )}
              </td>
              <td>{resource.type === 'folder' ? 'Carpeta' : 'Archivo'}</td>
              <td><time dateTime={resource.updatedAt}>{dateFormatter.format(new Date(resource.updatedAt))}</time></td>
              <td><span className="access-label">{accessLabels[resource.access]}</span></td>
              <td className="resource-actions">
                <div className="resource-action-buttons">
                  {resource.type === 'file' && (
                    <button className="secondary" type="button" disabled={downloadingId !== null}
                      aria-label={`Descargar ${resource.name}`} onClick={() => onDownload(resource)}>
                      {downloadingId === resource.id ? 'Preparando…' : 'Descargar'}
                    </button>
                  )}
                  {resource.access === 'owner' && (
                    <button className="secondary" type="button"
                      aria-label={`Compartir ${resource.name}`} onClick={() => onShare(resource)}>
                      Compartir
                    </button>
                  )}
                  {resource.access === 'owner' || resource.access === 'edit' ? (
                    <>
                      <button className="secondary" type="button"
                        aria-label={`Renombrar ${resource.name}`} onClick={() => onRename(resource)}>
                        Renombrar
                      </button>
                      <button className="secondary delete-action" type="button"
                        aria-label={`Eliminar ${resource.name}`} onClick={() => onDelete(resource)}>
                        Eliminar
                      </button>
                    </>
                  ) : resource.type === 'folder' ? <span className="muted">—</span> : null}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}