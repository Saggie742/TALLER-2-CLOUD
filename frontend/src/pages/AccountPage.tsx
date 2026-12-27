import { useState } from 'react'
import { authApi } from '../api'
import type { PublicUser } from '../api'
import { errorMessage } from '../utils/errorMessage'

type Props = {
  user: PublicUser
  onLogout: () => void
  onBack: () => void
  uploadsActive: boolean
}

export default function AccountPage({ user, onLogout, onBack, uploadsActive }: Props) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function logout() {
    if (pending || uploadsActive) return
    setPending(true)
    setError('')
    try {
      await authApi.logout()
      onLogout()
    } catch (error) {
      setError(errorMessage(error))
    } finally {
      setPending(false)
    }
  }

  return (
    <main className="account-layout">
      <button className="secondary account-back" type="button" onClick={onBack}>
        Volver a mis archivos
      </button>
      <section className="card account" aria-labelledby="account-title">
        <p className="eyebrow">MI CUENTA</p>
        <h1 id="account-title">Hola, {user.username}.</h1>
        <p className="muted">Has iniciado sesión en CLONDRIVE.</p>
        <dl className="account-details">
          <div><dt>Nombre de usuario</dt><dd>{user.username}</dd></div>
          <div>
            <dt>Cuenta creada</dt>
            <dd>
              <time dateTime={user.createdAt}>
                {new Intl.DateTimeFormat('es-CL', { dateStyle: 'long' }).format(new Date(user.createdAt))}
              </time>
            </dd>
          </div>
        </dl>
        {error && <p className="message error" role="alert">{error}</p>}
        {uploadsActive && <p className="muted">Termina o cancela tus cargas antes de cerrar sesión.</p>}
        <button className="secondary" type="button" disabled={pending || uploadsActive} onClick={logout}>
          {pending ? 'Cerrando sesión…' : 'Cerrar sesión'}
        </button>
      </section>
    </main>
  )
}