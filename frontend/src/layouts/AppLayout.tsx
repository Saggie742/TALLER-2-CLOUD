import type { ReactNode } from 'react'

type Props = {
  children: ReactNode
}

export default function AppLayout({ children }: Props) {
  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
              <path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />
              <path d="M8 13h8m-8 3h5" />
            </svg>
          </span>
          <div className="brand-copy">
            <span className="brand-name">CLONDRIVE</span>
            <span className="header-caption">Tu espacio de archivos</span>
          </div>
        </div>
      </header>
      {children}
    </div>
  )
}