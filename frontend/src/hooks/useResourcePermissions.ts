import { useEffect, useRef, useState } from 'react'
import { ApiError } from '../api'
import { permissionsApi } from '../services/permissions.service'
import type { DirectPermission, PermissionRole } from '../services/permissions.service'
import { errorMessage } from '../utils/errorMessage'

type Listing = { key: string; permissions: DirectPermission[]; error: string }

export function useResourcePermissions(resourceId: string, onSessionExpired: () => void) {
  const [username, setUsername] = useState('')
  const [role, setRole] = useState<PermissionRole>('read')
  const [version, setVersion] = useState(0)
  const [listing, setListing] = useState<Listing | null>(null)
  const [saving, setSaving] = useState(false)
  const [revokingId, setRevokingId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const mutation = useRef(false)
  const requestKey = `${resourceId}:${version}`
  const current = listing?.key === requestKey ? listing : null

  useEffect(() => {
    const controller = new AbortController()
    permissionsApi.list(resourceId, controller.signal).then(
      permissions => {
        if (!controller.signal.aborted) setListing({ key: requestKey, permissions, error: '' })
      },
      error => {
        if (controller.signal.aborted) return
        if (error instanceof ApiError && error.status === 401) {
          onSessionExpired()
        } else {
          setListing({ key: requestKey, permissions: [], error: errorMessage(error) })
        }
      },
    )
    return () => controller.abort()
  }, [resourceId, requestKey, onSessionExpired])

  function reload() {
    setVersion(value => value + 1)
  }

  async function mutate(operation: () => Promise<void>) {
    if (mutation.current) return
    mutation.current = true
    setError('')
    setNotice('')
    try {
      await operation()
      reload()
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        onSessionExpired()
      } else {
        setError(errorMessage(error))
      }
    } finally {
      mutation.current = false
      setSaving(false)
      setRevokingId(null)
    }
  }

  async function save() {
    if (mutation.current) return
    const name = username.trim()
    if (!name) {
      setNotice('')
      setError('Escribe el nombre de un usuario registrado.')
      return
    }
    await mutate(async () => {
      setSaving(true)
      const permission = await permissionsApi.save(resourceId, name, role)
      setUsername('')
      setRole('read')
      setNotice(`Permiso de ${permission.username} guardado.`)
    })
  }

  async function revoke(permission: DirectPermission) {
    await mutate(async () => {
      setRevokingId(permission.userId)
      await permissionsApi.revoke(resourceId, permission.userId)
      setNotice(`Se quitó el permiso directo de ${permission.username}.`)
    })
  }

  return {
    username, setUsername, role, setRole, saving, revokingId,
    busy: saving || revokingId !== null,
    loading: current === null,
    permissions: current?.permissions ?? [],
    loadError: current?.error ?? '',
    error, notice, save, revoke, reload,
  }
}