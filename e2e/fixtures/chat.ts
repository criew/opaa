import type { Locator, Page, Response } from '@playwright/test'
import { expect } from '@playwright/test'
import { headerCreateButton } from './pageHeader'

/**
 * Reusable building blocks for scenarios that drive the chat UI (test(e2e) #424, #529). Extracted
 * out of knowledge-libraries.spec.ts, whose scenarios needed the exact same "reach a clean chat,
 * ask a question, assert on the cited sources" and "create/share a library" steps that #529's
 * space-chats.spec.ts now also needs - kept here once instead of duplicated across both spec
 * files.
 */

/**
 * Starts an empty, not-yet-persisted chat in the user's default space via the global `/chat`
 * entry point, which always lands on ".../chats/new", and waits for the chat input to be ready.
 *
 * Chats are persisted server-side and keyed per user, not per browser session: a fresh Playwright
 * context (a new browser context per fixture, see fixtures/auth.ts) still talks to the same
 * backend account and therefore sees every chat an earlier scenario left behind. Assertions that
 * scope page-wide (e.g. "exactly one source card is cited") are only correct on a chat that holds
 * exactly the one turn just asked; every scenario that needs that must start here first, rather
 * than assume chat state left over from an earlier scenario or run.
 *
 * Waits for the input, not just for the URL: ChatPage can still be showing its spinner in the
 * moment the empty chat has not rendered yet, and the input is what askQuestion below needs.
 */
export async function startFreshChat(page: Page): Promise<void> {
  await page.goto('/chat')
  await page.waitForURL(/\/spaces\/[^/]+\/chats\/new$/)
  await expect(page.getByRole('textbox', { name: 'Nachricht eingeben' })).toBeVisible()
}

/**
 * Starts a further empty chat in the space currently open, via the sidebar's plus "Neuer Chat" -
 * the in-app path out of an existing chat, as opposed to {@link startFreshChat}'s entry via
 * `/chat`. Waits for the draft's URL and its ready input, same as startFreshChat.
 */
export async function startAnotherChatViaSidebar(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Neuer Chat', exact: true }).click()
  await page.waitForURL(/\/spaces\/[^/]+\/chats\/new$/)
  await expect(page.getByRole('textbox', { name: 'Nachricht eingeben' })).toBeVisible()
}

/**
 * Empties the chat's search-scope chip bar, which is what "ohne Wissensbasis" means:
 * @Space-Wissen is a chip like any other and is removed the same way a reference chip is (the
 * accessible name sits on the chip root, not on its aria-hidden delete icon). Call before the
 * first question of a chat - the scope is the chat's own sticky setting from then on.
 */
export async function clearSearchScope(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Referenz Space-Wissen entfernen' }).press('Backspace')
  await expect(page.getByText('Antwortet ohne Dokumente.')).toBeVisible()
}

/** The path the chat sends a question to: the answer arrives there as an event stream. */
export const CHAT_ANSWER_PATH = '/api/v1/query/stream'

/** Whether a response is the chat's answer to a question (see {@link CHAT_ANSWER_PATH}). */
export function isChatAnswer(response: Response): boolean {
  return (
    response.request().method() === 'POST' &&
    new URL(response.url()).pathname === CHAT_ANSWER_PATH
  )
}

/**
 * The id of the chat on screen, once the first answer has persisted it and the URL has left
 * `/chats/new`. Read from the URL, not the response: Chromium hands out no body of a streamed
 * response the page has read itself.
 */
export async function shownChatId(page: Page): Promise<string> {
  await page.waitForURL(/\/spaces\/[^/]+\/chats\/(?!new$)[^/]+$/)
  return new URL(page.url()).pathname.split('/').pop()!
}

/**
 * Waits until the chat no longer waits for an answer: neither "Denkt nach …" nor the provisional
 * answer is shown. Only meaningful once the question has been sent.
 */
export async function expectAnswerSettled(page: Page): Promise<void> {
  await expect(page.getByText('Denkt nach …')).toHaveCount(0)
  await expect(page.getByTestId('provisional-answer')).toHaveCount(0)
}

