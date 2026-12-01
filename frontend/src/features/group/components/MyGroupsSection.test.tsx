import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { answerConfirm, renderWithProviders } from '../../../test/test-utils'
import MyGroupsSection from './MyGroupsSection'
import { useAuthStore } from '@/shared/session/authStore'
import { useGroupStore } from '../stores/groupStore'
import type { Capability, GroupListResponse, GroupResponse } from '@/shared/api/types'

const {
  mockGetMyStewardedGroups,
  mockGetGroup,
  mockSetGroupRelease,
  mockSetGroupProtection,
  mockAppointGroupSteward,
  mockDismissGroupSteward,
  mockGetMyCapabilities,
  mockSetGroupDeactivation,
  mockGetGroupDeactivationPreview,
} = vi.hoisted(() => ({
  mockGetMyStewardedGroups: vi.fn(),
  mockGetGroup: vi.fn(),
  mockSetGroupRelease: vi.fn(),
  mockSetGroupProtection: vi.fn(),
  mockAppointGroupSteward: vi.fn(),
  mockDismissGroupSteward: vi.fn(),
  mockGetMyCapabilities: vi.fn(),
  mockSetGroupDeactivation: vi.fn(),
  mockGetGroupDeactivationPreview: vi.fn(),
}))

vi.mock('../api/groupApi', async () => {
  const actual = await vi.importActual<typeof import('../api/groupApi')>('../api/groupApi')
  return {
    ...actual,
    getMyStewardedGroups: mockGetMyStewardedGroups,
    getGroup: mockGetGroup,
    setGroupRelease: mockSetGroupRelease,
    setGroupProtection: mockSetGroupProtection,
    appointGroupSteward: mockAppointGroupSteward,
    dismissGroupSteward: mockDismissGroupSteward,
    setGroupDeactivation: mockSetGroupDeactivation,
    getGroupDeactivationPreview: mockGetGroupDeactivationPreview,
  }
})

vi.mock('@/shared/session/capabilityApi', async () => {
  const actual = await vi.importActual<typeof import('@/shared/session/capabilityApi')>(
    '@/shared/session/capabilityApi',
  )
  return {
    ...actual,
    getMyCapabilities: mockGetMyCapabilities,
  }
})

const OWN_USER_ID = 'user-self'

const group: GroupListResponse = {
  id: 'group-phoenix',
  name: 'Projektbeteiligte Phoenix',
  description: 'Ad hoc',
  kind: 'AD_HOC',
  externalId: null,
  origin: 'INTERNAL',
  state: 'NOT_RELEASED',
  provider: null,
  sourcePath: null,
  parentGroupId: null,
  memberCount: 1,
  dissolved: false,
  deactivated: false,
  releasedForUse: false,
  protectedGroup: false,
  stewards: [
    {
      userId: OWN_USER_ID,
      displayName: 'Rita Sachbearbeitung',
      appointedAt: '2026-03-01T10:00:00Z',
    },
  ],
  createdAt: '2026-03-01T10:00:00Z',
  updatedAt: '2026-03-01T10:00:00Z',
}

const details: GroupResponse = {
  ...group,
  members: [{ userId: 'u1', displayName: 'Alice', createdAt: '2026-03-01T10:00:00Z' }],
}

function withGroups(groups: GroupListResponse[], capabilities: Capability[]) {
  mockGetMyStewardedGroups.mockResolvedValue(groups)
  mockGetGroup.mockImplementation(async (groupId: string) =>
    groupId === details.id ? details : { ...details, id: groupId },
  )
  mockGetMyCapabilities.mockResolvedValue(capabilities)
  useAuthStore.setState({
    user: {
      id: OWN_USER_ID,
      email: 'rita@opaa.local',
      displayName: 'Rita Sachbearbeitung',
      systemRole: 'USER',
    },
  })
}

