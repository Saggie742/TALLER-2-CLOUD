import type { FolderLocation } from '../hooks/useDrive'

type Props = {
  rootLabel: string
  path: FolderLocation[]
  onNavigate: (index: number) => void
}

export default function FolderBreadcrumbs({ rootLabel, path, onNavigate }: Props) {
  return (
    <nav className="folder-breadcrumbs" aria-label="Ruta de carpetas">
      <ol>
        <li>
          {path.length === 0 ? (
            <span aria-current="page">{rootLabel}</span>
          ) : (
            <button type="button" onClick={() => onNavigate(-1)}>{rootLabel}</button>
          )}
        </li>
        {path.map((folder, index) => (
          <li key={folder.id}>
            <span className="breadcrumb-separator" aria-hidden="true">/</span>
            {index === path.length - 1 ? (
              <span aria-current="page">{folder.name}</span>
            ) : (
              <button type="button" onClick={() => onNavigate(index)}>{folder.name}</button>
            )}
          </li>
        ))}
      </ol>
    </nav>
  )
}