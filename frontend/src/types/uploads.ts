export type UploadStatus = 'receiving' | 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled'
export type UploadPhase = UploadStatus | 'queued' | 'creating' | 'sending'

export type UploadResponse = {
  id: string
  resourceId: string
  name: string
  parentId: string | null
  status: UploadStatus
  contentType: string
  sizeBytes: number
  receivedBytes: number
  errorMessage: string | null
  createdAt: string
  updatedAt: string
  finishedAt: string | null
}

export type UploadTarget = { parentId: string | null; name: string }

export type UploadItem = {
  key: string
  name: string
  location: string
  size: number
  sent: number
  phase: UploadPhase
  cancelling: boolean
  error: string
}