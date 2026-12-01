import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import useMediaQuery from '@mui/material/useMediaQuery'
import { alpha, keyframes } from '@mui/material/styles'
import visuallyHidden from '@mui/utils/visuallyHidden'
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined'
import { useLocation } from 'react-router'
import { useAuthStore } from '@/shared/session/authStore'
import type { Tip } from '@/shared/session/types'
import { iconSize, radius, shadow } from '@/shared/theme/tokens'
import {
  TIPS_WAIT_ATTRIBUTE,
  TIP_TRIGGER_ATTRIBUTE,
  TOUR_ANCHOR_ATTRIBUTE,
  findTourAnchor,
} from '@/shared/ui/a11y/tourAnchor'
import { onScreen, pickContextTip, type ContextTipDefinition } from './contextTips'
import { useQuickTourHintVisible } from './quickTourActions'
import { useQuickTourStore } from './quickTourStore'
import { seeTip, setTipsEnabled, useTipsActive } from './tipActions'
import { placeCard, sameRect, toCutout, type Rect } from './tourPlacement'

const CARD_WIDTH = 320
const GUTTER = 12
const RING_PAD = 4
const ARROW = 12
const TITLE_ID = 'context-tip-title'
const TEXT_ID = 'context-tip-text'
const NONE: readonly Tip[] = []
/** Input types that take no typed text; every other one (text, search, email, …) does. */
const NOT_TYPED = new Set([
  'button',
  'checkbox',
  'color',
  'file',
  'hidden',
  'image',
  'radio',
  'range',
  'reset',
  'submit',
])

const pulse = keyframes`
  0%, 100% { box-shadow: 0 0 0 4px var(--tip-glow); }
  50% { box-shadow: 0 0 0 9px var(--tip-glow); }
`

/**
 * No tip while the person types, while an answer is being written, or while a dialog, menu or
 * drawer is open: a tip is a side glance, never an interruption.
 */
function tipsMustWait(): boolean {
  if (document.querySelector(`[${TIPS_WAIT_ATTRIBUTE}]`)) return true
  if (document.querySelector('.MuiModal-root:not(.MuiModal-hidden)')) return true
  const active = document.activeElement
  if (active instanceof HTMLElement && active.isContentEditable) return true
  return (
    (active instanceof HTMLTextAreaElement ||
      (active instanceof HTMLInputElement && !NOT_TYPED.has(active.type))) &&
    active.value.length > 0
  )
}

/** The top of the element the card must stay above, when that element is on screen. */
function ceilingOf(definition: ContextTipDefinition): number | null {
  if (!definition.clearOf || !onScreen(definition.clearOf)) return null
  return findTourAnchor(definition.clearOf)?.getBoundingClientRect().top ?? null
}

type Side = 'left' | 'top' | 'bottom'

interface Placement {
  left: number
  top: number
  side: Side
  /** Offset of the arrow along the card's edge that faces the element. */
  arrow: number
}

function samePlacement(a: Placement | null, b: Placement | null): boolean {
  if (a === null || b === null) return a === b
  return a.left === b.left && a.top === b.top && a.side === b.side && a.arrow === b.arrow
}

function placeTip(
  ring: Rect,
  card: { width: number; height: number },
  ceiling: number | null,
): Placement {
  const { left, top } = placeCard(ring, card, ceiling, { gutter: GUTTER, pad: RING_PAD })
  const side: Side =
    left >= ring.left + ring.width ? 'left' : top >= ring.top + ring.height ? 'top' : 'bottom'
  const clamp = (value: number, size: number) => Math.min(Math.max(value, 16), size - 16)
  const arrow =
    side === 'left'
      ? clamp(ring.top + ring.height / 2 - top, card.height)
      : clamp(ring.left + ring.width / 2 - left, card.width)
  return { left, top, side, arrow }
}

/**
 * The context tips (style "weicher Spot"): a glowing ring around the element and a card beside it,
 * without a scrim and without taking the focus. The element stays clickable, and a click on it
 * settles the tip like "Verstanden"; "Keine Tipps mehr" switches tips off. One tip at a time, never
 * while the tour or its invitation is open.
 */
