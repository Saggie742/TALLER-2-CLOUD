import { useRef, useState } from 'react'
import type { DragEvent } from 'react'

type Props = {
  location: string
  disabled: boolean
  onFiles: (files: File[]) => void
}

export default function FileDropzone({ location, disabled, onFiles }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState('')

  function drop(event: DragEvent<HTMLElement>) {
    event.preventDefault()
    setDragging(false)
    if (disabled) return
    const entries = [...event.dataTransfer.items].filter(item => item.kind === 'file')
    const files: File[] = []
    let folders = false
    for (const item of entries) {
      if (item.webkitGetAsEntry?.()?.isDirectory) { folders = true; continue }
      const file = item.getAsFile()
      if (file) files.push(file)
    }
    setError(folders ? 'Se omitieron las carpetas. Puedes crearlas con Nueva carpeta y subir sus archivos.' : '')
    onFiles(entries.length ? files : [...event.dataTransfer.files])
  }

  return (
    <section className={`upload-dropzone${dragging && !disabled ? ' dragging' : ''}`}
      aria-label="Subir archivos" onDrop={drop}
      onDragOver={event => {
        if (event.dataTransfer.types.includes('Files')) {
          event.preventDefault()
          event.dataTransfer.dropEffect = disabled ? 'none' : 'copy'
          setDragging(true)
        }
      }}
      onDragLeave={event => {
        if (!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) {
          setDragging(false)
        }
      }}>
      <div>
        <h2>Subir archivos</h2>
        <p>Arrastra uno o varios archivos aquí. Destino: <strong>«{location}»</strong>.</p>
      </div>
      <input ref={inputRef} type="file" multiple hidden disabled={disabled}
        aria-label="Seleccionar archivos" onChange={event => {
          setError('')
          onFiles([...(event.currentTarget.files ?? [])])
          event.currentTarget.value = ''
        }} />
      <button className="secondary" type="button" disabled={disabled}
        onClick={() => inputRef.current?.click()}>Seleccionar archivos</button>
      {error && <p className="message error" role="alert">{error}</p>}
    </section>
  )
}