/** Fills the chat input and sends it, waiting for it to be visible first (see startFreshChat). */
export async function askQuestion(page: Page, question: string): Promise<void> {
  const input = page.getByRole('textbox', { name: 'Nachricht eingeben' })
  await expect(input).toBeVisible()
  await input.fill(question)
  await page.getByRole('button', { name: 'Senden' }).click()
}

/**
 * The sidebar's chat list entries, as their three-dot "Weitere Aktionen für „…"" menu triggers
 * (ChatList.tsx, #658) - each present exactly once per chat regardless of what that chat is
 * currently titled. Only within the "Chats" navigation: the space rows above it carry the same
 * trigger. They fade in on hover/focus, but only via opacity, which Playwright's
 * visibility model (and getAttribute) deliberately ignores. A Locator, not a
 * resolved count, so callers can use Playwright's own auto-retrying `expect(...).toHaveCount(...)`
 * instead of racing the sidebar's React re-render with a one-shot `.count()`.
 *
 * Needed because the backend replaces a chat's question-derived title with an LLM-generated
 * one asynchronously, and the deterministic KI stub used in this suite (ai-stub/server.mjs) answers
 * every title-generation prompt with the exact same fixed text - its title-generation prompt
 * carries no citation markers for the stub's citation-echoing logic to key off, so it always falls
 * back to the stub's one fixed "no-context" answer. Two chats therefore reliably end up sharing the
 * identical title text once generation completes, making that text useless as a per-chat anchor in
 * the sidebar - counting entries (this) and checking the topmost one is actually named
 * (expectTopSidebarChatToBeNamed below) replace what used to be exact title-text assertions.
 */
export function chatSidebarEntries(page: Page): Locator {
  return page
    .getByRole('navigation', { name: 'Chats' })
    .getByRole('button', { name: /^Weitere Aktionen für/ })
}

/**
 * The sidebar entry of the chat whose page is at chatUrl, keyed on the chat id (ChatList.tsx
 * `chat-entry-<id>`) - unlike a count of {@link chatSidebarEntries}, unaffected by how many chats
 * earlier scenarios left behind and by "Zuletzt verwendet" showing only its first page.
 */
export function sidebarChatEntry(page: Page, chatUrl: string): Locator {
  const chatId = new URL(chatUrl).pathname.split('/').pop()
  return page.getByRole('navigation', { name: 'Chats' }).getByTestId(`chat-entry-${chatId}`)
}

/**
 * Asserts the sidebar's most recently used chat (topmost in the "Zuletzt verwendet" group - pinned chats sit
 * above it in their own group, see ChatList.tsx) has a real title - present and not the
 * "Unbenannter Chat" fallback ChatList.tsx renders for a still-empty one. Used in place of asserting the exact (LLM-generated, and per chatSidebarEntries'
 * Javadoc not reliably unique across chats) title text: this only proves *some* title reached the
 * sidebar for whichever chat was most recently interacted with, which - directly after that
 * interaction, with nothing else touching any other chat in between (this suite runs with a single
 * Playwright worker, see playwright.config.ts) - is unambiguously the chat under test.
 */
export async function expectTopSidebarChatToBeNamed(page: Page): Promise<void> {
  const ariaLabel = await page
    .getByRole('navigation', { name: 'Chats' })
    .getByRole('list', { name: 'Zuletzt verwendet' })
    .getByRole('button', { name: /^Weitere Aktionen für/ })
    .first()
    .getAttribute('aria-label')
  expect(ariaLabel).toBeTruthy()
  expect(ariaLabel).not.toContain('Unbenannter Chat')
}

/**
 * Opens the Belegfenster behind the page's last "Belege anzeigen" and hands the drawer to
 * `check`, closing it again afterwards so the chat is back in its normal state. The sources of an
 * answer live only there - under the answer stands just that button.
 *
 * Contract: "last" is the newest answer only in a chat with exactly one answered question - an
 * earlier answer's button would already be visible while a new one is still pending. Every caller
 * asks a single question in a fresh chat; the answer arrives complete, sources included, so there
 * is no half-rendered answer to race.
 */
