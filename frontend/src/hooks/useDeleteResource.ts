import { useRef, useState } from 'react'
import { ApiError } from '../api'
import { resourcesApi } from '../services/resources.service'
import type { DriveResource } from '../services/resources.service'
import { errorMessage } from '../utils/errorMessage'

type Options = {
  resource: DriveResource
  onDeleted: () => void
  onSessionExpired: () => void
}

export function useDeleteResource({ resource, onDeleted, onSessionExpired }: Options) {
  const [step, setStep] = useState<1 | 2>(1)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const inFlight = useRef(false)
  const requiresSecondConfirmation = resource.access === 'edit'

  async function confirm() {
    if (inFlight.current) return
    setError('')
    if (resource.access !== 'owner' && resource.access !== 'edit') {
      setError('No tienes permiso para eliminar este recurso.')
      return
    }
    if (requiresSecondConfirmation && step === 1) {
      setStep(2)
      return
    }

    inFlight.current = true
    setPending(true)
    try {
      await resourcesApi.remove(resource.id)
      onDeleted()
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

  return { step, requiresSecondConfirmation, pending, error, confirm }
}