import type { ChatDetail } from '@/shared/api/types'
import { buildCitationIndex } from '@/shared/ui/markdown/citations'
import { toChatMessage } from '../stores/chatDetail'
import { chatTitle } from './chatListSections'
import type { OutwardPolicy } from '@/shared/ui/markdown/outwardMarkdown'
import { answerForOutside } from '@/shared/ui/markdown/outwardMarkdown'
import { agentDraftNote, answerWithSources, markdownWithNote } from './copyFormats'
import { formatDateTime } from '@/shared/utils/formatDate'

/** Date and time as the export prints them, in the browser's zone: "05.03.2026, 10:15 Uhr". */
export function exportTimestamp(date: Date): string {
  return `${formatDateTime(date)} Uhr`
}

/**
 * The chat as one Markdown document: title, the note if it has points, then each question and
 * answer with timestamp. Footnote labels are prefixed per answer (`[^2-1]`) as they are global;
 * an agent answer carries its draft notice. All of it goes through {@link answerForOutside}.
 */
export function chatAsMarkdown(
  chat: ChatDetail,
  note: string,
  exportedAt: Date,
  policy: OutwardPolicy = {},
): string {
  const parts = [
    `# ${chatTitle(chat)}`,
    `Chat begonnen am ${exportTimestamp(new Date(chat.createdAt))} · exportiert am ${exportTimestamp(exportedAt)}`,
  ]
  const notePoints = (chat.noteItems ?? []).map((item) => item.text.replace(/\s+/g, ' ').trim())
  if (notePoints.length > 0) {
    parts.push('## Gesprächsnotiz', notePoints.map((point) => `- ${point}`).join('\n'))
  }
  let answerNumber = 0
  for (const message of chat.messages.map(toChatMessage)) {
    const at = exportTimestamp(message.timestamp)
    if (message.role === 'user') {
      parts.push(`## Frage · ${at}`, message.content.trim())
      continue
    }
    answerNumber += 1
    const citations = buildCitationIndex(message.content, message.sources)
    const body = answerWithSources(message.content, citations, {
      ...policy,
      labelPrefix: `${answerNumber}-`,
    })
    parts.push(`## Antwort · ${at}`, body)
    const draft = agentDraftNote(message.agentRun)
    if (draft) parts.push(`_${draft}_`)
    const unmarked = citations.docs.filter((doc) => doc.numbers.length === 0)
    if (unmarked.length > 0) {
      parts.push(
        ['Weitere zitierte Quellen:', ...unmarked.map((doc) => `- ${doc.fileName}`)].join('\n'),
      )
    }
  }
  if (chat.messages.length === 0) {
    parts.push('Dieser Chat enthält noch keine Nachrichten.')
  }
  return `${markdownWithNote(answerForOutside(parts.join('\n\n'), policy).trim(), note)}\n`
}

export { exportFileName } from './exportFileName'
