import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { mockOidcProviders } from '@/features/identity-provider/mocks/identityProviderFixtures'
import { renderWithProviders } from '@/test/test-utils'
import DirectoryConnectorSection from './DirectoryConnectorSection'

function renderSection() {
  return renderWithProviders(
    <DirectoryConnectorSection provider={mockOidcProviders[0]} onChanged={async () => undefined} />,
  )
}

describe('DirectoryConnectorSection', () => {
  // regression guard for #3947: a bare password input after the client id let Chrome fill the
  // saved sign-in into both, so the form counted as changed and would send the sign-in password.
  it('asks for the secret through the secret field, out of reach of saved sign-ins', () => {
    renderSection()

    const secret = screen.getByLabelText('Geheimnis des Dienstkontos', { selector: 'input' })
    expect(secret).toHaveAttribute('type', 'password')
    expect(secret).toHaveAttribute('autocomplete', 'new-password')
    expect(
      screen.getByRole('button', { name: 'Geheimnis des Dienstkontos anzeigen' }),
    ).toBeInTheDocument()
  })

  it('names the stored secret for a test and asks it anew for a save', async () => {
    const user = userEvent.setup()
    renderSection()

    expect(
      screen.getByLabelText('Geheimnis des Dienstkontos', { selector: 'input' }),
    ).toHaveAccessibleDescription(
      'Leer lassen, um mit dem hinterlegten Geheimnis zu testen. Zum Speichern neu eingeben.',
    )
    await user.type(screen.getByLabelText('Dienstkonto (Client-ID)'), '-neu')
    await user.click(screen.getByRole('button', { name: 'Speichern' }))

    expect(
      screen.getByLabelText('Geheimnis des Dienstkontos', { selector: 'input' }),
    ).toHaveAccessibleDescription(/^Geheimnis fehlt/)
  })
})