describe('MyGroupsSection', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useGroupStore.getState().reset()
  })

  it('lädt die eigenen Verantwortlichkeiten und zeigt ihren Freigabezustand', async () => {
    withGroups([group], ['CREATE_INTERNAL_GROUP'])

    renderWithProviders(<MyGroupsSection />, { withRouter: true })

    expect(await screen.findByText('Projektbeteiligte Phoenix')).toBeInTheDocument()
    expect(screen.getByText('nicht freigegeben')).toBeInTheDocument()
    await waitFor(() => expect(mockGetMyStewardedGroups).toHaveBeenCalled())
  })

  // regression guard for #3955: without the right „Interne Gruppen anlegen“ the settings offer no creation at all.
  it('bietet ohne Anlegerecht kein Anlegen an und meldet auch kein fehlendes Recht', async () => {
    withGroups([], ['CREATE_SPACE'])

    renderWithProviders(<MyGroupsSection />, { withRouter: true })

    expect(
      await screen.findByText('Noch keine Gruppen in Ihrer Verantwortung.'),
    ).toBeInTheDocument()
    await waitFor(() => expect(mockGetMyCapabilities).toHaveBeenCalled())
    expect(screen.queryByRole('button', { name: 'Gruppe anlegen' })).not.toBeInTheDocument()
    expect(screen.queryByText(/Ihnen fehlt das Anlegerecht/)).not.toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Verantwortung und Eigentum abgeben' }),
    ).toBeInTheDocument()
  })

  it('bietet das Anlegen an, wenn die eigenen Rechte nicht geladen werden konnten', async () => {
    withGroups([], [])
    mockGetMyCapabilities.mockRejectedValue(new Error('Netzwerkfehler'))

    renderWithProviders(<MyGroupsSection />, { withRouter: true })

    expect(
      (await screen.findAllByRole('button', { name: 'Gruppe anlegen' })).length,
    ).toBeGreaterThan(0)
  })

  // One verb and one form row for adding a person (guideline 5.1, 5.2); P28: no disabled submit.
  it('fügt Mitglieder mit „Hinzufügen“ hinzu und meldet eine fehlende Auswahl am Suchfeld', async () => {
    withGroups([group], ['CREATE_INTERNAL_GROUP'])
    renderWithProviders(<MyGroupsSection />, { withRouter: true })
    const user = userEvent.setup()

    await user.click(await screen.findByText('Projektbeteiligte Phoenix'))
    const add = await screen.findByRole('button', { name: 'Hinzufügen' })
    expect(add).toBeEnabled()
    expect(screen.queryByRole('button', { name: 'Mitglied hinzufügen' })).not.toBeInTheDocument()
    await user.click(add)

    const search = screen.getByRole('combobox', { name: 'Person suchen' })
    expect(search).toHaveAccessibleDescription('Bitte eine Person auswählen.')
    expect(search).toHaveFocus()
  })

  it('lässt „Als verantwortlich benennen“ ohne Auswahl aktiv und meldet sie am Suchfeld', async () => {
    withGroups([group], ['CREATE_INTERNAL_GROUP'])
    renderWithProviders(<MyGroupsSection />, { withRouter: true })
    const user = userEvent.setup()

    await user.click(await screen.findByText('Projektbeteiligte Phoenix'))
    const appoint = await screen.findByRole('button', { name: 'Als verantwortlich benennen' })
    expect(appoint).toBeEnabled()
    await user.click(appoint)

    const search = screen.getByRole('combobox', { name: 'Verantwortliche Person' })
    expect(search).toHaveAccessibleDescription('Bitte eine Person auswählen.')
    expect(mockAppointGroupSteward).not.toHaveBeenCalled()
  })

  it('gibt die Gruppe zur Verwendung frei', async () => {
    withGroups([group], ['CREATE_INTERNAL_GROUP'])
    mockSetGroupRelease.mockResolvedValue(details)
    renderWithProviders(<MyGroupsSection />, { withRouter: true })
    const user = userEvent.setup()

    await user.click(await screen.findByText('Projektbeteiligte Phoenix'))
    await user.click(await screen.findByRole('switch', { name: /zur verwendung freigeben/i }))

    await waitFor(() => expect(mockSetGroupRelease).toHaveBeenCalledWith('group-phoenix', true))
  })

  // Stewards deactivate their group themselves, after a quantified confirmation
  it('deaktiviert die Gruppe nach einer Rückfrage mit den Folgen', async () => {
    withGroups([group], ['CREATE_INTERNAL_GROUP'])
    mockGetGroupDeactivationPreview.mockResolvedValue({
      groupId: group.id,
      deactivated: false,
      assetGrants: 2,
      grantedAssets: 2,
      spaceMemberships: 0,
      spaces: 0,
      capabilities: 0,
      activeMembers: 5,
      blockedReason: null,
    })
    mockSetGroupDeactivation.mockResolvedValue({ ...details, deactivated: true })
    renderWithProviders(<MyGroupsSection />, { withRouter: true })
    const user = userEvent.setup()

    await user.click(await screen.findByText('Projektbeteiligte Phoenix'))
    await user.click(await screen.findByRole('button', { name: 'Deaktivieren' }))
    const dialog = await screen.findByRole('dialog', {
      name: '„Projektbeteiligte Phoenix“ deaktivieren?',
    })
    expect(dialog).toHaveTextContent('2 Freigaben an 2 Objekten ruhen für 5 aktive Konten.')
    await answerConfirm(user, '„Projektbeteiligte Phoenix“ deaktivieren?', 'Deaktivieren')

    await waitFor(() =>
      expect(mockSetGroupDeactivation).toHaveBeenCalledWith('group-phoenix', true),
    )
  })

  it('kennzeichnet eine deaktivierte Gruppe und bietet das Reaktivieren an', async () => {
    withGroups([{ ...group, deactivated: true, state: 'DEACTIVATED' }], ['CREATE_INTERNAL_GROUP'])
    renderWithProviders(<MyGroupsSection />, { withRouter: true })
    const user = userEvent.setup()

    expect(await screen.findByText('deaktiviert')).toBeInTheDocument()
    await user.click(screen.getByText('Projektbeteiligte Phoenix'))
    expect(await screen.findByRole('button', { name: 'Reaktivieren' })).toBeInTheDocument()
  })

  // The system administration decides about the protection (ADR-0036, Entscheidung 9) - stewards
  // see no switch for it.
  it('bietet Verantwortlichen keinen Schalter für den Schutz', async () => {
    withGroups([group], ['CREATE_INTERNAL_GROUP'])
    renderWithProviders(<MyGroupsSection />, { withRouter: true })
    const user = userEvent.setup()

    await user.click(await screen.findByText('Projektbeteiligte Phoenix'))
    await screen.findByRole('switch', { name: /zur verwendung freigeben/i })

    expect(screen.queryByRole('switch', { name: /geschützte gruppe/i })).not.toBeInTheDocument()
  })

  /**
   * ADR-0036, Entscheidung 4: the handover is a step of its own - first the successor, then
   * stepping down. As long as one is solely responsible, there is nothing to hand over.
   */
  it('lässt die Verantwortung erst abgeben, wenn eine zweite Person benannt ist', async () => {
    withGroups([group], ['CREATE_INTERNAL_GROUP'])
    renderWithProviders(<MyGroupsSection />, { withRouter: true })
    const user = userEvent.setup()

    await user.click(await screen.findByText('Projektbeteiligte Phoenix'))

    expect(await screen.findByRole('button', { name: /verantwortung abgeben/i })).toBeDisabled()
    expect(screen.getByText(/letzte verantwortliche person/i)).toBeInTheDocument()
  })

  it('gibt die Verantwortung nach Rückfrage ab, sobald eine Nachfolge benannt ist', async () => {
    const withSuccessor: GroupListResponse = {
      ...group,
      stewards: [
        ...group.stewards,
        { userId: 'user-next', displayName: 'Nachfolge', appointedAt: '2026-03-02T10:00:00Z' },
      ],
    }
    withGroups([withSuccessor], ['CREATE_INTERNAL_GROUP'])
    mockGetGroup.mockResolvedValue({ ...details, stewards: withSuccessor.stewards })
    mockDismissGroupSteward.mockResolvedValue(undefined)
    renderWithProviders(<MyGroupsSection />, { withRouter: true })
    const user = userEvent.setup()

    await user.click(await screen.findByText('Projektbeteiligte Phoenix'))
    await user.click(await screen.findByRole('button', { name: /verantwortung abgeben/i }))
    await answerConfirm(user, 'Verantwortung für „Projektbeteiligte Phoenix“ abgeben?', 'Abgeben')

    await waitFor(() =>
      expect(mockDismissGroupSteward).toHaveBeenCalledWith('group-phoenix', OWN_USER_ID),
    )
  })

  /**
   * GroupService#dismissSteward allows the system administration exactly what is denied to the
   * last steward themselves: a departing account must be removable
   * (group_stewards.user_id is RESTRICT). This way out was unreachable via the interface.
   */
  it('lässt die Systemverwaltung die letzte verantwortliche Person entlassen', async () => {
    withGroups([group], ['CREATE_INTERNAL_GROUP'])
    useAuthStore.setState({
      user: {
        id: 'user-admin',
        email: 'admin@opaa.local',
        displayName: 'Systemverwaltung',
        systemRole: 'SYSTEM_ADMIN',
      },
    })
    renderWithProviders(<MyGroupsSection />, { withRouter: true })
    const user = userEvent.setup()

    await user.click(await screen.findByText('Projektbeteiligte Phoenix'))

    expect(await screen.findByRole('button', { name: /entlassen/i })).toBeEnabled()
    expect(screen.getByText(/Als Systemverwaltung können Sie sie entlassen/)).toBeInTheDocument()
  })

  /**
   * After their own handover the person may no longer read the group; a reload of the details
   * answers 404. The successful action must not show an error banner for that.
   */
  it('meldet keinen Fehler, wenn die Gruppe nach der eigenen Abgabe nicht mehr lesbar ist', async () => {
    const withSuccessor: GroupListResponse = {
      ...group,
      stewards: [
        ...group.stewards,
        { userId: 'user-next', displayName: 'Nachfolge', appointedAt: '2026-03-02T10:00:00Z' },
      ],
    }
    withGroups([withSuccessor], ['CREATE_INTERNAL_GROUP'])
    mockGetGroup.mockResolvedValueOnce({ ...details, stewards: withSuccessor.stewards })
    mockGetMyStewardedGroups.mockResolvedValueOnce([withSuccessor]).mockResolvedValue([])
    mockDismissGroupSteward.mockResolvedValue(undefined)
    mockGetGroup.mockRejectedValue(new Error('Gruppe nicht gefunden'))
    renderWithProviders(<MyGroupsSection />, { withRouter: true })
    const user = userEvent.setup()

    await user.click(await screen.findByText('Projektbeteiligte Phoenix'))
    await user.click(await screen.findByRole('button', { name: /verantwortung abgeben/i }))
    await answerConfirm(user, 'Verantwortung für „Projektbeteiligte Phoenix“ abgeben?', 'Abgeben')

    expect(await screen.findByText(/Noch keine Gruppen in Ihrer Verantwortung/)).toBeInTheDocument()
    expect(screen.queryByText('Gruppe nicht gefunden')).not.toBeInTheDocument()
    expect(useGroupStore.getState().error).toBeNull()
  })

  // Whoever creates without a system role stays responsible and does not decide on protection.
  it('legt eine Gruppe an, ohne Schutzschalter und mit sich selbst als Verantwortlicher', async () => {
    withGroups([], ['CREATE_INTERNAL_GROUP'])
    renderWithProviders(<MyGroupsSection />, { withRouter: true })
    const user = userEvent.setup()

    // the head and the empty state both offer it once the right is known
    const [create] = await screen.findAllByRole('button', { name: 'Gruppe anlegen' })
    expect(within(create).getByTestId('AddIcon')).toBeInTheDocument()
    await user.click(create)
    const dialog = await screen.findByRole('dialog', { name: 'Gruppe anlegen' })

    expect(
      within(dialog).queryByRole('switch', { name: 'Geschützte Gruppe' }),
    ).not.toBeInTheDocument()
    expect(within(dialog).getByText('Rita Sachbearbeitung (Sie)')).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: /nicht benennen/ })).not.toBeInTheDocument()
  })

  it('zeigt einen leeren Zustand, wenn man für keine Gruppe verantwortlich ist', async () => {
    withGroups([], ['CREATE_INTERNAL_GROUP'])

    renderWithProviders(<MyGroupsSection />, { withRouter: true })

    expect(await screen.findByText(/Noch keine Gruppen in Ihrer Verantwortung/)).toBeInTheDocument()
  })
})
