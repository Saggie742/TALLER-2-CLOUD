import type { PublicUser } from '../api'
import AuthForm from '../components/AuthForm'
import SessionFeedback from '../components/SessionFeedback'
import type { Session } from '../hooks/useSession'

type Props = {
  session: Exclude<Session, { status: 'signedIn' }>
  onLogin: (user: PublicUser) => void
  onRetry: () => void
}

export default function AuthPage({ session, onLogin, onRetry }: Props) {
  return (
    <main className="auth-layout">
      <section className="welcome">
        <p className="eyebrow">BIENVENIDO A CLONDRIVE</p>
        <h1>Tu trabajo,<br /><span>en un solo lugar.</span></h1>
        <p>Un espacio para organizar tus archivos y compartirlos con tu equipo.</p>
      </section>

      {session.status === 'signedOut' ? (
        <AuthForm onLogin={onLogin} />
      ) : (
        <SessionFeedback session={session} onRetry={onRetry} />
      )}
    </main>
  )
}