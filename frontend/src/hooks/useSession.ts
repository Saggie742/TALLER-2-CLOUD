import { useEffect, useState } from 'react'
import { ApiError, authApi } from '../api'
import type { PublicUser } from '../api'
import { errorMessage } from '../utils/errorMessage'

export type Session =
  | { status: 'checking' }
  | { status: 'signedOut' }
  | { status: 'signedIn'; user: PublicUser }
  | { status: 'error'; message: string }

export function useSession() {
  const [session, setSession] = useState<Session>({ status: 'checking' })
  const [retryKey, setRetryKey] = useState(0)

  useEffect(() => {
    const controller = new AbortController()

    // La limpieza impide que una petición anterior actualice esta sesión.
    authApi.me(controller.signal).then(
      user => {
        if (!controller.signal.aborted) setSession({ status: 'signedIn', user })
      },
      error => {
        if (controller.signal.aborted) return
        setSession(error instanceof ApiError && error.status === 401
          ? { status: 'signedOut' }
          : { status: 'error', message: errorMessage(error) })
      },
    )

    return () => controller.abort()
  }, [retryKey])

  function retry() {
    setSession({ status: 'checking' })
    setRetryKey(value => value + 1)
  }

  function completeLogin(user: PublicUser) {
    setSession({ status: 'signedIn', user })
  }

  function completeLogout() {
    setSession({ status: 'signedOut' })
  }

  return { session, completeLogin, completeLogout, retry }
}