async function withLatestEvidence(page: Page, check: (drawer: Locator) => Promise<void>) {
  const showEvidence = page.getByRole('button', { name: 'Belege anzeigen' }).last()
  await expect(showEvidence).toBeVisible({ timeout: 15_000 })
  await showEvidence.click()
  const drawer = page.getByRole('dialog', { name: 'Belege dieser Antwort' })
  await expect(drawer).toBeVisible()
  await check(drawer)
  await page.keyboard.press('Escape')
  await expect(drawer).toBeHidden()
}

/** The Belegfenster row of one source (`evidence-doc`, SourceEvidenceDrawer.tsx). */
function evidenceRow(drawer: Locator, fileName: string): Locator {
  return drawer.getByTestId('evidence-doc').filter({ hasText: fileName })
}

/**
 * Unfolds the checked but uncited sources, which the Belegfenster keeps behind the disclosure
 * "Nicht zitierte anzeigen". Whether the answer has any comes from the count line next to
 * "Belege anzeigen" ("k weitere geprüft" / "k geprüft, keine zitiert"), so a renamed or missing
 * disclosure fails here instead of silently leaving the uncited rows folded away.
 */
export async function showUncitedEvidence(page: Page, drawer: Locator): Promise<void> {
  const summary = await page.getByTestId('evidence-summary').last().textContent()
  if (!summary?.includes('geprüft')) return
  const toggle = drawer.getByRole('button', { name: 'Nicht zitierte anzeigen' })
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
}

/** Waits for the answer to carry Belege and asserts fileName among them, cited. */
export async function expectCitedSource(page: Page, fileName: string): Promise<void> {
  await withLatestEvidence(page, async (drawer) => {
    await expect(evidenceRow(drawer, fileName)).toHaveAttribute('data-cited', 'true')
  })
}

/**
 * Waits for the answer to cite *some* source, without pinning down which file. For scenarios whose
 * point is the chat mechanism itself (an answer with sources exists, and survives a reload) rather
 * than which library the default @Space-Wissen search actually reached: that search runs
 * topK over everything assigned to the space, which by the time a given scenario runs also holds
 * whatever earlier scenarios assigned (same fixed ai-stub embedding for every chunk, see
 * ai-stub/server.mjs) - a specific document can legitimately fall out of the top results as that
 * set grows, without anything actually being broken. Scenarios that need to prove *which* library
 * a search reached still use expectCitedSource/expectCitedExclusively with an explicit
 * @-reference, which replaces @Space-Wissen and scopes the search deterministically.
 */
export async function expectAnyCitedSource(page: Page): Promise<void> {
  await withLatestEvidence(page, async (drawer) => {
    const citedRow = drawer.locator('[data-testid="evidence-doc"][data-cited="true"]').first()
    await expect(citedRow).toBeVisible()
  })
}

// Not "no source at all": a plain absence check would pass just as happily before the answer has
// even come back as after it confirmed exclusion. Asserting a real found-vs-excluded split closes
// that gap.
export async function expectCitedExclusively(
  page: Page,
  citedFileName: string,
  excludedFileName: string,
): Promise<void> {
  await withLatestEvidence(page, async (drawer) => {
    await expect(evidenceRow(drawer, citedFileName)).toHaveAttribute('data-cited', 'true')
    // Absent among the uncited sources too, not only folded away.
    await showUncitedEvidence(page, drawer)
    await expect(evidenceRow(drawer, excludedFileName)).toHaveCount(0)
  })
}

// The catalog's first page decides whether a library is shown at all - waiting for the concrete
// response instead of a fixed delay avoids racing it (see e2e/README.md
// "Serialisierungs-Konvention" on not hanging scenarios on wall-clock time).
export async function gotoLibraries(page: Page): Promise<void> {
  await Promise.all([
    page.waitForResponse((response) => {
      if (response.request().method() !== 'GET') return false
      const url = new URL(response.url())
      return (
        url.pathname === '/api/v1/catalog' && url.searchParams.get('type') === 'KNOWLEDGE_LIBRARY'
      )
    }),
    page.goto('/catalog?type=knowledge'),
  ])
}

/**
 * Opens the catalog narrowed to knowledge libraries and searches `query` there. Presence and
 * absence checks go through the search: the catalog pages its result, so a name beyond the first
 * page would otherwise be missing from the screen whether or not the person may read it.
 */