export default function ContextTip() {
  const active = useTipsActive()
  const tourOpen = useQuickTourStore((s) => s.open)
  const hintVisible = useQuickTourHintVisible()
  const seen = useAuthStore((s) => s.user?.seenTips) ?? NONE
  const isSystemAdmin = useAuthStore((s) => s.user?.systemRole === 'SYSTEM_ADMIN')
  const { pathname } = useLocation()
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const enabled = active && !tourOpen && !hintVisible

  const [picked, setPicked] = useState<ContextTipDefinition | null>(null)
  // Measured for one tip; a layout measured for another one is not used.
  const [layout, setLayout] = useState<{
    tip: Tip
    ring: Rect | null
    placement: Placement | null
  } | null>(null)
  const cardRef = useRef<HTMLDivElement>(null)

  // Decides which tip shows, anew whenever the page, the focus or a typed value changes.
  useEffect(() => {
    if (!enabled) return
    let frame = 0
    const evaluate = () => {
      frame = 0
      setPicked((previous) => {
        if (tipsMustWait()) return null
        const situation = { pathname, isSystemAdmin }
        if (
          previous &&
          !seen.includes(previous.tip) &&
          previous.relevant(situation) &&
          onScreen(previous.anchor)
        ) {
          return previous
        }
        return pickContextTip(seen, situation)
      })
    }
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(evaluate)
    }
    schedule()
    const observer = new MutationObserver(schedule)
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: [TIPS_WAIT_ATTRIBUTE, TIP_TRIGGER_ATTRIBUTE, 'class'],
    })
    window.addEventListener('resize', schedule)
    document.addEventListener('input', schedule, true)
    document.addEventListener('focusin', schedule)
    document.addEventListener('focusout', schedule)
    return () => {
      if (frame) window.cancelAnimationFrame(frame)
      observer.disconnect()
      window.removeEventListener('resize', schedule)
      document.removeEventListener('input', schedule, true)
      document.removeEventListener('focusin', schedule)
      document.removeEventListener('focusout', schedule)
    }
  }, [enabled, seen, pathname, isSystemAdmin])

  const current = enabled ? picked : null

  const text = useMemo(() => current?.text() ?? '', [current])

  const measure = useCallback(() => {
    if (!current) return
    const element = findTourAnchor(current.anchor)
    const ring = element ? toCutout(element.getBoundingClientRect(), RING_PAD) : null
    const card = cardRef.current
    const placement =
      ring && card
        ? placeTip(ring, { width: card.offsetWidth, height: card.offsetHeight }, ceilingOf(current))
        : null
    setLayout((previous) =>
      previous &&
      previous.tip === current.tip &&
      sameRect(previous.ring, ring) &&
      samePlacement(previous.placement, placement)
        ? previous
        : { tip: current.tip, ring, placement },
    )
  }, [current])

  // Follows the element while the tip shows: scrolling, resizing, a page that rearranges itself.
  useLayoutEffect(() => {
    if (!current) return
    let frame = window.requestAnimationFrame(measure)
    const remeasure = () => {
      window.cancelAnimationFrame(frame)
      frame = window.requestAnimationFrame(measure)
    }
    const observer = new MutationObserver(remeasure)
    observer.observe(document.body, { childList: true, subtree: true })
    window.addEventListener('resize', remeasure)
    window.addEventListener('scroll', remeasure, true)
    return () => {
      window.cancelAnimationFrame(frame)
      observer.disconnect()
      window.removeEventListener('resize', remeasure)
      window.removeEventListener('scroll', remeasure, true)
    }
  }, [current, measure])

  // A click on the element itself (a footnote mark opening the Belegfenster) settles the tip.
  useEffect(() => {
    if (!current) return
    const selector = `[${TOUR_ANCHOR_ATTRIBUTE}="${current.anchor}"]`
    const settle = (event: PointerEvent) => {
      if (event.target instanceof Element && event.target.closest(selector)) seeTip(current.tip)
    }
    document.addEventListener('pointerdown', settle, true)
    return () => document.removeEventListener('pointerdown', settle, true)
  }, [current])

  const ring = current && layout?.tip === current.tip ? layout.ring : null
  const placement = ring ? layout?.placement : null
  // The live region stays mounted, so a tip that appears is announced, not just inserted.
  const announcement = (
    <Box role="status" aria-live="polite" sx={visuallyHidden}>
      {current && ring ? `Tipp: ${current.title}. ${text}` : ''}
    </Box>
  )
  if (!current || !ring) return announcement

  const understood = () => seeTip(current.tip)
  const noMoreTips = () => {
    setTipsEnabled(false).catch(() => undefined)
  }

  return (
    <>
      <Box
        aria-hidden
        data-testid="context-tip-ring"
        sx={(theme) => ({
          '--tip-glow': alpha(theme.palette.primary.main, 0.22),
          position: 'fixed',
          left: 0,
          top: 0,
          width: ring.width,
          height: ring.height,
          transform: `translate(${ring.left}px, ${ring.top}px)`,
          borderRadius: `${radius.md}px`,
          outline: `2px solid ${theme.palette.primary.main}`,
          boxShadow: '0 0 0 4px var(--tip-glow)',
          animation: reducedMotion ? 'none' : `${pulse} 1.8s ease-in-out infinite`,
          pointerEvents: 'none',
          zIndex: theme.zIndex.appBar + 1,
        })}
      />
      <Box
        ref={cardRef}
        role="dialog"
        aria-modal="false"
        aria-labelledby={TITLE_ID}
        aria-describedby={TEXT_ID}
        onKeyDown={(event) => {
          if (event.key === 'Escape') understood()
        }}
        sx={(theme) => ({
          position: 'fixed',
          left: 0,
          top: 0,
          width: `min(${CARD_WIDTH}px, calc(100vw - ${2 * GUTTER}px))`,
          transform: placement ? `translate(${placement.left}px, ${placement.top}px)` : 'none',
          opacity: placement ? 1 : 0,
          bgcolor: 'background.paper',
          border: 1,
          borderColor: 'divider',
          borderRadius: `${radius.md}px`,
          boxShadow: shadow.overlay,
          px: 2,
          pt: 1.75,
          pb: 1.5,
          zIndex: theme.zIndex.appBar + 1,
        })}
      >
        {placement && (
          <Box
            aria-hidden
            sx={{
              position: 'absolute',
              width: ARROW,
              height: ARROW,
              bgcolor: 'background.paper',
              borderLeft: 1,
              borderTop: 1,
              borderColor: 'divider',
              ...(placement.side === 'left'
                ? {
                    left: -ARROW / 2 - 1,
                    top: placement.arrow - ARROW / 2,
                    transform: 'rotate(-45deg)',
                  }
                : placement.side === 'top'
                  ? {
                      top: -ARROW / 2 - 1,
                      left: placement.arrow - ARROW / 2,
                      transform: 'rotate(45deg)',
                    }
                  : {
                      bottom: -ARROW / 2 - 1,
                      left: placement.arrow - ARROW / 2,
                      transform: 'rotate(225deg)',
                    }),
            }}
          />
        )}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.75 }}>
          <InfoOutlinedIcon aria-hidden sx={{ fontSize: iconSize.sm, color: 'primary.main' }} />
          <Typography
            id={TITLE_ID}
            component="h2"
            variant="subtitle2"
            sx={{ fontWeight: 600, color: 'text.primary' }}
          >
            {current.title}
          </Typography>
        </Box>
        <Typography id={TEXT_ID} variant="body2" sx={{ color: 'text.secondary' }}>
          {text}
        </Typography>
        <Box
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 1,
            mt: 1.5,
          }}
        >
          <Button variant="text" size="small" onClick={noMoreTips}>
            Keine Tipps mehr
          </Button>
          <Button variant="contained" size="small" onClick={understood}>
            Verstanden
          </Button>
        </Box>
      </Box>
      {announcement}
    </>
  )
}
