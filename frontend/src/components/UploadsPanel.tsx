import { useId, useState } from 'react'
import { uploadFinished } from '../utils/uploadStatus'
import type { UploadItem, UploadPhase } from '../types/uploads'
import '../styles/uploads.css'

type Props = {
  items: UploadItem[]
  onCancel: (key: string) => void
  onDismissFinished: () => void
}

const labels: Record<UploadPhase, string> = {
  queued: 'En espera', creating: 'Registrando archivo', sending: 'Enviando al backend',
  receiving: 'Recepción sin confirmar', pending: 'Esperando procesamiento',
  processing: 'Procesando', completed: 'Completado', failed: 'Fallido', cancelled: 'Cancelado',
}

export default function UploadsPanel({ items, onCancel, onDismissFinished }: Props) {
  const bodyId = useId()
  const [minimizedFor, setMinimizedFor] = useState<string | null>(null)
  const lastItemKey = items.at(-1)?.key ?? null
  const minimized = lastItemKey !== null && minimizedFor === lastItemKey
  const active = items.filter(item => !uploadFinished(item.phase)).length

  if (items.length === 0) return null

  return (
    <section className={`uploads-panel${minimized ? ' minimized' : ''}`} aria-label="Estado de las cargas">
      <div className="uploads-heading">
        <div>
          <h2>Cargas</h2>
          <p className="upload-summary" aria-live="polite">
            {active > 0 ? `${active} en curso` : `${items.length} finalizadas`}
          </p>
        </div>
        <button className="text-button" type="button" aria-expanded={!minimized}
          aria-controls={bodyId} aria-label={minimized ? 'Expandir cargas' : 'Minimizar cargas'}
          onClick={() => setMinimizedFor(minimized ? null : lastItemKey)}>
          {minimized ? 'Expandir' : 'Minimizar'}
        </button>
      </div>

      <div id={bodyId} className="uploads-body" hidden={minimized}>
        <p className="upload-help">El 100 % indica que se enviaron los bytes. Espera a Completado para descargar.</p>
        <button className="text-button" type="button" onClick={onDismissFinished}
          disabled={!items.some(item => uploadFinished(item.phase))}>Ocultar terminadas</button>

        <ol className="upload-list">
          {items.map(item => {
            const sent = ['pending', 'processing', 'completed'].includes(item.phase) ? 100
              : item.size > 0 ? Math.min(100, Math.floor(item.sent / item.size * 100)) : 0

            return (
              <li key={item.key} className={`upload-item ${item.phase}`}>
                <div className="upload-item-heading">
                  <strong>{item.name}</strong>
                  {!uploadFinished(item.phase) && (
                    <button className="secondary" type="button" disabled={item.cancelling}
                      aria-label={`Cancelar carga de ${item.name}`} onClick={() => onCancel(item.key)}>
                      {item.cancelling ? 'Cancelando…' : 'Cancelar'}
                    </button>
                  )}
                </div>
                <p className="upload-help">Destino: {item.location} · {item.size.toLocaleString('es-CL')} bytes</p>
                <progress max={100} value={sent} aria-label={`Envío de ${item.name}`} />
                <p className="upload-state" aria-live="polite">
                  {item.cancelling ? 'Cancelando…' : labels[item.phase]}
                  <span aria-hidden="true"> · {sent} % enviado</span>
                </p>
                {item.error && <p className="message error" role="alert">{item.error}</p>}
              </li>
            )
          })}
        </ol>
      </div>
    </section>
  )
}