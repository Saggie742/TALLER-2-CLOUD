import { jsonRequest } from '../api'

export type DriveResource = {
  id: string
  name: string
  type: 'file' | 'folder'
  ownerId: string
  parentId: string | null
  createdAt: string
  updatedAt: string
  access: 'owner' | 'read' | 'edit'
}

export const resourcesApi = {
  list(parentId: string | null, signal?: AbortSignal) {
    const query = parentId ? `?${new URLSearchParams({ parentId })}` : ''
    return jsonRequest<DriveResource[]>(`/resources${query}`, { signal })
  },
  createFolder(name: string, parentId: string | null) {
    return jsonRequest<DriveResource>('/resources/folders', {
      method: 'POST',
      body: JSON.stringify({ name, parentId }),
    })
  },
  rename(resourceId: string, name: string) {
    return jsonRequest<DriveResource>(`/resources/${resourceId}`, {
      method: 'PATCH',
      body: JSON.stringify({ name }),
    })
  },
  remove(resourceId: string) {
    return jsonRequest<{ resourceId: string; status: 'deleting' }>(`/resources/${resourceId}`, {
      method: 'DELETE',
    })
  },
}