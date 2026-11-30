# Diff-Anker dieser Fortschreibung

Spätere Fortschreibungen erheben nur das Delta ab diesen Marken.

## Vorgänger-Anker

[20261031/anker.md](../20261031/anker.md): `main@39a00d1da` (Stand von `v0.1.0-rc.5`),
Abfragezeitpunkt 2026-10-31T08:42Z.

## Aktueller Anker (Stand 30.11.2026)

| Marke | Wert |
|---|---|
| Commit-Stand `main` | `58cb94359` — Merge pull request #3923 (Rollen je Instanz zurückgestellt, #3808); enthält die Baseline-Zusammenfassung für `v0.1.0` (#3942) |
| Abfragezeitpunkt GitHub (Issues/PRs) | 2026-11-30T18:12Z |
| Im Zeitraum geschlossene Issues | 237 |
| Im Zeitraum gemergte PRs | 244 |
| Commits auf `main` (`--first-parent`) im Zeitraum | 242 |

Erhoben über die REST-API (`gh api repos/criew/opaa/issues?state=closed&since=2026-10-31T00:00:00Z`,
seitenweise), weil GraphQL und die Suche in Cloud-Sessions gesperrt sind; gefiltert auf
`closed_at` bzw. `merged_at` ab dem Vorgänger-Abfragezeitpunkt 2026-10-31T08:42Z. Damit sind die
Nachzügler der Vorgänger-Erhebung enthalten (#3481, #3483 mit PR #3484, PR #3485, sowie #3482 mit
PR #3487). Das Issue dieses Berichts (#3943) ist nicht mitgezählt. Die Issue↔PR-Zuordnung stammt aus
„Closes/Fixes/Resolves #N“ im vollständigen PR-Text; 66 PRs haben keine solche Verknüpfung
(Renovate-Updates gab es im Zeitraum keine).

## Fortschreibung

- **Code:** `git log 58cb94359..main --first-parent --format="%h|%ad|%s" --date=short`
  (vollständiger Klon nötig; ein flacher Klon zählt zu wenig Commits).
- **Issues:** `gh api 'repos/criew/opaa/issues?state=closed&since=2026-11-30T00:00:00Z&per_page=100&page=N'`
  und auf `closed_at` ab 2026-11-30T18:12Z filtern.
- **PRs:** dieselbe Abfrage, Einträge mit `pull_request.merged_at`, ebenso.
