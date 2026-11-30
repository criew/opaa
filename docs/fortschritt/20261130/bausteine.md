# Bausteine mit Befund — Zeitraum 31.10.–30.11.2026

Die Fortschreibung zum Stichtag 30.11.2026 hat **303 Vorgänge** geprüft — die 237 im Zeitraum
geschlossenen Issues und die 66 gemergten Pull Requests ohne Issue-Verknüpfung (keine
Renovate-Updates im Zeitraum). Diese Datei führt die **22 Vorgänge mit Befund**: solche, bei denen die
Lieferung wesentlich vom Vorgang abweicht. Aufnahmekriterium ist eines der folgenden drei
(Kennziffer in der Zeile „Befund"):

1. **Nicht geliefert.** Der Vorgang wurde geschlossen, ohne dass das Beschriebene entstand — als
   `not planned`, als Duplikat oder als `completed` durch Ablösung.
2. **Anders geschnitten.** Die Lieferung weicht in Umfang oder Zuschnitt wesentlich ab: Wesentliches
   fehlt, ein Abnahmekriterium blieb unerfüllt, oder der eingeschlagene Weg ist ein anderer als der
   beschriebene — bis hin zum gegenteiligen.
3. **Nicht mehr vorhanden.** Das Gelieferte existiert zum Stichtag nicht mehr oder wurde ersetzt —
   auch eine Lieferung des Vorzeitraums, die in diesem Zeitraum zurückgebaut wurde.

Die übrigen **281 Vorgänge sind ohne Befund**: geliefert wie beschrieben, und das Gelieferte steht
noch. Darunter sind 43 automatisch geöffnete und wieder geschlossene Alarm-Issues aus CI-Läufen.
Ihre Nummern stehen am Ende dieser Datei.

Suche mit `Issue #NNN` bzw. `PR #NNN`; jeder Abschnitt trägt den Anker `#issue-NNN` bzw. `#pr-NNN`.

---

<a id="issue-1439"></a>

## Issue #1439 — feat: Betriebsarchitektur für große Installationen — Kubernetes, Helm, getrennte Speicher-Backends
- Geschlossen: 2026-11-28 (completed)
- Labels: enhancement, epic, backend
- PRs: keine (Lieferung über Sub-Issues #2346, #3805, #3806, #3807, #3808, #3916)
- Befund: 2 (keine getrennten Speicher-Backends, Instanzrollen nicht geplant)

**Laut Issue:** Zielbild für große Installationen: mehrere Instanzen, getrennte Speicher-Backends, Kubernetes. Zuerst ein Konzept mit Betriebsarchitekturen und Hindernissen im Code, dann Umsetzungs-Issues.

**Geliefert:** Helm-Chart und Kubernetes-Nachweis (#2346, Vorzeitraum). ADR-0076 mit drei Betriebsarchitekturen klein/mittel/groß und Hindernislisten (#3805, PR #3811). Mehrinstanzbetrieb mit replizierter Datenbank erprobt, inkl. Umschaltung und Ausfall des Primärservers (#3807, PR #3917). Wiederholung bei Verbindungsabriss für Upload und Dokument (#3916, PR #3918). **Abweichungen:** Getrennte Speicher-Backends gibt es nicht. ADR-0075 entscheidet das Gegenteil: eine PostgreSQL je Installation, Lesereplik erst nach Messung (#3806, PR #3810). Rollen je Backend-Instanz (Anfragen und Indexierung getrennt, #3808) als `not planned` geschlossen; Hindernis bleibt für Architektur „groß“ offen. Erprobung auf produktivem Cluster und RTO/RPO-Vorgaben offen. Größenprofile in #3492 ausgelagert.

**Verifikation:** `docs/decisions/0075-ein-datenspeicher-fuer-metadaten-und-abschnitte.md`, `docs/decisions/0076-betriebsarchitekturen-klein-mittel-gross.md`, `deploy/helm/opaa/` und `docs/handbuch/betrieb/datenbank.md`, `betrieb/kubernetes.md` liegen vor.

**Themen:** betrieb, kubernetes, mehrinstanz, speicher, adr, verworfen, teil-schnitt

---

<a id="issue-1753"></a>

## Issue #1753 — test(eval): Werkzeugfähigkeit selbst betriebener Modellkombinationen messen
- Geschlossen: 2026-11-11 (completed)
- Labels: backend, size:M, evaluation
- PRs: #3750 (2026-11-11)
- Befund: 2 (eine Cloud-Kombination statt vier selbst betriebener, Prüfung ins Produkt verlegt)

**Laut Issue:** Fallbasis mit Attrappen-Werkzeug in `eval/`, Harness als Integrationstest außerhalb von Build und CI. Gemessen werden mindestens vier selbst betriebene Kombinationen aus Modell, Quantisierung und Laufzeit, darunter eine ohne Grafikbeschleunigung und beide gängigen Laufzeiten. Dazu Laufdauer je Kombination, Reproduktion der zwei Betriebsfehler (Kontextlänge, verlorene Werkzeugaufrufe im Strom) und eine Anleitung für Installationen.

**Geliefert:** PR #3750 verlegt Fallbasis und Messkern ins Produkt (`io.opaa.query.toolcheck`, Ressourcen unter `backend/src/main/resources/io/opaa/query/toolcheck/casebase/`). Neu ist die Selbstbedienung „Werkzeuge prüfen“ in der Modellverwaltung mit Endpunkten `/api/v1/admin/models/{modelId}/tool-checks` und Tabelle `llm_tool_checks`, nur bei eingeschaltetem Agenten-Schalter. Der Eval-Harness nutzt denselben Kern. **Abweichungen:** Gemessen wurde genau eine Kombination, Gemma 4 31B über OpenRouter (fremd betrieben), je 3 Läufe pro Fall; Ergebnis „fähig“. Lokale 7B-Messreihen entfallen per Maintainer-Entscheidung; die Klasse Gemma 4 31B gilt als Mindestanforderung für Agenten. Die geforderten vier selbst betriebenen Kombinationen, der Laufzeitvergleich und die Reproduktion der beiden Betriebsfehler sind laut PR nicht erbracht.

**Verifikation:** `io.opaa.query.toolcheck` (19 Fundstellen im Hauptcode) und `eval/reports/tool-calling/` vorhanden.

**Themen:** agenten, werkzeugaufrufe, modellfähigkeit, evaluation, selbstbedienung, teil-schnitt

---

<a id="issue-2828"></a>

## Issue #2828 — test(frontend): Barrierefreiheits-Audit gegen eine veröffentlichte Version wiederholen
- Geschlossen: 2026-11-04 (duplicate)
- Labels: documentation, frontend, size:M
- PRs: keine
- Befund: 1 (Duplikat von #3006, dort offen)

**Laut Issue:** Das Barrierefreiheits-Audit vom 28.08.2026 prüfte einen Stand vor dem ersten Release. Für die Erklärung zur Barrierefreiheit soll es gegen eine veröffentlichte Version wiederholt werden, mit Tastatur- und Screenreader-Durchgang über die seither geänderten Bereiche.

**Geliefert:** Nichts. Als Duplikat von #3006 geschlossen; die zusätzlichen Punkte (geänderte Bereiche, Commit im Protokoll, VoiceOver/NVDA, Keycloak) sind dorthin übernommen. #3006 ist zum Stichtag offen.

**Verifikation:** Unter `docs/design/` liegt weiterhin nur `accessibility-audit-2026-08.md`.

**Themen:** barrierefreiheit, audit, release, duplikat, offen

---

<a id="issue-3478"></a>

## Issue #3478 — Webauftritt und Demo auf opaa.io umziehen
- Geschlossen: 2026-10-31 (completed)
- Labels: documentation
- PRs: #3479 (2026-10-31)
- Befund: 3 (Tagesreport-Teil zwei Tage später entfernt)

**Laut Issue:** Homepage und Tagesreport ziehen von GitHub Pages nach `https://opaa.io`, die Demo nach `https://demo.opaa.io`. Im Repository: Demo-Links, Site-URL des Tagesreports `https://opaa.io/report`, Testadresse in `daily_report.py`, `publiccode.yml`, Auslieferungsbeschreibung in `page/README.md`.

**Geliefert:** PR #3479 stellt Links, `publiccode.yml` und die Tagesreport-Konfiguration wie beschrieben um.

**Verifikation:** `publiccode.yml` (`landingURL: https://opaa.io`) und `README.md` (demo.opaa.io) stehen. Der Tagesreport-Teil ist weg: #3499 bzw. PR #3500 (02.11.2026) entfernt `daily-report.yml`, `daily_report.py` und `opaa.io/report/`. Kein Workflow `daily-report.yml` mehr unter `.github/workflows/`.

**Themen:** webauftritt, demo, opaa-io, tagesreport, teilweise-zurückgebaut

---

<a id="issue-3516"></a>

## Issue #3516 — docs: Vision, Concepts, Use-Cases und offene Spec-Punkte in Roadmap und Themenliste überführen
- Geschlossen: 2026-11-04 (completed)
- Labels: documentation, question, size:M
- PRs: #3570 (2026-11-04); weiter: PR #3531 (2026-11-02)
- Befund: 2 (Vision und Use-Cases bleiben, keine Themenliste)

**Laut Issue:** Produktrichtung und offene Themen aus `VISION.md`, `CONCEPTS.md`, `USE-CASES.md` und den Spec-Zielbildern in zwei schlanke Dokumente überführen: eine Roadmap, die Vision, Concepts und Use-Cases ersetzt, und eine Themenliste mit je einer Zeile pro offenem Thema.

**Geliefert:** PR #3531 legt `docs/ROADMAP.md` mit offenen Punkten je Phase und einer Liste gestrichener Punkte an. PR #3570 entfernt `CONCEPTS.md`, Begriffe stehen im Handbuch-Glossar. **Abweichungen** laut Abschlusskommentar bewusst: `VISION.md` bleibt als Nordstern und verweist auf die Roadmap, `USE-CASES.md` bleibt als Sammlung. Eine eigene Themenliste entstand nicht; die Roadmap übernimmt die offenen Punkte.

**Verifikation:** `docs/ROADMAP.md`, `docs/VISION.md`, `docs/USE-CASES.md` vorhanden, `docs/CONCEPTS.md` fehlt. „Themenliste“ kommt in der Roadmap nicht vor.

**Themen:** roadmap, doku-schnitt, vision, anders-geschnitten

---

<a id="issue-3517"></a>

## Issue #3517 — docs(handbuch): Handbuch auf das Wesentliche schneiden – Arbeiten, Pflegen, Verwalten, Betreiben
- Geschlossen: 2026-11-02 (completed)
- Labels: documentation, epic
- PRs: #3548 (2026-11-02); weiter: PR #3539, #3540, #3541, #3542, #3543, #3544, #3545, #3546 (alle 2026-11-02)
- Befund: 3 (Gliederung nach Tätigkeit zwei Tage später durch Gliederung nach Zielgruppe ersetzt)

**Laut Issue:** Handbuch kürzen und nach Tätigkeit statt nach Rolle gliedern: Ordner `arbeiten/`, `pflegen/`, `verwalten/`, `betreiben/`, `nachschlagen/`. Jede Seite mit „Wer darf das“-Kasten, in Arbeiten und Pflegen höchstens 80 Zeilen. Veröffentlichung per MkDocs auf opaa.io/handbuch/, „?“-Link aus jeder Ansicht der App.

**Geliefert:** Sieben Pakete wie geplant: Gerüst mit MkDocs und `check_handbuch.sh` (#3539), Teile Arbeiten, Konnektoren, Pflegen, Verwalten, Betreiben, Nachschlagen (#3540–#3545), Auflösung der alten Ordner (#3546), Veröffentlichung auf opaa.io mit Fassung je Release-Tag und „?“ in der App (#3548).

**Verifikation:** Die Tätigkeits-Gliederung steht nicht mehr. PR #3564 (04.11.2026, Refs #3562) schneidet neu in vier Kapitel **nach Zielgruppe**: `benutzer/`, `administration/`, `betrieb/`, `referenz/`. Arbeiten und Pflegen gehen in Benutzer auf. Der „Wer darf das“-Kasten wird zur einzeiligen Wer-Zeile, später ergänzt um eine Ziel-Zeile (#3568). Zum Stichtag liegen unter `docs/handbuch/` genau diese vier Ordner. Bestand haben MkDocs-Website (`mkdocs.yml`), `check_handbuch.sh` mit 80-Zeilen-Grenze, `frontend/src/app/shell/handbookLink.ts` und die Rechte-Matrix (`referenz/rechte-matrix.md`).

**Themen:** handbuch, gliederung, mkdocs, opaa-io, später-ersetzt

---

<a id="pr-3540"></a>

## PR #3540 — docs(handbuch): Teil Arbeiten mit einer Seite je Aufgabe
- Gemergt: 2026-11-02
- Labels: documentation
- Bezug: #3517, #3539
- Befund: 3 (Teil Arbeiten in Benutzer aufgegangen)

**Laut PR:** Neuer Teil `docs/handbuch/arbeiten/` mit 16 Aufgabenseiten und Übersicht für alles, was jedes Konto ab Werk kann, jede Seite mit Wer-darf-das-Kasten.

**Geliefert:** Wie beschrieben gemergt.

**Verifikation:** `docs/handbuch/arbeiten/` gibt es nicht mehr. PR #3564 (04.11.2026) hat Arbeiten und Pflegen zu `benutzer/` zusammengelegt und gekürzt. Die Aufgabenseiten leben dort fort (z. B. `benutzer/erste-schritte.md`, `fragen-stellen.md`), der Kasten ist eine Wer-Zeile.

**Themen:** handbuch, gliederung, benutzer, später-ersetzt

---

<a id="pr-3542"></a>

## PR #3542 — docs(handbuch): Teil Pflegen mit einer Seite je Aufgabe
- Gemergt: 2026-11-02
- Labels: documentation
- Bezug: #3517, #3541
- Befund: 3 (Teil Pflegen in Benutzer aufgegangen)

**Laut PR:** Neuer Teil `docs/handbuch/pflegen/` mit acht Seiten für alle, die an Bibliothek, Space oder Gruppe eine Rolle für andere tragen (Teilen, Bibliothek aktuell halten, Metadaten, Freigabe für externe KI-Werkzeuge, Space-Inhalte, Mitglieder, Space einstellen, Gruppe verantworten).

**Geliefert:** Wie beschrieben gemergt.

**Verifikation:** `docs/handbuch/pflegen/` gibt es nicht mehr. Seit PR #3564 liegen die Seiten unter `benutzer/` (z. B. `arbeitsmittel-teilen.md`, `bibliothek-aktuell-halten.md`, `space-mitglieder.md`, `gruppe-pflegen.md`). Die Doppelseite `gruppe-verantworten.md` ist entfallen.

**Themen:** handbuch, gliederung, benutzer, später-ersetzt

---

<a id="issue-3555"></a>

## Issue #3555 — OPAA-Logo „Fundstelle“ überall einbauen
- Geschlossen: 2026-11-04 (completed)
- Labels: documentation, frontend, size:M
- PRs: #3559 (2026-11-04)
- Befund: 3 (Logo „Fundstelle“ im Zeitraum durch Wortmarke „opaa“ ersetzt)

**Laut Issue:** Neues Logo, Variante A „Fundstelle“ (Sprechblase aus Textzeilen mit blauem Prüfsiegel), als Standardmarke überall: `BrandMark`, Favicon und App-Icons, Homepage, Handbuch, Abschnitt in den Gestaltungsleitlinien, README.

**Geliefert:** PR #3559 setzt das Logo wie beschrieben ein.

**Verifikation:** Ersetzt. #3870 (26.11.2026) setzt eine temporäre Wortmarke „opaa“, #3871 die Kleinschreibung, #3898 (27.11.2026) Logo und Favicon aus den Originaldateien des Marketings. Die Gestaltungsleitlinien, Abschnitt 7.1, nennen als Standardlogo die **Wortmarke „opaa“**. Die Dateien in `docs/design/logo/` sind `opaa-wortmarke*.svg` und `opaa-icon*`. Auch die Farben wurden mit #3869 auf das Markenkonzept umgestellt.

**Themen:** marke, logo, branding, später-ersetzt

---

<a id="issue-3562"></a>

## Issue #3562 — Handbuch inhaltlich überarbeiten: Reihenfolge, Kasten, Arbeiten-Seiten kürzen
- Geschlossen: 2026-11-09 (completed)
- Labels: documentation
- PRs: keine verknüpft (geliefert mit #3564, #3566, #3568, alle 2026-11-04)
- Befund: 2 (Kapitelschnitt nach Zielgruppe statt nach Lernpfad)

**Laut Issue:** Runde 1 der inhaltlichen Durchsicht vom 04.11.2026, elf Punkte. Kern ist Punkt 1: Navigation nach Lernpfad in fünf Kapiteln „Arbeiten → Pflegen → Verwalten → Betreiben → Nachschlagen“. Dazu Titel ohne unbestimmte Artikel, „Entwurf“-Vermerk weg, „Wer darf das“-Kasten nur noch einzeilig in Pflegen/Verwalten, mehrere Benutzerseiten kürzen.

**Geliefert:** PR #3564 schneidet das Handbuch anders als beschrieben: **vier Kapitel nach Zielgruppe** (Benutzer · Administration · Betrieb · Referenz). Arbeiten und Pflegen gehen in „Benutzer“ auf, Verwalten heißt „Administration“. Die Lernpfad-Reihenfolge gilt nur innerhalb der Kapitel (`nav` in `mkdocs.yml`). Zusätzlich, nicht im Issue: neue Seite „Schnellstart“ unter Betrieb. Punkte 2–11 sind umgesetzt (Artikel, Entwurfsvermerk, Wer-Zeile mit angepasster CI-Prüfung, Kürzungen). #3566 teilt den Bibliotheksblock nach Orten der App, #3568 ersetzt den Kasten durch einen Seitenkopf mit Ziel- und Wer-Zeile. Geschlossen „auf Wunsch“ als erledigt, ohne Abgleich der Punktliste.

**Verifikation:** `docs/handbuch/` hat die Ordner `benutzer/`, `administration/`, `betrieb/`, `referenz/`; `betrieb/schnellstart.md` liegt vor. Ziel-/Wer-Zeile ist Regel in `docs/handbuch/AGENTS.md`.

**Themen:** handbuch, gliederung, zielgruppen, schnellstart, anders-geschnitten

---

<a id="issue-3584"></a>

## Issue #3584 — feat(sandbox): Spike – Werkzeug run_code mit OpenSandbox lokal lauffähig, per Playwright durchklickbar
- Geschlossen: 2026-11-05 (completed)
- Labels: backend, frontend, size:L
- PRs: #3594 (2026-11-05)
- Befund: 3 (Spike-Zugang im selben Zeitraum durch den Agentenweg ersetzt)

**Laut Issue:** Spike vor dem Ausbau von #3583: „Wissen suchen → PDF erzeugen → per Folgefrage korrigieren“ lokal in Docker, per Playwright durchklickbar. Werkzeug `run_code` neben `search_knowledge` in der vorhandenen Werkzeugschleife, nur aktiv mit `OPAA_SPIKE_TOOL_LOOP_ENABLED` und `OPAA_SANDBOX_ENABLED`. Compose-Overlay `docker-compose.sandbox.yml`, nicht im Helm-Chart, nicht im Handbuch.

**Geliefert:** PR #3594 liefert wie beschrieben: `RunCodeTool`, `OpenSandboxClient`, `SandboxProperties`, erzeugte Dateien als Chat-Anhänge (`QueryResponse.generatedFiles`), Overlay mit `sandbox/`, E2E-Ziel `pnpm run test:sandbox` außerhalb der CI. Zugang über das Spike-Präfix `@test `.

**Verifikation:** Der Spike-Zugang besteht zum Stichtag nicht mehr. PR #3758 (#3416, 10.11.2026) entfernt Präfix `@test`, Schalter `OPAA_SPIKE_TOOL_LOOP_ENABLED`, Paket `io.opaa.query.spike` und `ToolLoopQueryHandler`; eine gesetzte Spike-Variable meldet nur noch `RetiredSettingVariables`. `run_code` läuft nur noch in einem per `@` gewählten Agenten (#3670, #3671). Erhalten sind `backend/.../query/toolloop/RunCodeTool.java`, `backend/.../query/sandbox/` und `docker-compose.sandbox.yml`. Entgegen „nicht im Handbuch“ gibt es inzwischen `docs/handbuch/betrieb/sandbox.md`.

**Themen:** agenten, sandbox, run_code, spike, später-ersetzt

---

<a id="issue-3598"></a>

## Issue #3598 — fix(branding): Spalten-Drop der Farbschema-Vorgabe bricht das Rolling Update
- Geschlossen: 2026-11-06 (not planned)
- Labels: bug, backend
- PRs: keine
- Befund: 1 (kein Fix, Bruch der Expand/Contract-Regel hingenommen)

**Laut Issue:** Der nächtliche Lauf „Zwei Instanzen“ vom 05.11. war auf compose und kind rot: Im Szenario Rolling Update kamen nicht alle Bootstrap-Mails an. Ursache war PR #3573. Er droppt die Spalte `branding_settings.default_color_scheme` im selben Stand, in dem der Code sie nicht mehr nutzt. Die noch laufende Vorgängerinstanz scheitert beim Laden des Brandings, damit auch beim Rendern der Mails. Vorgeschlagen war eine Migration, die die Spalte wieder anlegt, und ein Contract erst im Release nach rc6.

**Geliefert:** Kein Code. Laut Schlusskommentar war der Sofort-Drop in #3573 bewusst („ohne Rücksicht auf Rolling Update“). Ein Rolling Update über genau diese Versionsgrenze ist damit nicht vorgesehen. Gegenprobe: `multi-instance.yml` mit einem Vorgänger, der die Spalte schon nicht mehr hat, läuft grün. Der nächtliche Lauf wurde von selbst wieder grün, weil sein Vorgänger nachrückte.

**Verifikation:** `default_color_scheme` kommt in `backend/src/main/resources` nicht mehr vor (die Migrationen wurden später in Baselines gefaltet). Die Regel in `backend/AGENTS.md` (Contract erst, wenn N-1 die Spalte nicht mehr nutzt) wurde für diesen Fall bewusst ausgesetzt.

**Themen:** migration, rolling-update, mehrinstanz, branding, hingenommen

---

<a id="issue-3680"></a>

## Issue #3680 — test(e2e): Agenten anlegen, per @ wählen und „Recherche“ mit Datei nach Vorlage
- Geschlossen: 2026-11-11 (completed)
- Labels: size:M, e2e, test
- PRs: keine verknüpft (geliefert mit #3767, #3777, #3785, #3791, #3795, alle 2026-11-11)
- Befund: 2 (Szenario 9 „Datei nach Vorlage“ läuft nicht in der CI)

**Laut Issue:** Elf deterministische E2E-Szenarien mit dem KI-Stub für die nutzersichtigen Abnahmekriterien von Epic #1747. Dazu gehören Schalter, Anlegerecht, Teilen, `@`-Wahl, mehrschrittiger Lauf, Planbestätigung und Rückfrage, Grenzen, Modell ohne Werkzeugfähigkeit, Datei nach Vorlage, Sperre und Agentenverzeichnis. Abnahmekriterium: alle Szenarien in der E2E-Suite und grün im CI-Lauf auf `main`.

**Geliefert:** PR #3767 bringt die CI-Specs `agents-schalter-anlegerecht`, `agents-teilen-und-wahl`, `agents-lauf` und `agents-sperre`. Sie laufen durch den nginx des Frontend-Containers. Nebenbei behebt der PR einen Produktfehler: `AgentSettingsService` implementierte `AgentToolSwitches` nicht, der Agent lief deshalb ohne Werkzeuge. PR #3777 ergänzt 6a (Planbestätigung) und 11 (Agentenverzeichnis). #3785, #3791 und #3795 passen Specs und KI-Stub an. Laut Abschlusskommentar sind die Specs auf `main` grün. **Abweichung:** Szenario 9 (DOCX/PDF nach Vorlage, gesperrte Vorlage) liegt als `agent-vorlage` nur im Ziel `sandbox`, weil es OpenSandbox braucht. Es läuft nicht in der CI. Damit ist das Abnahmekriterium „alle Szenarien grün im CI-Lauf“ für Szenario 9 nicht erfüllt.

**Verifikation:** `e2e/tests/agents-*.spec.ts` (5 Dateien) liegen vor. `e2e/sandbox/tests/agent-vorlage.spec.ts` liegt vor. `e2e/README.md` vermerkt „nicht in der CI“. Kein Workflow ruft das Ziel `sandbox` auf.

**Themen:** e2e, agenten, ki-stub, sandbox, teil-schnitt

---

<a id="issue-3681"></a>

## Issue #3681 — feat(sandbox): Lauf- und Ausgangstorprotokoll der Sandbox als eigener Bestand mit Frist und Zugriff
- Geschlossen: 2026-11-10 (completed)
- Labels: enhancement, backend, size:M, security
- PRs: #3709 (2026-11-10)
- Befund: 2 (Ausgangstorprotokoll entfällt, weil es kein Ausgangstor gibt)

**Laut Issue:** Die Protokolle der Sandbox (`run_code`, `fill_template`) und des Ausgangstors werden ein vierter, eigener Bestand neben Chat, Schritt- und Revisionsprotokoll (ADR-0070). Der Bestand bekommt eine Feldliste ohne Konto, Skript und Dateiinhalt, eine Frist (7 Tage Vorgabe, höchstens 30, nie länger als das Schrittprotokoll) und einen Löschlauf, der sich nicht abschalten lässt. Zugriff hat nur die Systemverwaltung, mit genau einer Lauf-Kennung und einem Anlass. Für das Ausgangstor waren Zielhost, Entscheidung und Zeitpunkt vorgesehen. Die mitgelieferten Bausteine sollten ohne Inhalte loggen.

**Geliefert:** PR #3709 baut das Schrittprotokoll (Bestand b) und daneben das Sandboxprotokoll. Beide liegen in je einer Tabelle (`agent_step_log`, `agent_sandbox_log`), nach Tagen partitioniert und im Besitz von `opaa_audit_owner`. Die Frist beträgt je 7 Tage, einstellbar von 1 bis 30; ein DB-Check sorgt dafür, dass das Sandboxprotokoll nie länger lebt als das Schrittprotokoll. Gelöscht wird täglich über `agent-run-log-retention`. Gelesen wird über `GET /api/v1/admin/agent-runs/{runId}/log?reason=…` mit `AUDIT_LOG_ACCESSED`. Der Sandbox-Dienst loggt auf INFO, Compose rotiert sein Log. Manifest, Handbuch und Behördenunterlagen sind nachgezogen. **Nicht geliefert:** das Protokoll des Ausgangstors. Die Sandbox hat kein Ausgangstor (ADR-0073, Offen). Sie läuft ohne Netz. Für das OpenSandbox-Chart nennt nur das Handbuch die Vorgaben. Eine Konfigurationsprüfung im Helm-Chart gibt es nicht, weil der Baustein aus seinem eigenen Chart kommt.

**Verifikation:** `io.opaa.query.runlog.AgentRunLogWriter`, `AgentRunLogReader` und `AgentRunLogRetentionSettings` bestehen. ADR-0073 führt das „Ausgangstor mit Zulassungsliste“ weiter unter Offen.

**Themen:** sandbox, protokoll, aufbewahrung, personalrat, agenten, teil-schnitt

---

<a id="pr-3706"></a>

## PR #3706 — fix(query): Startabbruch durch doppelten Bean-Namen searchKnowledgeTool
- Gemergt: 2026-11-10
- Labels: keine
- Bezug: #1750, #3672, #3695
- Befund: 3 (Umbenennung mit dem Spike entfernt, Wächter bleibt)

**Laut PR:** Seit der Werkzeugschleife (#3695) brach `main` beim Start ab, wenn der Spike-Schalter `opaa.spike.tool-loop.enabled` an war. So lief die Demo. Ursache war ein doppelter Bean-Name `searchKnowledgeTool`. Der PR benennt das Spike-Werkzeug in `SpikeSearchKnowledgeTool` um. Neu ist der Wächter `BeanNameUniquenessTest`: Er verlangt eindeutige Bean-Namen über alle `@Component`-Klassen, ohne Bedingungen auszuwerten.

**Geliefert:** wie beschrieben, mit Reproduktionsnachweis.

**Verifikation:** Noch am selben Tag entfernt PR #3758 („Testweg „@test“ und Spike-Schalter entfernen“, 2026-11-10) das Paket `io.opaa.query.spike` mitsamt `SpikeSearchKnowledgeTool`. `OPAA_SPIKE_TOOL_LOOP_ENABLED` steht jetzt in `RetiredSettingVariables`. Zum Stichtag besteht nur noch `backend/src/test/java/io/opaa/architecture/BeanNameUniquenessTest.java`.

**Themen:** agenten, spike, startfehler, architekturtest, später-entfernt

---

<a id="issue-3808"></a>

## Issue #3808 — feat(ops): Rollen je Backend-Instanz – Anfragen und Indexierung getrennt betreiben
- Geschlossen: 2026-11-28 (not planned)
- Labels: enhancement, backend, size:L, architecture
- PRs: keine (Nachzug in der Doku: PR #3923, 2026-11-29)
- Befund: 1 (zurückgestellt, nicht umgesetzt)

**Laut Issue:** Hindernis der Betriebsarchitektur „groß“ aus ADR-0076. Jede Backend-Instanz macht alles: Fragen, Uploads, Indexierung, geplante Läufe. Zu klären waren Rollen je Instanz (`api`/`worker`), eine Auftragswarteschlange in der Datenbank, die Upload-Verarbeitung über Worker, getrennte Deployments und NetworkPolicies je Rolle. Abnahme: Entscheidung dokumentiert, bei Trennung Umsetzungs-Issues unter #1439.

**Geliefert:** Kein Code, kein eigenes ADR. Maintainer-Entscheidung vom 28.11.2026: zunächst nicht umsetzen. Begründung im Abschlusskommentar: Die Architektur „mittel“ läuft mit gleichrangigen Instanzen, Mehrinstanzbetrieb, Datenbank-Umschaltung und Schreibwiederholung sind belegt (#3807, #3916). PR #3923 führt die Rollen in ADR-0076 und in `docs/ROADMAP.md` (Abschnitt J) als „zurückgestellt“. „Groß“ ist bis dahin ein „mittel“ mit replizierter Datenbank, mehr Instanzen und getrennten Netzbereichen, ohne eigenen Indexierungsbereich. Wiedereröffnung, sobald ein Haus mit getrenntem Betrieb konkret wird.

**Verifikation:** `DatabaseMigrationMode.Mode` kennt weiter nur `SERVE`, `MIGRATE`, `AWAIT_MIGRATION`. `docs/decisions/0076-betriebsarchitekturen-klein-mittel-gross.md` liegt vor, mit dem Hindernis als zurückgestellt.

**Themen:** betrieb, skalierung, worker-rollen, zurückgestellt, not-planned

---

<a id="issue-3818"></a>

## Issue #3818 — Security-Delta: Sandboxen erreichen sich unter Compose gegenseitig (ICC an)
- Geschlossen: 2026-11-15 (completed)
- Labels: bug, setup, size:S, security
- PRs: #3831 (2026-11-15)
- Befund: 2 (Lücke nur dokumentiert statt geschlossen)

**Laut Issue:** Unter Compose hängen alle Sandboxen im Netz `opaa-sandboxes` mit erlaubtem Verkehr zwischen Containern (ICC). Ein Skript aus `run_code` kann einen Listener öffnen. So können Fundstellen über Läufe verschiedener Personen abfließen (Agent-Verwaltung oder Prompt-Injection). Abnahme: ICC per `enable_icc: "false"` aus, Prüfung in `check_compose_defaults.sh`, Aussagen in ADR-0073 korrigieren, Nachweis mit zwei Sandboxen. Die Abnahmekriterien sind im Issue-Body abgehakt.

**Geliefert:** Das Gegenteil des geforderten Wegs. PR #3831 nimmt den zunächst gebauten Umbau (Dienst im Host-Netz, ICC aus, eigenes Netz, erweitertes Prüfskript) auf Maintainer-Entscheidung zurück: „nur dokumentieren“. ICC einfach abzuschalten trennt den Sandbox-Dienst vom Ausführungsagenten. Die drei erprobten Netzvarianten brauchen Firewall-Regeln auf dem Host. Geliefert sind: ADR-0073 Entscheidung 4 beschreibt das geteilte Netz und ein neues Restrisiko (Compose nur für Einzelbetrieb, Demos, vertrauenswürdige Nutzerkreise; Kubernetes für Mehrbenutzerbetrieb mit sensiblen Daten), Handbuchabschnitt „Grenzen unter Docker Compose“, zwei Kommentarzeilen in `docker-compose.sandbox.yml`. Keine Konfigurationsänderung, keine Prüfung im Skript. Sandboxen verschiedener Personen sind nur unter Kubernetes (NetworkPolicy) getrennt. Die Behördenunterlagen wurden erst mit #3858 nachgezogen („ohne Internet“ statt „ohne Netz“).

**Verifikation:** `docker-compose.sandbox.yml` (Netz `opaa-sandboxes`): `internal: true`, kein `enable_icc`; Kommentar nennt die gegenseitige Erreichbarkeit. `docs/handbuch/betrieb/sandbox.md` enthält „Grenzen unter Docker Compose“.

**Themen:** sicherheit, sandbox, compose, restrisiko-dokumentiert, anders-geschnitten

---

<a id="issue-3865"></a>

## Issue #3865 — feat(design): Erscheinungsbild an das Markenkonzept angleichen
- Geschlossen: 2026-11-26 (completed)
- Labels: enhancement, epic, frontend
- PRs: keine (Lieferung über Sub-Issues #3866, #3867, #3868)
- Befund: 2 (Logo nur temporär und ohne Unterzeile, Schrift und Kontrast offen)

**Laut Issue:** Das Produkt (Oberfläche, Mails, Handbuch, Behördenunterlagen, Homepage, Dashboards) wird auf den Style Guide des Marketings umgestellt: Farben, Schreibweise „opaa“ klein, Logo als Wortmarke mit Unterzeile „open project ai assistant“ plus Fassung ohne Unterzeile. Offene Fragen: Kontrast Hellblau, Hausschrift URW Dock (Lizenz), Bildzeichen.

**Geliefert:** Farben (#3866/PR #3869), Schreibweise (#3867/PR #3871) und ein **temporäres** Logo mit neuem Claim (#3868/PR #3870), alles am 26.11.2026. Laut Abschlusskommentar bleiben beim Marketing offen: Kontrast Hellblau, Hausschrift (Lizenz), Bildzeichen/Favicon, Reinzeichnung als SVG. **Abweichungen:** Die Wortmarke kam ohne Unterzeile (Langform aus dem Logo heraus, markenrechtliche Prüfung offen). Die Hausschrift wurde nicht übernommen. Das temporäre Logo und der Dunkelmodus wurden schon am Folgetag ersetzt: Logo und Favicon aus den Originaldateien (#3887/PR #3898), Dunkelmodus nach Style Guide mit weißen Schaltflächen (#3884/PR #3896). Beide Nachfolger hängen nicht am Epic.

**Verifikation:** `docs/design/logo/original/` (Wortmarke, Zeichen) und `frontend/src/shared/theme/tokens.ts` (Dunkelblau `#242855`) bestehen. `BrandingDefaults.CLAIM` = „opaa weiß, was war, und hilft bei dem, was kommt.“

**Themen:** marke, erscheinungsbild, logo, farben, epic, teil-schnitt

---

<a id="issue-3866"></a>

## Issue #3866 — feat(design): Farben des Markenkonzepts übernehmen
- Geschlossen: 2026-11-26 (completed)
- Labels: enhancement, backend, frontend, size:M
- PRs: #3869 (2026-11-26)
- Befund: 3 (Dunkelmodus-Teil am Folgetag durch #3896 ersetzt)

**Laut Issue:** Dunkelblau, Hellblau, Mittelblau, Hellblaugrau und Grau werden Standard in Frontend-Tokens, Branding-Standardakzent, Mails, Handbuch-Theme, Homepage, Grafana-Dashboards und UI-Lab-Vorlage. Mittelblau ist die Aktionsfläche in allen Schemata. Das dunkle Schema steht auf Dunkelblau statt auf neutralem Grau. Alte Werte `#012142`, `#1292EE`, `#0B6FBC` verschwinden.

**Geliefert:** PR #3869 wie beschrieben. Skalen neu abgeleitet, Branding-Standardakzent `#1292EE` → `#0055A4`, Mails, Handbuch, Homepage, Dashboards, Leitlinien 2.1–2.4. Dunkles Schema mit `bg-1..3` = Navy-950/900/800 (`#151731` als Seitengrund), Mittelblau-Schaltflächen mit weißer Schrift. Migration `identity/V2026.11.26.1` setzt einen gespeicherten alten Standardakzent auf NULL. **Später ersetzt:** Am 27.11. stellt #3884/PR #3896 den Dunkelmodus nach dem neuen Style-Guide-Stand um: Seitengrund `#242855`, Karten `#2A2E5E`/`#2F3466`, Nebentext `#C9DBF2`, Schaltflächen weiß mit dunkelblauer Schrift, Akzenttext Blau-400. Das helle Schema aus #3869 steht.

**Verifikation:** `tokens.ts` trägt die Markenskalen. Die Migration `V2026.11.26.1` ist durch #3942 (Baselines für 0.1.0) entfallen; die Regel „Standard nicht speichern“ in `BrandingSettingsRules` bleibt.

**Themen:** marke, farben, dunkelmodus, kontrast, später-ersetzt

---

<a id="issue-3868"></a>

## Issue #3868 — feat(design): Logo auf neue Wortmarke umstellen
- Geschlossen: 2026-11-26 (completed)
- Labels: enhancement, frontend, size:M
- PRs: #3870 (2026-11-26)
- Befund: 3 (temporäre Fassung am Folgetag durch #3898 ersetzt), dazu 2 (ohne Unterzeile)

**Laut Issue:** Neue Wortmarke „opaa“ ersetzt das Logo „Fundstelle“: Fassungen hell/dunkel, mit und ohne Unterzeile „open project ai assistant“, Icon-Raster. Betroffen: `docs/design/logo/`, `BrandMark`, Favicon, Apple-Touch-Icon, Handbuch, Homepage, README, Leitlinie 7.1.

**Geliefert:** PR #3870 nach Entscheidung vom 26.11.: eine **temporäre** Fassung, nachgebaut aus der freien Schrift Saira und in Pfade gewandelt. Bildzeichen ein unterstrichenes „o“. Generator `build_logo.py`. Neuer Standard-Claim mit Migration `identity/V2026.11.26.2`. **Abweichung:** keine Fassung mit Unterzeile, die Langform bleibt wegen offener Markenrecherche draußen. **Später ersetzt:** #3887/PR #3898 (27.11.) setzt die Originaldateien des Marketings ein (Wortmarke hell/dunkel, „Zeichen“ = hellblaues a mit Balken als Favicon und App-Icon). Saira und das „o“-Bildzeichen entfallen. Das Zeichen gilt im Style Guide weiter als Vorschlag.

**Verifikation:** `docs/design/logo/original/` mit `wortmarke.svg`, `wortmarke-auf-blau.svg`, `zeichen-*.svg`. Kein Saira mehr unter `docs/design` und `frontend/src`. Die Migration `V2026.11.26.2` ist durch #3942 entfallen.

**Themen:** marke, logo, favicon, claim, temporär, später-ersetzt

---

<a id="issue-3888"></a>

## Issue #3888 — feat: Antwortqualität bei Fehlanzeigen verbessern
- Geschlossen: 2026-11-27 (completed)
- Labels: enhancement, epic, backend, evaluation
- PRs: keine (Lieferung über Sub-Issues #3889–#3895)
- Befund: 2 (Wirkung auf Antwortebene nicht nachgewiesen)

**Laut Issue:** Antworten in Chat und Agentenlauf melden zu oft eine falsche Fehlanzeige, hängen unnötige Hinweise an oder verwechseln die Bezugsgröße. Sieben Pakete: Agentenfehler, Antwort-Eval mit Vorher/Nachher-Messung, Lückenregeln, Passagenkopf, Tabellen-Titelzeile, deterministische Fehlanzeige-Prüfung, Kennungsnormalisierung.

**Geliefert:** Alle sieben Pakete gemergt: #3899, #3903 (+ #3907), #3900, #3902, #3904, #3905, #3901. Vorher/Nachher-Messung im Abschlusskommentar (ein Modell, Temperatur 0): Kontextebene 18/19 → 19/19 und 9/11 → 11/11; drei Tabellenfälle gelöst. **Abweichung:** Auf Antwortebene besteht das Messmodell schon vorher alle Fälle (10/10, 10/10, 11/11). Die Wirkung von Lückenregeln und Fehlanzeige-Prüfung ist mit diesem Fallsatz nicht in Zahlen belegbar, dazu bräuchte es ein schwächeres Modell oder schwerere Fälle. Eine leichte Verschlechterung ist vermerkt (aq-wr-03: Bezug „unter drei Jahren“ fehlt). Folge-Issues: keine.

**Verifikation:** `io.opaa.query.absence` (`AbsenceRecheck`, `AbsenceClaims`, `QuestionKeyTerms`), `eval/corpus/answer-quality/` und `eval/golden/answer-quality.json` bestehen.

**Themen:** antwortqualität, fehlanzeige, eval, retrieval, epic, wirkung-unbelegt

---

<a id="issue-3920"></a>

## Issue #3920 — refactor(backend): Kommentarprosa kürzen, Hilfsfunktionen zentralisieren, kleine Duplikate auflösen
- Geschlossen: 2026-11-28 (completed)
- Labels: backend, size:L, refactoring
- PRs: #3921 (2026-11-28)
- Befund: 2 (mehrere Umfangspunkte bewusst gelassen)

**Laut Issue:** Teil 1 der Backend-Vereinfachung ohne Verhaltensänderung. (1) 1.387 Javadoc-Blöcke über 5 Zeilen auf den Vertrag kürzen. (2) Hilfsfunktionen in `io.opaa.common`: SHA-256-Hex (27 Kopien) und gleichförmige `InterruptedException`-Behandlung (85×). (3) Kleine Duplikate: `OidcSecurityConfig`/`DevSecurityConfig`, `CredentialsEncryptor`/`SettingsEncryptor`, `AuditEventCatalog`/`AuditSelfDisclosurePayload`, Aufbewahrungseinstellungen Audit/Diagnose.

**Geliefert:** PR #3921: Javadoc über 5 Zeilen von ~1.390 auf ~100. `io.opaa.common.Sha256` ersetzt 25 Kopien. `auth.ApiAuthorizationRules` bündelt die Regeln der Ketten `dev` und `oidc`. `AccountQuery` nutzt die Prüfung von `LocalUserQuery`. Netto ≈ −8,6k Zeilen. **Nicht geliefert (bewusst gelassen):** `InterruptedException`-Helfer (kein gleichförmiges Muster), Encryptor-Paar (unterschiedliche Semantik), Audit-Katalog vs. Selbstauskunft (gewollte Trennung), Aufbewahrung Audit/Diagnose (JPA-Entities). Von vier Duplikat-Paaren ist also eines aufgelöst.

**Verifikation:** `backend/src/main/java/io/opaa/common/Sha256.java` und `auth/ApiAuthorizationRules.java` bestehen. `ApiAuthorizationRules.java` steht inzwischen in `.github/data-impact-paths.txt` (#3931).

**Themen:** refactoring, backend, kommentare, duplikate, teil-schnitt

---

## Anhang: geprüfte Vorgänge ohne Befund

**Issues (218, davon 43 Alarm-Issues aus CI-Läufen):**

#921, #1062, #1464, #1747, #1748, #1749, #1750, #1751, #1752, #1754, #2304, #2312, #2615, #2633,
#2640, #2671, #2959, #3025, #3393, #3416, #3480, #3481, #3482, #3483, #3486, #3488, #3490, #3491,
#3493, #3495, #3499, #3501, #3502, #3504, #3506, #3507, #3508, #3511, #3512, #3513, #3514, #3515,
#3521, #3523, #3524, #3525, #3532, #3538, #3547, #3549, #3550, #3551, #3553, #3554, #3557, #3563,
#3565, #3571, #3575, #3577, #3579, #3581, #3585, #3587, #3588, #3589, #3590, #3600, #3601, #3602,
#3603, #3604, #3605, #3606, #3615, #3617, #3619, #3620, #3622, #3623, #3624, #3625, #3626, #3627,
#3628, #3630, #3633, #3637, #3638, #3639, #3641, #3642, #3643, #3644, #3645, #3650, #3651, #3654,
#3655, #3656, #3659, #3661, #3662, #3663, #3664, #3665, #3666, #3667, #3670, #3671, #3672, #3673,
#3674, #3677, #3678, #3679, #3682, #3685, #3691, #3693, #3696, #3698, #3710, #3712, #3713, #3714,
#3715, #3716, #3717, #3721, #3722, #3723, #3724, #3725, #3726, #3727, #3728, #3729, #3730, #3731,
#3732, #3733, #3740, #3741, #3742, #3743, #3747, #3764, #3765, #3780, #3794, #3797, #3803, #3805,
#3806, #3807, #3809, #3812, #3813, #3814, #3816, #3819, #3820, #3821, #3823, #3824, #3825, #3826,
#3827, #3830, #3833, #3839, #3840, #3842, #3843, #3845, #3846, #3848, #3850, #3851, #3855, #3856,
#3858, #3859, #3862, #3864, #3867, #3872, #3874, #3876, #3877, #3880, #3881, #3884, #3885, #3887,
#3889, #3890, #3891, #3892, #3893, #3894, #3895, #3897, #3908, #3910, #3913, #3916, #3919, #3922,
#3927, #3928, #3929, #3930, #3931, #3934, #3939, #3941

**Pull Requests ohne Issue-Verknüpfung (63):**

PR#3489, PR#3527, PR#3528, PR#3529, PR#3530, PR#3531, PR#3533, PR#3534, PR#3536, PR#3539, PR#3541,
PR#3543, PR#3544, PR#3545, PR#3546, PR#3564, PR#3566, PR#3567, PR#3568, PR#3569, PR#3573, PR#3574,
PR#3580, PR#3596, PR#3597, PR#3599, PR#3610, PR#3658, PR#3669, PR#3676, PR#3689, PR#3703, PR#3704,
PR#3708, PR#3720, PR#3746, PR#3749, PR#3752, PR#3763, PR#3766, PR#3767, PR#3769, PR#3775, PR#3776,
PR#3777, PR#3779, PR#3782, PR#3784, PR#3785, PR#3786, PR#3789, PR#3790, PR#3791, PR#3792, PR#3793,
PR#3795, PR#3796, PR#3799, PR#3800, PR#3903, PR#3907, PR#3923, PR#3926
