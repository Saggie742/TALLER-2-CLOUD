import { useEffect, useState } from 'react'
import { ApiError } from '../api'
import { permissionsApi } from '../services/permissions.service'
import { resourcesApi } from '../services/resources.service'
import type { DriveResource } from '../services/resources.service'
import { errorMessage } from '../utils/errorMessage'

export type FolderLocation = { id: string; name: string }
export type DriveScope = 'own' | 'shared'

type Location = { scope: DriveScope; path: FolderLocation[] }

type Listing = {
  key: string
  resources: DriveResource[]
  error: string
}

export function useDrive(onSessionExpired: () => void, uploadRevision = 0) {
  const [location, setLocation] = useState<Location>({ scope: 'own', path: [] })
  const [version, setVersion] = useState(0)
  const [listing, setListing] = useState<Listing | null>(null)
  const { scope, path } = location
  const parentId = path.at(-1)?.id ?? null
  const requestKey = `${scope}:${parentId ?? 'root'}:${version}:${uploadRevision}`
  const current = listing?.key === requestKey ? listing : null

  useEffect(() => {
    const controller = new AbortController()

    const request = scope === 'shared' && parentId === null
      ? permissionsApi.shared(controller.signal)
      : resourcesApi.list(parentId, controller.signal)

    request.then(
      resources => {
        if (!controller.signal.aborted) {
          setListing({ key: requestKey, resources, error: '' })
        }
      },
      error => {
        if (controller.signal.aborted) return
        if (error instanceof ApiError && error.status === 401) {
          onSessionExpired()
          return
        }
        setListing({ key: requestKey, resources: [], error: errorMessage(error) })
      },
    )

    return () => controller.abort()
  }, [scope, parentId, requestKey, onSessionExpired])

  function selectScope(nextScope: DriveScope) {
    setLocation({ scope: nextScope, path: [] })
  }

  function openFolder(resource: DriveResource) {
    if (resource.type !== 'folder') return
    setLocation(currentLocation => ({
      ...currentLocation,
      path: [...currentLocation.path, { id: resource.id, name: resource.name }],
    }))
  }

  // El índice -1 representa la raíz de la sección seleccionada.
  function navigate(index: number) {
    setLocation(currentLocation => ({
      ...currentLocation,
      path: currentLocation.path.slice(0, index + 1),
    }))
  }

  function goUp() {
    setLocation(currentLocation => ({
      ...currentLocation,
      path: currentLocation.path.slice(0, -1),
    }))
  }

  function refresh() {
    setVersion(value => value + 1)
  }

  return {
    scope,
    rootLabel: scope === 'own' ? 'Mis archivos' : 'Compartidos',
    emptyMessage: path.length > 0
      ? 'Esta carpeta está vacía.'
      : scope === 'shared'
        ? 'Todavía no te han compartido archivos ni carpetas.'
        : 'Todavía no hay archivos ni carpetas.',
    path,
    parentId,
    resources: current?.resources ?? [],
    loading: current === null,
    error: current?.error ?? '',
    selectScope,
    openFolder,
    navigate,
    goUp,
    refresh,
  }
}