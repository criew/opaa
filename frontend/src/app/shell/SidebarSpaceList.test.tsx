import type { ReactNode } from 'react'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { http, HttpResponse } from 'msw'
import { renderWithProviders } from '@/test/test-utils'
import { server } from '@/test/server'
import { useUiStore } from '@/shared/stores/uiStore'
import type { SpaceListResponse } from '@/shared/api/types'
import SidebarSpaceList from './SidebarSpaceList'
import { Route, Routes, useLocation } from 'react-router'
import { SPACE_SEARCH_HANDOVER } from '@/features/space'

/** Stands in for the mobile drawer: MUI's modal closes on an Escape keydown bubbling to its root. */
function EscapeClosing({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  return (
    // eslint-disable-next-line jsx-a11y-x/no-static-element-interactions
    <div onKeyDown={(event) => event.key === 'Escape' && onClose()}>{children}</div>
  )
}

function LocationProbe() {
  const { pathname, state } = useLocation()
  return <output data-testid="location">{JSON.stringify({ pathname, state })}</output>
}

function space(
  id: string,
  name: string,
  extra: Partial<SpaceListResponse> = {},
): SpaceListResponse {
  return {
    id,
    name,
    description: null,
    isDefault: false,
    archived: false,
    memberCount: 1,
    memberships: { groupCount: 0, userCount: 1 },
    userRole: 'ADMIN',
    createdAt: '2026-03-01T10:00:00Z',
    updatedAt: '2026-03-01T10:00:00Z',
    ...extra,
  }
}

/** Nine spaces in list order: the personal one first, then Zeta down to Ruby. */
const SPACES = [
  space('space-personal', 'Privater Bereich', { isDefault: true }),
  space('space-zeta', 'Zeta'),
  space('space-ypsilon', 'Ypsilon'),
  space('space-xenon', 'Xenon'),
  space('space-wega', 'Wega'),
  space('space-vega', 'Vega'),
  space('space-uran', 'Uran'),
  space('space-tango', 'Tango'),
  space('space-old', 'Altakte', { archived: true }),
]

function renderList(activeSpaceId: string | null, spaces = SPACES) {
  return renderWithProviders(
    <SidebarSpaceList spaces={spaces} activeSpaceId={activeSpaceId} isLoading={false} />,
    { withRouter: true },
  )
}

function rowNames(): string[] {
  return within(screen.getByRole('list', { name: /^Spaces/ }))
    .getAllByRole('link')
    .map((link) => link.querySelector('.MuiListItemText-primary')?.textContent)
    .filter((name): name is string => name !== undefined && name !== null)
}

describe('SidebarSpaceList', () => {
  beforeEach(() => window.localStorage.clear())
  afterEach(() => useUiStore.setState({ collapsedSidebarSections: [] }))

  it('shows up to five spaces picked by recent use, ordered personal space first, then by name', () => {
    window.localStorage.setItem(
      'opaa.spaces.recent',
      JSON.stringify(['space-uran', 'space-tango', 'space-vega']),
    )
    renderList('space-uran')

    // Three recently used, filled up in list order with the personal space and Zeta.
    expect(rowNames()).toEqual(['Privater Bereich', 'Tango', 'Uran', 'Vega', 'Zeta'])
  })

  it('always includes the active space, even when it is not among the recent ones', () => {
    renderList('space-tango')

    const names = rowNames()
    expect(names).toHaveLength(5)
    expect(names).toContain('Tango')
    expect(screen.getByRole('link', { name: 'Tango' })).toHaveAttribute('aria-current', 'true')
    expect(screen.getByRole('link', { name: 'Zeta' })).not.toHaveAttribute('aria-current')
  })

  it('leads a row into a new chat of its space, an archived one to its overview', () => {
    window.localStorage.setItem('opaa.spaces.recent', JSON.stringify(['space-old']))
    renderList('space-personal')

    expect(screen.getByRole('link', { name: 'Zeta' })).toHaveAttribute(
      'href',
      '/spaces/space-zeta/chats/new',
    )
    // An archived space only appears when it was used recently, with its hint.
    const archived = screen.getByRole('link', { name: /^Altakte/ })
    expect(archived).toHaveAttribute('href', '/spaces/space-old')
    expect(archived).toHaveTextContent('archiviert')
  })

  it('gives each row a „⋯“ menu beside its link, with settings and renaming, and no gear', async () => {
    const user = userEvent.setup()
    renderList('space-personal')

    expect(screen.queryByRole('link', { name: /^Einstellungen von/ })).not.toBeInTheDocument()
    const trigger = screen.getByRole('button', { name: 'Weitere Aktionen für „Zeta“' })
    // Beside the row's link, never inside it.
    expect(screen.getByRole('link', { name: 'Zeta' })).not.toContainElement(trigger)
    await user.click(trigger)

    const menu = screen.getByRole('menu')
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map((item) => item.textContent),
    ).toEqual(['Umbenennen', 'Einstellungen'])
    expect(within(menu).getByRole('menuitem', { name: 'Einstellungen' })).toHaveAttribute(
      'href',
      '/spaces/space-zeta/settings/general',
    )
  })

  it('offers only what the person may do, and no menu without any right', async () => {
    const user = userEvent.setup()
    renderList('space-member', [
      space('space-member', 'Mitglied', { userRole: 'MEMBER' }),
      space('space-curator', 'Kuratiert', { userRole: 'CURATOR' }),
      space('space-archived', 'Ruhend', { archived: true }),
      space('space-none', 'Ohne Rolle', { userRole: undefined }),
    ])

    // Settings for every member (read-only below administrator), renaming for administrators.
    await user.click(screen.getByRole('button', { name: 'Weitere Aktionen für „Mitglied“' }))
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'Einstellungen',
    ])
    await user.keyboard('{Escape}')
    await user.click(screen.getByRole('button', { name: 'Weitere Aktionen für „Kuratiert“' }))
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'Einstellungen',
    ])
    await user.keyboard('{Escape}')
    expect(
      screen.queryByRole('button', { name: 'Weitere Aktionen für „Ohne Rolle“' }),
    ).not.toBeInTheDocument()
  })

  it('offers no renaming for an archived space', async () => {
    const user = userEvent.setup()
    window.localStorage.setItem('opaa.spaces.recent', JSON.stringify(['space-old']))
    renderList('space-personal')

    await user.click(screen.getByRole('button', { name: 'Weitere Aktionen für „Altakte“' }))
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'Einstellungen',
    ])
  })

  it('renames a space in its row: Enter saves the name and hands the focus back to „⋯“', async () => {
    const user = userEvent.setup()
    const sent: unknown[] = []
    server.use(
      http.put('/api/v1/spaces/:spaceId', async ({ params, request }) => {
        const body = (await request.json()) as Record<string, unknown>
        sent.push({ spaceId: params.spaceId, ...body })
        return HttpResponse.json({ id: params.spaceId, ...body })
      }),
    )
    renderList('space-personal', [
      space('space-personal', 'Privater Bereich', { isDefault: true }),
      space('space-zeta', 'Zeta', { description: 'Projekt Zeta' }),
    ])

    await user.click(screen.getByRole('button', { name: 'Weitere Aktionen für „Zeta“' }))
    await user.click(screen.getByRole('menuitem', { name: 'Umbenennen' }))
    const field = screen.getByRole('textbox', { name: 'Name des Space' })
    expect(field).toHaveFocus()
    expect(field).toHaveValue('Zeta')
    await user.clear(field)
    await user.type(field, '  Zeta neu {Enter}')

    await waitFor(() => expect(sent).toHaveLength(1))
    // The description is sent unchanged; cleanup and instruction are left out and stay as they are.
    expect(sent[0]).toEqual({
      spaceId: 'space-zeta',
      name: 'Zeta neu',
      description: 'Projekt Zeta',
    })
    expect(screen.queryByRole('textbox', { name: 'Name des Space' })).not.toBeInTheDocument()
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Weitere Aktionen für „Zeta“' })).toHaveFocus(),
    )
  })

  it('keeps a surrounding drawer open when Escape cancels the renaming', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    renderWithProviders(
      <EscapeClosing onClose={onClose}>
        <SidebarSpaceList spaces={SPACES} activeSpaceId="space-personal" isLoading={false} />
      </EscapeClosing>,
      { withRouter: true },
    )

    await user.click(screen.getByRole('button', { name: 'Weitere Aktionen für „Zeta“' }))
    await user.click(screen.getByRole('menuitem', { name: 'Umbenennen' }))
    await user.type(screen.getByRole('textbox', { name: 'Name des Space' }), 'xyz{Escape}')

    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Weitere Aktionen für „Zeta“' })).toHaveFocus()
  })

  it('discards the renaming with Escape and saves nothing for an empty name', async () => {
    const user = userEvent.setup()
    const sent: unknown[] = []
    server.use(
      http.put('/api/v1/spaces/:spaceId', async ({ request }) => {
        sent.push(await request.json())
        return HttpResponse.json({})
      }),
    )
    renderList('space-personal')

    await user.click(screen.getByRole('button', { name: 'Weitere Aktionen für „Zeta“' }))
    await user.click(screen.getByRole('menuitem', { name: 'Umbenennen' }))
    await user.type(screen.getByRole('textbox', { name: 'Name des Space' }), 'xyz{Escape}')
    expect(screen.getByRole('button', { name: 'Weitere Aktionen für „Zeta“' })).toHaveFocus()

    await user.click(screen.getByRole('button', { name: 'Weitere Aktionen für „Zeta“' }))
    await user.click(screen.getByRole('menuitem', { name: 'Umbenennen' }))
    await user.clear(screen.getByRole('textbox', { name: 'Name des Space' }))
    await user.keyboard('{Enter}')

    expect(sent).toEqual([])
    expect(screen.getByRole('link', { name: 'Zeta' })).toBeInTheDocument()
  })

  it('shows an archived space only when it was used recently', () => {
    renderList('space-personal')

    expect(screen.queryByRole('link', { name: /^Altakte/ })).not.toBeInTheDocument()
  })

  it('counts the rows of the revealed list in the head', () => {
    const { unmount } = renderList('space-personal')
    // The archived space is not among the rows, so not in the count either.
    expect(screen.getByRole('heading', { level: 2, name: 'Spaces 8' })).toBeInTheDocument()
    unmount()

    window.localStorage.setItem('opaa.spaces.recent', JSON.stringify(['space-old']))
    renderList('space-personal')
    expect(screen.getByRole('heading', { level: 2, name: 'Spaces 9' })).toBeInTheDocument()
  })

  it('reveals every space with „… weitere“ and folds back with „Weniger“', async () => {
    const user = userEvent.setup()
    renderList('space-personal')

    expect(rowNames()).toHaveLength(5)
    const toggle = screen.getByRole('button', { name: '3 weitere Spaces anzeigen' })
    expect(toggle).toHaveTextContent(/^3 weitere/)
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await user.click(toggle)

    expect(rowNames()).toEqual([
      'Privater Bereich',
      'Tango',
      'Uran',
      'Vega',
      'Wega',
      'Xenon',
      'Ypsilon',
      'Zeta',
    ])
    // One toggle: the focus stays on it while its name changes.
    expect(toggle).toHaveAccessibleName('Weniger anzeigen')
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(toggle).toHaveFocus()

    await user.click(toggle)
    expect(rowNames()).toHaveLength(5)
    expect(toggle).toHaveAccessibleName('3 weitere Spaces anzeigen')
  })

  it('names a single hidden space in the singular', () => {
    renderList('space-personal', SPACES.slice(0, 6))

    expect(screen.getByRole('button', { name: '1 weiteren Space anzeigen' })).toBeInTheDocument()
  })

  it('offers no toggle while every space fits', () => {
    renderList('space-personal', SPACES.slice(0, 5))

    expect(screen.queryByRole('button', { name: /weitere|Weniger/ })).not.toBeInTheDocument()
  })

  // The search, the settings or a link elsewhere change the active space as well: every change
  // folds the list, so the chats move up again.
  it('folds the list whenever the active space changes, not only on a click in it', async () => {
    const user = userEvent.setup()
    const { rerender } = renderList('space-personal')

    await user.click(screen.getByRole('button', { name: '3 weitere Spaces anzeigen' }))
    expect(rowNames()).toHaveLength(8)
    rerender(<SidebarSpaceList spaces={SPACES} activeSpaceId="space-tango" isLoading={false} />)

    expect(rowNames()).toHaveLength(5)
    expect(screen.getByRole('link', { name: 'Tango' })).toHaveAttribute('aria-current', 'true')
    expect(screen.getByRole('button', { name: /weitere Spaces anzeigen$/ })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
  })

  it('folds the list once a space is chosen from it, the chosen one shown and marked', async () => {
    const user = userEvent.setup()
    function ActiveFromRoute() {
      const { pathname } = useLocation()
      const activeSpaceId = /^\/spaces\/([^/]+)/.exec(pathname)?.[1] ?? 'space-personal'
      return <SidebarSpaceList spaces={SPACES} activeSpaceId={activeSpaceId} isLoading={false} />
    }
    renderWithProviders(
      <Routes>
        <Route path="*" element={<ActiveFromRoute />} />
      </Routes>,
      { withRouter: true },
    )

    await user.click(screen.getByRole('button', { name: '3 weitere Spaces anzeigen' }))
    await user.click(screen.getByRole('link', { name: 'Tango' }))

    expect(rowNames()).toHaveLength(5)
    expect(screen.getByRole('link', { name: 'Tango' })).toHaveAttribute('aria-current', 'true')
    expect(screen.getByRole('button', { name: /weitere Spaces anzeigen$/ })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
  })

  it('offers plus and search as icon buttons with name and tooltip', async () => {
    const user = userEvent.setup()
    renderList('space-personal')

    const create = screen.getByRole('link', { name: 'Neuer Space' })
    expect(create).toHaveAttribute('href', '/spaces/new')
    expect(create).not.toHaveTextContent(/Neu/)
    expect(
      screen.getByRole('link', { name: 'Alle Spaces anzeigen und durchsuchen' }),
    ).toHaveAttribute('href', '/spaces')

    await user.hover(create)
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Neuer Space')
  })

  it('opens the space search with the cursor handover, like the chat search', async () => {
    const user = userEvent.setup()
    renderWithProviders(
      <Routes>
        <Route
          path="*"
          element={
            <>
              <SidebarSpaceList spaces={SPACES} activeSpaceId="space-personal" isLoading={false} />
              <LocationProbe />
            </>
          }
        />
      </Routes>,
      { withRouter: true },
    )

    await user.click(screen.getByRole('link', { name: 'Alle Spaces anzeigen und durchsuchen' }))

    expect(screen.getByTestId('location')).toHaveTextContent(
      JSON.stringify({ pathname: '/spaces', state: SPACE_SEARCH_HANDOVER }),
    )
  })

  it('keeps the row of the active space visible while the spaces are folded', async () => {
    const user = userEvent.setup()
    renderList('space-tango')

    const toggle = screen.getByRole('button', { name: 'Spaces 8' })
    await user.click(toggle)

    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(rowNames()).toEqual(['Tango'])
    expect(useUiStore.getState().collapsedSidebarSections).toContain('spaces')
  })
})
