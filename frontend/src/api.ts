export type PublicUser = {
  id: string
  username: string
  createdAt: string
}

type Credentials = {
  username: string
  password: string
}

export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export async function apiFetch(path: string, options: RequestInit = {}): Promise<Response> {
  let response: Response
  try {
    response = await fetch(`/api${path}`, {
      ...options,
      credentials: 'include',
      cache: 'no-store',
    })
  } catch {
    if (options.signal?.aborted) {
      const reason = options.signal.reason
      if (reason instanceof DOMException && reason.name === 'TimeoutError') {
        throw new ApiError(0, 'La solicitud tardó demasiado. Intenta nuevamente.')
      }
      throw reason
    }
    throw new ApiError(0, 'No se pudo conectar con el servidor. Intenta nuevamente.')
  }

  if (!response.ok) {
    const data: unknown = await response.json().catch(() => null)
    const message = data && typeof data === 'object' && 'message' in data
      ? data.message
      : undefined
    const detail = typeof message === 'string'
      ? message
      : Array.isArray(message) && message.every(item => typeof item === 'string')
        ? message.join('. ')
        : 'El servidor no pudo completar la solicitud. Intenta nuevamente.'

    throw new ApiError(response.status, detail)
  }

  return response
}

export async function jsonRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers)
  if (options.body) headers.set('Content-Type', 'application/json')
  const signals = [AbortSignal.timeout(15_000)]
  if (options.signal) signals.push(options.signal)

  const response = await apiFetch(path, {
    ...options,
    headers,
    signal: AbortSignal.any(signals),
  })
  if (response.status === 204) return undefined as T
  const data: unknown = await response.json().catch(() => null)
  if (data === null) throw new ApiError(502, 'El servidor devolvió una respuesta inesperada.')
  return data as T
}

export const authApi = {
  me: (signal?: AbortSignal) => jsonRequest<PublicUser>('/auth/me', { signal }),
  login: (credentials: Credentials) => jsonRequest<PublicUser>('/auth/login', {
    method: 'POST',
    body: JSON.stringify(credentials),
  }),
  register: (credentials: Credentials) => jsonRequest<PublicUser>('/auth/register', {
    method: 'POST',
    body: JSON.stringify(credentials),
  }),
  logout: () => jsonRequest<void>('/auth/logout', { method: 'POST' }),
}