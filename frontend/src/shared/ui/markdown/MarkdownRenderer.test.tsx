import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { server } from '@/test/server'
import { renderWithProviders } from '../../../test/test-utils'
import MarkdownRenderer from './MarkdownRenderer'
import { buildCitationIndex } from './citations'
import { useLinkTargetsStore } from '../../linkTargets/linkTargetsStore'

describe('MarkdownRenderer', () => {
  // A loaded list, so no request of one test lands in the next and rebuilds what it clicks.
  beforeEach(() => {
    useLinkTargetsStore.setState({ allowedOrigins: [], status: 'loaded' })
  })

  it('renders plain text', () => {
    renderWithProviders(<MarkdownRenderer content="Hello world" />)
    expect(screen.getByText('Hello world')).toBeInTheDocument()
  })

  it('renders bold text', () => {
    renderWithProviders(<MarkdownRenderer content="This is **bold** text" />)
    expect(screen.getByText('bold')).toHaveStyle({ fontWeight: '700' })
  })

  it('renders headings normalised to h2 with the h5 look of "#" (#1016)', () => {
    renderWithProviders(<MarkdownRenderer content="# Heading 1" />)
    const heading = screen.getByText('Heading 1').closest('h2')
    expect(heading).toBeInTheDocument()
    expect(heading).toHaveClass('MuiTypography-h5')
  })

  // An answer may start at any Markdown level; per message the occurring levels are
  // rank-compressed onto h2, h3, ... so the page's h1 is never followed by a skipped level -
  // while the visual variant keeps following the original Markdown level.
  describe('heading normalisation per message (#1016)', () => {
    it('maps a message starting at ### onto h2 and keeps its subtitle1 look', () => {
      renderWithProviders(<MarkdownRenderer content={'### Zusammenfassung\n\nText.'} />)
      const heading = screen.getByText('Zusammenfassung').closest('h2')
      expect(heading).toBeInTheDocument()
      expect(heading).toHaveClass('MuiTypography-subtitle1')
    })

    it('keeps the relative depth: ## then ### become h2 then h3', () => {
      renderWithProviders(<MarkdownRenderer content={'## Oben\n\n### Darunter'} />)
      expect(screen.getByText('Oben').closest('h2')).toBeInTheDocument()
      expect(screen.getByText('Darunter').closest('h3')).toBeInTheDocument()
    })

    it('compresses skipped source levels: # then ### become h2 then h3, not h2 then h4', () => {
      renderWithProviders(<MarkdownRenderer content={'# Titel\n\n### Abschnitt'} />)
      expect(screen.getByText('Titel').closest('h2')).toBeInTheDocument()
      expect(screen.getByText('Abschnitt').closest('h3')).toBeInTheDocument()
    })

    it('renders deep levels (####) as headings too instead of raw defaults', () => {
      renderWithProviders(<MarkdownRenderer content={'#### Detail'} />)
      const heading = screen.getByText('Detail').closest('h2')
      expect(heading).toBeInTheDocument()
      expect(heading).toHaveClass('MuiTypography-subtitle2')
    })

    it('repeated same-level headings share one normalised level', () => {
      renderWithProviders(<MarkdownRenderer content={'## Eins\n\n## Zwei'} />)
      expect(screen.getByText('Eins').closest('h2')).toBeInTheDocument()
      expect(screen.getByText('Zwei').closest('h2')).toBeInTheDocument()
    })
  })

  it('renders inline code', () => {
    renderWithProviders(<MarkdownRenderer content="Use `useState` hook" />)
    const code = screen.getByText('useState')
    expect(code.tagName).toBe('CODE')
  })

  it('renders code blocks', () => {
    const content = '```javascript\nconst x = 1;\n```'
    renderWithProviders(<MarkdownRenderer content={content} />)
    const pre = document.querySelector('pre')
    expect(pre).toBeInTheDocument()
    expect(pre?.textContent).toContain('const x = 1')
  })

  it('renders links with target _blank', () => {
    useLinkTargetsStore.getState().setAllowedOrigins(['https://example.com'])
    renderWithProviders(<MarkdownRenderer content="[Example](https://example.com)" />)
    const link = screen.getByText('Example')
    expect(link.closest('a')).toHaveAttribute('target', '_blank')
    expect(link.closest('a')).toHaveAttribute('href', 'https://example.com')
  })

  it('renders unordered lists', () => {
    renderWithProviders(<MarkdownRenderer content={'- Item 1\n- Item 2'} />)
    const items = document.querySelectorAll('li')
    expect(items).toHaveLength(2)
    expect(items[0].textContent).toBe('Item 1')
    expect(items[1].textContent).toBe('Item 2')
  })

  it('renders tables', () => {
    const content = '| Name | Age |\n| --- | --- |\n| Alice | 30 |'
    renderWithProviders(<MarkdownRenderer content={content} />)
    const cells = document.querySelectorAll('th, td')
    expect(cells.length).toBeGreaterThanOrEqual(4)
    expect(cells[0].textContent).toBe('Name')
  })

  it('renders citation markers as superscript footnote buttons that open the Belege', async () => {
    const content = 'The answer is 42【source: doc-1#0 | readme.md】.'
    const onCitationClick = vi.fn()
    renderWithProviders(
      <MarkdownRenderer
        content={content}
        citations={buildCitationIndex(content, undefined)}
        onCitationClick={onCitationClick}
      />,
    )
    expect(screen.getByText(/The answer is 42/)).toBeInTheDocument()
    const marker = screen.getByRole('button', { name: 'Fundstelle 1: readme.md' })
    expect(marker).toHaveTextContent('1')
    expect(marker).toHaveAttribute('aria-haspopup', 'dialog')
    // The tip "Belege prüfen" points at a footnote mark.
    expect(marker).toHaveAttribute('data-tour-anchor', 'citation')

    await userEvent.setup().click(marker)
    expect(onCitationClick).toHaveBeenCalledWith([1])
  })

  it('names the cited document and its Fundort on hover, before any click', async () => {
    const content = 'Frist【source: doc-1#2 | fristen.md】.'
    const onCitationClick = vi.fn()
    renderWithProviders(
      <MarkdownRenderer
        content={content}
        citations={buildCitationIndex(content, [
          {
            fileName: 'fristen.md',
            documentId: 'doc-1',
            relevanceScore: 1,
            matchCount: 1,
            cited: true,
            indexedAt: null,
            citationValid: true,
            privateSource: false,
            chunkLocations: [{ chunkIndex: 2, location: 'Abschn. 4.2' }],
          },
        ])}
        onCitationClick={onCitationClick}
      />,
    )
    const marker = screen.getByRole('button', { name: 'Fundstelle 1: fristen.md' })

    await userEvent.setup().hover(marker)

    const tooltip = await screen.findByRole('tooltip')
    expect(tooltip).toHaveTextContent('fristen.md')
    expect(tooltip).toHaveTextContent('Abschn. 4.2')
    expect(marker).toHaveAccessibleName('Fundstelle 1: fristen.md')
    expect(onCitationClick).not.toHaveBeenCalled()
  })

  it('lists every document of a range in its tooltip', async () => {
    const content = 'Beleg【source: a#0 | erste.md】【source: b#0 | zweite.md】.'
    renderWithProviders(
      <MarkdownRenderer content={content} citations={buildCitationIndex(content, undefined)} />,
    )
    const marker = screen.getByRole('button', { name: 'Fundstellen 1–2' })
    expect(marker).toHaveTextContent('1–2')

    await userEvent.setup().hover(marker)

    const tooltip = await screen.findByRole('tooltip')
    expect(tooltip).toHaveTextContent('erste.md')
    expect(tooltip).toHaveTextContent('zweite.md')
  })

  it('numbers multiple citations in order of appearance (#590)', () => {
    const content = 'Info【source: id-1#0 | arch.md】 und【source: id-2#3 | deploy.pdf】.'
    renderWithProviders(
      <MarkdownRenderer content={content} citations={buildCitationIndex(content, undefined)} />,
    )
    expect(screen.getByRole('button', { name: 'Fundstelle 1: arch.md' })).toHaveTextContent('1')
    expect(screen.getByRole('button', { name: 'Fundstelle 2: deploy.pdf' })).toHaveTextContent('2')
  })

  it('sets a mark directly after the word, dropping the space before it', () => {
    const content =
      'kostet 42,60 Euro 【source: a#0 | gebuehren.md】. Termin nötig  【source: b#0 | termin.md】'
    renderWithProviders(
      <MarkdownRenderer content={content} citations={buildCitationIndex(content, undefined)} />,
    )
    const paragraph = screen.getByText(/kostet 42,60 Euro/)
    expect(paragraph.textContent).toBe('kostet 42,60 Euro1. Termin nötig2')
  })

  // regression guard: a number repeated from an earlier segment of the same group rendered twice
  it('shows each number of a marker group once, even when it repeats', () => {
    const content =
      'Erst【source: a#0 | a.md】 dann【source: b#0 | b.md】 und【source: c#0 | c.md】【source: a#0 | a.md】【source: c#0 | c.md】.'
    renderWithProviders(
      <MarkdownRenderer content={content} citations={buildCitationIndex(content, undefined)} />,
    )
    expect(screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual([
      'Fundstelle 1: a.md',
      'Fundstelle 2: b.md',
      'Fundstelle 3: c.md',
      'Fundstelle 1: a.md',
    ])
  })

  it('strips markers when no citation index is provided', () => {
    renderWithProviders(<MarkdownRenderer content="Satz【source: doc-1#0 | readme.md】 Ende." />)
    expect(screen.getByText(/Satz\s*Ende\./)).toBeInTheDocument()
    expect(screen.queryByText(/source:/)).not.toBeInTheDocument()
  })

  // regression guard for #2298: a marker the backend could not read is never shown raw
  it('strips a malformed marker instead of showing it as text', () => {
    const content =
      'Nur aufgeführte Formate. 【source: 05_schulung-dateiformate.pptx#2 | 05_schulung-dateiformate.pptx】'
    renderWithProviders(
      <MarkdownRenderer content={content} citations={buildCitationIndex(content, [])} />,
    )
    expect(screen.getByText('Nur aufgeführte Formate.')).toBeInTheDocument()
    expect(screen.queryByText(/source:/)).not.toBeInTheDocument()
  })

  // regression guard for #2300: parentheses holding nothing but a marker are not shown
  it('drops parentheses that hold nothing but a citation marker', () => {
    const content = 'Nicht zulässig (【source: doc-1#0 | a.md】).'
    const { container } = renderWithProviders(
      <MarkdownRenderer content={content} citations={buildCitationIndex(content, [])} />,
    )
    expect(container.textContent).not.toMatch(/[()]/)
    expect(screen.getByRole('button', { name: 'Fundstelle 1: a.md' })).toBeInTheDocument()
  })

  // regression guard for #2303: the marker's "|" must not split a GFM table cell
  describe('citation markers in tables', () => {
    it('renders a marker in a table cell as a footnote instead of raw text', async () => {
      const content =
        '| Frist | Wert |\n| --- | --- |\n| Widerspruch | 4 Wochen【source: doc-1#3 | fristen.pdf】 |'
      const onCitationClick = vi.fn()
      renderWithProviders(
        <MarkdownRenderer
          content={content}
          citations={buildCitationIndex(content, undefined)}
          onCitationClick={onCitationClick}
        />,
      )
      const bodyCells = document.querySelectorAll('tbody tr td')
      expect(bodyCells).toHaveLength(2)
      expect(bodyCells[1].textContent).toBe('4 Wochen1')
      expect(document.body.textContent).not.toMatch(/source:|】/)

      await userEvent
        .setup()
        .click(screen.getByRole('button', { name: 'Fundstelle 1: fristen.pdf' }))
      expect(onCitationClick).toHaveBeenCalledWith([1])
    })

    it('resolves several markers in one cell and markers in the header', () => {
      const content =
        '| Frist【source: h#0 | kopf.md】 | Wert |\n| --- | --- |\n' +
        '| A【source: a#0 | a.md】 und B【source: b#1 | b.md】 | x |'
      renderWithProviders(
        <MarkdownRenderer content={content} citations={buildCitationIndex(content, undefined)} />,
      )
      expect(document.querySelectorAll('thead th')).toHaveLength(2)
      expect(document.querySelectorAll('tbody td')).toHaveLength(2)
      expect(screen.getByRole('button', { name: 'Fundstelle 1: kopf.md' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Fundstelle 2: a.md' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Fundstelle 3: b.md' })).toBeInTheDocument()
      expect(document.body.textContent).not.toMatch(/source:|】/)
    })

    it('shows a marker in a code block and in inline code with its plain "|"', () => {
      const content =
        'Siehe `【source: a#0 | a.md】`.\n\n```\n【source: b#1 | b.md】\n```\n\n' +
        '| Code |\n| --- |\n| `【source: c#2 | c.md】` |'
      renderWithProviders(
        <MarkdownRenderer content={content} citations={buildCitationIndex(content, undefined)} />,
      )
      expect(
        Array.from(document.querySelectorAll('code')).map((code) => code.textContent?.trim()),
      ).toEqual(['【source: a#0 | a.md】', '【source: b#1 | b.md】', '【source: c#2 | c.md】'])
    })
  })

  // regression guard: a marker inside emphasis was shown raw, in running text as in a table
  it('resolves markers inside bold and italic text, in paragraphs and table cells', () => {
    const content =
      '**Frist【source: a#0 | a.md】** und _Wert【source: b#0 | b.md】_\n\n' +
      '| Spalte |\n| --- |\n| **fett【source: c#0 | c.md】** |'
    renderWithProviders(
      <MarkdownRenderer content={content} citations={buildCitationIndex(content, undefined)} />,
    )
    expect(screen.getByRole('button', { name: 'Fundstelle 1: a.md' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Fundstelle 2: b.md' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Fundstelle 3: c.md' })).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/source:|】/)
  })

  it('leaves markers in a table untouched when preserving them', () => {
    const content = '| Text | Datei |\n| --- | --- |\n| roh 【source: d#0 | x.md】 |'
    renderWithProviders(<MarkdownRenderer content={content} preserveCitationMarkers />)
    const cells = Array.from(document.querySelectorAll('tbody td')).map((td) => td.textContent)
    expect(cells).toEqual(['roh 【source: d#0', 'x.md】'])
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('does not render citation chips when no citations present', () => {
    renderWithProviders(<MarkdownRenderer content="Just a normal (parenthetical) remark" />)
    expect(screen.getByText('Just a normal (parenthetical) remark')).toBeInTheDocument()
  })

  describe('links and images', () => {
    const own = window.location.origin

    beforeEach(() => {
      useLinkTargetsStore.getState().setAllowedOrigins(['https://intranet.stadt.example'])
    })

    it('allows only the own origin when the list cannot be loaded', async () => {
      let requested = false
      server.use(
        http.get('/api/v1/link-targets', () => {
          requested = true
          return new HttpResponse(null, { status: 500 })
        }),
      )
      useLinkTargetsStore.setState({ allowedOrigins: [], status: 'idle' })

      renderWithProviders(
        <MarkdownRenderer
          content={`[Hilfe](${own}/hilfe) und [Formular](https://intranet.stadt.example/antrag)`}
        />,
      )

      await waitFor(() => expect(requested).toBe(true))
      await waitFor(() => expect(useLinkTargetsStore.getState().status).toBe('idle'))
      expect(screen.getByRole('link', { name: 'Hilfe' })).toHaveAttribute('href', `${own}/hilfe`)
      expect(screen.queryByRole('link', { name: 'Formular' })).toBeNull()
      expect(screen.getByTestId('blocked-link')).toHaveTextContent(
        'Formular (https://intranet.stadt.example/antrag)',
      )
    })

    it('keeps a link to the own origin and a relative link clickable', () => {
      renderWithProviders(
        <MarkdownRenderer content={`[Hilfe](${own}/hilfe) und [Space](/spaces/1)`} />,
      )
      expect(screen.getByRole('link', { name: 'Hilfe' })).toHaveAttribute('href', `${own}/hilfe`)
      expect(screen.getByRole('link', { name: 'Space' })).toHaveAttribute('href', '/spaces/1')
    })

    it('keeps a link to an allowed origin clickable, also in another case', () => {
      renderWithProviders(
        <MarkdownRenderer content="[Formular](HTTPS://Intranet.Stadt.Example/antrag)" />,
      )
      expect(screen.getByRole('link', { name: 'Formular' })).toBeInTheDocument()
    })

    it('shows a link to any other origin as text with its address', () => {
      renderWithProviders(
        <MarkdownRenderer content="Siehe [Antragsportal](https://x.example/?d=Zusammenfassung)." />,
      )
      expect(screen.queryByRole('link')).toBeNull()
      expect(screen.getByTestId('blocked-link')).toHaveTextContent(
        'Antragsportal (https://x.example/?d=Zusammenfassung)',
      )
    })

    it('matches no subdomain, suffix or protocol-relative look-alike', () => {
      renderWithProviders(
        <MarkdownRenderer
          content={
            '[a](https://evil.intranet.stadt.example) [b](https://intranet.stadt.example.evil.example)' +
            ' [c](//x.example/pfad) [d](http://intranet.stadt.example)'
          }
        />,
      )
      expect(screen.queryByRole('link')).toBeNull()
      expect(screen.getAllByTestId('blocked-link')).toHaveLength(4)
    })

    it.each([
      ['javascript', '[Klick](javascript:alert(1))'],
      ['data', '[Klick](data:text/html,<b>x</b>)'],
      ['mailto', '[Klick](mailto:poststelle@stadt.example)'],
    ])('shows a %s: link as text', (_, content) => {
      renderWithProviders(<MarkdownRenderer content={content} />)
      expect(screen.queryByRole('link')).toBeNull()
      expect(screen.getByTestId('blocked-link')).toHaveTextContent('Klick (')
    })

    it('shows an autolink and a reference link to another origin as text', () => {
      renderWithProviders(
        <MarkdownRenderer
          content={'<https://x.example/a> und [Ref][r]\n\n[r]: https://x.example/b'}
        />,
      )
      expect(screen.queryByRole('link')).toBeNull()
      const blocked = screen.getAllByTestId('blocked-link').map((node) => node.textContent)
      expect(blocked).toEqual(['https://x.example/a', 'Ref (https://x.example/b)'])
    })

    it('renders raw HTML neither as link nor as image', () => {
      const { container } = renderWithProviders(
        <MarkdownRenderer
          content={'<a href="https://x.example">Klick</a> <img src="https://x.example/p.png">'}
        />,
      )
      expect(container.querySelector('a')).toBeNull()
      expect(container.querySelector('img')).toBeNull()
    })

    it('never loads an image, neither from another nor from the own origin', () => {
      const { container } = renderWithProviders(
        <MarkdownRenderer
          content={`![Status](https://x.example/s.png?d=1) ![Logo](${own}/logo.png)`}
        />,
      )
      expect(container.querySelector('img')).toBeNull()
      const blocked = screen.getAllByTestId('blocked-image').map((node) => node.textContent)
      expect(blocked).toEqual([
        '[Bild: Status] (https://x.example/s.png?d=1)',
        `[Bild: Logo] (${own}/logo.png)`,
      ])
    })

    it('applies the same rule to a document preview', () => {
      renderWithProviders(
        <MarkdownRenderer content="[Portal](https://x.example)" preserveCitationMarkers />,
      )
      expect(screen.queryByRole('link')).toBeNull()
    })
  })
})
