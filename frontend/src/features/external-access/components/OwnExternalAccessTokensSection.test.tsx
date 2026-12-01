import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { UserEvent } from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { server } from '@/test/server'
import {
  mockExternalAccessSettings,
  setMockExternalAccessSettings,
} from '../mocks/externalAccessHandlers'
import { answerConfirm, renderWithProviders, setMockAuthState } from '@/test/test-utils'
import { useAuthStore } from '@/shared/session/authStore'
import { markRecentLoginReturn } from '@/shared/session/recentLogin'
import { mockLocalAccount } from '@/shared/mocks/authFixtures'
import OwnExternalAccessTokensSection from './OwnExternalAccessTokensSection'
import CreateExternalAccessTokenDialog from './CreateExternalAccessTokenDialog'

function render() {
  return renderWithProviders(<OwnExternalAccessTokensSection />)
}

/** The button appears once the channel, the tokens and the selectable libraries are known. */
async function openCreateDialog(user: UserEvent) {
  const button = await screen.findByRole('button', { name: 'Token erzeugen' })
  expect(within(button).getByTestId('AddIcon')).toBeInTheDocument()
  await waitFor(() => expect(button).toBeEnabled())
  await user.click(button)
  return screen.findByRole('dialog', { name: 'Token erzeugen' })
}

/**
 * The own access tokens: the list including „zuletzt benutzt" and suspended selection,
 * the creation dialog with explanation and mandatory fields, the one-time display of the value
 * and the revocation. Checked through the interface the backend offers as well (MSW).
 */
