import { useCallback, useEffect, useRef, useState } from 'react'
import { notify } from '@/shared/stores/notificationStore'
import { announceCopy } from './copyAnnouncer'

/** How long a copy button shows its confirmation. */
const CONFIRMATION_MS = 2000

/**
 * Writes `text` plus, where `ClipboardItem` works, the HTML from `html`; else plain text alone.
 * `html` may resolve later: the browser keeps the user gesture for promised parts.
 */
async function writeClipboard(text: string, html?: () => Promise<string>): Promise<void> {
  if (html !== undefined && typeof ClipboardItem !== 'undefined' && navigator.clipboard.write) {
    try {
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/plain': new Blob([text], { type: 'text/plain' }),
          'text/html': html().then((markup) => new Blob([markup], { type: 'text/html' })),
        }),
      ])
      return
    } catch {
      // fall through to the plain-text write
    }
  }
  await navigator.clipboard.writeText(text)
}

/**
 * Copying confirmed at the button, not as popup (guidelines 5.9). A failure still pops up with
 * the manual way out, since it would otherwise only show when pasting.
 */
export function useClipboardCopy(what: string) {
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    [],
  )

  const copy = useCallback(
    async (text: string, html?: () => Promise<string>) => {
      try {
        if (!navigator.clipboard) throw new Error('Clipboard API unavailable')
        await writeClipboard(text, html)
        setCopied(true)
        announceCopy(`${what} wurde kopiert.`)
        if (timer.current) clearTimeout(timer.current)
        timer.current = setTimeout(() => setCopied(false), CONFIRMATION_MS)
      } catch {
        notify(`${what} konnte nicht kopiert werden – bitte manuell markieren.`, 'error')
      }
    },
    [what],
  )

  return { copied, copy }
}
