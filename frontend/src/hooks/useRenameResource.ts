import { useRef, useState } from 'react'
import { ApiError } from '../api'
import { resourcesApi } from '../services/resources.service'
import type { DriveResource } from '../services/resources.service'
import { errorMessage } from '../utils/errorMessage'

type Options = {
  resource: DriveResource
  onRenamed: () => void
  onSessionExpired: () => void
}

export function useRenameResource({ resource, onRenamed, onSessionExpired }: Options) {
  const [name, setName] = useState(resource.name)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const inFlight = useRef(false)

  async function submit() {
    if (inFlight.current) return
    setError('')
    const trimmedName = name.trim()
    if (!trimmedName) {
      setError('Escribe el nuevo nombre.')
      return
    }

    inFlight.current = true
    setPending(true)
    try {
      await resourcesApi.rename(resource.id, trimmedName)
      onRenamed()
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        onSessionExpired()
      } else {
        setError(errorMessage(error))
      }
    } finally {
      inFlight.current = false
      setPending(false)
    }
  }

  return { name, setName, pending, error, submit }
}