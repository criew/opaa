import type { ChangeEvent, ClipboardEvent, DragEvent } from 'react'
import { useState } from 'react'

interface UseAttachmentDropOptions {
  /** Whether files may be attached at all; without it drop and paste fall through. */
  uploadsEnabled: boolean
  disabled: boolean
  /** Takes the dropped, pasted or picked files. */
  add: (files: File[]) => void
}

/**
 * Drop, paste and file-picker handlers of the chat input. Only drags that carry files are taken,
 * and a paste that carries text as well stays a text paste.
 */
export function useAttachmentDrop({ uploadsEnabled, disabled, add }: UseAttachmentDropOptions) {
  const [dragActive, setDragActive] = useState(false)
  const carriesFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes('Files')
  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    if (!uploadsEnabled || disabled || !carriesFiles(e)) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'copy'
    if (!dragActive) setDragActive(true)
  }
  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return
    setDragActive(false)
  }
  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    if (!uploadsEnabled || disabled || !carriesFiles(e)) return
    e.preventDefault()
    setDragActive(false)
    add(Array.from(e.dataTransfer.files))
  }
  const handlePaste = (e: ClipboardEvent<HTMLDivElement>) => {
    const files = Array.from(e.clipboardData?.files ?? [])
    // Office puts a picture of copied text beside the text itself: text wins over that picture.
    const carriesText = Array.from(e.clipboardData?.types ?? []).includes('text/plain')
    if (!uploadsEnabled || files.length === 0 || carriesText) return
    e.preventDefault()
    add(files)
  }
  const handleFilesPicked = (e: ChangeEvent<HTMLInputElement>) => {
    add(Array.from(e.target.files ?? []))
    e.target.value = ''
  }
  return { dragActive, handleDragOver, handleDragLeave, handleDrop, handlePaste, handleFilesPicked }
}
