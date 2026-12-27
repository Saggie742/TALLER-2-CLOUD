import { ApiError, jsonRequest } from '../api'
import type { UploadResponse, UploadTarget } from '../types/uploads'

export const uploadsApi = {
  create(file: File, target: UploadTarget) {
    return jsonRequest<UploadResponse>('/uploads', {
      method: 'POST',
      body: JSON.stringify({
        name: file.name, parentId: target.parentId,
        sizeBytes: file.size, contentType: file.type || 'application/octet-stream',
      }),
    })
  },
  get(id: string, signal?: AbortSignal) {
    return jsonRequest<UploadResponse>(`/uploads/${id}`, { signal })
  },
  cancel(id: string, keepalive = false) {
    return jsonRequest<UploadResponse>(`/uploads/${id}/cancel`, { method: 'POST', keepalive })
  },
}

export function sendUploadContent(
  id: string, file: File, signal: AbortSignal, onProgress: (sent: number) => void,
): Promise<UploadResponse> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    let idleTimer: ReturnType<typeof setTimeout>

    function cleanup() {
      clearTimeout(idleTimer)
      signal.removeEventListener('abort', abort)
    }

    function fail(error: unknown) {
      cleanup()
      reject(error)
    }

    function abort() {
      fail(signal.reason)
      xhr.abort()
    }

    function touch() {
      clearTimeout(idleTimer)
      idleTimer = setTimeout(() => {
        fail(new ApiError(0, 'El envío dejó de avanzar.'))
        xhr.abort()
      }, 30_000)
    }

    if (signal.aborted) { reject(signal.reason); return }

    xhr.open('PUT', `/api/uploads/${id}/content`)
    xhr.withCredentials = true
    xhr.responseType = 'json'
    xhr.setRequestHeader('Content-Type', 'application/octet-stream')

    xhr.upload.onprogress = event => {
      touch()
      onProgress(Math.min(event.loaded, file.size))
    }
    xhr.upload.onload = touch
    xhr.onerror = () => fail(new ApiError(0, 'No se pudo confirmar el envío al servidor.'))
    xhr.onabort = () => fail(new DOMException('Envío interrumpido', 'AbortError'))

    xhr.onload = () => {
      cleanup()
      const data: unknown = xhr.response

      if (xhr.status >= 200 && xhr.status < 300 && data && typeof data === 'object' && 'id' in data) {
        resolve(data as UploadResponse)
      } else {
        const message = data && typeof data === 'object' && 'message' in data ? data.message : null
        const detail = typeof message === 'string' ? message
          : Array.isArray(message) && message.every(value => typeof value === 'string')
            ? message.join('. ') : 'El servidor no pudo recibir el archivo.'
        reject(new ApiError(xhr.status, detail))
      }
    }

    signal.addEventListener('abort', abort, { once: true })
    touch()
    try { xhr.send(file) } catch (error) { fail(error) }
  })
}