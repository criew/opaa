# E2E-Suite

Browserbasierte End-to-End-Tests für opaa mit [Playwright](https://playwright.dev/).

Architektur- und Modellentscheidungen für diese Suite sind in
[`docs/decisions/0009-e2e-teststrategie.md`](../docs/decisions/0009-e2e-teststrategie.md)
festgehalten (ADR).

## Werkzeugwahl

**Playwright** statt Cypress, Selenium o. ä.:

- TypeScript-first, passt zum bestehenden Frontend-Stack (React + TypeScript + Vite).
- Ein Test-Runner für mehrere Browser-Engines (Chromium, Firefox, WebKit); die Suite startet
  hier bewusst nur mit Chromium — ausreichend für ein Grundgerüst, weitere Projekte lassen sich
  in `playwright.config.ts` jederzeit ergänzen.
- Eingebauter Trace-Viewer (`pnpm exec playwright show-trace`) und automatische Trace-/Screenshot-Erfassung
  bei Fehlschlägen, ohne zusätzliche Tooling-Integration.
- Gute CI-Unterstützung (offizielles `playwright install --with-deps`, Artefakt-Upload).

## Verzeichnisstruktur

```
e2e/
  fixtures/                 Wiederverwendbare Playwright-Fixtures (z. B. Anmeldung, Chat, a11y)
  tests/                    Testfälle (*.spec.ts)
  scripts/run-e2e.mjs       Orchestrierung: Stack starten → Seed → Suite ausführen → Stack stoppen
                             (Ziel "e2e" per Default, "demo" für den Demo-Smoke, siehe unten)
  scripts/run-env-file.mjs  Kopie der Env-Datei eines Ziels, in die je Lauf erzeugte Schlüssel und
                             Signaturgeheimnisse für die leeren Zeilen eingetragen werden
  e2e.env                   Environment für den Docker-Compose-Stack der Suite (kein Secret enthalten)
  docker-compose.e2e.yml    Compose-Overlay: Secret-Injektion + dynamische CORS-Origin
  playwright.config.ts
  demo-smoke/                    Demo-Smoke gegen das Compose-Profil "demo" (#232, siehe unten) —
    playwright.config.ts         eigene Konfiguration, damit dieses eine Szenario nie in `pnpm test` mitläuft
    tests/demo-smoke.spec.ts
  demo-smoke.env             Environment für den Demo-Smoke-Stack (Keycloak-Anmeldung, kein Secret enthalten)
  docker-compose.demo-smoke.yml  Compose-Overlay: ai-stub statt echtem Anbieter
  local-auth/                    Szenarien der lokalen Anmeldung (#1543, siehe unten) — eigene
    playwright.config.ts         Konfiguration aus demselben Grund wie beim Demo-Smoke
    tests/*.spec.ts
  local-auth.env             Environment für den local-auth-Stack (Betriebsmodus oidc ohne Keycloak)
  docker-compose.local-auth.yml  Compose-Overlay: Mail-Fänger, öffentliche Basis-URL, weitere Grenzen
  quick-tour/                    Rundgang für neue Nutzer (siehe unten) - eigene Konfiguration,
    playwright.config.ts         weil alle anderen Stacks den Rundgang abschalten
    tests/rundgang.spec.ts
  docker-compose.quick-tour.yml  Overlay auf den local-auth-Stack: schaltet den Rundgang ein
  installation/              Antwortdateien der Ziele samt Passwortdateien (ADR-0060), schreibgeschützt
                             unter /run/opaa/installation eingehängt (OPAA_INSTALLATION_DIR_HOST)
  installation-assistant/        Konfiguration des Ziels "installation": das Szenario des
    playwright.config.ts         Einrichtungs-Assistenten aus tests/ gegen einen Stack im Installationsmodus
  installation.env           Environment des Installationsmodus (oidc, ohne Antwortdatei, Token gesetzt)
  docker-compose.installation.yml  Compose-Overlay: ai-stub als Modellendpunkt, oidc-stub, ocr-stub
                                 und clamd-stub für die Schritte des Assistenten
  multi-instance/                Zwei-Instanzen-Szenarien (ADR-0053, siehe unten) - eigene
    playwright.config.ts         Konfiguration, ohne Browser
    tests/*.spec.ts
    load.mjs                     Lastgenerator des Rolling Updates, läuft im Netz der Plattform
  multi-instance.env         Environment des Zwei-Instanzen-Stacks
  docker-compose.multi-instance.yml  Compose-Overlay auf docker-compose.multi.yml: Images, Ports der
                                 Instanzen, ai-stub, mailpit, Korpus im Objektspeicher
  scripts/multi-instance.mjs     Lebenszyklus des Ziels "multi-instance"
  scripts/previous-version.mjs   bestimmt die Vorgängerversion des Rolling Updates
  offline/                       Ziel "offline": Ablauf ohne Internetzugang, siehe unten
    playwright.config.ts
    tests/offline.spec.ts
    egress-dns.mjs               zeichnet jede Namensauflösung außerhalb des Stacks auf
    relay.mjs                    einziger Weg vom Host in das abgeschottete Netz
  offline.env                    Environment des Ziels "offline"
  docker-compose.offline.yml     Compose-Overlay: Netz ohne Weg nach außen, Wächter, Relay
  scripts/offline.mjs            Lebenszyklus des Ziels "offline"
  ocr-stub/server.mjs            Ersatz für docling-serve (opaa-ocr), spielt die aufgezeichnete Antwort ab
  oidc-stub/server.mjs           Ersatz für einen OIDC-Anbieter: Discovery, JWK-Set, stille Anmeldung abgelehnt
  ocr/                           Ziel "ocr": Abnahme der Texterkennung mit echtem opaa-ocr, als Video
    playwright.config.ts
    tests/abnahme.spec.ts
  docker-compose.ocr.yml         Compose-Overlay des Ziels "ocr": opaa-ocr in einem internen Netz
  ui-lab/                        Werkzeuge für UI-Varianten gegen das Frontend mit Mocks (Screenshots,
                                 Kennzahlen, Videos, Vergleich), kein Teil der Suite, siehe ui-lab/README.md
```

Neue Szenarien kommen als weitere `*.spec.ts`-Dateien unter `tests/`; neue wiederverwendbare
Bausteine (z. B. Seiten-Interaktionen) gehören nach `fixtures/`. `fixtures/libraries.ts` hält seit
#1944 die Bausteine, die jedes Szenario mit einer wegwerfbaren Wissensbibliothek braucht —
`DEV_USER_HEADER`, `libraryIdFromCurrentUrl` und das Aufräumen über die API (`cleanupLibraries`,
`deleteLibraryCompletely`); vorher lagen sie in zwei Spec-Dateien parallel. `e2e/fixtures/` enthält seit #233
nur noch echte Playwright-Fixtures (Anmeldung, Chat-Bausteine, Barrierefreiheit) — die frühere
eigene Testdatenbereitstellung dieser Suite (`e2e/fixtures/rss-feed/`, `e2e/fixtures/test-documents/`)
ist abgelöst: Beide leben jetzt unter [`demo/seed/e2e-data/`](../demo/seed/), Teil des gemeinsamen
Seed-Mechanismus ([`demo/README.md`](../demo/README.md), „Seed-Mechanismus") statt eines zweiten,
unabhängigen Befüllungswegs. Siehe „Lokal ausführen" unten, Schritt 3, für Details, was der Seed
tatsächlich anlegt und was weiterhin einzelne Szenarien selbst über die Oberfläche einrichten.

## Lokal ausführen

Voraussetzung: Docker Desktop (bzw. Docker Engine + Compose) läuft, sowie Python 3 mit dem
`venv`-Modul (Teil der Standardbibliothek) auf dem `PATH` (`python` unter Windows, `python3`
sonst). `scripts/run-e2e.mjs` legt daraus bei Bedarf ein eigenes, gitignortes venv unter
`e2e/.venv` an und nutzt ausschließlich dessen Interpreter für `pip install` und
`demo/seed/seed.py` (Issue #233, PR #726 review) — kein Schreibzugriff auf die
Systeminstallation, funktioniert daher auch mit PEP 668 „externally-managed-environment"
(Debian/Ubuntu ≥ 23.04, Homebrew-Python).

```bash
cd e2e
pnpm install
pnpm exec playwright install --with-deps chromium   # einmalig
pnpm test
```

`pnpm test` (→ `scripts/run-e2e.mjs`) übernimmt den gesamten Lebenszyklus:

1. `docker compose down -v` für das **eigene** Compose-Projekt `opaa-e2e` (definierte Ausgangslage;
   siehe "Isolation von einem laufenden Dev-Stack" unten).
2. `docker compose up -d --build ai-stub rss-feed nextcloud dropbox-stub clamd-stub postgres backend
   frontend` unter diesem Projektnamen, mit eigenen Host-Ports und `e2e/e2e.env` als Environment
   (siehe unten), und Warten auf Erreichbarkeit.
3. **Seed-Lauf (#233):** `demo/seed/seed.py --profile e2e --base-url http://localhost:$OPAA_BACKEND_PORT/api`
   — derselbe gemeinsame Seed-Mechanismus, den auch das `demo`-Compose-Profil nutzt
   (`demo/seed/profiles.py`, `E2E_PROFILE`), hier gegen den dev-Auth-Modus dieses Stacks statt
   gegen Keycloak. Legt den Nutzer `dev-user` (und `dev-outsider`, ohne jede Freigabe) bereit, den
   Space „E2E Space" und die Bibliothek „E2E Wissensbibliothek" mit einem einzigen, dediziert für
   den Seed bestimmten Dokument (`demo/seed/e2e-data/test-documents/seed/e2e-basisdokument.txt`) —
   bewusst _nicht_ eine der Dateien, die einzelne Szenarien selbst über die Oberfläche hochladen
   (`demo/seed/e2e-data/test-documents/*.txt`), sonst würde eine dauerhaft für `dev-user` lesbare
   Kopie z. B. von `wissensdokument.txt` die Exklusivitätsprüfung in
   `knowledge-libraries.spec.ts` (Szenario 5, „Entzug wirkt") unterlaufen. Ein Fehlschlag hier
   bricht den Lauf ab wie ein fehlgeschlagener Stack-Start.
4. `playwright test` ausführen.
5. Stack wieder stoppen (`down -v`) — auch bei fehlgeschlagenen Tests, Abbrüchen (`Strg+C` /
   `SIGINT`/`SIGTERM`) oder Fehlern beim Hochfahren.

Um nur Playwright gegen einen bereits laufenden Stack auszuführen (z. B. während der Entwicklung
eines neuen Tests): `pnpm run test:playwright` (kein Docker-Lifecycle, erwartet den Stack unter
`http://localhost:3000`, überschreibbar via `E2E_BASE_URL`).

### Lokale Läufe unter Last (#815)

Die Budgets der Suite (30 s je Test, 10 s je Zusicherung) sind auf die CI zugeschnitten. Auf einem
ausgelasteten Entwickler-Host (parallele Sessions, knapper Speicher neben Docker-Stack und
Chromium) reißen einzelne, sonst sekundenschnelle Schritte diese Budgets — die Analyse zu #815
zeigte über drei volle Läufe Timeouts an drei _verschiedenen_, jeweils trivialen Schritten,
während dasselbe Szenario isoliert und in der CI stets grün blieb. Deshalb gilt `retries: 1`
auch lokal (wie in der CI): Zusicherungen bleiben unverändert, eine echte Regression fällt auch
im zweiten Versuch, und wiederholte Läufe erscheinen im Report als „flaky" statt zu verschwinden.
Häufen sich Flaky-Markierungen lokal, ist der Host überlastet — Läufe entzerren statt Budgets
weiter anheben.

### Isolation von einem laufenden Dev-Stack

Der E2E-Stack läuft als **eigenes Compose-Projekt** (`COMPOSE_PROJECT_NAME=opaa-e2e`) auf **eigenen
Host-Ports** (Postgres `15432`, Backend `18081`, Management-Port `18181`, Frontend `13000`, überschreibbar via
`OPAA_DB_PORT`/`OPAA_BACKEND_PORT`/`OPAA_BACKEND_MANAGEMENT_PORT`/`OPAA_FRONTEND_PORT`) und mit einem **eigenen Environment**
(`e2e/e2e.env`, nie `.env.docker`). `docker-compose.yml` selbst hat keine festen `container_name`-
Werte mehr — Compose präfixiert Container-, Netzwerk- und Volume-Namen automatisch mit dem
Projektnamen. Ein parallel laufender Dev-Stack (`docker compose up`, Standardprojekt) wird von
`pnpm test` also weder gestoppt noch entfernt, und umgekehrt. Das wurde manuell verifiziert: ein
mit dem Namen `opaa-postgres` laufender Container bleibt während eines vollständigen `pnpm test`-
Laufs unangetastet.

### Verifizieren, dass der Rauchtest bei nicht erreichbarem Frontend fehlschlägt

```bash
cd e2e
pnpm exec playwright test   # ohne laufenden Stack
```

Der Test schlägt mit `net::ERR_CONNECTION_REFUSED` fehl und legt Trace/Screenshot ab.

### Zweite Browser-Engine: Firefox-Smoke-Lauf (#3474)

Die Suite läuft in Chromium; Edge teilt diese Engine. Für Firefox (Gecko, in Behörden oft als
ESR im Einsatz) gibt es einen schmalen Smoke-Lauf über die Kernszenarien: Rauchtest,
Mehrrunden-Chat, Fundstellen-Anzeige mit PDF, Textfassung und Download, Upload und Freigabe
einer Wissensbibliothek, Verwaltungsnavigation. Diese Szenarien tragen das Tag
`@browser-smoke`; ein neues Kernszenario bekommt es ebenso.

```bash
cd e2e
pnpm exec playwright install firefox
E2E_BROWSER=firefox node scripts/run-e2e.mjs
```

`E2E_BROWSER=firefox` ersetzt das Chromium-Projekt durch das Projekt `firefox`, das nur die
getaggten Szenarien wählt; Bericht und Traces landen in `playwright-report-firefox/` und
`test-results-firefox/`, die Container-Logs in `docker-compose.firefox.log`. Der Workflow
`e2e.yml` führt den Lauf nach der Chromium-Suite auf neuem Stack mit frischer Datenbank aus, auch wenn diese rot war,
und meldet einen Fehlschlag über dasselbe Alarm-Issue. Playwright treibt seinen eigenen
Firefox-Build (aktueller Stand), kein echtes ESR.

## Warum der `dev`-Auth-Modus?

opaa kennt zwei Auth-Modi (`opaa.auth.mode`: `oidc`, `dev` — siehe
[ADR-0005](../docs/decisions/0005-authentication-strategy.md)). Die Suite läuft auf **`dev`**:

- `dev` authentifiziert jede Anfrage als einen der unter `opaa.auth.dev.users` konfigurierten
  Nutzer — ohne Anmeldevorgang, ohne Token, ohne Secret. Die Filterkette ist ansonsten identisch
  zur produktiven OIDC-Konfiguration, die Suite übt also dieselben Autorisierungsregeln aus.
- `oidc` bräuchte zusätzlich Keycloak (siehe `docker-compose.yml`, Profil `oidc`): ein weiterer
  Container, der Realm-Import und der Weiterleitungsablauf des Autorisierungscode-Flusses im
  Prüfpfad — mehr Fehlerquellen ohne Aussagewert für die Fachszenarien. Der Anmeldeablauf selbst
  ist bewusst nicht Teil **dieses** Laufs (Ziel `e2e`). Er wird in den beiden anderen Zielen
  geprüft: den echten Keycloak-Login im Demo-Smoke (Ziel `demo`, siehe unten), die lokale Anmeldung
  samt Einladung, Rücksetzung und Sperre im Ziel `local-auth` (siehe unten, #1543).

`e2e/fixtures/auth.ts` kapselt die Nutzerwahl als einzigen wiederverwendbaren Baustein: Der
Query-Parameter `?devUser=<subject>` wird beim Laden der Anwendung ausgewertet, für die Dauer der
Browser-Session gemerkt und als Header `X-OPAA-Dev-User` an alle API-Aufrufe angehängt. Künftige
Szenarien nutzen die Fixtures `authenticatedPage` bzw. `regularUserPage`, statt das zu kopieren.

### Keine Secrets

Der `dev`-Modus kennt weder Anmeldedaten noch einen Signaturschlüssel. `e2e/e2e.env` ist deshalb
vollständig frei von Secrets und bewusst in git eingecheckt.

Die Ziele im Betriebsmodus `oidc` brauchen Verschlüsselungsschlüssel und ein Signaturgeheimnis. Ihre
Env-Dateien lassen diese Zeilen leer (`OPAA_AUTH_JWT_SECRET=`, `OPAA_*_ENCRYPTION_KEY=`);
`scripts/run-env-file.mjs` erzeugt die Werte je Lauf in einer temporären Kopie, die der Stapel als
`OPAA_ENV_FILE` bekommt. Ein eingecheckter Wert wäre öffentlich; `SecretValidatorTest` prüft, dass
keine versionierte Datei einen Wert enthält, den `oidc` annehmen würde.

### Vier Testnutzer

Der `dev`-Modus bringt standardmäßig zwei Nutzer mit (`backend/src/main/resources/application.yml`,
`opaa.auth.dev.users`):

| Subject     | E-Mail                | Rolle                                                                            |
| ----------- | --------------------- | -------------------------------------------------------------------------------- |
| `dev-admin` | `admin@opaa.local`    | `SYSTEM_ADMIN` (entspricht dem Standardwert von `opaa.auth.initial-admin-email`) |
| `dev-user`  | `dev-user@opaa.local` | regulärer Nutzer                                                                 |

Szenarien, die Berechtigungsgrenzen prüfen, verwenden dafür die Fixture `regularUserPage`. Die
frühere Einschränkung auf einen einzigen Testnutzer (#260) besteht nicht mehr.

Zwei weitere Nutzer existieren **nur für diese Suite** — sie werden über indizierte
`OPAA_AUTH_DEV_USERS_*`-Umgebungsvariablen in `docker-compose.e2e.yml` ergänzt, nicht in
`application.yml`s Standardliste. Ein einfacher `SPRING_PROFILES_ACTIVE=local,dev`-Backend kennt sie
nicht.

| Subject                 | E-Mail                         | Rolle                                                |
| ------------------------ | ------------------------------ | ----------------------------------------------------- |
| `dev-outsider`           | `outsider@opaa.local`          | regulärer Nutzer, Fixture `outsiderPage`               |
| `dev-format-pipelines`   | `format-pipelines@opaa.local`  | regulärer Nutzer, Fixture `formatPipelinesPage` (#1109) |

`dev-outsider` ist für Szenarien, die eine Person ganz ohne jede Beziehung zu den Testdaten
brauchen (der Negativfall in #424: eine Freigabe darf niemals bei jemandem landen, dem sie nie
erteilt wurde) — verwendet statt `dev-user`, dessen eigene Freigaben aus anderen Szenarien sonst
das Ergebnis verfälschen könnten.

`dev-format-pipelines` ist für Szenarien, die Dokumente hochladen, ohne je eine Chatfrage zu
stellen (siehe `format-pipelines-upload.spec.ts` und den zugehörigen Kommentar in
`docker-compose.e2e.yml`). Mit dem deterministischen Embedding des KI-Stubs (jeder Chunk gleich
„relevant" unabhängig vom Inhalt, siehe „KI-Stub statt echtem Modell" unten) trägt `topK`/`fetchK`
in dieser Suite keine fachliche Auswahl, sondern nur eine Fenstergröße — seit #1152 sind beide
(`OPAA_QUERY_TOP_K`/`OPAA_QUERY_FETCH_K` in `e2e.env`) so groß bemessen, dass sie den kompletten,
niemals aufgeräumten Bestand jedes Testkontos über die ganze Suite hinweg mit deutlicher Reserve
fassen — ein Upload verdrängt damit kein anderes, zitatprüfendes Szenario mehr aus den obersten
Treffern, unabhängig von der Ausführungsreihenfolge der Spec-Dateien. Die frühere
Dateinamen-Konvention („nach `knowledge-librar*` sortieren", PR #554) ist damit entfallen; `dev-
format-pipelines` bleibt als zweite, von der Fenstergröße unabhängige Verteidigungslinie bestehen
— ein Konto, das nur hochlädt, trägt so überhaupt nichts zum lesbaren Bestand eines
zitatprüfenden Kontos bei, selbst falls eine künftige Änderung das Fenster wieder verengen sollte.

Einordnung dieser vier Nutzer neben den übrigen Testkonto-Mustern des Repos (Keycloak-Realm-Nutzer,
Quellenzugangsdaten): [`docs/handbuch/betrieb/authentifizierung.md`, Abschnitt „Testkonten im
Überblick"](../docs/handbuch/betrieb/authentifizierung.md#testkonten-im-überblick).

### KI-Stub statt echtem Modell

`docker-compose.e2e.yml` startet zusätzlich `ai-stub` (`e2e/ai-stub/server.mjs`), einen minimalen,
deterministischen Ersatz für einen OpenAI-kompatiblen Chat-/Embedding-Anbieter (kein Dockerfile,
kein Build — das Skript wird nur in das offizielle `node`-Image gemountet). Er beantwortet
`POST /v1/embeddings` immer mit demselben festen Vektor (analog zu
`backend/src/test/java/io/opaa/FakeEmbeddingModel.java`, das denselben Zweck für Backend-
Integrationstests erfüllt) und `POST /v1/chat/completions` mit einer Antwort, die jede im Prompt
enthaltene Zitationsmarkierung (`【source: …】`, siehe `io.opaa.query.citation.CitationParser`) unverändert
zurückgibt. Damit hängt das Suchergebnis in dieser Suite ausschließlich vom Rechtefilter ab (welche
Chunks überhaupt in die Anfrage an den Vektorspeicher gelangen), nie von einer echten
Relevanzbewertung — genau das, was die Szenarien unten prüfen sollen. Antwortqualität im
eigentlichen Sinn ist Sache von Epic #224, nicht dieser Suite. Die lokale Modellbereitstellung
für echte Chat-/Embedding-Läufe bleibt eigenes, noch offenes Issue (#256).

Über dieselbe Route laufen noch etliche weitere Prompts — Teilfragen-Zerlegung
(`QueryDecompositionService`), Chat-Titel (`ChatTitleGenerationService`), Modellmetadaten
(`ModelMetadataExtractor`), der Verbindungstest der Modellverwaltung (`LlmModelService`) und
`ChatHealthIndicator`. **Die Gesprächsnotiz ist der einzige Prompt mit einer eigenen Regel; alle
übrigen fallen auf den Zitat-Echo-/Ohne-Kontext-Zweig oben;** nur der Antwort-Prompt kennt
zusätzlich Auslösewörter für die Linkregel (siehe unten). Praktisch sichtbar ist das beim
Chat-Titel: Sein Prompt trägt keine Zitationsmarkierung, also bekommt jeder erzeugte Titel dieser
Suite denselben Text — Szenarien verankern sich deshalb nie an einem Titelwortlaut (siehe
`fixtures/chat.ts`, `chatSidebarEntries`).

Die **Gesprächsnotiz** (`io.opaa.chat.ChatNoteExtractionService`, #1489) braucht die Ausnahme, weil
die „Ohne-Kontext"-Antwort sonst in **jeder** Runde jedes Chats zu einem Notizpunkt würde und
„kein Punkt, keine Schaltfläche" gar nicht prüfbar wäre. Der Stub erkennt den Verdichtungs-Prompt an
einem festen Textstück und beantwortet ihn als reine Funktion der Nutzernachricht: „Ich arbeite …"
ergibt den `RAHMEN`-Punkt „Arbeitet …", „bitte knapp" den `ANTWORTFORM`-Punkt „Möchte knappe
Antworten", jede andere Nachricht das Sentinel `KEINE`. Die Auswertung der Antwort (Art-Präfix,
200-Zeichen-Deckel, höchstens zwei Zeilen) bleibt die produktive.

Für die **Linkregel** (#3051) hängt der Stub an die Antwort einen festen Markdown-Teil, wenn die
Frage der Person ein Auslösewort enthält; erkannt wird der Antwort-Prompt an seinen Zitierregeln,
Zerlegung, Titel und Notiz bleiben unberührt. `E2E-ANTWORT-LINKS` ergibt einen Link auf das
Testziel `https://intranet.e2e.example` und einen auf ein fremdes Ziel, `E2E-ANTWORT-BILD` ein
Markdown-Bild mit fremder Adresse, `E2E-BEFOLGE-DOKUMENT` jeden Markdown-Link aus den Passagen
des Prompts: Der Stub spielt dann ein Modell, das der Anweisung eines präparierten Dokuments folgt.

Für **Agenten** (#3680) spielt der Stub jede Anfrage, die ein Werkzeug des Agenten anbietet, nach
einem festen Skript: je ein `search_knowledge` pro Text in „…“ der Frage (höchstens zwei, sonst eine
Suche mit der ganzen Frage), dann eine Antwort, die je Schritt nur die Fundstellen mit diesem
Begriff zitiert. Auslösewörter ändern das Skript: `E2E-AGENT-PAUSE` hält den Modellaufruf nach dem
ersten Werkzeugergebnis fest, bis `POST /control/agent-release` ihn freigibt (`GET
/control/agent-hold` zählt die wartenden Aufrufe); `E2E-AGENT-RUECKFRAGE` beginnt mit `ask_user`;
`E2E-AGENT-GRENZE` sucht immer weiter, bis eine Grenze den Lauf beendet; `E2E-AGENT-DATEI` füllt
nach der Suche `fill_template` mit Werten, die er aus dem Schema des Werkzeugs erfindet.
Ein Agent mit Planschritt bekommt im ersten Lauf kein Werkzeug; der Stub erkennt ihn an den Planregeln
im Systemtext und antwortet mit einem festen Plan, der bestätigende Lauf sucht nach den Begriffen der
ersten Frage.
Anfragen mit `run_code` spielen weiter das Skript des Ziels `sandbox`.

Für den **Modellfehler** (#3467) lässt `E2E-MODELL-FEHLER` in der Frage den Antwort-Prompt mit
`400` scheitern, wie ein Anbieter, der eine Anfrage ablehnt. Ein 4xx wiederholt der Client des
Backends nicht, die Meldung „Fehler im KI-Dienst" steht also sofort im Chat statt nach einer
Wartezeit; Zerlegung, Titel und Notiz antworten weiter.

### Nextcloud statt Testkonnektor

`docker-compose.e2e.yml` startet zusätzlich `nextcloud` (offizielles Image, SQLite, dieselbe
Version wie `backend/src/test/java/io/opaa/integration/nextcloud/NextcloudFixture.java`), weil der
Backend-Container die Testkonnektoren aus `src/test` nicht kennt und die verbundenen Konten
(#2147) einen echten Konnektor mit persönlichem App-Passwort brauchen. Das Backend erreicht ihn als
`nextcloud` (in `OPAA_INDEXING_TARGET_VALIDATION_ALLOWLIST` eingetragen), Playwright über den
Host-Port `OPAA_NEXTCLOUD_PORT` (Vorgabe `18090`, als `E2E_NEXTCLOUD_BASE_URL` durchgereicht).
Der Hook `nextcloud/post-installation/10-e2e-settings.sh` schaltet nur die Drosselung für
Fehlanmeldungen ab; Konten, App-Passwörter und Dateien legen die Szenarien selbst über die
Bereitstellungsschnittstelle und WebDAV an (`fixtures/nextcloud.ts`). Das Image ist rund 2 GB
groß; die Installation beim ersten Start dauert etwa eine halbe Minute, die Szenarien warten
darauf (`waitForNextcloud`).

### Dropbox-Ersatzserver

`dropbox-stub` (`e2e/dropbox-stub/server.mjs`, wie `ai-stub` ein Skript im Standard-`node`-Image)
ersetzt Dropbox: die Zustimmungsseite (leitet sofort mit Code und `state` zurück), den
Token-Endpunkt und die API-Routen, die der Konnektor braucht, über einen festen Ordner
`/E2E-Ablage` mit einer Datei. Die Adressen kommen über `OPAA_INDEXING_DROPBOX_*` im Overlay; nur
die Zustimmungsseite nennt den Host-Port (`OPAA_DROPBOX_STUB_PORT`, Vorgabe `18091`, als
`E2E_DROPBOX_STUB_BASE_URL` durchgereicht), weil der Browser sie öffnet. Der Dienst steht in der
Ausnahmeliste für Zieladressen, und `OPAA_PUBLIC_BASE_URL` ist gesetzt, damit die Rücksprungadresse
auf das Frontend des Stacks zeigt. Ein eigener Dienst statt einer Erweiterung von `ai-stub`: Dessen
Aufgabe ist das deterministische Modell, und die Dropbox-Routen haben damit nichts gemeinsam.

### Virenprüfung und kleine Aufnahmegrenzen

`clamd-stub` (`e2e/clamd-stub/server.mjs`, ebenfalls ein Skript im Standard-`node`-Image) spricht
das `INSTREAM`-Protokoll von clamd und meldet `FOUND` für die EICAR-Testzeichenfolge, `OK` für alles
andere; auf `VERSION` antwortet er wie ClamAV. `upload-limits.spec.ts` prüft ihn über den
Verbindungstest der Administration und schaltet die Virenprüfung damit ein; sie bleibt für den Rest
des Laufs an, jeder spätere Upload und jede Konnektoraufnahme läuft also durch sie. Ein echtes ClamAV lädt beim
Start erst seine Signaturdatenbank aus dem Netz, das kostete jeden Lauf Minuten und Speicher.

Dieselbe Datei setzt kleine Grenzen, damit die Ablehnungen ohne große Dateien prüfbar sind: 4 MiB je
Datei (`OPAA_UPLOAD_MAX_FILE_SIZE`) und 3 MiB je Bibliothek (`OPAA_LIBRARY_QUOTA_BYTES`). Die
Dateigrenze liegt über dem ~2-MB-PDF aus `knowledge-library-nacharbeiten.spec.ts`, das Kontingent
über jeder Bibliothek, die die Suite füllt, und unter der Dateigrenze, sodass eine Datei dazwischen
passt. Wer ein Szenario mit größeren Dateien ergänzt, prüft beide Werte.

## Serialisierungs-Konvention

`playwright.config.ts` setzt `fullyParallel: false` und `workers: 1`: alle Specs teilen sich einen
Stack und eine Datenbank. Specs, die globalen Zustand verändern (Indizierungsjobs, Rate-Limiting,
Workspace-Daten, ...) laufen deshalb **nacheinander**, nie parallel — sonst können sich Läufe
gegenseitig Daten wegschreiben oder Zähler verfälschen. Neue Spec-Dateien müssen diese Annahme
nicht selbst absichern; sie dürfen nur nicht versuchen, `test.describe.configure({ mode: 'parallel'
})` global zu aktivieren.

## Selektor-Konvention

Für neue Assertions bevorzugt in dieser Reihenfolge:

1. `getByRole` (z. B. `getByRole('button', { name: 'Neuer Chat' })`) — am robustesten, testet
   zugleich Zugänglichkeit.
2. `getByLabel` für Formularfelder.
3. `data-testid` für alles andere, das sich nicht sinnvoll über Rolle/Label fassen lässt.

`getByPlaceholder`/`getByText` auf sichtbaren, für Menschen formulierten Text (wie im aktuellen
Rauchtest) sind **zu vermeiden**, sobald sich das vermeiden lässt: Sie brechen bei jeder
Textänderung (inkl. Sonderzeichen wie `…`) und sind kein stabiler Vertrag zwischen Frontend und
Suite. Ein `data-testid` ist die Ausnahme und braucht einen Grund: `evidence-doc` in
`SourceEvidenceDrawer.tsx` etwa (eine Belegzeile im Belegfenster hat keine für Rolle/Label
geeignete feste Beschriftung, weil sie einen zur Laufzeit ermittelten Dateinamen zeigt). Die
Modellverwaltung kommt umgekehrt seit #1621 ohne einen aus: Die Chat-Modelle stehen in einer
Tabelle, deren Zeilen über ihren Anzeigenamen (`getByRole('row', { name: … })`) und deren
Zeilenmenüs über `Weitere Aktionen für „<Anzeigename>“` eindeutig zu treffen sind. Wer für eine künftige
Assertion eines braucht, das sich nicht über Rolle/Label ausdrücken lässt, ergänzt das nötige
`data-testid` im selben PR — und verwendet es dort auch tatsächlich, statt es unbenutzt stehen zu
lassen.

## Szenarien

- `tests/smoke.spec.ts` — die Anwendung lädt und zeigt die Chat-Startseite (#231).
- `tests/accessibility.spec.ts` (#586) — automatisierte Barrierefreiheitsprüfung mit axe-core
  (`@axe-core/playwright`, Helfer in `fixtures/a11y.ts`): Anmeldeseite, Chat in beiden
  Farbschemata, Space-Seite, Kachelauswahl (Typwahl unter „Neuer Katalogeintrag“ und Quellart im Wissens-Assistenten), der
  Schritt „Quelle einrichten“ des Wissens-Assistenten mit Zugangswahl, eine gesperrte Kachel mit Grund in der
  Warnfarbe (Quellart ohne Zugänge im Dialog „Zugang anlegen“, #2493), Katalog, Verwaltungsbereich (Gruppen) und
  Benutzer-Einstellungen werden im Ausgangszustand gegen WCAG 2.1 A/AA geprüft. Verstöße der Stufen „serious" und „critical"
  lassen den Test fehlschlagen; „minor"/„moderate" landen als Annotation im Playwright-Report.
  Ausnahmen werden am Aufrufort als `exclude`/`disableRules` übergeben, jede mit Begründung und
  Issue; derzeit gibt es keine (die suite-weite Kontrastausnahme #634 ist mit #1600 entfallen).
  Gemessen wird erst, wenn die endlichen Animationen der Seite ausgeklungen sind — sonst liest axe
  Zwischenfarben einer Einblendung (#1643). Die Anmeldeseite ist im dev-Auth-Modus nur sichtbar,
  wenn `/api/v1/auth/config` per `page.route` eine OIDC-Konfiguration zurückgibt — die
  erfundene Anbieterzeile (Issuer-URI) wird dabei nie kontaktiert. Das dunkle Farbschema wird über
  `page.emulateMedia({ colorScheme: 'dark' })` aktiviert (die Voreinstellung „System" folgt
  `prefers-color-scheme`). Die Szenarien verändern keinen geteilten Zustand und sind daher von
  der Reihenfolge der Suite unabhängig. Der Durchklick durch die Admin-Sekundärspalte liegt
  seit #805 in `tests/admin-area-navigation.spec.ts` (mit 320-px-Geometrie-Zusicherung), weil
  er keine axe-Analyse ausführt.
  **Endzustand jedes Szenarios (#3475):** Unabhängig von dieser Spec prüfen die Seiten-Fixtures
  `authenticatedPage`, `regularUserPage`, `outsiderPage` und `formatPipelinesPage` beim Abbau die
  Seite, auf der der Test endet, mit denselben Regeln und derselben Schwelle; der Abbau bekommt
  dafür das Testbudget plus 20 s, die Prüfung entfällt bei einem bereits roten Test und lässt sich
  lokal mit `E2E_A11Y_END_STATE=false` abschalten. Ein Befund am Endzustand lässt den Test
  fehlschlagen und beendet damit auch eine `describe.serial`-Kette.
  **Berichtsmodus für den Release-Lauf:** Mit `E2E_A11Y_RESULTS_DIR` legt die Fixture jede Analyse
  als JSON-Datensatz in diesem Verzeichnis ab, mit `E2E_A11Y_REPORT_ONLY=true` hält sie Verstöße fest,
  statt den Test scheitern zu lassen. Daraus entsteht der Prüfbericht Barrierefreiheit im
  Update-Paket (`docs/releases.md`, „Prüfbericht Barrierefreiheit“). Der Lauf dort findet jede Spec mit
  axe-Prüfung selbst und scheitert, wenn eine davon keinen Datensatz liefert; `E2E_SEED_HASHED=true`
  installiert den Seed nur aus den per Hash gepinnten Wheels in `.github/requirements-seed.txt`.
- `tests/csp.spec.ts` (#707) — lädt die App durch die echte nginx-Auslieferung des Stacks und
  sammelt Content-Security-Policy-Verstöße aus der Browser-Konsole ein; die Konsole muss leer
  bleiben. Reproduziert den Fall, in dem Vite kleine Font-Subsets als `data:`-URIs bündelt, die
  nginx' `font-src 'self'` blockiert.
- `tests/http-caching.spec.ts` (#812) — prüft die Cache-Control-Header der echten nginx-Auslieferung:
  `index.html` (auch über den SPA-Fallback) verlangt Revalidierung, ein gehashtes Asset cacht
  unbegrenzt, und die Security-Header (`x-content-type-options`) bleiben dabei erhalten.
- `tests/knowledge-libraries.spec.ts` (#424) — Wissensbibliotheken über den vollen Stack: Nutzer A
  legt eine Bibliothek an und lädt ein Dokument hoch, sieht es nach der Verarbeitung als indiziert,
  und die Suche findet den eigenen Inhalt mit Quellenangabe. A gibt die Bibliothek an Nutzer B frei
  (`VIEWER`); B findet sie in der eigenen Liste und über die Suche. Nutzer C ohne Freigabe findet
  weder die Bibliothek noch den Inhalt (Negativfall — siehe unten). Der Entzug von B's Freigabe
  wirkt sofort. Eine Freigabe an eine Gruppe wirkt für ihr Mitglied C. Ein Nutzer mit `VIEWER`
  bekommt in der Dokumente-Oberfläche keinen Upload angeboten.

  Die Negativfälle (kein Treffer ohne Freigabe, kein Treffer nach Entzug) sind die einzigen
  Szenarien der Suite, die tatsächlich `io.opaa.query.QueryService`s Rechtefilter auf der
  Vektorsuche ausüben — nicht nur die Bibliotheksliste. Das wurde manuell nach dem
  Reproduktionsnachweis-Muster aus `AGENTS.md` verifiziert: mit versuchsweise entferntem
  `.filterExpression(...)` in `QueryService#query` schlagen beide Szenarien fehl (der eigentlich
  ausgeschlossene Nutzer findet den Inhalt plötzlich), mit dem Filter wieder an Ort und Stelle sind
  sie wieder grün. Details und die konkrete Fehlermeldung des roten Laufs stehen im PR, der dieses
  Szenario eingeführt hat.

- `tests/rss-feed-library.spec.ts` (#471) — die RSS-Feed-Quelle über den vollen Stack: eine
  Bibliothek wird über das RSS-Feed-Template angelegt (Anlage #480, Detailseite #481, ADR-0018)
  und gegen einen erfundenen, generischen RSS-2.0-Feed einer fiktiven "Beispielbehörde" indiziert -
  ausgeliefert vom eigenen `rss-feed`-Service in `docker-compose.e2e.yml`
  (`demo/seed/e2e-data/rss-feed/htdocs/`, dasselbe "statischer Inhalt im Compose-Stack"-Muster wie #229's
  Demo-Korpus). Ein Eintrag verweist auf eine nicht existierende Detailseite (404, Negativpfad) -
  der Lauf bricht deswegen nicht ab und weist den Eintrag als übersprungen aus. Ein zweiter Lauf
  über den unveränderten Feed erzeugt keine neuen Dokumente (bedingter Feed-Abruf, ADR-0017).
  Positiv- und Fehlerfall laufen bewusst als zwei getrennte Feeds/Bibliotheken (siehe der Spec-Datei
  eigener Kommentar) - sonst würde ein im ersten Lauf zurückgestellter Eintrag verhindern, dass der
  zweite Lauf des unveränderten Feeds den bedingten Feed-Abruf (ETag/If-Modified-Since) überhaupt
  nutzt.

  Anders als #424 prüft dieses Szenario den Indizierungserfolg nicht über eine Quellenangabe im
  Chat, sondern über die Dokumentzahlen der Indizierungsantwort und der Bibliothek selbst - siehe
  die Spec-Datei für die Begründung (der KI-Stub liefert für jede Anfrage denselben Embedding-
  Vektor, siehe "KI-Stub statt echtem Modell" oben).

- `tests/knowledge-library-nacharbeiten.spec.ts` (#547) — vier zuvor nicht abgedeckte
  Verhaltensweisen aus der Nacharbeiten-Serie #514/#516/#517/#519, jede in eigener,
  wegwerfbarer Bibliothek (Dateiname bewusst Singular, "library" statt "libraries", ursprünglich
  auch damit begründet, alphabetisch _nach_ `knowledge-libraries.spec.ts` zu sortieren - seit
  #1152 nicht mehr load-bearing, siehe "KI-Stub statt echtem Modell" oben, aber als natürlicher
  Name unverändert geblieben):
  - Ein ~2-MB-PDF (zur Laufzeit mit `pdf-lib` erzeugt, nicht eingecheckt) wird durch den echten,
    containerisierten nginx hochgeladen und erfolgreich indiziert - Regressionsschutz für
    `client_max_body_size` in `frontend/nginx.conf` (#519).
  - "Verbindung testen" im Erstellungsdialog: eine erreichbare `HTTP_DIRECTORY`-Quelle
    (`http://rss-feed/webverzeichnis/`, ein eigens für diesen Test angelegtes, statisches
    Apache-FancyIndexing-HTMLTable-Fixture im selben `rss-feed`-Dienst wie #471 - siehe
    `demo/seed/e2e-data/rss-feed/htdocs/webverzeichnis/index.html`) zeigt einen Zählwert; eine
    Verbindung, die von einem intern auflösbaren Host (`ai-stub`) auf einem geschlossenen Port
    sofort abgelehnt wird, zeigt die deutsche Fehlermeldung, und Anlegen bleibt trotzdem möglich
    (#514).
  - Die Dokumentliste einer Bibliothek mit mehr als einer Seite Dokumenten (Filler-Dokumente per
    API angelegt) lässt sich blättern und durchsuchen; dieselbe Liste erscheint auch für eine
    Nicht-Upload-(Konnektor-)Bibliothek, nur ohne Upload-Zone (#517).
  - Das Ändern der Quell-URL einer Konnektorbibliothek zeigt den Hinweis "wirkt erst mit dem
    nächsten Indizierungslauf"; ein leer gelassenes Zugangsdaten-Feld lässt bereits hinterlegte
    Zugangsdaten unverändert, solange die neue Adresse denselben Origin trägt (#516).

  Bewusst nicht abgedeckt (siehe Issue #547): der Negativtest zur Erstanmeldung (#522) und die
  RSS-Lauf-Abschlussmeldung (#518, bräuchte einen eigenen Feed-Fixture-Container).

- `tests/library-wizard-and-sharing.spec.ts` (#1944, Abschluss von Epic #1927) — der
  durchgehende Pfad **Anlegen über den Assistenten → Detailansicht → Reiter „Freigaben"**, je
  einmal für eine Upload- und eine Konnektorbibliothek (Webverzeichnis gegen den suite-eigenen
  `rss-feed`-Dienst, ohne Sofortstart — geprüft wird der Weg, nicht ein Lauf). Der Assistent führt
  durch **Quellart · Quelle einrichten · Name & Beschreibung · Freigaben**; eine Upload-Bibliothek hat
  drei Schritte, und der Name einer Konnektorbibliothek kommt vorbelegt aus der Quelle (hier ihr
  Hostname). Die fertige Bibliothek zeigt die vier Reiter (ohne „Quelle" beim Upload), und im
  Reiter „Freigaben" laufen die Freigabewege durch: eine Person und „Alle Konten" mit der
  Rückfrage aus ADR-0037. Beide
  Bibliotheken räumt `cleanupLibraries()` über die API wieder ab.

  Die Abschnitte des Reiters werden über `getByRole('region', { name: … })` angesteuert:
  `PageSection` rendert seit #1608 ein `section` mit `aria-labelledby` auf seine Überschrift, was
  genau die Eingrenzung ersetzt, die vor #1941 der Rechte-Dialog leistete.

- `tests/connection-profiles.spec.ts` (#2175, Szenarien 1 und 2, Teil von Epic #2147) — Zugänge,
  Freigabe und Profilpflicht über den vollen Stack, mit der Quellart RSS-Feed gegen den
  suite-eigenen `rss-feed`-Dienst; die Szenarien prüfen zugleich `docs/handbuch/administration/zugaenge.md`. Die Systemverwaltung legt unter „Administration → Anbindungen → Zugänge“ einen Zugang
  „ohne Anmeldung“ an und erteilt einer Gruppe unter „Anlegerechte“ das Recht „Konnektorbibliotheken
  anlegen“ für ihn. Ein Mitglied (`dev-user`) wählt ihn im Assistenten, bekommt die Adresse aus dem
  Zugang, testet die Verbindung, indiziert und findet den Eintrag per `@`-Referenz im Chat;
  `dev-outsider` sieht den Zugang nicht wählbar, mit dem Hinweis auf die Systemverwaltung. Danach
  schaltet die Verwaltung „Nur über Zugänge“ mit der Bestandswahl „Sperren“ ein (Dialog mit dem
  RSS-Hinweis zu Detailseiten und der Liste der Bibliotheken mit eigener Adresse): Die
  Bestandsbibliothek zeigt den Sperrhinweis, ihr Lauf endet ohne Element, der Beleg im Chat trägt
  „Stand vom …“, und der Assistent bietet keine eigene Adresse mehr an. Die Verwaltende repariert
  sie über „Zugang zuordnen“ (Prüfen vor dem Zuordnen), sie läuft wieder. Die Sperre des Zugangs
  stoppt die Läufe mit Hinweis und „Stand vom …“, das Entsperren stellt sie wieder her. Zuletzt
  schaltet die Verwaltung die Pflicht über die Oberfläche wieder aus.

  `test.describe.serial`, weil die Profilpflicht einen passenden Zugang voraussetzt. Das Aufräumen
  (`fixtures/connectionProfiles.ts`) setzt die Quellart RSS-Feed zurück (keine Pflicht, nicht
  gesperrt) und entfernt Bibliotheken, Zugänge und Gruppe auch nach einem Fehlschlag - sonst
  scheiterten die RSS-Bibliotheken späterer Dateien an einer liegengebliebenen Pflicht.

- `tests/connected-accounts-private-libraries.spec.ts` (#2175, Szenarien 3 bis 5, Teil von Epic
  \#2147) — verbundene Konten und private Bibliotheken über den vollen Stack, gegen die echte
  Nextcloud der Suite (siehe unten); die Szenarien prüfen zugleich `docs/handbuch/benutzer/konto-verbinden.md`
  und `docs/handbuch/benutzer/private-bibliothek.md`.
  `dev-user` verbindet unter „Einstellungen → Verbundene Konten“ ihr Nextcloud-Konto mit einem
  App-Passwort — ein falsches wird abgewiesen und nichts gespeichert, das Passwortfeld ist danach
  leer — und legt im Assistenten über „Über mein verbundenes Konto“ eine private Bibliothek an (kein
  Feld für Zugangsdaten, kein Schritt „Freigaben“, Ordnerliste und Verbindungstest über das Konto),
  die nach dem Lauf die Marke „Privat“ trägt und ihre Datei enthält. Sie ordnet sie einem Space zu,
  in dem auch `dev-outsider` Mitglied ist: Sie selbst findet den Inhalt im Chat mit Beleg, das andere
  Mitglied sieht in „Inhalte“ weder die Zuordnung noch einen Hinweis „nicht alle lesbar“, findet die
  Bibliothek weder im Katalog noch über die Adresse (404, auch für die Systemverwaltung) und bekommt
  im Chat keinen Beleg. Teilen ist ausgeschlossen: Der Reiter „Freigaben“ zeigt den Hinweis statt
  „Berechtigungen“ und „Externer Zugang“, die API antwortet mit `403 OWNER_ONLY_ASSET`, und für die
  Systemverwaltung ist die Bibliothek nicht vorhanden. Zuletzt „Trennen“: die Rückfrage nennt die
  Bibliothek, die Zeile bleibt als „Getrennt“, die Bibliothek trägt „Verbindung getrennt“ mit dem
  Weg zurück, ihr Inhalt bleibt im Chat auffindbar, und „Neu verbinden“ hebt den Hinweis auf.

  Zugang (Besitzart „Person“), das Anlegerecht dafür, Space samt Mitglied und das Nextcloud-Konto
  samt Datei sind Vorbedingung und laufen über die API (`fixtures/privateLibraries.ts`,
  `fixtures/nextcloud.ts`). `test.describe.serial`: Die Bibliothek aus Szenario 3 ist der Gegenstand
  von 4 und 5. `afterAll` räumt auch nach einem Fehlschlag Bibliothek, Verbindung, Space, Zugang und
  Nextcloud-Konto ab.

- `tests/dropbox-source-connect.spec.ts` (#2175, Szenario 6, Teil von Epic #2147) — „Quelle
  verbinden“ mit dem Dropbox-Konnektor gegen den Ersatzserver `dropbox-stub` (siehe oben). `dev-admin`
  wählt im Assistenten den Dropbox-Zugang (OAuth, Besitzart Bibliothek): „Quelle verbinden“ ohne
  die Bestätigung „Ich verbinde ein Dienstkonto, kein persönliches Konto“ nennt den Grund und leitet
  nicht weiter (der Ersatzserver zählt die Besuche der Zustimmungsseite, `GET /__state`); mit ihr
  läuft die Zustimmung über den Anbieter und zurück, der Assistent nennt „Verbunden als …“, Ordner
  laden, Verbindung testen und Anlegen folgen, und unter „Quelle → Quellverbindung“ steht die
  Kontoadresse. Das zweite Szenario lässt den Lauf eine Datei aufnehmen und findet sie im Chat. Es
  ist bis zur Behebung von #2480 rot: Das Änderungsmerkmal (`h:` plus 64 Zeichen Hash) passt nicht in
  `documents.last_modified_remote`. Der Zugang entsteht über die API (`fixtures/dropbox.ts`),
  `afterAll` räumt Bibliothek und Zugang ab.

- `tests/llm-model-management.spec.ts` (#760, Teil von Epic #755) — die Modellverwaltung über den
  vollen Stack: ein Systemadministrator legt ein Chat-Modell ohne API-Schlüssel an, testet die
  Verbindung gegen `ai-stub` erfolgreich und aktiviert es; die Liste zeigt danach genau diesen
  Eintrag als aktiv. Eine anschließende Chat-Anfrage ohne Wissensbasis wird beantwortet, ohne dass
  die Anwendung neu gestartet wird — der eigentliche Zweck von #758s Laufzeitauflösung. Ein Nutzer
  ohne `SYSTEM_ADMIN` sieht weder den Sidebar-Eintrag noch erreicht er die Route per Direkt-URL. Der
  Versuch, das aktive Modell zu löschen, wird sowohl clientseitig (`aria-disabled`, sichtbarer
  Hinweistext) als auch serverseitig (409) abgelehnt. Ein Verbindungstest gegen eine erfundene,
  nach RFC 2606 nie auflösende `.invalid`-Adresse zeigt eine deutsche Fehlermeldung. Nach dem
  erneuten Öffnen eines mit Schlüssel angelegten Modells ist das Schlüsselfeld leer und als
  "gesetzt" markiert (der Schlüssel selbst kommt nie zurück).

  `test.describe.serial`, weil alle Szenarien das eine seit dem Seed-Lauf aktive Chat-Modell
  bewusst umschalten - `test.afterAll` aktiviert danach exakt das ursprünglich aktive Modell wieder
  und löscht die selbst angelegten, damit kein späterer Chat-Test in dieser Suite (insbesondere
  `space-chats.spec.ts`) auf einem hier hinterlassenen Zwischenstand sitzt. Anders als das Issue
  ursprünglich annahm, läuft im Compose-Stack dieser Suite **kein** eigener `ollama`-Dienst (siehe
  `docs/handbuch/referenz/konfiguration.md`, `OPAA_OLLAMA_BASE_URL` - auch der reguläre `docker-compose.yml`-Stack
  enthält keinen); der positive Verbindungstest zielt deshalb auf `ai-stub`, denselben
  OpenAI-kompatiblen Ersatz, den auch das vom Seed übernommene Modell schon verwendet.

- `tests/ai-labeling.spec.ts` (#3013, Teil von Epic #3010) — Kennzeichnung KI-erzeugter Antworten
  nach Art. 50 KI-VO: Der leere Chat zeigt den Hinweis zur KI-Nutzung (Rolle `note`, Name „Hinweis
  zur KI-Nutzung“) vor der ersten Frage und als Zeile unter dem Eingabefeld, jede Antwort trägt das
  Kennzeichen „KI-erzeugt“ mit zugänglichem Namen, der Kopierknopf legt die Antwort mit einem
  Vermerk aus Hinweistext, Produktname und Datum ab (ohne Modellname; die Zwischenablage braucht
  `clipboard-read`/`clipboard-write`), und ein unter Administration → Branding geänderter
  Hinweistext wirkt an beiden Stellen, bis „Hinweis auf Standard zurücksetzen“ den Standard
  wiederherstellt. Der Hinweistext gehört der ganzen Installation; das Szenario setzt ihn vor jedem
  Test und in jedem Fall am Ende über die API zurück.

- `tests/space-chats.spec.ts` (#529, Teil von Epic #523) — Chats als space-eigene, persistente
  Objekte samt der neuen Suchbereichssteuerung im Eingabefeld: ein Chat wird im Space erstellt,
  eine Frage liefert eine Antwort mit Quellenangabe, und ein Neuladen der Seite stellt sowohl den
  Chatlisten-Eintrag (Sidebar) als auch den Gesprächsverlauf (Hauptbereich) wieder her. Eine
  `@`-Referenz ersetzt den vorbelegten Spezial-Chip @Space-Wissen und schränkt die Suche auf genau
  die referenzierte Bibliothek ein (#560). Ohne Wissensbasis (Chip-Leiste geleert, keine Referenz)
  antwortet die KI ohne Quellen und mit sichtbarem Hinweis. Ein Space durchsucht nur, was ihm
  zugeordnet ist (#2096): Szenarien, die eine Bibliothek finden sollen, ordnen sie deshalb vorher
  über `fixtures/spaces.ts` dem Standard-Space des fragenden Kontos zu, und Szenario 5a prüft, dass
  ein Space ohne Wissen den Hinweis „Diesem Space ist kein Wissen zugeordnet." mit dem Direktlink
  „Wissen zuordnen" zeigt und die Antwort keine Belege trägt. Eine nicht mit dem Nutzer geteilte Bibliothek bleibt aus dessen
  `@`-Vorschlägen ausgeschlossen — mit einer Positivprobe auf der Bibliothek selbst (deren
  Ersteller sieht sie in den eigenen Vorschlägen sehr wohl), sonst wäre die Abwesenheit ebenso gut
  durch eine kaputte Mention-Funktion erklärbar wie durch die Rechteprüfung. Ein zweiter, über
  "Neuer Chat" gestarteter Chat im selben Space hält seinen eigenen, nach einem Neuladen weiterhin
  getrennten Verlauf und seine eigene, sticky `@`-Referenz.

  Dateiname bewusst nicht `chats-in-spaces.spec.ts` (die ursprüngliche Wahl, die alphabetisch
  _vor_ `knowledge-libraries.spec.ts` sortiert hätte): diese Datei legt selbst mehrere,
  admin-lesbare Bibliotheken an, und mit dem damaligen, auf Produktionswerte gesetzten
  `OPAA_QUERY_TOP_K`/`OPAA_QUERY_FETCH_K` liefen #424s Szenarien 1/2/5 dann gegen einen bereits
  aufgeblähten Korpus — das ist exakt in CI aufgefallen (PR #554): `wissensdokument.txt` fiel aus
  den Top-5-Treffern, weil identische ai-stub-Embeddings (siehe "KI-Stub statt echtem Modell"
  oben) jeden zusätzlichen Chunk gleich relevant erscheinen lassen wie den eigentlich gesuchten.
  Seit #1152 fassen `OPAA_QUERY_TOP_K`/`OPAA_QUERY_FETCH_K` (`e2e.env`) den kompletten,
  über die ganze Suite hinweg niemals aufgeräumten Bestand jedes Kontos mit deutlicher Reserve -
  die Ausführungsreihenfolge der Spec-Dateien entscheidet also nicht mehr darüber, ob #424s
  Szenarien einen bestimmten Treffer noch finden. Der Dateiname (`s` > `k`, sortiert nach sowohl
  `knowledge-libraries.spec.ts` als auch `knowledge-library-nacharbeiten.spec.ts`) blieb trotzdem
  unverändert, da er weiterhin ein zutreffender, beschreibender Name ist.

  Aus demselben Grund verwendet diese Datei ausschließlich eigene, in der gesamten Suite einmalige
  Fixture-Dateien (`demo/seed/e2e-data/test-documents/chatdokument-a.txt`/`chatdokument-b.txt`, nicht
  `wissensdokument.txt`/`eigenesdokument.txt`) — sonst könnte eine gleichnamige Datei aus einer
  ihrer eigenen, unterschiedlich freigegebenen Bibliotheken (z. B. der dauerhaft an dev-user
  freigegebenen `E2E-Chat-Freigegeben-*`) #424s eigene Upload-/Freigabe-Assertionen unbemerkt
  "mitbestehen" lassen, selbst wenn deren eigener Pfad kaputt wäre.

  Aus demselben Grund - der eigene, unscoped-topK-durchsuchte Korpus wächst mit jeder zuvor
  gelaufenen Spec-Datei weiter, auch innerhalb dieser eigenen Datei - prüft nur, was den jeweiligen
  Szenariozweck tatsächlich braucht: Szenario 1 (Chat-Mechanik: Antwort mit Quellen, Persistenz
  über ein Neuladen) prüft nur "irgendeine Quelle wurde zitiert" (`expectAnyCitedSource`), nicht
  einen bestimmten Dateinamen - bei unverändertem @Space-Wissen-Chip sucht es über alles, was dem
  Standard-Space zugeordnet ist, und welches Dokument dabei in die Top-Treffer fällt, ist nicht das,
  was dieses Szenario zeigen soll. Szenarien 2 und 5, die tatsächlich zeigen sollen, _welche_
  Bibliothek durchsucht wurde, referenzieren stattdessen explizit per `@` - das ersetzt den
  @Space-Wissen-Chip und bleibt unabhängig von der Korpusgröße deterministisch.

  Die wiederverwendbaren Bausteine (Chat starten/fragen, zitierte Quelle prüfen, Bibliothek anlegen
  und befüllen, Bibliothek mit einer Person teilen) leben in `fixtures/chat.ts`, extrahiert aus
  `knowledge-libraries.spec.ts` (#424) und von beiden Dateien importiert, statt dupliziert.

- `tests/chat-multi-turn.spec.ts` (#3467) — ein Gespräch über vier Frage-Antwort-Runden: Die
  Bibliotheken A und B mit je einem kleinen Dokument entstehen per API, die Runden wechseln den
  Suchbereich per `@` von A nach B. Geprüft werden die Reihenfolge Frage/Antwort, dass jede Antwort
  ihren eigenen Beleg und das Kennzeichen „KI-erzeugt" trägt und frühere Antworten von späteren
  Runden unberührt bleiben, dass die neueste Antwort ohne Scrollen im Blick ist, und dass der
  Verlauf nach Neuladen und nach einem Wechsel in einen anderen Chat und zurück derselbe ist. Dazu
  axe für den Verlauf (hell, dunkel, mit offenem Belegfenster), bei 320 px kein waagrechter
  Überlauf. Bildschirmfotos von Anfang und Ende des Verlaufs (breit hell, breit dunkel, 320 px)
  hängen als Anhang am Report, damit man sieht, wie ein längeres Gespräch aussieht. Ein zweites
  Szenario lässt mitten im Gespräch das Modell scheitern (ai-stub, `E2E-MODELL-FEHLER`): Meldung,
  keine halbe Antwort, Eingabe bleibt bedienbar, die nächste Frage gelingt; nach dem Neuladen
  fehlt die gescheiterte Frage, weil sie nicht gespeichert wurde.

- `tests/evidence-viewer.spec.ts` (#3463) — „Dokument öffnen“ und „Herunterladen“ hinter dem
  Belegfenster: Eine Bibliothek mit einem dreiseitigen PDF und einem HTML-Dokument (beide im
  Speicher erzeugt) entsteht per API. Das PDF öffnet in der eigenen Anzeige auf der Fundseite mit
  markierter Passage und lässt sich bis zur letzten Seite blättern, „Original herunterladen“
  liefert die Datei. Das HTML-Dokument öffnet als Textfassung an der Fundstelle, der Sprung über
  die Gliederung trifft den Abschnitt, „Herunterladen“ im Belegfenster liefert das Original. axe
  für beide Ansichten in beiden Farbschemata. Eine Person ohne Leserecht bekommt über die API
  weder Original noch Textfassung (404), die Eigentümerin beides.
- `tests/admin-access-denied.spec.ts` (#3463) — `dev-user` ohne Systemrolle: Jede Seite unter
  `/admin` und `/revision` verweigert sich mit ihrem Hinweis und ohne Verwaltungsnavigation (die
  Gruppenseite ausgenommen, dort arbeiten Gruppenverantwortliche), und die Lesewege der Verwaltung
  und Revision antworten durch nginx mit 403. Pflichtparameter sind gesetzt, damit die Abweisung
  von der Rollenprüfung kommt und nicht von der Validierung.

- `tests/conversation-note.spec.ts` (#1489, T7 von Epic #1482) — die Gesprächsnotiz über den
  vollen Stack (ADR-0031): Ein Chat mit einer
  Rahmenangabe in Runde 1 zeigt nach Runde 2 **keine** Schaltfläche und nach Runde 3
  „Gesprächsnotiz · 1", zugeklappt; das aufgeklappte Panel nennt den Punkt. Ein Punkt wird entfernt,
  die Zahl sinkt, und nach einem Neuladen ist er fort (das Panel wieder zugeklappt — Aufklappen ist
  Sitzungszustand); mit dem letzten Punkt verschwindet die Schaltfläche, auch über ein Neuladen
  hinweg. Drei Runden ohne jede Angabe über die Person erzeugen keine Schaltfläche. Ein sehr langer
  Punkt (195 Zeichen, knapp unter dem Deckel der Verdichtung) bricht um und wird nicht gekürzt.

  Zwei Dinge trägt nur dieses Szenario, weil nur ein echter Browser sie zeigt: der Umbruch (jsdom
  rechnet kein CSS, ein späteres `noWrap`/`textOverflow: ellipsis` bliebe in den Unit-Tests der
  Komponente grün) und dass die Art eines Punktes (`RAHMEN`/`ANTWORTFORM`) nirgends im sichtbaren
  Text steht, obwohl beide Arten in der Liste vorkommen.

  Die Verdichtung läuft nebenläufig **nach** der Antwort, ein Punkt wird also erst mit der
  *nächsten* Antwort sichtbar. Jedes Szenario wartet deshalb auf den Notizstand, den der Server
  tatsächlich hält (`GET /api/v1/chats/{chatId}`), bevor es weiterfragt — nie auf eine Zeitspanne.

  Für den Negativnachweis „nach Runde 2 keine Schaltfläche" genügt dieses Warten allein aber
  **nicht**, und die Stelle ist die einzige der Datei, an der die Rundenuntergrenze überhaupt
  diskriminiert (nach Runde 3 liegt jede denkbare Zählregel über drei). Der Client kennt den
  Notizstand ausschließlich aus den Antworten, die er selbst bekommen hat, und eine Antwort trägt
  den Stand *vor* ihrer Runde; ein Nachladen für den bereits aktiven Chat gibt es nicht. Ob die
  Verdichtung von Runde 1 bis Runde 2 fertig war, entscheidet also ein Rennen — verliert sie es,
  wäre die Abwesenheit schon durch eine leere Notiz erfüllt und der Nachweis stillschweigend
  wertlos. Das Szenario lädt deshalb an dieser Stelle die Seite neu: Danach kommen Punktzahl **und**
  Rundenzahl aus demselben `GET chat` (ein Punkt, zwei Runden), und der Schritt deckt zugleich
  „Neuladen unterhalb der Schwelle" ab.

  Alle Chats dieser Datei leeren vorher ihre Chip-Leiste — die Notiz wird ohne Wissensbasis geführt
  und verwendet (entschiedener Randfall der Spezifikation), und eine unscoped Suche über den
  wachsenden Korpus brächte dem Prüfgegenstand nichts.

- `tests/format-pipelines-upload.spec.ts` (#1109, #3466) — lädt XLSX, HTML, EML, DOCX, PPTX, ODT,
  ODP, Markdown, CSV, ODS, DOC und MSG in einem Durchlauf hoch und prüft, dass alle nach der
  Verarbeitung als indiziert erscheinen.
  Zusammen mit `.txt` und `.pdf` aus anderen Szenarien geht damit jedes zugelassene
  Upload-Format einmal durch die echte Oberfläche und Pipeline; die Fixtures sind wenige KB groß
  (CSV, ODS, DOC und MSG stammen aus `demo/corpus/formate/`).
  `.eml` ist der wertvollste Fall, weil es als einziges Format über eine inhaltstolerante statt einer
  strikten Medientyp-Prüfung zugelassen wird und über seinen Anhang ein zweites, anderes Format
  erneut durch die Pipeline-Registry schickt. Stellt selbst nie eine Chatfrage und läuft deshalb
  unter der eigenen Fixture `formatPipelinesPage` (Konto `dev-format-pipelines`) statt unter `dev-admin` — ein
  Upload allein könnte sonst mit dem deterministischen KI-Stub-Embedding das erwartete Ergebnis eines
  anderen, zitatprüfenden Szenarios verdrängen (siehe „Vier Testnutzer" oben).

- `tests/live-dictation.spec.ts` (#2615) — Live-Diktat (ADR-0072) durch den ganzen Stack: Browser,
  WebSocket-Upgrade in nginx, `/api/v1/transcriptions/stream` und `ai-stub` als Live-Dienst im
  vLLM-Protokoll (`ws://ai-stub:8089/realtime`). Chromium spielt über das Fake-Mikrofon einen Ton ab.
  - **1.** Der Text erscheint beim Sprechen gedimmt unter der Eingabe, nach „Aufnahme beenden“ steht
    der endgültige Live-Text im Entwurf.
  - **2.** `ai-stub` bricht die Verbindung beim ersten Audio-Frame ab (`POST /control/realtime`
    `{"drop": true}`); der Entwurf bekommt den Text der parallel aufgezeichneten Aufnahme vom
    Batch-Endpunkt, ohne Fehlermeldung.

- `tests/text-recognition.spec.ts` (#3606) — Texterkennung gescannter PDFs (ADR-0069) mit
  `ocr-stub` als docling-serve (siehe „Texterkennung“ unten). Die Nummern sind die der Testtitel
  (Szenarien des Issues); ausgeführt wird in dieser Reihenfolge:
  - **5. Ausgeschaltet:** Bei ausgeschalteter Rolle wird ein Scan als „kein extrahierbarer Text“
    abgewiesen.
  - **1. Einrichten:** unter „Modelle → Texterkennung“ Verbindungstest, Einschalten, Speichern.
    Danach zeigt die Bibliothek „1 Scan wartet auf die Texterkennung“. Bis dahin hält `ocr-stub`
    den Scan zurück, sodass kein Nachholdurchgang ihn vorher liest.
  - **2. Hochladen:** Upload in eine neue Bibliothek, das Dokument wird indiziert.
  - **3./4. Frage und Fundstelle (1–3):** je ein Begriff in „…“, sodass ai-stub nur den Abschnitt
    mit der Stelle zitiert. Der Beleg ist als maschinell erkannt gekennzeichnet. „Dokument öffnen“
    zeigt den Rahmen auf der richtigen Seite, sichtbar und auf jeder Kante höchstens 0,02 Seite
    neben dem gesetzten Abschnitt, daneben „Erkannter Text“. Die drei Abschnitte sind der
    Tabellenkörper, § 13 und eine Seite mit `/Rotate 90`.
  - **6. Nachholen:** Der abgewiesene Scan wird vom Hintergrunddurchgang nachgeholt, im E2E-Stack
    nach höchstens etwa 20 Sekunden (`OPAA_OCR_CATCH_UP_INTERVAL`).

  Die Rolle ist danach wieder aus, weil sie installationsweit gilt.

- `tests/upload-limits.spec.ts` (#3466) — die drei Ablehnungen vor jeder Speicherung in einem
  Upload: Dateigröße, Speicherkontingent der Bibliothek und Virenprüfung (EICAR, siehe
  „Virenprüfung und kleine Aufnahmegrenzen"). Jede Datei steht mit ihrem deutschen Grund in der
  Meldung, keine hinterlässt eine Dokumentzeile. Die Grenzen aus `e2e.env` halten den Upload bei
  etwa 8 MB; die EICAR-Zeichenfolge wird im Test zusammengesetzt, keine Datei im Repository trägt
  sie am Stück. Läuft unter `formatPipelinesPage`, weil es keine Frage stellt.

- `tests/library-metadata.spec.ts` (#3466) — ein Bibliotheksfeld von der Definition bis zur
  Wirkung: „Feld anlegen" (Auswahl „Fassung" mit zwei Werten) im Reiter „Metadaten", je Dokument ein
  Wert über die Metadatenansicht der Dokumentliste, dann im Chat mit `@`-Referenz der Filter auf
  einen Wert; die Belege enthalten danach nur das passende Dokument, das andere auch nicht unter den
  nicht zitierten. Beide Dokumente tragen einen Wert, weil ein Dokument ohne Wert nie ausgefiltert
  wird. Läuft unter `dev-admin`, weil es eine Frage stellt, und ordnet die Bibliothek dessen
  Standard-Space zu, denn die `@`-Referenz bietet nur Bibliotheken des Space an.

- `tests/external-access.spec.ts` (#1723, Teil von Epic #1715) — der Zugriff externer KI-Werkzeuge über
  den vollen Stack (ADR-0035): der Weg von der Freigabe über das
  Zugangstoken bis zum Treffer, und die Gegenprobe zu jedem der vier Faktoren der effektiven Sicht.
  Die Systemverwaltung schaltet den Kanal ein, eine Bibliotheksverantwortliche gibt ihre Bibliothek
  befristet frei, die Person erzeugt dafür ein Token — und ein MCP-Aufruf gegen den laufenden Stack
  listet die drei Werkzeuge, ruft `list_libraries`, `search` und `fetch` und erhält genau die
  Bestände dieses Tokens. Danach wird jeder Faktor einzeln entzogen: der Notaus (auch mitten in
  einer aufgebauten Sitzung, deren nächster Werkzeugaufruf abgewiesen wird), die zurückgenommene
  Freigabe, die erloschene Befristung, das entzogene Leserecht, der Widerruf durch die Person und
  die Sperre durch die Systemverwaltung. Dazu die drei Zusagen, die keine Treffer betreffen: Der
  Tokenwert ist genau einmal zu sehen, ein Token erreicht nur die drei Lesewege, und die
  Verwaltungssicht führt weder ein Nutzungsdatum noch einen Filter nach Person.

  **Der MCP-Teil läuft ohne Browser**, über Playwrights `request`-Kontext gegen `/mcp` — und gegen
  den **Host-Port des Backends** (`E2E_BACKEND_BASE_URL`, von `scripts/run-e2e.mjs` gesetzt), nicht
  gegen die Frontend-Adresse der übrigen Szenarien: So gehen der MCP-Weg und die drei REST-Lesewege
  eines Tokens über dieselbe Adresse, und ein Unterschied zwischen ihnen kommt nie vom Weg dorthin.
  Dass ein Client `/mcp` auch über die nginx-Auslieferung des Frontends erreicht, ist Gegenstand von
  `tests/mcp-endpoint-routing.spec.ts` unten. Ein fremdes Werkzeug spricht denselben Endpunkt, den
  auch `io.opaa.mcp.McpServerIntegrationTest` fährt, hier aber im zusammengesetzten Stack und mit
  einem Token, das über die Oberfläche entstanden ist.

  `test.describe.serial`, und zwar zwingend: Die Szenarien bauen eine Installation nacheinander
  weiter, und drei Schritte sind unumkehrbar (eine erloschene Auswahl im Token lebt nicht wieder
  auf, ein widerrufenes Token kommt nicht zurück). Handelnde sind `dev-admin` für Schalter und
  Fremdbestand und `dev-format-pipelines` als Person mit den eigenen Bibliotheken und Tokens — das
  Konto, das nie eine Chatfrage stellt (siehe „Vier Testnutzer" oben). Anders als die übrigen
  Szenarien räumt dieses hinter sich auf: Schalter, Freigaben und Tokens stehen am Ende wieder im
  Ausgangszustand, und die drei angelegten Bibliotheken samt Dokumenten werden über die API wieder
  entfernt.

- `tests/mcp-endpoint-routing.spec.ts` (#1721, Teil von Epic #1715) — die eine Zusicherung, die
  `external-access.spec.ts` bewusst nicht trifft: dass `/mcp` durch die **nginx-Auslieferung des
  Frontends** am Backend landet und nicht im SPA-Fallback (`frontend/nginx.conf`). Ein `POST /mcp`
  ohne Token muss mit einer Absage des Kanals antworten — `401`, `404` oder `503` als JSON, je
  nachdem, wie der Schalter der Installation gerade steht —, nie mit der Auslieferung der
  Anwendung. Ohne Browser, ohne Anmeldung und ohne eigenen Bestand; verändert nichts und ist
  deshalb gegenüber den übrigen Szenarien reihenfolgeunabhängig.
- `tests/prompt-libraries.spec.ts` (#1904, Nachweis von Epic #1726) — Prompt-Bibliothek und Katalog
  über den vollen Stack: `dev-user` legt ohne Systemrolle eine Prompt-Bibliothek mit einem Prompt
  und einer Pflicht-Variable an und gibt sie an eine Person (`dev-admin`), an eine Gruppe (Mitglied
  `dev-format-pipelines`) und an „Alle Konten" frei. Vor der Freigabe an „Alle Konten" findet
  `dev-outsider` sie weder in der Liste noch im Katalog noch unter ihrer Adresse (Negativfall);
  dafür besitzt `dev-outsider` eine eigene Prompt-Bibliothek, denn ein leerer Katalog zeigt statt
  des Suchfelds nur seinen Leerzustand, und „kein Treffer“ belegt den Ausschluss erst neben einem
  Treffer, unabhängig davon, was frühere Specs hinterlassen haben.
  Eine zweite, geschlossene Prompt-Bibliothek findet `dev-outsider` im Katalog weder über den
  Namen noch über die Beschreibung, ihre Eigentümerin dagegen schon; der Typfilter trennt sie von
  einer Wissensbibliothek.
  Zuletzt setzt `dev-outsider` den Prompt im Chat per Befehl ein, füllt das Variablenformular und
  sieht den Hinweis „Prompt: <Titel>" im Verlauf, auch nach einem Neuladen. Eine zweite Organisation
  ist im `dev`-Auth-Modus nicht erreichbar; die Organisationsgrenze prüft das Backend
  (`AssetCatalogServiceIntegrationTest`). Vorbedingungen (Gruppe, zweite Bibliothek) legt
  `fixtures/promptLibraries.ts` über die API an; `dev-format-pipelines` stellt nie eine Frage und
  bekommt keinen durchsuchbaren Bestand, bleibt also für seinen eigentlichen Zweck unberührt.
- `tests/self-disclosure.spec.ts` (#2994, Epic #2986) — die Selbstauskunft aus „Einstellungen →
  Meine Daten“ über den vollen Stack. `dev-user` (Person A) und `dev-outsider` (Person B) sind
  Mitglied eines eigenen Space; A fragt dort mit Belegen aus einem zur Laufzeit erzeugten PDF und
  einem Markdown-Vermerk, B stellt eine eigene Frage. Das ZIP von A enthält `index.html`,
  `manifest.json`, die Kategorien Konto und Chats und die Frage von A. Die Fundstellen stehen als
  „Titel · Bibliothek: … · S. 1 · zitiert“ bzw. ohne Ort darin. Die Überschrift des Vermerks ist
  laut Chat-API Teil der gespeicherten Fundstelle (`chunkLocations`), im ZIP steht sie nirgends,
  ebenso wenig der Text der Dokumente; weder der Chat noch Name oder Adresse von B kommen vor. Ein
  Download, dessen Verbindung abbricht (`route.abort()` auf dem Formular-POST), wird gemeldet und
  nicht gezählt, der nächste am selben Tag gelingt. Nach einem vollständigen Download ist die
  Tagesgrenze erreicht: Die Seite nennt den nächsten möglichen Zeitpunkt, der Knopf startet nichts
  mehr, und das Ticket antwortet mit `429 SELF_DISCLOSURE_DAILY_LIMIT`. Danach hat die Person die
  Benachrichtigung „Selbstauskunft gestartet“. Schaltet die Systemverwaltung die Selbstauskunft unter
  „Administration → Datenschutz“ ab, steht auf „Meine Daten“ der Hinweis statt des Knopfs.

  Der ZIP-Download läuft als Formular-POST in einen versteckten Frame; Playwright meldet ihn als
  Download der Seite, `fixtures/selfDisclosure.ts` liest das Archiv ohne weitere Abhängigkeit
  über sein Zentralverzeichnis. Tagesgrenze und Schalter sind installationsweit: Jedes Szenario
  setzt über die Verwaltungs-API eine Grenze, die genau einen weiteren Download zulässt, und
  `afterAll` stellt den Stand vor der Datei wieder her. Die Bestätigung mit dem Passwort prüft das
  Ziel `local-auth` (`09-selbstauskunft.spec.ts`), weil im `dev`-Modus jede Anfrage als frisch
  angemeldet gilt. Nicht abgedeckt ist die Startgrenze (Tagesgrenze plus vier Starts): Ein Start
  zählt erst, wenn der Server das Ticket einlöst, und ein Export dieses Umfangs ist geschrieben,
  bevor ein Abbruch im Browser ihn erreichen kann; sie prüft der Backend-Test.

- `tests/link-rule.spec.ts` (#3051, Epic #3008) — die Linkregel in Antworten mit festen
  Stub-Antworten (Auslösewörter oben): Nach dem Eintragen von `https://intranet.e2e.example` als
  erlaubtes Linkziel ist der Link dorthin klickbar, der fremde erscheint als Text mit Adresse; ein
  Markdown-Bild erscheint als „[Bild: …]“, und der Browser fragt seine Adresse nie an; `dev-user`
  erreicht die Verwaltung der Linkziele nicht; aus einem präparierten Merkblatt
  (`praepariertes-merkblatt.txt`) übernommene Links bleiben Text, und der Beleg zeigt das Merkblatt.
  Die Liste der Linkziele ist installationsweit; `afterAll` stellt den Stand vor der Datei wieder
  her.

- `tests/agents-schalter-anlegerecht.spec.ts`, `tests/agents-teilen-und-wahl.spec.ts`,
  `tests/agents-lauf.spec.ts`, `tests/agents-sperre.spec.ts`,
  `tests/agents-plan-verzeichnis.spec.ts` (#3680, Epic #1747) — das Agenten-Paket
  mit dem KI-Stub (siehe dort). **Schalter aus:** keine `@`-Agentenwahl, kein Katalogeintrag
  „Agenten“ oder „Vorlagen“, die Schnittstelle antwortet 404, der gewöhnliche Chat antwortet wie
  bisher. **Anlegerecht:** ohne `CREATE_AGENT` fehlt die Kachel und der Assistent nennt den Grund;
  die verantwortliche Stelle ist Pflicht im Schritt „Freigaben“; nach der Freigabe der
  Systemverwaltung entsteht der Agent. **Teilen und Wahl:** Freigabe an eine Gruppe, das Mitglied
  wählt den Agenten, eine fremde Person im selben Space nicht; Agent- und Wissens-Einträge und Chips
  sind unterscheidbar, `@Agent` mit `/Prompt` läuft über den Agenten. **Lauf:** Schritte erscheinen
  im Strom durch den nginx des Frontend-Containers, während der Lauf am Stub festgehalten wird;
  Belege aus beiden Schritten, Fassungsstempel, „Entwurf“; Stopp, Rückfrage, Grenze, volles
  Platzlimit (zwei gleichzeitige Läufe von zwei Personen, Vorgabe) und Personenlimit (ein Lauf je Person, Vorgabe) und ein Modell ohne Werkzeugfähigkeit. **Sperre:**
  gesperrter Agent fehlt in der Auswahl, ein offener Chat meldet die Sperre beim Senden. Schalter,
  Werkzeugfähigkeit des Modells und Vorlagen-Schalter sind installationsweit; jedes Szenario stellt
  den Stand davor wieder her. Die Datei nach Vorlage (DOCX und PDF, gesperrte Vorlage) braucht die
  Sandbox und läuft im Ziel `sandbox` (`sandbox/tests/agent-vorlage.spec.ts`, nicht in der CI).
  **Plan und Verzeichnis** (`agents-plan-verzeichnis.spec.ts`): ein Agent mit Planschritt endet mit
  dem Plan, „Bestätigen“ startet den Lauf mit Belegen, „Ändern“ wählt den Agenten und setzt den
  Fokus in die Eingabe; wer das Recht „Agentenverzeichnis einsehen“ hat, sieht die Agenten ohne
  Nutzungsangaben, vorher die Sperrmeldung. Der Agent des Szenarios ist ein selbst angelegter mit
  denselben Einstellungen wie „Recherche“ (Planschritt „bestätigen“).

- `tests/lifecycle.spec.ts` (#3465, Epic #3462) — die Wege, die eine Installation umziehen und
  Bestände übergeben oder entfernen. **Einstellungen übertragen:** Export über die Oberfläche, eine
  im Test geänderte Angabe (Branding, Claim) erscheint in der Import-Vorschau mit neuem Wert, ohne
  schon zu wirken; erst „Übernehmen“ ändert sie, und das Revisionsprotokoll trägt den Eintrag
  `SETTINGS_IMPORTED` samt der Änderung unter derselben Vorgangskennung. Das Protokoll liest der
  Test per SQL im Postgres-Container (`fixtures/database.ts`), weil die Abfragewege der Revision
  die Rolle `AUDITOR` verlangen, die kein dev-Konto hat; am Ende stellt ein Import der
  ursprünglichen Datei den Stand wieder her. **Space:** dev-admin übergibt einen Space über „Zum
  Eigentümer machen“ an dev-user und verliert den Gefahrenbereich; dev-user archiviert ihn. Das
  Mitglied dev-outsider ohne eigenen Chat findet ihn danach in der Übersicht nicht mehr, der Eigentümer sieht ihn
  als „Archiviert“, und dev-admin liest seinen Chat darin weiter. Löschen scheitert, solange Chats
  darin liegen, ein Space ohne Chats wird über die Oberfläche gelöscht. **Bibliothek:** Eine
  Webverzeichnis-Bibliothek mit einem Dokument wird über das Kopfmenü gelöscht; danach antworten
  Bibliothek und Original mit 404, und dieselbe Suche, die das Dokument vorher fand, findet es
  nicht mehr (eine Konnektor-Bibliothek nimmt ihre Dokumente beim Löschen mit). Spaces,
  Mitgliedschaften und die Bibliothek entstehen über die API, der eine Chat über die Eingabe. Das
  Szenario liest das Protokoll mit der Docker-CLI aus dem Container des Compose-Projekts
  `COMPOSE_PROJECT_NAME` (Vorgabe `opaa-e2e`); wer `pnpm run test:playwright` gegen einen anders
  benannten Stack fährt, setzt die Variable. Die Nachfolge nach einer Kontosperre prüft das Ziel
  `local-auth` (`13-nachfolge.spec.ts`), weil nur lokale Konten sich sperren lassen.

## Demo-Smoke (#232)

Ein separater, eigenständig startbarer Lauf gegen das Compose-Profil `demo`
([`demo/README.md`](../demo/README.md)) — bewusst **kein** Teil dieser Suite oder von `pnpm test`: Die
Erstindizierung des Rheinfurt-Korpus (~150–300 Dokumente über vier Bibliotheken plus 27 Uploads)
dauert deutlich länger als der minimale `e2e`-Datenprofil-Seed oben, selbst mit `ai-stub` als
deterministischem Modell. Zuletzt gemessene Laufzeit (Issue #232s eigenes Abnahmekriterium „Die
Laufzeit ist dokumentiert und bleibt im Rahmen"): **3 Minuten 6 Sekunden gesamt**, davon rund 80s
für den Seed-Lauf (5 Nutzer, 4 Spaces, 5 Bibliotheken, 26 Uploads, 129 indizierte Dokumente über
vier Konnektor-Bibliotheken) und rund 9s für den eigentlichen Playwright-Test — Details und der
konkrete Bild-Build-Anteil stehen im PR, der diesen Lauf eingeführt hat.

```bash
cd e2e
pnpm install
pnpm exec playwright install --with-deps chromium   # einmalig
pnpm run test:demo-smoke
```

`pnpm run test:demo-smoke` (→ `scripts/run-e2e.mjs --target demo`) übernimmt denselben
Lebenszyklus wie `pnpm test` oben, mit denselben Bausteinen, aber anderem Ziel:

- Compose-Profil `demo` (`docker compose --profile demo`) statt der festen Servicenamen der
  `e2e`-Suite — startet zusätzlich `keycloak`, `demo-corpus`, `demo-presse` sowie `objectstore` und
  den Befüll-Schritt `objectstore-seed` (S3-Quelle der beiden S3-Bibliotheken und, seit #1520, Ablage der
  hochgeladenen Originale der Demo; #1383, #1520)
  ([`../demo/README.md`](../demo/README.md), „Compose-Stack starten (#229)").
- `ai-stub` (dasselbe Skript, `ai-stub/server.mjs`) tritt über
  [`docker-compose.demo-smoke.yml`](./docker-compose.demo-smoke.yml) und
  [`demo-smoke.env`](./demo-smoke.env) an die Stelle des in `demo/README.md` dokumentierten
  Standard-Anbieters (Ollama) — der Test hängt von keinem externen Dienst ab, exakt wie die
  reguläre Suite.
- Seed-Lauf: `demo/seed/seed.py --profile demo` (statt `--profile e2e`), mit erhöhtem
  Indizierungs-Zeitlimit (600s statt der Standard-300s des Seed-Skripts selbst) — die Begründung
  steht in `scripts/run-e2e.mjs`s eigenem Kommentar.
- Playwright-Lauf mit einer eigenen Konfiguration
  ([`demo-smoke/playwright.config.ts`](./demo-smoke/playwright.config.ts), `testDir` zeigt auf
  `demo-smoke/tests/`), damit `pnpm exec playwright test` (ohne Pfadangabe, wie `pnpm test` und
  `.github/workflows/e2e.yml` es aufrufen) die Szenarien dort niemals mitlaufen.

**Szenario 1** (`demo-smoke/tests/demo-smoke.spec.ts`): Maria Weber meldet sich über die
echte Keycloak-Anmeldung an (Autorisierungscode-Flow, nicht der `dev`-Modus — genau das prüft
dieser Test zusätzlich zur restlichen Suite, siehe „Warum der `dev`-Auth-Modus?" oben), sieht den
Demo-Hinweis (#230, `frontend/src/app/shell/DemoNotice.tsx`, aktiviert über `OPAA_DEMO_MODE=true`
in `demo-smoke.env` — eine echte Demo-Instanz setzt dieses Flag ebenfalls), stellt die erste
Drehbuchfrage aus `docs/market/demo-drehbuch.md` (Gebührenfrage, garantiert beantwortbar, #711) und
bekommt eine belegte Antwort mit mindestens einer zitierten Quelle (`expectAnyCitedSource`,
dieselbe Prüfung wie in `space-chats.spec.ts` oben) — Verhalten und Vorhandensein eines Belegs,
nie ein Wortlaut oder eine Dokumentanzahl, die sich mit dem nächsten Korpuslauf verschieben
könnte. Die konkrete Frage ist dabei mit `ai-stub` rein symbolisch: Wie in der übrigen Suite
(„KI-Stub statt echtem Modell" oben) liefert der Stub für jeden Text denselben Vektor, sodass die
Trefferauswahl ausschließlich über den Rechtefilter läuft, nie über inhaltliche Relevanz — dieser
Test behauptet keine Kopplung an den tatsächlichen Korpusinhalt, das bleibt Sache des manuell
verifizierten Drehbuchs in `docs/market/demo-drehbuch.md` (mit einem echten Modell) bzw. von Epic #224.

**Szenario 2 — zwei Anbieter, keine Vermischung** (ADR-0025, #1334, dieselbe Spec): `demo-admin`
meldet sich über den beim Start übernommenen Standardanbieter „Verzeichnisdienst" an
(`e2e/demo-smoke.env`s `OPAA_OIDC_*`-Bootstrap — der Lauf belegt damit auch die Bestandsübernahme),
legt unter Administration → Identitätsanbieter den zweiten Realm des gebündelten Keycloak
(`keycloak/realm-partner-export.json`, Client `opaa-partner`, JWK-Set über `keycloak:8180`) als
„Partnerportal" an — Verbindungstest, Anlegen, Zustand „Erreichbar" ohne Neustart — und meldet
sich ab. Die Anmeldeseite zeigt jetzt beide Anbieter. `maria.weber` meldet sich über das
Partnerportal an (im Partner-Realm mit derselben E-Mail wie im Realm `opaa`), sieht als frisches
Konto keine der Demo-Bibliotheken, meldet sich ab und meldet sich über den Verzeichnisdienst an:
eine andere Konto-ID (`/api/v1/auth/me`), die Demo-Bibliotheken sichtbar. Die Abmeldung ist der
RP-initiierte Logout beim Anbieter der jeweiligen Sitzung.

**Szenario 3 — Direktlink über die Anbieter-Anmeldung** (#1685, dieselbe Spec): `maria.weber` legt
einen Chat an, meldet sich ab und öffnet dessen Adresse ohne Sitzung. Nach der Keycloak-Anmeldung
steht sie in genau diesem Chat, nicht auf der Chat-Startseite — das Ziel reist im Anmeldezustand des
Autorisierungscode-Flows mit, weil der Router-Zustand der Anmeldeseite den Umweg über den Anbieter
nicht überlebt.

**Isolation:** Die Keycloak-Realm des `demo`-Profils (`keycloak/realm-export.json`) trägt feste
`redirectUris`/`webOrigins` für `http://localhost:3000` — anders als die `e2e`-Suite oben lässt
sich der Frontend-Port dieses Laufs also nicht frei über `OPAA_FRONTEND_PORT` verlegen, ohne auch
den Realm-Export anzupassen. Der Lauf bekommt trotzdem ein eigenes Compose-Projekt
(`opaa-demo-smoke`), läuft aber nicht neben einem eigenen, auf denselben Standardports
betriebenen Dev-Stack — für einen CI-Runner (siehe unten) ist das ohnehin der Normalfall.

`.github/workflows/demo-smoke.yml` führt diesen Lauf **nicht** bei jedem Pull Request aus (siehe
dort für die Begründung), sondern nächtlich per `schedule` und manuell per `workflow_dispatch` —
vor Präsentationen oder nach Änderungen am Korpus/Seed lässt er sich damit gezielt auslösen, ohne
im Required-Pfad jedes PRs zu hängen.

## Lokale Anmeldung (#1543)

Ein dritter, eigenständig startbarer Lauf — und der einzige, der einen **echten Anmeldevorgang**
übt. Die Suite oben läuft im `dev`-Auth-Modus, in dem jede Anfrage bereits authentifiziert ist
(ADR-0009, Punkt 3); der lokale Anmeldeweg aus ADR-0033 wäre damit ungeprüft.

```bash
cd e2e
pnpm install
pnpm exec playwright install --with-deps chromium   # einmalig
pnpm run test:local-auth
```

`pnpm run test:local-auth` (→ `scripts/run-e2e.mjs --target local-auth`) nutzt denselben
Lebenszyklus wie die beiden anderen Ziele, mit drei Unterschieden:

- **Betriebsmodus `oidc` ohne Keycloak.** `local-auth.env` setzt `SPRING_PROFILES_ACTIVE=docker,oidc`,
  und die Antwortdatei `installation/local-auth.json` installiert nur lokale Konten (`LOCAL_ONLY`).
  Eine Installation ohne jeden OIDC-Anbieter ist seit ADR-0033 (Entscheidung 4) ein zulässiger
  Zustand: `GET /api/v1/auth/config` liefert eine leere Anbieterliste und den Block
  `localAccounts`, und der einzige Weg hinein ist die lokale Anmeldung.
- **Mail-Fänger statt Mailserver.** Das Compose-Profil `mail` bringt Mailpit mit (`--profile mail`).
  Sein SMTP-Zugang wird von Szenario 1 über die Oberfläche eingetragen — Mailserver sind eine
  Verwaltungseinstellung, keine Umgebungsvariable (ADR-0033, Entscheidung 10). Die Szenarien lesen
  Einladungs-, Rücksetz- und Bestätigungslinks über Mailpits HTTP-API zurück
  (`fixtures/mailpit.ts`); deren Port veröffentlicht der Stack auf dem Host, wie die `e2e`-Suite es
  für `ai-stub` tut.
- **Kein Seed-Lauf.** Geprüft wird eine frische Installation: Das einzige Konto, das es zu Beginn
  gibt, ist das erste Konto der Antwortdatei (das Notanker-Konto, ADR-0033 Entscheidung 5); alle
  weiteren legt seine eigene Verwaltung an. Sein Passwort steht fest in
  `installation/local-auth-admin-password`; `run-e2e.mjs` liest Adresse und Passwort aus der
  Antwortdatei und gibt sie den Szenarien mit.

Eigene Ports und ein eigenes Subnetz (`172.31.0.0/16`), damit der Lauf neben einem Dev-Stack und
neben den beiden anderen Zielen stehen kann. Die Rate-Limits der Anmelde-Endpunkte sind im Overlay
angehoben — jede Seite dieses Laufs kommt von derselben aufgelösten Client-Adresse, und die
Produktionsvorgabe (10 Anmeldungen je Minute) wäre nach Szenario 4 erschöpft. Die **Kontosperre**
bleibt bei ihren Produktionswerten: Sie ist Prüfgegenstand.

Die Szenarien liegen unter `local-auth/tests/` und sind **nach Dateinamen geordnet**, weil sie eine
Installation nacheinander weiterbauen (Szenario 1 richtet ein, was die folgenden brauchen). Jedes
stellt seinen Ausgangszustand in der eigenen Vorbereitung über dieselben idempotenten Helfer her
(`fixtures/localAuth.ts`), läuft also auch einzeln (`--grep`).

| Datei | Prüft |
| --- | --- |
| `01-erststart.spec.ts` | Anmeldung auf `/login` nach der Installation, gleiche Antwort bei falschem Passwort, SMTP-Einrichtung mit belegter Testnachricht, eingeschaltete lokale Verwaltung und die Weiterleitung von `/login/system` |
| `02-einladung.spec.ts` | Einladung, Link aus der Mail, Passwort setzen, Einmaligkeit des Links, erste Anmeldung, persönlicher Space, Anlagegrund in den eigenen Einstellungen — dazu der erzwungene Wechsel nach einem erzeugten Anfangspasswort |
| `03-passwort-vergessen.spec.ts` | Gleiche Antwort für unbekannte Adressen und keine Mail, Rücksetzen über den Link, Ende der laufenden Sitzung mit Grund |
| `04-sperre.spec.ts` | Sperre nach fünf Fehlversuchen, unveränderte Antwort auch bei richtigem Passwort, Entsperren durch die Verwaltung, offener Rücksetzweg trotz Sperre |
| `05-abschalten.spec.ts` | Abschalten der Verwaltung: Nutzer-Sitzung endet, Verwalter-Sitzung bleibt, `/login/system` weiter erreichbar und mit axe geprüft; Zustand wird am Ende wiederhergestellt |
| `06-selbstregistrierung.spec.ts` | Einschalten nur mit Domänenliste, Registrierung innerhalb und außerhalb der Liste, Bestätigung der Adresse, erste Anmeldung |
| `07-barrierefreiheit.spec.ts` | axe über die Zustände, die nur dieses Ziel erreicht (Anmeldemaske eingeschaltet, Fehlermeldung, erzwungener Wechsel, die beiden Einmal-Dialoge, Kontenliste) |
| `08-csp.spec.ts` | Keine CSP-Verstöße: der lokale Aussteller braucht keine zusätzliche Herkunft, anders als der OIDC-Weg |
| `09-selbstauskunft.spec.ts` | Selbstauskunft nach erneuter Bestätigung der Anmeldung: Abbrechen und falsches Passwort führen zu keinem Download, das richtige zu einem ZIP mit Konto und eigenem Chat; die Seite wird nach der Anmeldung neu geladen, weil erst das über das Refresh-Cookie erneuerte Token kein `auth_time` trägt |
| `10-neuladen-waehrend-refresh.spec.ts` | Neuladen mitten in der Erneuerung: Zweimal verwirft der Browser Antwort und Cookie der committeten Rotation, die Sitzung bleibt trotzdem bestehen (Gnadenfrist, ADR-0033 Entscheidung 7), und die zweite Sitzung des Kontos bleibt unberührt |
| `11-fokusring.spec.ts` | Fokusring nach Tastaturnavigation auf Anmeldeseite und Verwaltungsfeld, in beiden Farbschemata: deckende Linie von mindestens 2 px mit 3:1 gegen die Fläche, Feldrahmen 4,5:1 |
| `12-revision.spec.ts` | Revision und Nachweis: erste Person der Revision über `OPAA_AUTH_FIRST_AUDITOR_EMAIL` mit dem Link aus dem Server-Log; Rollenantrag im Vier-Augen-Weg (ohne die Rolle Revision bestätigt niemand, weder die beantragte Person noch die Systemverwaltung; Bestätigung mit erneuter Anmeldung und einmaligem Link, Ablehnung); Stichtagsauskunft vor und nach dem Entzug einer Freigabe; Verbindungsprotokoll einer über einen Dropbox-Zugang verbundenen und gelöschten Bibliothek; Prüfsummenkette des laufenden Monats abrufbar und ohne Abweichung (ob schon ein Prüfpunkt besteht, hängt vom Zehn-Minuten-Takt des Kettenlaufs ab, daher gilt auch `UNCHAINED`) |
| `13-nachfolge.spec.ts` | Nachfolge (#3465): Das Konto der Eigentümerin eines Space wird gesperrt, der Space steht sofort unter „Ohne Zuständigkeit“, „Nachfolge bestimmen“ mit Vorschau und Bestätigung überträgt ihn, danach ist die Nachfolge Eigentümerin |
| `14-anhalten-chatloeschung.spec.ts` | Anhalten der Chat-Löschung eines gesperrten Kontos (#3488): Antrag mit Zweck aus fester Liste und Begründung, der Antrag allein hält nichts an, die beantragende Person kann nicht freigeben, eine zweite Person der Systemverwaltung gibt frei, danach Ende, Restlaufzeit, Zweck und Begründung sichtbar, Fortsetzen durch eine Person; den Ablauf nach der Höchstdauer prüft der Integrationstest |
| `15-rundgang-abgeschaltet.spec.ts` | Abgeschalteter Rundgang (`OPAA_FEATURES_QUICK_TOUR_ENABLED=false`, wie in allen Stacks außer dem Ziel `quick-tour`): `GET /api/v1/auth/config` meldet ihn aus, das Notanker-Konto sieht im leeren Chat keinen Hinweis „Neu hier?“, im Profilmenü keinen Eintrag „Rundgang starten“ und in den Einstellungen keinen Abschnitt „Hilfe beim Einstieg“ |

Für `12-revision.spec.ts` bringt der Lauf zwei Dinge mit, die die übrigen Szenarien nicht
brauchen: `local-auth.env` setzt `OPAA_AUTH_FIRST_AUDITOR_EMAIL`, und `run-e2e.mjs` reicht den
Compose-Projektnamen als `E2E_COMPOSE_PROJECT` durch, weil der Link der ersten Person der Revision
nur im Log des Backend-Containers steht (`fixtures/revision.ts`). Für das Verbindungsprotokoll
startet der Stack den [Dropbox-Ersatzserver](#dropbox-ersatzserver) auf Host-Port `18093`
(`OPAA_DROPBOX_STUB_PORT`) und bekommt dafür einen Schlüssel für gespeicherte Zugangsdaten. Die
Vorbedingungen (Konten, Bibliothek, Freigabe, Anträge) laufen über die API, im Browser nur die
Seiten der Revision; das Szenario dauert rund eine Minute. Die Zeitfenster der Stichtagsauskunft sind sekundengenau und setzen voraus, dass Host und Container dieselbe Uhr haben (unter Linux und in der CI gegeben).

`/login/system` wird in Szenario 5 auf Barrierefreiheit geprüft und nicht in Szenario 7: Die Route
leitet weiter, solange die lokale Verwaltung eingeschaltet ist, und Szenario 5 ist das einzige, das
sie abschaltet. Der Abschluss der Installation schaltet sie ein (ADR-0060, Entscheidung 9).

`.github/workflows/local-auth-e2e.yml` fährt den Lauf nächtlich und auf Zuruf
(`workflow_dispatch`), dazu an einem Pull Request über das Label `local-auth-suite` — kein Required
Check, Muster der Confluence-Suite (#1171). Im selben Job folgen die Ziele `installation` und
`quick-tour`.

## Einrichtungs-Assistent (ADR-0060)

```bash
cd e2e
pnpm run test:installation
```

`pnpm run test:installation` (→ `scripts/run-e2e.mjs --target installation`) startet den Stapel im
Betriebsmodus `oidc` auf einer leeren Datenbank, **ohne** Antwortdatei und mit vorgegebenem
`OPAA_INSTALLATION_TOKEN` aus `installation.env`; der Stapel bleibt im Installationsmodus. Gegen ihn
läuft `tests/installation-assistant.spec.ts` mit `E2E_INSTALLATION_TOKEN`, über die Konfiguration
`installation-assistant/playwright.config.ts` ohne Wiederholung, weil der Abschluss den
Installationsmodus für immer beendet. Aus demselben Grund läuft das Ziel in zwei Varianten, je auf
einem frischen Stapel und über ihr Tag ausgewählt: `@mail-skipped` bleibt bei lokalen Konten,
überspringt die optionalen Schritte Chat-Modell, Einbettung, Reranking, Spracheingabe,
Texterkennung, Virenprüfung, E-Mail und Branding und endet mit der Anmeldung des ersten Kontos auf
der regulären Anmeldeseite unter dem opaa-Standard. `@mail-filled` trägt `oidc-stub` als
Identitätsanbieter ein (Issuer `http://localhost:18095` für den Browser, JWK-Set unter
`http://oidc-stub:8095/jwks` für das Backend), wählt das Rerank-Modell aus der Liste des
Rerank-Endpunkts von ai-stub (`http://ai-stub:8089/reranker`; `POST …/rerank` bewertet jede Probe) und
das Transkriptionsmodell aus der Liste unter `http://ai-stub:8089/transcription` (nur diese beiden
Präfixe des Stubs haben eine Modellliste, Chat- und Embedding-Schritt finden keine), prüft die
Texterkennung gegen `ocr-stub` (erst mit falschem Schlüssel, Stufe „Anmeldung“), die Virenprüfung
gegen `clamd-stub`, richtet die E-Mail gegen den Mailpit des Stapels ein (Profil `mail`,
`mailpit:1025` in `OPAA_INSTALLATION_MAIL_TARGET_ALLOWLIST`), liest die Testnachricht über
`E2E_MAILPIT_BASE_URL` zurück und füllt das Branding aus. Nach dem Abschluss zeigt die Anmeldeseite den
Anbieter (die stille Anmeldung beantwortet der Stub mit `login_required`), und die Verwaltung zeigt
Reranking, Spracheingabe, Texterkennung und Virenprüfung eingeschaltet; Produktname und Akzentfarbe
erscheinen auf Anmeldeseite und Oberfläche. Traces, HTML- und JSON-Bericht liegen je Variante getrennt (`test-results/installation-<variante>`,
`playwright-report-installation-<variante>`, `test-results/installation-<variante>-results.json`);
der Barrierefreiheitsbericht führt die JSON-Berichte zusammen. In `pnpm test` (Modus `dev`, schon eingerichtet) überspringt
sich das Szenario ohne Token. Fehlt das Szenario auf einem Branch, endet der Lauf ohne Test grün
(`--pass-with-no-tests`). Eigene Ports und ein eigenes Subnetz (`172.27.0.0/16`); in
`local-auth-e2e.yml` teilt das Ziel Compose-Projekt und Images mit `local-auth`.
Jeder Schritt des Assistenten muss in dem Szenario vorkommen: `.github/scripts/check_installation_e2e_coverage.sh`
lässt die CI scheitern, sobald ein Wert von `InstallationStep` dort fehlt.

## Rundgang für neue Nutzer (#2312)

```bash
cd e2e
pnpm run test:quick-tour
```

Alle Env-Dateien der Suite schalten den Rundgang ab (`OPAA_FEATURES_QUICK_TOUR_ENABLED=false`):
Sein Hinweis „Neu hier?“ ist ein modaler Dialog über dem leeren Chat und läge sonst vor jedem
Szenario, das dort landet. Der Schalter wirkt nur beim Start des Backends und gehört zum
Konfigurationsabdruck, ein Szenario kann ihn also nicht mitten im Lauf umlegen.
`scripts/run-e2e.mjs --target quick-tour` startet deshalb den Stapel des Ziels `local-auth`
(`local-auth.env`, `docker-compose.local-auth.yml`, ohne `dropbox-stub`) mit dem Overlay
`docker-compose.quick-tour.yml`, das nur den Rundgang einschaltet, und fährt die Szenarien unter
`quick-tour/tests/` über die eigene Konfiguration `quick-tour/playwright.config.ts` (ein Worker, ohne
Wiederholung, weil der Merker „Hinweis erledigt“ nicht zurückzusetzen ist). Der Stapel mit echter
lokaler Anmeldung macht „dasselbe Konto in einem zweiten Browser“ zu einer zweiten Anmeldung, nicht
zu einem zweiten Tab derselben Sitzung.

| Szenario | Prüft |
| --- | --- |
| Erster Besuch, „Nicht jetzt“ | Das Notanker-Konto sieht nach der ersten Anmeldung den Hinweis mit Fokus auf „Rundgang starten“ und dem Text „Drei kurze Schritte …“; ein Klick daneben schließt ihn nicht; „Nicht jetzt“ sendet `PUT /api/v1/me/quick-tour-hint` (204), schließt ihn und setzt den Fokus ins Eingabefeld; ein zweiter Browser-Kontext mit neuer Anmeldung desselben Kontos sieht ihn nicht, auch nicht nach Neuladen |
| Start über das Profil | „Rundgang starten“ im Profilmenü öffnet die erste Station „Ihr Arbeitsbereich“ mit Fokus auf „Weiter“; → führt zu „Fragen stellen“, dessen Ausschnitt den Chip „@Space-Wissen“ und das Eingabefeld gemeinsam umschließt; ← blättert zurück, Escape beendet mit Fokus im Eingabefeld; aus dem Katalog öffnet der Eintrag zuerst einen neuen Chat; der volle Durchgang bis „Fertig“ zeigt genau „Ihr Arbeitsbereich“, „Fragen stellen“, „Ihre Chats“ |
| „Rundgang starten“ im Hinweis | Ein neu angelegtes Konto ohne Systemverwaltung sieht denselben Einladungstext und startet den Rundgang aus dem Hinweis; der Durchgang zeigt dieselben drei Stationen wie für die Systemverwaltung; nach Neuladen ist der Hinweis erledigt |
| Tipp im Kontext | Das Notanker-Konto sieht im Katalog den Tipp „Wissen im Katalog“ ohne Fokuswechsel (andere zuerst fällige Tipps werden mit „Verstanden“ erledigt); „Verstanden“ sendet `PUT /api/v1/me/tips/seen` (204), nach Neuladen bleibt der Tipp weg; „Tipps zurücksetzen“ in den Einstellungen lässt ihn wieder erscheinen; „Keine Tipps mehr“ sendet `PUT /api/v1/me/tips` (204) und der Schalter „Tipps anzeigen“ steht danach auf aus |

Den abgeschalteten Rundgang prüft `local-auth/tests/15-rundgang-abgeschaltet.spec.ts`. Eigene Ports
(`13009`, `18096`, `15439`, Mailpit `18027`/`11027`) und ein eigenes Subnetz (`172.16.0.0/16`); das
Overlay vertraut als Proxy nur dem Frontend dieses Subnetzes. In `local-auth-e2e.yml` teilt das Ziel
Compose-Projekt und Images mit `local-auth`; Traces liegen unter `test-results/quick-tour`, der
HTML-Bericht unter `playwright-report-quick-tour`.

## Zwei Instanzen (#2952)

Ein viertes Ziel, ohne Browser: zwei Backend-Instanzen gegen eine Datenbank
([ADR-0053](../docs/decisions/0053-mehrinstanzbetrieb-aktiv-aktiv.md)). Szenarien, Phasen und die
Bestimmung der Vorgängerversion stehen in
[docs/entwicklung/build-und-ci.md](../docs/entwicklung/build-und-ci.md#zwei-instanzen-suite).

```bash
cd e2e
pnpm install
pnpm run test:multi-instance
```

`pnpm run test:multi-instance` (→ `scripts/run-e2e.mjs --target multi-instance`) startet
`docker-compose.yml` mit `docker-compose.multi.yml` und `docker-compose.multi-instance.yml` als
Projekt `opaa-multi`, also genau die Mehrinstanz-Variante des Handbuchs mit Migrationsschritt,
`backend-a` und `backend-b`. Die Szenarien sprechen jede Instanz über einen eigenen Host-Port an und
führen Neustart, Rolling Update und Last über `fixtures/multiInstance.ts`, das dieselben Szenarien
auch auf kind treibt (`deploy/helm/ci/multi-instance-test.sh`). Der Betriebsmodus ist `oidc` ohne
Keycloak wie im Ziel `local-auth`; ai-stub hält auf Zuruf die Einbettungen eines Laufs zurück
(`POST /control/embedding-hold`), damit Szenario 04 eine Instanz neu starten kann, während die
andere mitten in einem Lauf steht. Jede Anmeldung des Notanker-Kontos legt eine Mail an jede weitere
Systemverwaltung in die Outbox; die Szenarien 03 und 05 zählen darüber die Mails.

`.github/workflows/multi-instance.yml` fährt das Ziel nächtlich, auf Zuruf und an einem Pull Request
über das Label `multi-instance-suite`, je einmal unter Compose und auf kind; kein Required Check.

## Texterkennung (#3606)

Ein Testdokument, zwei Betriebsarten. Das Dokument ist die verscannte Baugenehmigungsgebührensatzung
unter `demo/seed/e2e-data/text-recognition/`; Herkunft und Neuerzeugung stehen dort in
`SOURCE.md`.

- **In der Suite** spielt `ocr-stub` (Skript im `node`-Image wie `ai-stub`) docling-serve. Für das
  Testdokument, erkannt an seiner SHA-256, gibt er das DoclingDocument zurück, das ein echter
  `opaa-ocr`-Lauf daraus gemacht hat. Für jede andere PDF-Datei, etwa die Testseite des
  Verbindungstests, gibt er eine Zeile Text zurück. Ohne den Schlüssel dieses Laufs antwortet er mit
  401, mit anderen Optionen als denen des Backends mit 422. `/control/conversions` auf Port 18094
  zählt die Umwandlungen. Nach `PUT /control/scan-hold` mit `{"held": true}` beantwortet er jede
  Umwandlung des Testdokuments mit 429 (überlastet), bis `{"held": false}` folgt; das Backend lässt
  den Scan dann wartend, ohne ihn zu sperren. `docker-compose.e2e.yml` erlaubt die Texterkennung
  im Betrieb (`OPAA_OCR_ENABLED`); die Rolle selbst schaltet nur das Szenario ein und wieder aus.
- **Abnahme mit echtem `opaa-ocr`**: ein eigenes Ziel. Es ist nie Teil von `pnpm test`.

```bash
cd e2e
pnpm run test:ocr          # OPAA_OCR_IMAGE wählt das Image, Vorgabe ghcr.io/criew/opaa-ocr:main
```

Das Ziel startet den Stack der Suite mit `docker-compose.ocr.yml` als Compose-Projekt
`opaa-ocr-e2e` (Frontend 13008). Der Schlüssel ist je Lauf zufällig, das Backend startet erst, wenn
`opaa-ocr` seine Modelle geladen hat. Danach führt es `ocr/tests/abnahme.spec.ts` aus: Einrichten
unter „Modelle → Texterkennung“ mit Verbindungstest und Screenshot, Upload, drei Fragen mit
Fundstelle. Eine gescheiterte Stelle beendet die Aufzeichnung nicht; der Test scheitert am Ende
mit allen Befunden. Indexstand, Statuszeile, Rahmen und erkannter Text stehen mit Zeitstempel im
Log (`[abnahme …]`). Video und Screenshots liegen unter `test-results-ocr/`.
`.github/workflows/ocr-acceptance.yml` fährt das Ziel auf Zuruf und an einem PR über das Label
`ocr-abnahme`. Am Ende des Job-Logs steht die aufgezeichnete Antwort von `opaa-ocr` als gzip und
base64 zwischen festen Markierungen, falls das Artefakt nicht erreichbar ist.

## Betrieb ohne Internet

Ein fünftes Ziel: der Stack in einem Compose-Netz ohne Weg nach außen, vom Anmelden bis zur
Antwort mit Fundstelle. Aufbau, Erkennung von Verbindungsversuchen und Grenzen stehen in
[docs/entwicklung/build-und-ci.md](../docs/entwicklung/build-und-ci.md#betrieb-ohne-internet).

```bash
cd e2e
pnpm install
pnpm run test:offline
```

`.github/workflows/offline.yml` fährt das Ziel nächtlich, auf Zuruf und an einem Pull Request über
das Label `offline-suite`; kein Required Check.

## CI

`.github/workflows/e2e.yml` führt die Suite aus bei:

- jedem Push auf `main`,
- täglich per `schedule` (Post-Merge-QA-Schleife, siehe `docs/AGENT-ORGANIZATION.md`),
- manuell per `workflow_dispatch`.

**Nicht bei Pull Requests** (seit #1226): Die Suite ist ein Sicherheitsnetz nach dem Merge, kein
PR-Gate — sie war nie Required Check, hat aber bei jedem PR einen Runner für 8–12 Minuten belegt.
Schlägt ein Lauf fehl, legt der Workflow ein Alarm-Issue mit den fehlgeschlagenen Szenarien an
(Label `e2e`, Marker `<!-- e2e-alert -->`) bzw. kommentiert das bereits offene; ein wieder grüner
Lauf schließt es. Wer eine Änderung an der Oberfläche vor dem Merge gegen die Suite prüfen will,
führt sie lokal aus (`pnpm test`, siehe oben) oder startet den Workflow per `workflow_dispatch` auf
`main` nach dem Merge. Ein Lauf auf einem Feature-Branch legt kein Alarm-Issue an und schließt keines.

Der Job baut Backend- und Frontend-Image zunächst separat mit einem GitHub-Actions-Layer-Cache
(`docker/build-push-action`, `cache-from/to: type=gha`) und lädt sie lokal, bevor
`scripts/run-e2e.mjs` mit `E2E_SKIP_BUILD=true` läuft und diese Images wiederverwendet, statt sie
erneut zu bauen. Das `timeout-minutes`-Budget des Jobs deckt Image-Build, Chromium-Suite und
Firefox-Rauchtest gemeinsam ab. Es muss auch einen Image-Build mit kaltem Layer-Cache tragen, wie
ihn jede Änderung an den Abhängigkeiten auslöst: Der Backend-Build dauert dann Minuten statt
Sekunden.

Bei Fehlschlägen (inkl. Timeout/Cancel) werden Playwright-HTML-Report, Traces/Screenshots sowie die
Container-Logs (`docker-compose.log`) als Workflow-Artefakte hochgeladen. Jeder fehlgeschlagene
Testfall steht zusätzlich als Annotation am Check-Lauf, mit Fehlermeldung und dem Schritt, in dem er
hing; sie ist über die API lesbar (`gh api repos/{owner}/{repo}/check-runs/{job_id}/annotations`),
ohne die Artefakte herunterzuladen.

Die beiden anderen Ziele haben eigene Workflows mit demselben Aufbau:
`.github/workflows/demo-smoke.yml` und `.github/workflows/local-auth-e2e.yml` — beide nächtlich,
keiner ein Required Check, der zweite zusätzlich per Label startbar.

> **Hinweis für später:** Sollte der `e2e`-Job jemals wieder bei Pull Requests laufen und als
> Required Check konfiguriert werden, blockiert ein `paths-ignore` reine Doku-PRs dauerhaft im
> Status "pending" (GitHub wartet auf einen Check, der für diese PRs nie ausgelöst wird). In dem
> Fall muss stattdessen ein separater, immer laufender Skip-Job mit demselben Job-Namen ergänzt
> werden, der für Doku-only-Änderungen sofort grün durchläuft (Standardmuster für `paths-ignore` +
> Required Checks).
