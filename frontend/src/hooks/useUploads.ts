import { useEffect, useRef, useState } from 'react'
import { createUploadTask } from '../services/uploadTask'
import { uploadFinished } from '../utils/uploadStatus'
import type { UploadItem, UploadTarget } from '../types/uploads'

type Task = ReturnType<typeof createUploadTask>

export function useUploads(onSessionExpired: () => void) {
  const [items, setItems] = useState<UploadItem[]>([])
  const [revision, setRevision] = useState(0)
  const tasks = useRef(new Map<string, Task>())
  const settled = useRef(new Set<string>())
  const running = useRef(0)
  const expired = useRef(false)
  const busy = items.some(item => !uploadFinished(item.phase))

  useEffect(() => {
    const currentTasks = tasks.current

    function preventFileNavigation(event: DragEvent) {
      if (event.dataTransfer?.types.includes('Files')) event.preventDefault()
    }

    window.addEventListener('dragover', preventFileNavigation)
    window.addEventListener('drop', preventFileNavigation)

    return () => {
      window.removeEventListener('dragover', preventFileNavigation)
      window.removeEventListener('drop', preventFileNavigation)
      currentTasks.forEach(task => task.dispose())
      currentTasks.clear()
    }
  }, [])

  useEffect(() => {
    if (!busy) return
    const preventClosing = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', preventClosing)
    return () => window.removeEventListener('beforeunload', preventClosing)
  }, [busy])

  function pump() {
    if (expired.current) return
    while (running.current < 2) {
      const next = [...tasks.current.values()].find(task => task.snapshot.phase === 'queued')
      if (!next) return
      running.current += 1
      void next.run().finally(() => { running.current -= 1; pump() })
    }
  }

  function add(files: File[], target: UploadTarget) {
    if (files.length === 0 || expired.current) return
    const added = files.map(file => createUploadTask(file, target, item => {
      setItems(current => current.map(existing => existing.key === item.key ? item : existing))
      if (uploadFinished(item.phase) && !settled.current.has(item.key)) {
        settled.current.add(item.key)
        setRevision(value => value + 1)
      }
    }, () => {
      if (!expired.current) { expired.current = true; onSessionExpired() }
    }))
    added.forEach(task => tasks.current.set(task.snapshot.key, task))
    setItems(current => [...current, ...added.map(task => task.snapshot)])
    pump()
  }

  function cancel(key: string) {
    void tasks.current.get(key)?.cancel()
  }

  function dismissFinished() {
    tasks.current.forEach((task, key) => {
      if (uploadFinished(task.snapshot.phase)) {
        task.dispose()
        tasks.current.delete(key)
        settled.current.delete(key)
      }
    })
    setItems(current => current.filter(item => !uploadFinished(item.phase)))
  }

  return { items, busy, revision, add, cancel, dismissFinished }
}