import type { DriveScope } from '../hooks/useDrive'

type Props = {
  scope: DriveScope
  onSelect: (scope: DriveScope) => void
}

export default function DriveNavigation({ scope, onSelect }: Props) {
  return (
    <nav className="drive-navigation" aria-label="Secciones del espacio">
      <button className="secondary" type="button" aria-pressed={scope === 'own'}
        onClick={() => onSelect('own')}>
        Mis archivos
      </button>
      <button className="secondary" type="button" aria-pressed={scope === 'shared'}
        onClick={() => onSelect('shared')}>
        Compartidos
      </button>
    </nav>
  )
}