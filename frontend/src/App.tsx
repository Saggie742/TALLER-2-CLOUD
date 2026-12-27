import { useSession } from './hooks/useSession'
import AppLayout from './layouts/AppLayout'
import WorkspacePage from './pages/WorkspacePage'
import AuthPage from './pages/AuthPage'
import './styles/App.css'

export default function App() {
  const { session, completeLogin, completeLogout, retry } = useSession()

  return (
    <AppLayout>
      {session.status === 'signedIn' ? (
        <WorkspacePage user={session.user} onLogout={completeLogout} />
      ) : (
        <AuthPage session={session} onLogin={completeLogin} onRetry={retry} />
      )}
    </AppLayout>
  )
}