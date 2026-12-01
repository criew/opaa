import { beforeEach, describe, expect, it, vi } from 'vitest'
import { http, HttpResponse } from 'msw'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ChatAttachment, LibraryListResponse } from '@/shared/api/types'
import { renderWithProviders } from '@/test/test-utils'
import { server } from '@/test/server'
import ConfirmHost from '@/shared/ui/feedback/ConfirmHost'
import { useLibraryStore } from '@/features/library'
import { listMyChatAttachments } from '../api/chatAttachmentApi'
import { seedMockChatAttachments } from '../mocks/chatAttachmentHandlers'
import MyChatAttachmentsSection from './MyChatAttachmentsSection'

const bound: ChatAttachment = {
  id: 'attachment-bound',
  spaceId: 'space-1',
  chatId: 'chat-1',
  chatTitle: 'Fristen im Bauantrag',
  fileName: 'Bescheid.pdf',
  sizeBytes: 2048,
  status: 'READY',
  mode: 'FULL_TEXT',
  createdAt: '2026-11-01T10:00:00Z',
}

const unbound: ChatAttachment = {
  id: 'attachment-unbound',
  spaceId: 'space-1',
  fileName: 'Entwurf.docx',
  sizeBytes: 1024,
  status: 'READY',
  createdAt: '2026-11-01T11:00:00Z',
  deletionDueAt: '2026-11-02T11:00:00Z',
}

function library(id: string, name: string, myRole: LibraryListResponse['myRole']) {
  return { id, name, myRole, sourceType: 'UPLOAD' } as LibraryListResponse
}

function renderSection() {
  return renderWithProviders(
    <>
      <MyChatAttachmentsSection />
      <ConfirmHost />
    </>,
  )
}

