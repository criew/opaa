import { useCallback, useMemo, useState } from 'react'
import { useFeatureEnabled } from '@/shared/session/useFeatureEnabled'
import Alert from '@mui/material/Alert'
import { alpha } from '@mui/material/styles'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import LockOutlinedIcon from '@mui/icons-material/LockOutlined'
import SmartToyOutlinedIcon from '@mui/icons-material/SmartToyOutlined'
import TextSnippetOutlinedIcon from '@mui/icons-material/TextSnippetOutlined'
import type { ChatMessage } from '../types/chat'
import type { ChatAttachmentRef } from '@/shared/api/types'
import { blue, fontSize, iconSize, motion } from '@/shared/theme/tokens'
import { buildCitationIndex } from '@/shared/ui/markdown/citations'
import { AiAnswerMark } from './AiNotice'
import { ChatAttachmentRefs } from './ChatAttachmentChips'
import { downloadChatAttachment } from '../api/chatAttachmentApi'
import { notify } from '@/shared/stores/notificationStore'
import CopyAnswerButton from './CopyAnswerButton'
import CopyQuestionButton, { QUESTION_COPY_CLASS } from './CopyQuestionButton'
import AgentRunSteps from './AgentRunSteps'
import AgentRunStampLine from './AgentRunStampLine'
import EvidenceFooter from './EvidenceFooter'
import MarkdownRenderer from '@/shared/ui/markdown/MarkdownRenderer'
import SourceEvidenceDrawer from './SourceEvidenceDrawer'
import { DocumentPreviewDialogs } from '@/features/library'
import { NO_KNOWLEDGE_ASSIGNED, NO_KNOWLEDGE_READABLE } from '@/features/space'
import { useDocumentPreview } from '@/features/library'
import { errorMessage } from '@/shared/utils/errorMessage'
import { tipTrigger } from '@/shared/ui/a11y/tourAnchor'

const ANSWER_TRUNCATED =
  'Die Antwort ist unvollständig: Das Modell hat seine maximale Antwortlänge erreicht. Die ' +
  'Systemverwaltung kann die Antwortlänge in der Modellverwaltung erhöhen.'

const ANSWER_EMPTY =
  'Das Modell hat keine Antwort geliefert. Bitte stellen Sie die Frage erneut. Tritt das ' +
  'wiederholt auf, kann die Systemverwaltung die Antwortlänge in der Modellverwaltung erhöhen.'

interface MessageBubbleProps {
  message: ChatMessage
}

