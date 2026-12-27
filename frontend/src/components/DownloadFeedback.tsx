type Props = {
  activeName: string | null
  error: string
  onDismiss: () => void
}

export default function DownloadFeedback({ activeName, error, onDismiss }: Props) {
  if (error) {
    return (
      <div className="download-feedback">
        <p className="message error" role="alert">{error}</p>
        <button className="text-button" type="button" onClick={onDismiss}>Cerrar mensaje</button>
      </div>
    )
  }

  return activeName ? (
    <p className="download-feedback" role="status">
      Preparando descarga de <strong>{activeName}</strong>…
    </p>
  ) : null
}