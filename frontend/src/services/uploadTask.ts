import { ApiError } from '../api'
import { uploadFinished } from '../utils/uploadStatus'
import type { UploadItem, UploadResponse, UploadTarget } from '../types/uploads'
import { errorMessage } from '../utils/errorMessage'
import { sendUploadContent, uploadsApi } from './uploads.service'

function pause(signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) { reject(signal.reason); return }
    const abort = () => { clearTimeout(timer); reject(signal.reason) }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort)
      resolve()
    }, 1_000)
    signal.addEventListener('abort', abort, { once: true })
  })
}

export function createUploadTask(
  file: File, target: UploadTarget,
  onChange: (item: UploadItem) => void, onSessionExpired: () => void,
) {
  let snapshot: UploadItem = {
    key: crypto.randomUUID(), name: file.name, location: target.name,
    size: file.size, sent: 0, phase: 'queued', cancelling: false, error: '',
  }
  const control = new AbortController()
  let id: string | null = null
  let disposed = false
  let cancelRequested = false
  let cancellation: Promise<void> | null = null

  function update(patch: Partial<UploadItem>) {
    if (disposed || uploadFinished(snapshot.phase)) return
    snapshot = { ...snapshot, ...patch }
    onChange(snapshot)
  }

  function apply(server: UploadResponse) {
    const finished = uploadFinished(server.status)
    update({
      phase: server.status,
      sent: Math.max(snapshot.sent, server.receivedBytes),
      cancelling: finished ? false : snapshot.cancelling,
      error: server.status === 'failed' ? server.errorMessage || 'El procesamiento falló.'
        : finished ? '' : snapshot.error,
    })
  }

  function expired(error: unknown) {
    if (!(error instanceof ApiError) || error.status !== 401) return false
    onSessionExpired()
    return true
  }

  async function cancel(failure = '') {
    if (disposed || uploadFinished(snapshot.phase)) return
    if (cancellation) return cancellation
    cancelRequested = true
    if (snapshot.phase === 'queued') {
      update({ phase: 'cancelled', cancelling: false })
      return
    }
    update({ cancelling: true, error: '' })
    // El registro debe devolver su ID antes de poder cancelar en el backend.
    if (!id) return
    const uploadId = id
    cancellation = (async () => {
      try {
        const server = await uploadsApi.cancel(uploadId)
        if (failure) update({ phase: 'failed', cancelling: false, error: failure })
        else apply(server)
        control.abort()
      } catch (error) {
        if (disposed || expired(error)) return
        if (error instanceof ApiError && error.status === 409) {
          try {
            apply(await uploadsApi.get(uploadId, control.signal))
            if (uploadFinished(snapshot.phase)) control.abort()
          } catch (failure) {
            if (!expired(failure)) update({ error: errorMessage(failure) })
          }
        } else {
          update({ error: `No se pudo cancelar. Puedes intentarlo otra vez. ${errorMessage(error)}` })
        }
        update({ cancelling: false })
      } finally {
        cancellation = null
      }
    })()
    await cancellation
  }

  async function monitor(uploadId: string, transferFailure = '') {
    let queryFailed = false
    while (!disposed && !control.signal.aborted && !uploadFinished(snapshot.phase)) {
      try {
        const server = await uploadsApi.get(uploadId, control.signal)
        if (queryFailed) { update({ error: '' }); queryFailed = false }
        apply(server)
        if (transferFailure && server.status === 'receiving') await cancel(transferFailure)
        else transferFailure = ''
      } catch (error) {
        if (cancellation) await cancellation
        if (uploadFinished(snapshot.phase)) return
        if (disposed || control.signal.aborted || expired(error)) return
        if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
          update({ phase: 'failed', cancelling: false, error: errorMessage(error) })
          return
        }
        queryFailed = true
        update({ error: `No se pudo consultar el estado; se reintentará. ${errorMessage(error)}` })
      }
      if (!uploadFinished(snapshot.phase)) await pause(control.signal)
    }
  }

  async function run() {
    if (disposed || snapshot.phase !== 'queued') return
    update({ phase: 'creating' })
    try {
      const created = await uploadsApi.create(file, target)
      id = created.id
      if (disposed) { await uploadsApi.cancel(id, true).catch(() => {}); return }
      let transferFailure = ''
      if (cancelRequested) {
        await cancel()
      } else {
        update({ phase: 'sending' })
        try {
          apply(await sendUploadContent(id, file, control.signal, sent => update({ sent })))
        } catch (error) {
          if (cancellation) await cancellation
          if (uploadFinished(snapshot.phase)) return
          if (disposed || control.signal.aborted || expired(error)) return
          transferFailure = errorMessage(error)
          update({ error: transferFailure })
        }
      }
      // Consulta antes de limpiar: una respuesta perdida puede ocultar un envío aceptado.
      await monitor(id, transferFailure)
    } catch (error) {
      if (disposed || control.signal.aborted || expired(error)) return
      update({ phase: 'failed', cancelling: false, error: errorMessage(error) })
    }
  }

  function dispose() {
    disposed = true
    if (id && !uploadFinished(snapshot.phase)) {
      void uploadsApi.cancel(id, true).catch(() => {}).finally(() => control.abort())
    } else {
      control.abort()
    }
  }

  return { get snapshot() { return snapshot }, run, cancel, dispose }
}