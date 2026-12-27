import { jsonRequest } from '../api'
import type { DriveResource } from './resources.service'

export type PermissionRole = 'read' | 'edit'

export type DirectPermission = {
  resourceId: string
  userId: string
  username: string
  role: PermissionRole
  createdAt: string
  updatedAt: string
}

export const permissionsApi = {
  shared(signal?: AbortSignal) {
    return jsonRequest<DriveResource[]>('/permissions/shared', { signal })
  },
  list(resourceId: string, signal?: AbortSignal) {
    return jsonRequest<DirectPermission[]>(`/permissions/${resourceId}`, { signal })
  },
  save(resourceId: string, username: string, role: PermissionRole) {
    return jsonRequest<DirectPermission>(`/permissions/${resourceId}`, {
      method: 'PUT',
      body: JSON.stringify({ username, role }),
    })
  },
  revoke(resourceId: string, userId: string) {
    return jsonRequest<void>(`/permissions/${resourceId}/${userId}`, { method: 'DELETE' })
  },
}