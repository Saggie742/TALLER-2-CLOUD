import { useRef, useState } from 'react'
import { ApiError } from '../api'
import { resourcesApi } from '../services/resources.service'
import { errorMessage } from '../utils/errorMessage'

type Options = {
  parentId: string | null
  onCreated: () => void
  onSessionExpired: () => void
}

export function useCreateFolder({ parentId, onCreated, onSessionExpired }: Options) {
  const [name, setName] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const inFlight = useRef(false)

  async function submit() {
    if (inFlight.current) return
    setError('')
    const trimmedName = name.trim()
    if (!trimmedName) {
      setError('Escribe un nombre para la carpeta.')
      return
    }

    inFlight.current = true
    setPending(true)
    try {
      await resourcesApi.createFolder(trimmedName, parentId)
      onCreated()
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