export default function MessageBubble({ message }: MessageBubbleProps) {
  const isUser = message.role === 'user'
  const promptLibraries = useFeatureEnabled('promptLibraries')

  // The answer's citation markers resolve to footnote numbers; the Belege themselves live only in
  // the Belegfenster - under the answer stays EvidenceFooter's "Belege anzeigen".
  const citations = useMemo(
    () => buildCitationIndex(message.content, message.sources),
    [message.content, message.sources],
  )

  const [evidenceOpen, setEvidenceOpen] = useState(false)
  // The Belege a clicked footnote covers - a range like "3–4" covers several documents.
  const [focusedDocIndexes, setFocusedDocIndexes] = useState<number[]>([])

  // One instance for the Belegfenster, rendered here as a sibling of it: the Drawer unmounts its
  // children on close, which must not close a preview dialog or download snackbar it started.
  const documentPreview = useDocumentPreview()
  const handleCitationClick = useCallback(
    (numbers: number[]) => {
      const docIndexes = [
        ...new Set(
          numbers
            .map((n) => citations.docIndexByNumber.get(n))
            .filter((i): i is number => i !== undefined),
        ),
      ]
      setFocusedDocIndexes(docIndexes)
      setEvidenceOpen(true)
    },
    [citations],
  )
  const openAttachment = (attachment: ChatAttachmentRef) =>
    void downloadChatAttachment(attachment).catch((err: unknown) =>
      notify(errorMessage(err, 'Der Anhang konnte nicht geladen werden.'), 'error'),
    )
  const openAllEvidence = () => {
    setFocusedDocIndexes([])
    setEvidenceOpen(true)
  }

  return (
    <Box
      sx={{
        display: 'flex',
        justifyContent: isUser ? 'flex-end' : 'flex-start',
        mb: 2,
        px: 2,
      }}
    >
      <Box
        sx={{
          display: 'flex',
          gap: 1.5,
          maxWidth: isUser ? '78%' : '100%',
          width: isUser ? undefined : '100%',
        }}
      >
        <Box
          sx={{
            minWidth: 0,
            flexGrow: isUser ? undefined : 1,
            // The question's copy button stays out of the way until the question is hovered or
            // focused; a touch screen has no hover, so there it is always shown.
            [`& .${QUESTION_COPY_CLASS}`]: {
              opacity: 0,
              transition: `opacity ${motion.durationFastMs}ms ${motion.easeOut}`,
            },
            [`&:hover .${QUESTION_COPY_CLASS}, &:focus-within .${QUESTION_COPY_CLASS}`]: {
              opacity: 1,
            },
            '@media (hover: none)': { [`& .${QUESTION_COPY_CLASS}`]: { opacity: 1 } },
          }}
        >
          {/* The prompt a question was built from - a snapshot of its title, deliberately no
              link, since the person may no longer be allowed to read the prompt. Not named
              while the installation has prompt libraries switched off (ADR-0044). */}
          {isUser && promptLibraries && message.usedPromptTitle && (
            <Typography
              component="div"
              data-testid="used-prompt"
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'flex-end',
                gap: 0.5,
                mb: 0.5,
                fontSize: fontSize.meta,
                color: 'text.secondary',
              }}
            >
              <TextSnippetOutlinedIcon aria-hidden sx={{ fontSize: iconSize.xs }} />
              Prompt: {message.usedPromptTitle}
            </Typography>
          )}
          {/* The agent the question was sent to - icon and name, set apart from a prompt line. */}
          {isUser && message.agentName && (
            <Typography
              component="div"
              data-testid="question-agent"
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'flex-end',
                gap: 0.5,
                mb: 0.5,
                fontSize: fontSize.meta,
                color: 'text.secondary',
              }}
            >
              <SmartToyOutlinedIcon aria-hidden sx={{ fontSize: iconSize.xs }} />
              Agent: {message.agentName}
            </Typography>
          )}
          {isUser && message.attachments && (
            <ChatAttachmentRefs attachments={message.attachments} onOpen={openAttachment} />
          )}
          {/* Questions sit in a quiet blue-50 bubble with navy text; answers
              are plain running text without an avatar or a bubble around them. */}
          {isUser ? (
            <Box
              sx={(theme) => ({
                px: 2,
                py: 1.5,
                borderRadius: '10px',
                border: 1,
                bgcolor:
                  theme.palette.mode === 'dark'
                    ? alpha(theme.palette.primary.main, 0.16)
                    : blue[50],
                borderColor:
                  theme.palette.mode === 'dark'
                    ? alpha(theme.palette.primary.main, 0.32)
                    : blue[100],
                color: 'text.primary',
              })}
            >
              <Typography variant="body1" sx={{ fontSize: fontSize.title, whiteSpace: 'pre-wrap' }}>
                {message.content}
              </Typography>
            </Box>
          ) : (
            <MarkdownRenderer
              reading
              content={message.content}
              citations={citations}
              onCitationClick={handleCitationClick}
            />
          )}
          {!isUser && message.attachments && (
            <ChatAttachmentRefs
              attachments={message.attachments}
              onOpen={openAttachment}
              generated
            />
          )}

          {!isUser && message.answerTruncated && (
            <Alert severity="warning" variant="outlined" sx={{ mt: 1 }}>
              {ANSWER_TRUNCATED}
            </Alert>
          )}
          {!isUser && message.answerEmpty && (
            <Alert severity="warning" variant="outlined" sx={{ mt: 1 }}>
              {ANSWER_EMPTY}
            </Alert>
          )}

          {!isUser && message.answeredWithoutKnowledge && (
            <Alert severity="info" variant="outlined" sx={{ mt: 1 }}>
              Diese Antwort wurde ohne Wissensbasis erstellt.
            </Alert>
          )}

          {/* Distinct from answeredWithoutKnowledge above: the space offers nothing to search -
              nothing associated, or nothing of it readable by this caller - not a deliberate
              "ohne Wissen" choice. The answer must never look sourced. */}
          {!isUser && message.noKnowledgeAssignedToSpace && (
            <Alert severity="warning" variant="outlined" sx={{ mt: 1 }}>
              {NO_KNOWLEDGE_ASSIGNED} Diese Antwort stützt sich auf keine Dokumente.
            </Alert>
          )}
          {!isUser && message.noKnowledgeAvailableInSpace && (
            <Alert severity="info" variant="outlined" sx={{ mt: 1 }}>
              {NO_KNOWLEDGE_READABLE}
            </Alert>
          )}

          {/* An answer that substantiates nothing still says what was looked at
              - the effective search scope by name, straight from QueryMetadata#searchedLibraries.
              Only when the answer cites nothing; next to cited Belege the list is noise. */}
          {!isUser &&
            citations.docs.length === 0 &&
            (message.searchedLibraries?.length ?? 0) > 0 && (
              <Typography
                variant="body2"
                sx={{ color: 'text.secondary', mt: 1 }}
                data-testid="searched-libraries"
                {...tipTrigger('answer-without-sources')}
              >
                Durchsucht wurden: {message.searchedLibraries!.map((l) => l.name).join(', ')}
              </Typography>
            )}

          {/* Every source in the answer's context counts, an uncited one included: the answer may
              draw on what it does not cite. Only the owner of a private library ever sees it. */}
          {!isUser && message.privateSourcesInContext && (
            <Typography
              variant="body2"
              data-testid="private-sources-in-context"
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 0.75,
                color: 'text.secondary',
                mt: 1,
              }}
            >
              <LockOutlinedIcon aria-hidden sx={{ fontSize: iconSize.sm }} />
              Private Quellen im Kontext: Diese Antwort wurde auch mit Ihren privaten Bibliotheken
              erstellt.
            </Typography>
          )}

          {isUser && (
            <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 0.25, mr: -0.5 }}>
              <CopyQuestionButton text={message.content} />
            </Box>
          )}

          {!isUser && message.agentRun && <AgentRunSteps run={message.agentRun} />}
          {!isUser && message.agentRun && <AgentRunStampLine run={message.agentRun} />}
          {!isUser && (
            <EvidenceFooter
              citations={citations}
              onOpen={openAllEvidence}
              evidence={message.evidence}
              actions={
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  {message.generatedByAi !== false && <AiAnswerMark />}
                  <CopyAnswerButton
                    content={message.content}
                    citations={citations}
                    answeredAt={message.timestamp}
                    agentRun={message.agentRun}
                  />
                </Box>
              }
            />
          )}
          {!isUser && (
            <SourceEvidenceDrawer
              open={evidenceOpen}
              onClose={() => setEvidenceOpen(false)}
              messageId={message.id}
              citations={citations}
              focusedDocIndexes={focusedDocIndexes}
              answeredAt={message.timestamp}
              openDocument={documentPreview.openDocument}
              uncoveredSubQueries={message.evidence?.uncoveredSubQueries}
            />
          )}

          {!isUser && <DocumentPreviewDialogs preview={documentPreview} />}
        </Box>
      </Box>
    </Box>
  )
}
