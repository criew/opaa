import { act, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/test-utils'
import PassageTableView from './PassageTableView'

const TABLE = {
  caption: 'Haushalt 2026',
  head: ['Position', 'Summe'],
  rows: [['Fassade', '12.400,00']],
}
const LOCATION = 'Blatt Berechnung · Zeilen 2–2'

/**
 * jsdom has no layout: the frame around the table reports `frameWidth`, the table `tableWidth`,
 * and the frame scrolls when the table is wider. The returned function restores the prototype.
 */
function stubWidths(widths: { frame: number; table: number }) {
  const isTable = (el: HTMLElement) => el.tagName === 'TABLE'
  const width = (el: HTMLElement) => (isTable(el) ? widths.table : widths.frame)
  const props: Record<string, PropertyDescriptor> = {
    clientWidth: {
      configurable: true,
      get(this: HTMLElement) {
        return width(this)
      },
    },
    scrollWidth: {
      configurable: true,
      get(this: HTMLElement) {
        return isTable(this) ? widths.table : Math.max(widths.frame, widths.table)
      },
    },
  }
  const originals = Object.keys(props).map(
    (key) => [key, Object.getOwnPropertyDescriptor(HTMLElement.prototype, key)] as const,
  )
  Object.defineProperties(HTMLElement.prototype, props)
  return () => {
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(HTMLElement.prototype, key, descriptor)
      else Reflect.deleteProperty(HTMLElement.prototype, key)
    }
  }
}

/** A ResizeObserver that records what it watches and reports a resize on demand. */
const observed: Element[] = []
let notify: (() => void) | null = null
class StubResizeObserver {
  constructor(callback: ResizeObserverCallback) {
    notify = () => callback([], this as unknown as ResizeObserver)
  }
  observe(target: Element) {
    observed.push(target)
  }
  unobserve() {}
  disconnect() {}
}

describe('PassageTableView', () => {
  let restore: (() => void) | null = null

  beforeEach(() => {
    observed.length = 0
    notify = null
    vi.stubGlobal('ResizeObserver', StubResizeObserver)
  })

  afterEach(() => {
    restore?.()
    restore = null
    vi.unstubAllGlobals()
  })

  it('shows head, rows and the table name as caption', () => {
    renderWithProviders(<PassageTableView table={TABLE} location={LOCATION} />)

    const table = screen.getByRole('table', { name: 'Haushalt 2026' })
    expect(table.querySelector('caption')).toHaveTextContent('Haushalt 2026')
    expect(screen.getByRole('columnheader', { name: 'Summe' })).toBeInTheDocument()
    expect(screen.getByRole('row', { name: 'Fassade 12.400,00' })).toBeInTheDocument()
  })

  it('is no region and takes no focus while the table fits the paper', () => {
    restore = stubWidths({ frame: 600, table: 400 })
    renderWithProviders(<PassageTableView table={TABLE} location={LOCATION} />)

    expect(screen.queryByRole('region')).not.toBeInTheDocument()
    expect(screen.getByRole('table').parentElement).not.toHaveAttribute('tabindex')
  })

  it('becomes a named, focusable region while the table is wider than the paper', () => {
    restore = stubWidths({ frame: 286, table: 382 })
    renderWithProviders(<PassageTableView table={TABLE} location={LOCATION} />)

    const region = screen.getByRole('region', { name: `Tabelle ${LOCATION}` })
    expect(region).toHaveAttribute('tabindex', '0')
    expect(region).toContainElement(screen.getByRole('table'))
  })

  it('watches frame and table and follows a change of width', () => {
    const widths = { frame: 600, table: 400 }
    restore = stubWidths(widths)
    renderWithProviders(<PassageTableView table={TABLE} location={LOCATION} />)
    const table = screen.getByRole('table')
    expect(observed).toEqual([table.parentElement, table])

    widths.table = 900
    act(() => notify?.())
    expect(screen.getByRole('region', { name: `Tabelle ${LOCATION}` })).toBeInTheDocument()

    widths.table = 400
    act(() => notify?.())
    expect(screen.queryByRole('region')).not.toBeInTheDocument()
  })
})
