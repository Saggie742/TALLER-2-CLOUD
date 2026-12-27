import { useState } from 'react'
import type { PublicUser } from '../api'
import UploadsPanel from '../components/UploadsPanel'
import { useUploads } from '../hooks/useUploads'
import AccountPage from './AccountPage'
import DrivePage from './DrivePage'
import '../styles/workspace.css'

type Props = {
  user: PublicUser
  onLogout: () => void
}

export default function WorkspacePage({ user, onLogout }: Props) {
  const [view, setView] = useState<'drive' | 'account'>('drive')
  const uploads = useUploads(onLogout)

  return (
    <div className={`workspace-layout${uploads.items.length > 0 ? ' has-uploads' : ''}`}>
      <div className="workspace-main">
        {view === 'account' ? (
          <AccountPage user={user} onLogout={onLogout} onBack={() => setView('drive')}
            uploadsActive={uploads.busy} />
        ) : (
          <DrivePage user={user} onOpenAccount={() => setView('account')} onSessionExpired={onLogout}
            onUpload={uploads.add} uploadRevision={uploads.revision} />
        )}
      </div>
      <UploadsPanel items={uploads.items} onCancel={uploads.cancel}
        onDismissFinished={uploads.dismissFinished} />
    </div>
  )
}