import type { Session } from '../hooks/useSession'

type Props = {
  session: Extract<Session, { status: 'checking' | 'error' }>
  onRetry: () => void
}

export default function SessionFeedback({ session, onRetry }: Props) {
  if (session.status === 'checking') {
    return (
      <section className="card status-card" role="status">
        <span className="spinner" aria-hidden="true" />
        <h2>Comprobando sesión…</h2>
        <p className="muted">Un momento, por favor.</p>
      </section>
    )
  }

  return (
    <section className="card">
      <h2>No pudimos conectar</h2>
      <p className="message error" role="alert">{session.message}</p>
      <button className="primary" type="button" onClick={onRetry}>Reintentar</button>
    </section>
  )
}