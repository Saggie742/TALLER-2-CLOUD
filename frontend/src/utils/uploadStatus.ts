import type { UploadPhase } from '../types/uploads'

export function uploadFinished(phase: UploadPhase) {
  return phase === 'completed' || phase === 'failed' || phase === 'cancelled'
}