describe('OwnExternalAccessTokensSection', () => {
  // The installation's shipped default is „aus"; for everything except the dedicated case
  // the channel is open, otherwise the issuance accepts nothing.
  beforeEach(() => {
    setMockExternalAccessSettings({ ...mockExternalAccessSettings, enabled: true })
  })

  it('zeigt die eigenen Tokens mit Präfix, Bibliotheken und dem Tag der letzten Nutzung', async () => {
    render()

    expect(await screen.findByText('Claude Code (Dienst-PC)')).toBeInTheDocument()
    expect(screen.getByText('opaa_pat_7f3a')).toBeInTheDocument()
    expect(screen.getAllByText('Rechtsquellen Soziales').length).toBeGreaterThan(0)
    expect(screen.getByText('17.09.2026')).toBeInTheDocument()
  })

  it('kennzeichnet eine ausgesetzte Bibliotheksauswahl, statt sie wegzulassen', async () => {
    render()

    await screen.findByText('Cursor (Dienst-PC)')
    expect(screen.getByText('Freigabe ausgesetzt')).toBeInTheDocument()
  })

  it('weist auf den bevorstehenden Ablauf hin', async () => {
    render()

    // The fixture „Cursor" expires in seven days, i.e. within the warning period.
    expect(await screen.findByText(/Läuft in \d+ Tagen ab/)).toBeInTheDocument()
  })

  // regression guard for #3955: a closed channel offers nothing to create; only revoking the existing tokens is left.
  it('bietet bei geschlossenem Kanal kein Anlegen an und lässt das Widerrufen stehen', async () => {
    setMockExternalAccessSettings({ ...mockExternalAccessSettings, enabled: false })
    render()

    expect(
      await screen.findByText(/Externe KI-Werkzeuge sind derzeit nicht zugelassen/),
    ).toBeInTheDocument()
    expect(screen.getAllByText('wirkt derzeit nicht').length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: 'Token erzeugen' })).not.toBeInTheDocument()
    expect(screen.queryByText(/ausgeschaltet/)).not.toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Weitere Aktionen für „Claude Code (Dienst-PC)“' }),
    ).toBeEnabled()
  })

  it('zeigt im Anlegedialog die Aufklärung und die Unveränderlichkeit der Auswahl', async () => {
    const user = userEvent.setup()
    render()

    const dialog = await openCreateDialog(user)

    expect(
      within(dialog).getByText(
        /verlassen mit diesem Token opaa und unterliegen der Protokollierung/,
      ),
    ).toBeInTheDocument()
    expect(
      within(dialog).getByText(
        /Zusage, dass opaa einzelne Abfragen nicht mitschreibt, gilt dort nicht/,
      ),
    ).toBeInTheDocument()
    expect(
      within(dialog).getByText(
        /Name, Bibliotheken und Ablauf dieses Tokens sieht auch die Systemverwaltung/,
      ),
    ).toBeInTheDocument()
    expect(within(dialog).getByText(/Auswahl lässt sich später nicht ändern/)).toBeInTheDocument()
  })

  it('bietet genau die lesbaren und freigegebenen Bibliotheken als Kacheln an', async () => {
    const user = userEvent.setup()
    render()

    const dialog = await openCreateDialog(user)
    const group = await within(dialog).findByRole('group', { name: 'Bibliotheken' })

    const tiles = await within(group).findAllByRole('checkbox')
    expect(tiles.map((tile) => tile.textContent)).toEqual([
      expect.stringContaining('Eigene Unterlagen'),
      expect.stringContaining('Rechtsquellen Soziales'),
      expect.stringContaining('Dienstanweisungen'),
    ])
    // Readable, but not released for external access: does not appear.
    expect(within(dialog).queryByText('Projektakte Phoenix')).not.toBeInTheDocument()
    for (const tile of tiles) {
      // The checkbox is named by the title; the end of the release is its description.
      expect(tile).toHaveAccessibleDescription(/Freigabe bis \d{2}\.\d{2}\.\d{4}/)
      expect(tile).toHaveAttribute('aria-checked', 'false')
    }
  })

  it('grenzt die Kacheln per Suche ein und behält die Auswahl über die Suche hinweg', async () => {
    const user = userEvent.setup()
    let sent: string[] | null = null
    server.use(
      http.post('*/api/v1/external-access/tokens', async ({ request }) => {
        sent = ((await request.json()) as { libraryIds: string[] }).libraryIds
        return HttpResponse.json({ message: 'stop' }, { status: 409 })
      }),
    )
    render()

    const dialog = await openCreateDialog(user)
    await user.click(await within(dialog).findByRole('checkbox', { name: /Eigene Unterlagen/ }))
    expect(within(dialog).getByText('1 ausgewählt')).toBeInTheDocument()

    await user.type(within(dialog).getByRole('searchbox', { name: 'Suchen' }), 'recht')

    expect(within(dialog).getAllByRole('checkbox')).toHaveLength(1)
    await user.click(within(dialog).getByRole('checkbox', { name: /Rechtsquellen Soziales/ }))
    expect(within(dialog).getByText('2 ausgewählt')).toBeInTheDocument()

    await user.type(within(dialog).getByRole('searchbox', { name: 'Suchen' }), 'xyz')
    expect(within(dialog).queryAllByRole('checkbox')).toHaveLength(0)
    expect(within(dialog).getByText(/Keine Bibliothek passt zur Suche/)).toBeInTheDocument()

    await user.clear(within(dialog).getByRole('searchbox', { name: 'Suchen' }))
    expect(within(dialog).getByRole('checkbox', { name: /Eigene Unterlagen/ })).toHaveAttribute(
      'aria-checked',
      'true',
    )

    // Submitted while the search hides the chosen "Eigene Unterlagen": it is still sent.
    await user.type(within(dialog).getByRole('searchbox', { name: 'Suchen' }), 'recht')
    expect(
      within(dialog).queryByRole('checkbox', { name: /Eigene Unterlagen/ }),
    ).not.toBeInTheDocument()
    await user.type(within(dialog).getByLabelText('Name / Zweck'), 'Claude Code (Notebook)')
    await user.click(within(dialog).getByRole('button', { name: 'Erzeugen' }))

    await waitFor(() => expect(sent).toHaveLength(2))
    expect(sent).toEqual(expect.arrayContaining(['library-mine', 'library-referat-50']))
  })

  describe('Filter der Auswahl', () => {
    const RELEASE = new Date(Date.now() + 300 * 86_400_000).toISOString()
    const offered = [
      {
        id: 'lib-own',
        name: 'Eigene Notizen',
        releaseExpiresAt: RELEASE,
        favorite: false,
      },
      {
        id: 'lib-fav-group',
        name: 'Rechtsquellen Soziales',
        releaseExpiresAt: RELEASE,
        favorite: true,
      },
      {
        id: 'lib-group',
        name: 'Dienstanweisungen',
        releaseExpiresAt: RELEASE,
        favorite: false,
      },
      {
        id: 'lib-fav',
        name: 'Vergaberecht',
        releaseExpiresAt: RELEASE,
        favorite: true,
      },
    ]

    beforeEach(() => {
      server.use(
        http.get('*/api/v1/external-access/eligible-libraries', () =>
          HttpResponse.json({ libraries: offered }),
        ),
      )
    })

    function tileNames(dialog: HTMLElement): string[] {
      return within(dialog)
        .queryAllByRole('checkbox')
        .map((tile) => within(tile).getAllByText(/./)[0].textContent ?? '')
    }

    it('zeigt mit „Favoriten“ nur die eigenen Favoriten', async () => {
      const user = userEvent.setup()
      render()
      const dialog = await openCreateDialog(user)
      await within(dialog).findByRole('checkbox', { name: /Eigene Notizen/ })

      const chip = within(dialog).getByRole('button', { name: 'Favoriten' })
      expect(chip).toHaveAttribute('aria-pressed', 'false')
      await user.click(chip)

      expect(chip).toHaveAttribute('aria-pressed', 'true')
      expect(tileNames(dialog)).toEqual(['Rechtsquellen Soziales', 'Vergaberecht'])
    })

    /** Clearing a star under „Favoriten" keeps the tile and the focus in place. */
    it('lässt eine Kachel unter „Favoriten“ stehen, wenn ihr Stern entfernt wird', async () => {
      const user = userEvent.setup()
      render()
      const dialog = await openCreateDialog(user)
      await within(dialog).findByRole('checkbox', { name: /Eigene Notizen/ })
      await user.click(within(dialog).getByRole('button', { name: 'Favoriten' }))

      const star = within(dialog).getByRole('button', {
        name: '„Vergaberecht“ aus den Favoriten entfernen',
      })
      await user.click(star)

      const unmarked = await within(dialog).findByRole('button', {
        name: '„Vergaberecht“ als Favorit markieren',
      })
      expect(unmarked).toHaveFocus()
      expect(tileNames(dialog)).toEqual(['Rechtsquellen Soziales', 'Vergaberecht'])
    })

    it('führt eine Filterzeile: Suche, Favoriten, Nur ausgewählte - ohne Gruppenfilter', async () => {
      const user = userEvent.setup()
      render()
      const dialog = await openCreateDialog(user)
      await within(dialog).findByRole('checkbox', { name: /Eigene Notizen/ })

      const search = within(dialog).getByRole('searchbox', { name: 'Suchen' })
      const favorites = within(dialog).getByRole('button', { name: 'Favoriten' })
      const selectedOnly = within(dialog).getByRole('button', { name: 'Nur ausgewählte' })
      expect(
        search.compareDocumentPosition(favorites) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
      expect(
        favorites.compareDocumentPosition(selectedOnly) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
      expect(
        within(dialog).queryByRole('button', { name: 'Aus meinen Gruppen' }),
      ).not.toBeInTheDocument()
    })

    it('kombiniert die Filter und meldet, wenn nichts mehr passt', async () => {
      const user = userEvent.setup()
      render()
      const dialog = await openCreateDialog(user)
      await within(dialog).findByRole('checkbox', { name: /Eigene Notizen/ })

      await user.click(within(dialog).getByRole('button', { name: 'Favoriten' }))
      expect(tileNames(dialog)).toEqual(['Rechtsquellen Soziales', 'Vergaberecht'])

      await user.type(within(dialog).getByRole('searchbox', { name: 'Suchen' }), 'eigene')
      expect(tileNames(dialog)).toEqual([])
      expect(
        within(dialog).getByText('Keine Bibliothek passt zur Suche und zu den Filtern.'),
      ).toBeInTheDocument()

      // The filter off again is "alle".
      await user.click(within(dialog).getByRole('button', { name: 'Favoriten' }))
      expect(within(dialog).getByRole('button', { name: 'Favoriten' })).toHaveAttribute(
        'aria-pressed',
        'false',
      )
      expect(tileNames(dialog)).toEqual(['Eigene Notizen'])
    })

    it('zeigt mit „Nur ausgewählte“ die Auswahl beim Einschalten; Abgewähltes bleibt bis dahin stehen', async () => {
      const user = userEvent.setup()
      let sent: string[] | null = null
      server.use(
        http.post('*/api/v1/external-access/tokens', async ({ request }) => {
          sent = ((await request.json()) as { libraryIds: string[] }).libraryIds
          return HttpResponse.json({ message: 'stop' }, { status: 409 })
        }),
      )
      render()
      const dialog = await openCreateDialog(user)
      await user.click(await within(dialog).findByRole('checkbox', { name: /Eigene Notizen/ }))
      await user.click(within(dialog).getByRole('checkbox', { name: /Vergaberecht/ }))

      await user.click(within(dialog).getByRole('button', { name: 'Nur ausgewählte' }))
      expect(tileNames(dialog)).toEqual(['Eigene Notizen', 'Vergaberecht'])
      expect(within(dialog).getByText('2 ausgewählt')).toBeInTheDocument()

      await user.click(within(dialog).getByRole('checkbox', { name: /Vergaberecht/ }))
      expect(within(dialog).getByText('1 ausgewählt')).toBeInTheDocument()
      // The filter holds the choice as it stood when switched on: the tile chosen away stays, so
      // the keyboard focus keeps its place.
      expect(within(dialog).getByRole('checkbox', { name: /Vergaberecht/ })).toHaveAttribute(
        'aria-checked',
        'false',
      )
      expect(tileNames(dialog)).toEqual(['Eigene Notizen', 'Vergaberecht'])

      await user.type(within(dialog).getByLabelText('Name / Zweck'), 'Claude Code (Notebook)')
      await user.click(within(dialog).getByRole('button', { name: 'Erzeugen' }))
      await waitFor(() => expect(sent).toEqual(['lib-own']))
    })
  })

  it('lässt das Formular ohne Namen und ohne Bibliothek nicht absenden und benennt das Feld', async () => {
    const user = userEvent.setup()
    render()

    const dialog = await openCreateDialog(user)
    await within(dialog).findByRole('checkbox', { name: /Eigene Unterlagen/ })

    await user.click(within(dialog).getByRole('button', { name: 'Erzeugen' }))

    expect(within(dialog).getByText(/Bitte geben Sie einen Namen an/)).toBeInTheDocument()
    expect(
      within(dialog).getByText('Bitte wählen Sie mindestens eine Bibliothek aus.'),
    ).toBeInTheDocument()
    // Nothing was created: the dialog is still open.
    expect(screen.getByRole('dialog', { name: 'Token erzeugen' })).toBeInTheDocument()
  })

  it('lässt das Formular ohne Ablaufdatum nicht absenden', async () => {
    const user = userEvent.setup()
    render()

    const dialog = await openCreateDialog(user)
    await user.type(within(dialog).getByLabelText('Name / Zweck'), 'Claude Code (Notebook)')
    await user.click(await within(dialog).findByRole('checkbox', { name: /Eigene Unterlagen/ }))
    await user.clear(within(dialog).getByLabelText('Läuft ab'))

    await user.click(within(dialog).getByRole('button', { name: 'Erzeugen' }))

    expect(within(dialog).getByText(/Bitte geben Sie ein Ablaufdatum an/)).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: 'Token erzeugt' })).not.toBeInTheDocument()
  })

  // regression guard for #3955: without a library to name there is no token to create.
  it('bietet ohne wählbare Bibliothek kein Anlegen an', async () => {
    let answered = false
    server.use(
      http.get('*/api/v1/external-access/eligible-libraries', () => {
        answered = true
        return HttpResponse.json({ libraries: [] })
      }),
    )
    render()

    expect(await screen.findByText('Claude Code (Dienst-PC)')).toBeInTheDocument()
    expect(answered).toBe(true)
    expect(screen.queryByRole('button', { name: 'Token erzeugen' })).not.toBeInTheDocument()
    // the description says why, and who decides
    expect(screen.getByText(/sprechen Sie diese Verwaltung an/)).toBeInTheDocument()
  })

  it('erklärt im Leerzustand des Dialogs, warum keine Bibliothek wählbar ist, und nennt die Ansprechstelle', async () => {
    server.use(
      http.get('*/api/v1/external-access/eligible-libraries', () =>
        HttpResponse.json({ libraries: [] }),
      ),
    )
    renderWithProviders(
      <CreateExternalAccessTokenDialog
        tokenMaxLifetimeDays={90}
        onClose={() => undefined}
        onCreated={() => undefined}
      />,
    )

    const dialog = await screen.findByRole('dialog', { name: 'Token erzeugen' })
    expect(
      await within(dialog).findByText(/nicht für externe KI-Werkzeuge freigegeben/),
    ).toBeInTheDocument()
    expect(within(dialog).getByText(/sprechen Sie diese Verwaltung an/)).toBeInTheDocument()
  })

  it('zeigt den Wert genau einmal und danach nicht mehr', async () => {
    const user = userEvent.setup()
    render()

    const dialog = await openCreateDialog(user)
    await user.type(within(dialog).getByLabelText('Name / Zweck'), 'Claude Code (Notebook)')
    await user.click(await within(dialog).findByRole('checkbox', { name: /Eigene Unterlagen/ }))
    await user.click(within(dialog).getByRole('button', { name: 'Erzeugen' }))

    const valueDialog = await screen.findByRole('dialog', { name: 'Token erzeugt' })
    expect(within(valueDialog).getByTestId('external-access-token-value')).toHaveTextContent(
      'opaa_pat_new1_geheimer_wert_nur_dieses_eine_mal',
    )
    expect(within(valueDialog).getByText(/wird nur jetzt angezeigt/)).toBeInTheDocument()
    // The setup hint carries the value - that is why it is here and nowhere else, and
    // only in the Claude Code command: the two JSON snippets refer to input or
    // an environment variable, so that the value does not end up in a shareable file.
    expect(
      within(valueDialog).getByText(/claude mcp add --scope user --transport http opaa/),
    ).toBeInTheDocument()
    expect(within(valueDialog).getByText(/\$\{input:opaa-token\}/)).toBeInTheDocument()
    expect(within(valueDialog).getByText(/\$\{env:OPAA_TOKEN\}/)).toBeInTheDocument()
    expect(
      within(valueDialog).getByText(
        /Ausführliche Anleitung im Handbuch, Kapitel Externe KI-Werkzeuge/,
      ),
    ).toBeInTheDocument()

    await user.click(within(valueDialog).getByRole('button', { name: 'Kopieren' }))
    expect(await navigator.clipboard.readText()).toBe(
      'opaa_pat_new1_geheimer_wert_nur_dieses_eine_mal',
    )

    await user.click(within(valueDialog).getByRole('button', { name: 'Schließen' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Token erzeugt' })).not.toBeInTheDocument(),
    )
    expect(
      screen.queryByText('opaa_pat_new1_geheimer_wert_nur_dieses_eine_mal'),
    ).not.toBeInTheDocument()
    expect(await screen.findByText('Claude Code (Notebook)')).toBeInTheDocument()
  })

  describe('frische Anmeldung beim Erzeugen', () => {
    const issuances = { count: 0, refuse: 0 }

    beforeEach(() => {
      issuances.count = 0
      issuances.refuse = 1
      setMockAuthState()
      useAuthStore.setState({ mode: 'oidc', sessionKind: 'local', token: 'old-token' })
      server.use(
        http.post('*/api/v1/external-access/tokens', () => {
          issuances.count += 1
          if (issuances.count <= issuances.refuse) {
            return HttpResponse.json(
              {
                code: 'RECENT_LOGIN_REQUIRED',
                reason: 'AUTH_TIME_TOO_OLD',
                message: 'Bitte bestätigen Sie Ihre Identität durch erneute Anmeldung.',
              },
              { status: 403 },
            )
          }
          // falls through to the regular handler, which issues the token
          return undefined
        }),
        http.post('*/api/v1/auth/local/reauthenticate', () =>
          HttpResponse.json({
            accessToken: 'recent-token',
            expiresInSeconds: 900,
            tokenType: 'Bearer',
          }),
        ),
      )
    })

    it('bestätigt die Anmeldung und erzeugt danach dasselbe Token ohne neue Eingabe', async () => {
      const user = userEvent.setup()
      render()

      const dialog = await openCreateDialog(user)
      await user.type(within(dialog).getByLabelText('Name / Zweck'), 'Claude Code (Notebook)')
      await user.click(await within(dialog).findByRole('checkbox', { name: /Eigene Unterlagen/ }))
      await user.click(within(dialog).getByRole('button', { name: 'Erzeugen' }))

      const confirm = await screen.findByRole('dialog', { name: 'Anmeldung bestätigen' })
      expect(within(confirm).getByText(/wirkt über diese Sitzung hinaus/)).toBeInTheDocument()
      await user.keyboard(`${mockLocalAccount.password}{Enter}`)

      expect(await screen.findByRole('dialog', { name: 'Token erzeugt' })).toBeInTheDocument()
      expect(issuances.count).toBe(2)
    })

    it('öffnet den Dialog nach der Anmeldung beim Anmeldedienst wieder und erklärt eine erneute Ablehnung', async () => {
      useAuthStore.setState({ sessionKind: 'oidc' })
      markRecentLoginReturn()
      const user = userEvent.setup()
      render()

      const dialog = await screen.findByRole('dialog', { name: 'Token erzeugen' })
      expect(within(dialog).getByText(/Ihre Anmeldung ist bestätigt/)).toBeInTheDocument()
      await user.type(within(dialog).getByLabelText('Name / Zweck'), 'Claude Code (Notebook)')
      await user.click(await within(dialog).findByRole('checkbox', { name: /Eigene Unterlagen/ }))
      await user.click(within(dialog).getByRole('button', { name: 'Erzeugen' }))

      expect(
        await within(dialog).findByText(
          /Ihr Anmeldedienst hat die erneute Anmeldung nicht bestätigt/,
        ),
      ).toBeInTheDocument()
      expect(screen.queryByRole('dialog', { name: 'Anmeldung bestätigen' })).not.toBeInTheDocument()
    })
  })

  it('widerruft ein Token erst nach der Rückfrage und nennt dort die Folge', async () => {
    const user = userEvent.setup()
    render()

    // Revoking is irreversible and therefore behind „⋯", never a button in the row.
    await user.click(
      await screen.findByRole('button', { name: 'Weitere Aktionen für „Claude Code (Dienst-PC)“' }),
    )
    await user.click(await screen.findByRole('menuitem', { name: 'Widerrufen' }))
    const confirmation = await screen.findByRole('dialog', {
      name: '„Claude Code (Dienst-PC)“ widerrufen?',
    })
    expect(within(confirmation).getByText(/verliert sofort den Zugriff/)).toBeInTheDocument()
    await answerConfirm(user, '„Claude Code (Dienst-PC)“ widerrufen?', 'Widerrufen')

    await waitFor(() => expect(screen.getByText('widerrufen')).toBeInTheDocument())
  })
})