export async function searchLibraries(page: Page, query: string): Promise<void> {
  await gotoLibraries(page)
  await Promise.all([
    page.waitForResponse((response) => {
      if (response.request().method() !== 'GET') return false
      const url = new URL(response.url())
      return url.pathname === '/api/v1/catalog' && url.searchParams.get('q') === query
    }),
    page.getByRole('searchbox', { name: 'Suchen' }).fill(query),
  ])
}

/**
 * The rendered empty result of this very search - without it, an absent entry would also pass
 * before the result is on the page. The visible state says only „Keine Treffer." (guidelines
 * 5.7); which search it answers is in the result announcement of the live region.
 */
export async function expectNoCatalogMatch(page: Page, query: string): Promise<void> {
  const announcement = `Kein Eintrag passt zu „${query}“.`
  await expect(page.getByRole('status').filter({ hasText: announcement })).toHaveText(announcement)
  await expect(page.getByText('Keine Treffer.', { exact: true })).toBeVisible()
}

/**
 * Opens a library's detail page from the catalog. The name is searched first: the catalog pages
 * its result, and a library beyond the first page would otherwise not be on screen.
 */
export async function gotoLibraryDetail(page: Page, libraryName: string): Promise<void> {
  await Promise.all([
    page.waitForResponse((response) => {
      if (response.request().method() !== 'GET') return false
      const url = new URL(response.url())
      return url.pathname === '/api/v1/catalog' && url.searchParams.get('q') === libraryName
    }),
    page.getByRole('searchbox', { name: 'Suchen' }).fill(libraryName),
  ])
  await Promise.all([
    page.waitForURL(/\/libraries\/[^/]+$/),
    page.getByText(libraryName, { exact: true }).click(),
  ])
  await expect(page.getByRole('heading', { name: libraryName })).toBeVisible()
}

/**
 * Starts the knowledge-library wizard the way a person does: "Neuer Katalogeintrag" in the
 * catalog, the type choice "Wissen", "Weiter" (ADR-0039, Entscheidung 1). Resolves only once the
 * wizard has rendered: the URL changes before the wizard's lazily loaded chunk arrives, and until
 * then the catalog page with its own "Weiter" button stays on screen - and the source-type tiles
 * have loaded, since "Weiter" is never disabled and is a no-op until then.
 */
export async function openNewLibraryWizard(page: Page): Promise<void> {
  await page.goto('/catalog')
  await headerCreateButton(page, 'Neuer Katalogeintrag').click()
  await page.getByRole('radio', { name: /^Wissen/ }).click()
  await Promise.all([
    page.waitForURL(/\/libraries\/new$/),
    page.getByRole('button', { name: 'Weiter', exact: true }).click(),
  ])
  await expect(
    page.getByRole('heading', { level: 1, name: 'Neue Wissensbibliothek' }),
  ).toBeAttached()
  await expect(page.getByRole('radiogroup', { name: 'Quellart wählen' })).toBeVisible()
}

/** Step „Stammdaten“ of the library wizard, after „Quellart“: name the library and go on. */
export async function nameNewLibrary(page: Page, name: string): Promise<void> {
  await expect(page.getByRole('heading', { level: 2, name: 'Stammdaten' })).toBeVisible()
  await page.getByLabel('Name', { exact: true }).fill(name)
  await page.getByRole('button', { name: 'Weiter', exact: true }).click()
}

/**
 * The last two moves of the creation wizard: „Weiter“ into the step „Prüfen“, then „Anlegen“.
 * Resolves on the new library's detail page - the wizard navigates straight there, and itself
 * lives at /libraries/new, hence the lookahead.
 */
export async function createFromReview(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Weiter', exact: true }).click()
  await expect(page.getByRole('heading', { level: 2, name: 'Prüfen' })).toBeAttached()
  await Promise.all([
    page.waitForURL(/\/libraries\/(?!new$)[^/]+$/),
    page.getByRole('button', { name: 'Anlegen', exact: true }).click(),
  ])
}

/**
 * The visible state word "Indiziert" of every indexed document row on a library's detail page.
 * Each row carries the word twice, for narrow and for wide screens, so only the visible one counts;
 * exact, because other texts on the page contain the word as a substring.
 */
