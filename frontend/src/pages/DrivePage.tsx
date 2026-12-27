import { useRef, useState } from 'react'
import type { PublicUser } from '../api'
import DeleteResourceDialog from '../components/DeleteResourceDialog'
import DownloadFeedback from '../components/DownloadFeedback'
import DriveNavigation from '../components/DriveNavigation'
import FileDropzone from '../components/FileDropzone'
import FolderBreadcrumbs from '../components/FolderBreadcrumbs'
import NewFolderDialog from '../components/NewFolderDialog'
import ResourceList from '../components/ResourceList'
import RenameResourceDialog from '../components/RenameResourceDialog'
import ShareResourceDialog from '../components/ShareResourceDialog'
import { useDrive } from '../hooks/useDrive'
import { useDownloadResource } from '../hooks/useDownloadResource'
import type { DriveResource } from '../services/resources.service'
import type { UploadTarget } from '../types/uploads'

type Props = {
  user: PublicUser
  onOpenAccount: () => void
  onSessionExpired: () => void
  onUpload: (files: File[], target: UploadTarget) => void
  uploadRevision: number
}

type ActiveDialog =
  | { type: 'createFolder' }
  | { type: 'rename'; resource: DriveResource }
  | { type: 'delete'; resource: DriveResource }
  | { type: 'share'; resource: DriveResource }
  | null

export default function DrivePage({ user, onOpenAccount, onSessionExpired, onUpload, uploadRevision }: Props) {
  const drive = useDrive(onSessionExpired, uploadRevision)
  const download = useDownloadResource(onSessionExpired)
  const [dialog, setDialog] = useState<ActiveDialog>(null)
  const newFolderButtonRef = useRef<HTMLButtonElement>(null)
  const refreshButtonRef = useRef<HTMLButtonElement>(null)
  const fallbackFocusRef = drive.scope === 'own' ? newFolderButtonRef : refreshButtonRef

  function resourceChanged() {
    setDialog(null)
    drive.refresh()
  }

  return (
    <main className="drive-layout">
      <div className="drive-heading">
        <div>
          <p className="eyebrow">{drive.scope === 'own' ? 'MI ESPACIO' : 'ACCESO COMPARTIDO'}</p>
          <h1>{drive.rootLabel}</h1>
          <p className="muted">Hola, {user.username}.</p>
        </div>
        <button className="secondary" type="button" onClick={onOpenAccount}>Mi cuenta</button>
      </div>

      <DriveNavigation scope={drive.scope} onSelect={drive.selectScope} />
      {drive.scope === 'shared' && (
        <p className="drive-scope-note">
          Lectura permite abrir carpetas y descargar archivos. Edición también permite renombrar y eliminar.
        </p>
      )}
      <DownloadFeedback activeName={download.activeResource?.name ?? null}
        error={download.error} onDismiss={download.clearError} />
      {drive.scope === 'own' && (
        <FileDropzone location={drive.path.at(-1)?.name ?? drive.rootLabel}
          disabled={drive.loading || Boolean(drive.error)}
          onFiles={files => onUpload(files, {
            parentId: drive.parentId, name: drive.path.at(-1)?.name ?? drive.rootLabel,
          })} />
      )}
      <section className="drive-panel" aria-label="Explorador de archivos">
        <div className="drive-toolbar">
          <FolderBreadcrumbs rootLabel={drive.rootLabel} path={drive.path} onNavigate={drive.navigate} />
          <div className="drive-actions">
            {drive.scope === 'own' && (
              <button ref={newFolderButtonRef} className="primary" type="button"
                disabled={Boolean(drive.error)}
                onClick={() => setDialog({ type: 'createFolder' })}>Nueva carpeta</button>
            )}
            <button className="secondary" type="button"
              disabled={drive.path.length === 0} onClick={drive.goUp}>Carpeta superior</button>
            <button ref={refreshButtonRef} className="secondary" type="button" onClick={drive.refresh}>Actualizar</button>
          </div>
        </div>

        <div aria-busy={drive.loading}>
          {drive.loading ? (
            <p className="drive-feedback" role="status">Cargando archivos…</p>
          ) : drive.error ? (
            <div className="drive-feedback">
              <p className="message error" role="alert">{drive.error}</p>
              <button className="secondary" type="button" onClick={drive.refresh}>Reintentar</button>
            </div>
          ) : drive.resources.length === 0 ? (
            <p className="drive-feedback" role="status">
              {drive.emptyMessage}
            </p>
          ) : (
            <ResourceList resources={drive.resources} onOpenFolder={drive.openFolder}
              onRename={resource => setDialog({ type: 'rename', resource })}
              onDelete={resource => setDialog({ type: 'delete', resource })}
              onShare={resource => setDialog({ type: 'share', resource })}
              onDownload={download.start} downloadingId={download.activeResource?.id ?? null} />
          )}
        </div>
      </section>
      {dialog?.type === 'createFolder' && (
        <NewFolderDialog parentId={drive.parentId}
          locationName={drive.path.at(-1)?.name ?? drive.rootLabel}
          onCreated={resourceChanged} onClose={() => setDialog(null)}
          onSessionExpired={onSessionExpired} />
      )}
      {dialog?.type === 'rename' && (
        <RenameResourceDialog resource={dialog.resource} fallbackFocusRef={fallbackFocusRef}
          onRenamed={resourceChanged} onClose={() => setDialog(null)}
          onSessionExpired={onSessionExpired} />
      )}
      {dialog?.type === 'delete' && (
        <DeleteResourceDialog resource={dialog.resource} fallbackFocusRef={fallbackFocusRef}
          onDeleted={resourceChanged} onClose={() => setDialog(null)}
          onSessionExpired={onSessionExpired} />
      )}
      {dialog?.type === 'share' && (
        <ShareResourceDialog key={dialog.resource.id} resource={dialog.resource}
          fallbackFocusRef={fallbackFocusRef} onClose={() => setDialog(null)}
          onSessionExpired={onSessionExpired} />
      )}
    </main>
  )
}