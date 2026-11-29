import Box from '@mui/material/Box'
import List from '@mui/material/List'
import Typography from '@mui/material/Typography'
import { fontFamily, fontSize } from '@/shared/theme/tokens'
import type { MentionSuggestion } from './chatInputText'
import MentionOption from './MentionOption'
import { mentionGroups, mentionKey } from './mentionSuggestionText'

interface MentionSuggestionListProps {
  /** Id of the listbox; option ids derive from it as `<listboxId>-option-<index>`. */
  listboxId: string
  suggestions: MentionSuggestion[]
  /** With agents on offer the head names both kinds and each group gets its own heading. */
  hasAgents: boolean
  highlightedIndex: number
  query: string
  onHighlight: (index: number) => void
  onSelect: (suggestion: MentionSuggestion) => void
}

/** The content of the '@' suggestion field: its head and the grouped listbox or a no-match line. */
export default function MentionSuggestionList({
  listboxId,
  suggestions,
  hasAgents,
  highlightedIndex,
  query,
  onHighlight,
  onSelect,
}: MentionSuggestionListProps) {
  return (
    <>
      {/* Mono eyebrow head, book icon, typed prefix in bold, and a
          type badge on the right - built to take agents as a second kind later. */}
      <Typography
        component="div"
        sx={{
          px: 1.5,
          py: 1,
          fontFamily: fontFamily.mono,
          fontSize: fontSize.label,
          letterSpacing: '0.08em',
          textTransform: 'uppercase',
          color: 'text.secondary',
          borderBottom: 1,
          borderColor: 'divider',
        }}
      >
        {hasAgents ? 'Wissen oder Agent wählen' : 'Suchbereich eingrenzen'}
      </Typography>
      {suggestions.length > 0 ? (
        <List
          id={listboxId}
          role="listbox"
          aria-label={hasAgents ? 'Suchbereich oder Agent' : 'Suchbereich'}
          dense
        >
          {mentionGroups(suggestions).map((group, groupIndex) => (
            <Box component="li" role="presentation" key={group.kind} sx={{ p: 0 }}>
              {/* With agents on offer each group gets a visible heading of its own. */}
              {hasAgents && (
                <Typography
                  id={`${listboxId}-${group.kind}`}
                  component="div"
                  sx={{
                    px: 1.5,
                    pt: 1,
                    pb: 0.5,
                    fontFamily: fontFamily.mono,
                    fontSize: fontSize.label,
                    letterSpacing: '0.08em',
                    textTransform: 'uppercase',
                    color: 'text.secondary',
                    ...(groupIndex > 0 ? { borderTop: 1, borderColor: 'divider' } : {}),
                  }}
                >
                  {group.kind === 'agent' ? 'Agenten' : 'Wissen'}
                </Typography>
              )}
              <Box
                component="ul"
                role="group"
                {...(hasAgents
                  ? { 'aria-labelledby': `${listboxId}-${group.kind}` }
                  : { 'aria-label': 'Wissen' })}
                sx={{ listStyle: 'none', m: 0, p: 0 }}
              >
                {group.items.map(({ suggestion, index }) => (
                  <MentionOption
                    key={mentionKey(suggestion)}
                    suggestion={suggestion}
                    optionId={`${listboxId}-option-${index}`}
                    highlighted={index === highlightedIndex}
                    query={query}
                    onHighlight={() => onHighlight(index)}
                    onSelect={() => onSelect(suggestion)}
                  />
                ))}
              </Box>
            </Box>
          ))}
        </List>
      ) : (
        <Typography variant="body2" sx={{ color: 'text.secondary', p: 1.5 }}>
          {hasAgents
            ? 'Keine passende Bibliothek und kein passender Agent in diesem Space'
            : 'Keine passende Bibliothek in diesem Space'}
        </Typography>
      )}
    </>
  )
}