export function indexedDocumentStates(page: Page): Locator {
  return page.getByText('Indiziert', { exact: true }).filter({ visible: true })
}

/**
 * Creates a fresh UPLOAD library named libraryName for the acting user and uploads documentPath
 * (whose file name is documentName) into it, waiting for indexing to finish.
 */
export async function createLibraryWithDocument(
  page: Page,
  libraryName: string,
  documentPath: string,
  documentName: string,
): Promise<void> {
  await createLibraryWithDocuments(page, libraryName, [
    { path: documentPath, name: documentName },
  ])
}

/**
 * Creates a fresh UPLOAD library named libraryName for the acting user and uploads every one of
 * documents in a single {@link https://playwright.dev/docs/api/class-locator#locator-set-input-files
 * setInputFiles} call (the upload zone's file input carries the `multiple` attribute, see
 * LibraryDetailPage.tsx), waiting for every one of them to reach "indiziert" - the multi-format
 * upload scenario needs several distinct formats accepted and indexed side by side, not
 * one file at a time the way {@link createLibraryWithDocument} exercises everywhere else.
 */
export async function createLibraryWithDocuments(
  page: Page,
  libraryName: string,
  documents: { path: string; name: string }[],
  // #1218 (ADR-0022): an uploaded mail's attachments become their own indexed document rows, so a
  // caller uploading an .eml expects more "Indiziert" chips than files it uploaded - it passes the
  // full expected row count here; every other caller keeps the one-chip-per-upload default.
  expectedIndexedCount: number = documents.length,
): Promise<void> {
  await openNewLibraryWizard(page)
  // Schrittfolge „Quellart · Stammdaten · Freigaben · Prüfen" - Upload ist vorausgewählt und hat
  // keinen Schritt „Quelle".
  await page.getByRole('button', { name: 'Weiter', exact: true }).click()
  await page.getByLabel('Name').fill(libraryName)
  await page.getByRole('button', { name: 'Weiter', exact: true }).click()
  await createFromReview(page)
  await expect(page.getByRole('heading', { name: libraryName })).toBeVisible()

  await page
    .getByLabel('Dateien auswählen')
    .setInputFiles(documents.map((document) => document.path))
  for (const { name } of documents) {
    // exact: true - a non-exact match risks a strict-mode violation once anything else on the
    // page (e.g. a status hint) also happens to contain this filename as a substring.
    await expect(page.getByText(name, { exact: true })).toBeVisible()
  }
  // A fresh library holds nothing but these uploads (plus the indexed attachment rows of any
  // uploaded mail), so an exact count is the whole expectation - "at least one" would still pass
  // with a single stuck upload amid finished ones.
  await expect(indexedDocumentStates(page)).toHaveCount(expectedIndexedCount, { timeout: 30_000 })
}

/**
 * Shares libraryName (already visible on adminPage's library list) with the person matched by
 * personOption, im Reiter „Freigaben" über „Freigeben". personQuery is what gets typed into the
 * picker to narrow it down to personOption.
 */
export async function shareLibraryWithPerson(
  adminPage: Page,
  libraryName: string,
  personQuery: string,
  personOption: RegExp,
): Promise<void> {
  await gotoLibraries(adminPage)
  await gotoLibraryDetail(adminPage, libraryName)
  // Der Abschnitt „Berechtigungen" steht als Liste im Reiter „Freigaben".
  await adminPage.getByRole('tab', { name: 'Freigaben' }).click()
  await adminPage.getByRole('button', { name: 'Freigeben', exact: true }).click()
  // Not getByLabel: once the Autocomplete's listbox is open, its aria-labelledby also points back
  // at the field, so getByLabel resolves to both the input and the listbox.
  // getByRole('combobox', ...) only ever matches the input itself.
  const personInput = adminPage.getByRole('combobox', { name: 'Person oder Gruppe suchen' })
  await personInput.click()
  await personInput.fill(personQuery)
  await adminPage.getByRole('option', { name: personOption }).click()
  await adminPage.getByRole('button', { name: 'Freigeben', exact: true }).last().click()
  await expect(adminPage.getByText(personOption)).toBeVisible()
}