describe('MyChatAttachmentsSection', () => {
  beforeEach(() => {
    seedMockChatAttachments([unbound, bound])
    useLibraryStore.setState({
      libraries: [
        library('lib-edit', 'Bauakten', 'EDITOR'),
        library('lib-view', 'Nur lesen', 'VIEWER'),
      ],
      loadLibraries: async () => {},
      error: null,
    })
  })

  it('names the chat of a bound attachment and the deletion day of an unsent one', async () => {
    renderSection()

    expect(await screen.findByText('Bescheid.pdf')).toBeVisible()
    expect(screen.getByText(/im Chat „Fristen im Bauantrag“ · gelöscht mit dem Chat/)).toBeVisible()
    expect(screen.getByText(/noch nicht gesendet · wird am 02\.11\.2026 gelöscht/)).toBeVisible()
  })

  it('deletes an attachment after a confirmation', async () => {
    const user = userEvent.setup()
    renderSection()

    const row = (await screen.findByText('Entwurf.docx')).closest('li')!
    await user.click(within(row).getByRole('button', { name: 'Löschen' }))
    await user.click(await screen.findByRole('button', { name: 'Löschen', hidden: false }))

    await waitFor(() => expect(screen.queryByText('Entwurf.docx')).not.toBeInTheDocument())
    expect((await listMyChatAttachments()).map((entry) => entry.id)).toEqual(['attachment-bound'])
  })

  it('copies into a library only where the person may upload', async () => {
    const user = userEvent.setup()
    renderSection()

    const row = (await screen.findByText('Bescheid.pdf')).closest('li')!
    await user.click(within(row).getByRole('button', { name: 'In Bibliothek übernehmen' }))
    const dialog = await screen.findByRole('dialog', { name: 'In Bibliothek übernehmen' })
    await user.click(within(dialog).getByRole('combobox', { name: 'Bibliothek' }))

    expect(screen.getByRole('option', { name: 'Bauakten' })).toBeVisible()
    expect(screen.queryByRole('option', { name: 'Nur lesen' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('option', { name: 'Bauakten' }))
    await user.click(within(dialog).getByRole('button', { name: 'Übernehmen' }))

    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'In Bibliothek übernehmen' }),
      ).not.toBeInTheDocument(),
    )
  })
  describe('in eine neue Bibliothek', () => {
    const copied: string[] = []
    const createNewLibrary = vi.fn(async () => 'lib-new')

    function capabilities(held: string[]) {
      server.use(
        http.get('/api/v1/me/capabilities', () => HttpResponse.json({ capabilities: held })),
      )
    }

    beforeEach(() => {
      copied.length = 0
      createNewLibrary.mockClear()
      useLibraryStore.setState({ createNewLibrary })
      server.use(
        http.post('*/api/v1/chat-attachments/:id/library-copy', async ({ request }) => {
          copied.push(((await request.json()) as { libraryId: string }).libraryId)
          return HttpResponse.json({ id: 'doc-1' }, { status: 201 })
        }),
      )
    })

    async function openDialog() {
      const user = userEvent.setup()
      renderSection()
      const row = (await screen.findByText('Bescheid.pdf')).closest('li')!
      await user.click(within(row).getByRole('button', { name: 'In Bibliothek übernehmen' }))
      const dialog = await screen.findByRole('dialog', { name: 'In Bibliothek übernehmen' })
      return { user, dialog }
    }

    it('legt mit Anlegerecht eine neue Bibliothek für Uploads an und übernimmt die Datei dorthin', async () => {
      capabilities(['CREATE_LIBRARY'])
      const { user, dialog } = await openDialog()

      await user.click(await within(dialog).findByRole('radio', { name: 'Neue Bibliothek' }))
      await user.click(within(dialog).getByRole('button', { name: 'Übernehmen' }))
      expect(within(dialog).getByText('Bitte einen Namen eingeben.')).toBeInTheDocument()
      expect(createNewLibrary).not.toHaveBeenCalled()

      await user.type(within(dialog).getByLabelText('Name der neuen Bibliothek'), 'Bauanträge 2026')
      await user.click(within(dialog).getByRole('button', { name: 'Übernehmen' }))

      await waitFor(() =>
        expect(
          screen.queryByRole('dialog', { name: 'In Bibliothek übernehmen' }),
        ).not.toBeInTheDocument(),
      )
      expect(createNewLibrary).toHaveBeenCalledWith({
        name: 'Bauanträge 2026',
        sourceType: 'UPLOAD',
      })
      expect(copied).toEqual(['lib-new'])
    })

    it('bietet ohne beschreibbare Bibliothek gleich den Namen der neuen an', async () => {
      capabilities(['CREATE_LIBRARY'])
      useLibraryStore.setState({ libraries: [library('lib-view', 'Nur lesen', 'VIEWER')] })
      const { dialog } = await openDialog()

      expect(await within(dialog).findByLabelText('Name der neuen Bibliothek')).toBeInTheDocument()
      expect(within(dialog).queryByRole('radio')).not.toBeInTheDocument()
    })

    it('erklärt ohne Ziel und ohne Anlegerecht, warum es kein Ziel gibt', async () => {
      capabilities([])
      useLibraryStore.setState({ libraries: [library('lib-view', 'Nur lesen', 'VIEWER')] })
      const { dialog } = await openDialog()

      expect(
        await within(dialog).findByText(
          /keine Bibliothek für Uploads, in die Sie hochladen dürfen/,
        ),
      ).toBeInTheDocument()
      expect(within(dialog).getByText(/Bibliotheken für Uploads anlegen/)).toBeInTheDocument()
      expect(within(dialog).queryByRole('button', { name: 'Übernehmen' })).not.toBeInTheDocument()
      expect(within(dialog).queryByLabelText('Name der neuen Bibliothek')).not.toBeInTheDocument()
    })

    it('bietet ohne Anlegerecht keine neue Bibliothek an', async () => {
      capabilities([])
      const { dialog } = await openDialog()

      expect(await within(dialog).findByRole('combobox', { name: 'Bibliothek' })).toBeVisible()
      expect(
        within(dialog).queryByRole('radio', { name: 'Neue Bibliothek' }),
      ).not.toBeInTheDocument()
    })

    it('legt nach einem gescheiterten Übernehmen keine zweite Bibliothek an', async () => {
      capabilities(['CREATE_LIBRARY'])
      useLibraryStore.setState({ libraries: [] })
      let fail = true
      server.use(
        http.post('*/api/v1/chat-attachments/:id/library-copy', async ({ request }) => {
          if (fail) {
            fail = false
            return HttpResponse.json({ error: 'Speicher voll' }, { status: 507 })
          }
          copied.push(((await request.json()) as { libraryId: string }).libraryId)
          return HttpResponse.json({ id: 'doc-1' }, { status: 201 })
        }),
      )
      const { user, dialog } = await openDialog()

      await user.type(
        await within(dialog).findByLabelText('Name der neuen Bibliothek'),
        'Bauanträge 2026',
      )
      await user.click(within(dialog).getByRole('button', { name: 'Übernehmen' }))
      expect(await within(dialog).findByText(/Speicher voll/)).toBeInTheDocument()

      // the new library is the target now, even though the stubbed reload does not list it
      expect(within(dialog).getByRole('combobox', { name: 'Bibliothek' })).toHaveTextContent(
        'Bauanträge 2026',
      )
      await user.click(within(dialog).getByRole('button', { name: 'Übernehmen' }))

      await waitFor(() => expect(copied).toEqual(['lib-new']))
      expect(createNewLibrary).toHaveBeenCalledTimes(1)
    })

    it('meldet ohne Anlegerecht einen Ladefehler statt „kein Ziel“', async () => {
      capabilities([])
      useLibraryStore.setState({
        libraries: [],
        loadLibraries: async () => {
          useLibraryStore.setState({ error: 'Bibliotheken konnten nicht geladen werden.' })
        },
      })
      const { dialog } = await openDialog()

      expect(
        await within(dialog).findByText('Bibliotheken konnten nicht geladen werden.'),
      ).toBeInTheDocument()
      expect(
        within(dialog).queryByText(/keine Bibliothek für Uploads, in die Sie hochladen dürfen/),
      ).not.toBeInTheDocument()
      expect(within(dialog).queryByRole('button', { name: 'Übernehmen' })).not.toBeInTheDocument()
    })

    // regression guard for #3956: defaults and the empty hint wait for this opening's library list
    describe('solange die Bibliotheken noch laden', () => {
      function delayedLibraries(loaded: LibraryListResponse[]) {
        let finish = () => {}
        useLibraryStore.setState({
          libraries: [],
          loadLibraries: () =>
            new Promise<void>((resolve) => {
              finish = () => {
                useLibraryStore.setState({ libraries: loaded })
                resolve()
              }
            }),
        })
        return () => finish()
      }

      it('zeigt erst nach der Antwort Ziel und Auswahl, ohne vorher das Namensfeld', async () => {
        capabilities(['CREATE_LIBRARY'])
        const finish = delayedLibraries([library('lib-edit', 'Bauakten', 'EDITOR')])
        const { dialog } = await openDialog()

        await new Promise((resolve) => setTimeout(resolve, 50))
        expect(within(dialog).queryByLabelText('Name der neuen Bibliothek')).not.toBeInTheDocument()
        expect(within(dialog).queryByRole('radio')).not.toBeInTheDocument()
        expect(within(dialog).queryByRole('button', { name: 'Übernehmen' })).not.toBeInTheDocument()

        finish()
        const existing = await within(dialog).findByRole('radio', { name: 'Vorhandene Bibliothek' })
        expect(existing).toBeChecked()
        expect(existing).toHaveFocus()
        expect(within(dialog).getByRole('combobox', { name: 'Bibliothek' })).toBeVisible()
        expect(within(dialog).queryByLabelText('Name der neuen Bibliothek')).not.toBeInTheDocument()
      })

      it('meldet ohne Anlegerecht erst nach der Antwort, dass es kein Ziel gibt', async () => {
        capabilities([])
        const finish = delayedLibraries([library('lib-edit', 'Bauakten', 'EDITOR')])
        const { dialog } = await openDialog()

        await new Promise((resolve) => setTimeout(resolve, 50))
        expect(
          within(dialog).queryByText(/keine Bibliothek für Uploads, in die Sie hochladen dürfen/),
        ).not.toBeInTheDocument()

        finish()
        const select = await within(dialog).findByRole('combobox', { name: 'Bibliothek' })
        expect(select).toBeVisible()
        expect(select).toHaveFocus()
        expect(
          within(dialog).queryByText(/keine Bibliothek für Uploads, in die Sie hochladen dürfen/),
        ).not.toBeInTheDocument()
      })
    })
  })
})
