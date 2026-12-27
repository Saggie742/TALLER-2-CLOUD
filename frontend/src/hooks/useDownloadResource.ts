import { useEffect, useRef, useState } from 'react'
import { ApiError } from '../api'
import { fetchDownload } from '../services/download.service'
import type { DriveResource } from '../services/resources.service'
import { errorMessage } from '../utils/errorMessage'
import { saveBlob } from '../utils/saveBlob'

export function useDownloadResource(onSessionExpired: () => void) {
  const [activeResource, setActiveResource] = useState<DriveResource | null>(null)
  const [error, setError] = useState('')
  const controllerRef = useRef<AbortController | null>(null)

  useEffect(() => () => {
    controllerRef.current?.abort()
    controllerRef.current = null
  }, [])

  async function start(resource: DriveResource) {
    if (resource.type !== 'file' || controllerRef.current) return
    const controller = new AbortController()
    controllerRef.current = controller
    setActiveResource(resource)
    setError('')

    try {
      const file = await fetchDownload(resource.id, controller.signal)
      controller.signal.throwIfAborted()
      saveBlob(file.blob, file.filename || resource.name)
    } catch (error) {
      if (!controller.signal.aborted) {
        if (error instanceof ApiError && error.status === 401) {
          onSessionExpired()
        } else {
          setError(`No se pudo descargar «${resource.name}»: ${errorMessage(error)}`)
        }
      }
    } finally {
      if (controllerRef.current === controller) {
        controllerRef.current = null
        setActiveResource(null)
      }
    }
  }

  return { activeResource, error, start, clearError: () => setError('') }
}