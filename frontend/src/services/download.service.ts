import { ApiError, apiFetch } from '../api'

function readFilename(disposition: string | null): string | null {
  const encoded = disposition?.match(/filename\*=UTF-8''([^;]+)/i)?.[1]
  if (!encoded) return null
  try {
    return decodeURIComponent(encoded.trim())
  } catch {
    return null
  }
}

export async function fetchDownload(resourceId: string, signal: AbortSignal) {
  const stalled = new AbortController()
  const combinedSignal = AbortSignal.any([signal, stalled.signal])
  let timeoutId = 0

  // El límite se reinicia con cada bloque recibido.
  function resetIdleTimeout() {
    window.clearTimeout(timeoutId)
    timeoutId = window.setTimeout(() => stalled.abort(), 15_000)
  }

  resetIdleTimeout()
  try {
    const response = await apiFetch(`/resources/${resourceId}/download`, {
      signal: combinedSignal,
    })
    resetIdleTimeout()
    const body = response.body?.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        resetIdleTimeout()
        controller.enqueue(chunk)
      },
    })) ?? null
    const blob = await new Response(body, { headers: response.headers }).blob()
    return {
      blob,
      filename: readFilename(response.headers.get('content-disposition')),
    }
  } catch (error) {
    if (signal.aborted) throw signal.reason
    if (error instanceof ApiError) throw error
    if (stalled.signal.aborted) {
      throw new ApiError(0, 'La descarga se interrumpió por falta de datos. Intenta nuevamente.')
    }
    throw new ApiError(0, 'La descarga se interrumpió. Intenta nuevamente.')
  } finally {
    window.clearTimeout(timeoutId)
  }
}