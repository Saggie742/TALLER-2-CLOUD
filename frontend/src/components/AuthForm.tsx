import { useState } from 'react'
import type { FormEvent } from 'react'
import { authApi } from '../api'
import type { PublicUser } from '../api'
import { errorMessage } from '../utils/errorMessage'

type Props = {
  onLogin: (user: PublicUser) => void
}

export default function AuthForm({ onLogin }: Props) {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const registering = mode === 'register'

  function changeMode() {
    setMode(registering ? 'login' : 'register')
    setPassword('')
    setError('')
    setNotice('')
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    setError('')
    setNotice('')

    if (!username.trim()) {
      setError('Escribe tu nombre de usuario.')
      return
    }

    setPending(true)
    try {
      const credentials = { username: username.trim(), password }
      if (registering) {
        const user = await authApi.register(credentials)
        setUsername(user.username)
        setPassword('')
        setMode('login')
        setNotice('Cuenta creada. Inicia sesión para continuar.')
      } else {
        onLogin(await authApi.login(credentials))
      }
    } catch (error) {
      setError(errorMessage(error))
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="card" aria-labelledby="auth-title">
      <p className="eyebrow">TU CUENTA</p>
      <h2 id="auth-title">{registering ? 'Crear cuenta' : 'Iniciar sesión'}</h2>
      <p className="muted">
        {registering ? 'Elige un nombre de usuario único.' : 'Ingresa para acceder a tu espacio.'}
      </p>

      <form onSubmit={submit} aria-busy={pending}>
        <label htmlFor="username">Nombre de usuario</label>
        <input
          id="username"
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={50}
          required
          disabled={pending}
          value={username}
          onChange={event => setUsername(event.target.value)}
        />

        <label htmlFor="password">Contraseña</label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete={registering ? 'new-password' : 'current-password'}
          minLength={registering ? 15 : 1}
          maxLength={128}
          aria-describedby={registering ? 'password-help' : undefined}
          required
          disabled={pending}
          value={password}
          onChange={event => setPassword(event.target.value)}
        />
        {registering && <p id="password-help" className="field-help">Entre 15 y 128 caracteres.</p>}

        {error && <p className="message error" role="alert">{error}</p>}
        {notice && <p className="message success" role="status">{notice}</p>}

        <button className="primary" type="submit" disabled={pending}>
          {pending ? 'Procesando…' : registering ? 'Crear cuenta' : 'Entrar'}
        </button>
      </form>

      <div className="form-switch">
        <span>{registering ? '¿Ya tienes cuenta?' : '¿Primera vez aquí?'}</span>
        <button type="button" className="text-button" disabled={pending} onClick={changeMode}>
          {registering ? 'Iniciar sesión' : 'Crear cuenta'}
        </button>
      </div>
    </section>
  )
}