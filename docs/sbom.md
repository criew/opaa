# Software Bill of Materials (SBOM)

opaa erzeugt SBOMs auf zwei Ebenen (Issue #1078), damit Abnehmer und Prüfer nachvollziehen
können, welche Komponenten in den ausgelieferten Artefakten stecken. Ob darin bekannte
Schwachstellen stecken, prüft [`docs/cve-scanning.md`](./cve-scanning.md). Für Betreiber
zusammengefasst: [Handbuch, Releases und Nachweise](handbuch/betrieb/releases-und-nachweise.md#provenance-und-software-stückliste).

## Ebene 1 — Image-Attestierungen

Jedes in GHCR veröffentlichte Image (`ghcr.io/criew/opaa-backend`, `ghcr.io/criew/opaa-frontend`,
`ghcr.io/criew/opaa-ocr`, `ghcr.io/criew/opaa-sandbox`)
trägt je Architektur (`linux/amd64`, `linux/arm64`) eine SBOM- und eine Provenance-Attestierung,
die BuildKit beim Push erzeugt (`.github/workflows/publish-images.yml`, Job `build`,
`sbom: true` / `provenance: mode=max`). Jede Architektur wird in einem eigenen Job auf einem Runner
dieser Architektur gebaut; der Job `publish` führt die Images samt ihren Attestierungs-Manifesten
zu einem Manifest-Index zusammen, auf den die Tags zeigen. Die SBOM deckt auch die OS-Pakete des
Basis-Images ab; die Provenance nennt jedes Basis-Image mit dem Digest, den der Bau gezogen hat
([releases.md](releases.md#basis-images)).

Die BuildKit-Attestierungen selbst sind nicht signiert. Signiert ist der Manifest-Index: Der Job
`image-attestation` legt für seinen Digest eine SLSA-Provenance bei GitHub und neben dem Image in
GHCR ab. Der Index-Digest umfasst die Attestierungs-Manifeste, auf die der Index verweist, und damit
SBOM und Provenance jeder Plattform. Wer die Signatur des Index geprüft hat und SBOM und
Provenance danach über denselben Digest liest (`ghcr.io/criew/opaa-backend@sha256:…`), liest
also genau die signierten:

```bash
gh attestation verify oci://ghcr.io/criew/opaa-backend:X.Y.Z --repo criew/opaa \
  --signer-workflow criew/opaa/.github/workflows/publish-images.yml --source-ref refs/tags/vX.Y.Z
```

Für `main` lautet die Referenz `--source-ref refs/heads/main`.

Abrufen (die Ausgabe ist nach Plattform gegliedert):

```bash
docker buildx imagetools inspect ghcr.io/criew/opaa-backend:main --format '{{ json .SBOM }}'
docker buildx imagetools inspect ghcr.io/criew/opaa-frontend:main --format '{{ json .SBOM }}'

# Provenance-Attestierung (Build-Herkunft, Quell-Commit, Build-Parameter)
docker buildx imagetools inspect ghcr.io/criew/opaa-backend:main --format '{{ json .Provenance }}'
docker buildx imagetools inspect ghcr.io/criew/opaa-frontend:main --format '{{ json .Provenance }}'

# nur eine Plattform
docker buildx imagetools inspect ghcr.io/criew/opaa-backend:main --format '{{ json (index .SBOM "linux/arm64") }}'
```

<a id="ebene-2--ökosystem-sboms-cyclonedx-ci-artefakte"></a>

## Ebene 2 — Ökosystem-SBOMs (CycloneDX)

Je Ökosystem entsteht ein CycloneDX-JSON, für `main` als CI-Artefakt, für jedes Release am
GitHub-Release und im Update-Paket.

**`main`:** Der Workflow `.github/workflows/sbom.yml` erzeugt sie bei jedem Push auf `main` (und
manuell via `workflow_dispatch`) und lädt sie als GitHub-Actions-Artefakte hoch (`sbom-backend`,
`sbom-frontend`, 90 Tage Aufbewahrung).

**Release:** Der Job `update-package` in `.github/workflows/publish-images.yml` erzeugt sie aus dem
Stand des Tags, mit demselben Werkzeug, derselben Version und demselben Umfang wie für `main`
(`.github/scripts/update_package.py`; `test_update_package.py` hält Installation und Aufruf von
cdxgen gleich denen in `sbom.yml`). Die Frontend-SBOM nennt als beschriebene Komponente die
Release-Version statt der `0.0.0` aus `frontend/package.json`. Sie hängen als `opaa-backend-X.Y.Z.cdx.json` und `opaa-frontend-X.Y.Z.cdx.json` am
GitHub-Release, jede mit eigener Provenance-Attestierung, und liegen unter denselben Namen in
`sbom/` des [Update-Pakets](releases.md#update-paket), dort abgedeckt von `SHA256SUMS` und der
Attestierung des Archivs. Zeitstempel und Seriennummer jeder SBOM legt das Release fest
(Commit-Zeit, aus Repository, Commit und Dateiname abgeleitete UUID); die Zusammenfassung, die
cdxgen als Annotation mit dem Tag des Laufs anhängt, entfällt. So ergibt ein wiederholter Lauf
dieselben Dateien. Scheitert eine der beiden SBOMs oder enthält sie keine Komponenten,
scheitert der Release-Lauf, bevor ein Tag gesetzt ist.

```bash
gh release download vX.Y.Z --repo criew/opaa --pattern 'opaa-*.cdx.json'
gh attestation verify opaa-backend-X.Y.Z.cdx.json --repo criew/opaa \
  --signer-workflow criew/opaa/.github/workflows/publish-images.yml --source-ref refs/tags/vX.Y.Z
gh attestation verify opaa-frontend-X.Y.Z.cdx.json --repo criew/opaa \
  --signer-workflow criew/opaa/.github/workflows/publish-images.yml --source-ref refs/tags/vX.Y.Z
```

Beide SBOMs sind auf das beschränkt, was tatsächlich ausgeliefert wird — keine Test-/Lint-/Build-Toolchain:

- **Backend:** `./gradlew cyclonedxBom` aggregiert die Laufzeit-Abhängigkeiten von `backend` und
  `opaa-api` (nur `runtimeClasspath`) zu einer SBOM mit Komponentenname `opaa-backend`. Ergebnis:
  `backend/build/reports/cyclonedx/application.cdx.json`.
- **Frontend:** [cdxgen](https://github.com/CycloneDX/cdxgen) liest `frontend/pnpm-lock.yaml` mit
  `--required-only` (ohne `devDependencies` wie `eslint`/`vitest`) und erzeugt `frontend/bom.json`
  (nicht committet, siehe `.gitignore`).

**cdxgen selbst** kommt aus einer eigenen Lockfile unter `.github/tools/cdxgen/`: Version und jede
transitive Abhängigkeit stehen mit Prüfsumme in `pnpm-lock.yaml`, installiert mit
`pnpm install --frozen-lockfile --ignore-scripts --no-optional` (keine Installationsskripte, keine
optionalen Plattform-Binärpakete, die der pnpm-Scan nicht braucht). Ein Release-Lauf bezieht also
keinen Werkzeugstand, den kein PR gesehen hat. Renovate pflegt Version und Lockfile, ohne
Auto-Merge; ein solcher PR startet `sbom.yml` und probt damit den Aufruf.

## OCR-Image

`ghcr.io/criew/opaa-ocr` hat keine eigene Lockfile in diesem Repository: Die Python-Umgebung von
docling-serve und die Layout- und Tabellenmodelle kommen mit dem per Digest gepinnten Basis-Image
([releases.md](releases.md#basis-images)), die PP-OCRv6-Modelle von RapidOCR lädt der Bau dazu
(`ocr/Dockerfile`). Die Stückliste wird deshalb aus dem Image selbst gelesen:

| Teil | Ort |
|---|---|
| CycloneDX-SBOM des Images (Betriebssystem- und Python-Pakete, Trivy) | je Release `opaa-ocr-X.Y.Z.cdx.json` am GitHub-Release, aus dem veröffentlichten Image per Digest (`linux/amd64`; die Python-Pakete sind auf beiden Architekturen dieselben), **attestiert**; bei jedem PR unter `ocr/` als CI-Artefakt `sbom-ocr-<arch>` von `ocr-image.yml`, 90 Tage |
| Eingebaute Modelle mit Lizenz | `ocr/models.cdx.json` (CycloneDX, Typ `machine-learning-model`) |
| Prüfsumme jeder Modelldatei | `ocr/models.sha256`; der Bau bricht ab, wenn eine Datei abweicht, fehlt oder hinzukommt |
| Herkunft der Prüfsummen | `ocr/models.revisions`: der Hugging-Face-Commit je Modell-Repository |
| Lizenzübersicht | je Release `opaa-ocr-X.Y.Z-lizenzen.md` am GitHub-Release, **attestiert**; im PR CI-Artefakt `sbom-ocr-<arch>` |

**Herkunft der Prüfsummen.** Die Zeilen von `models.sha256` übernimmt ein PR aus der Ausgabe eines
Baus, der an der alten Liste gescheitert ist; für sich genommen hieße das, dem ersten Download zu
vertrauen. `ocr-image.yml` gleicht deshalb jede Zeile mit einer vom Bau unabhängigen Quelle ab
(`.github/scripts/ocr_models_verify.py`):

- Dateien aus Hugging-Face-Repositories mit der Hugging-Face-API am Commit aus
  `ocr/models.revisions`: der LFS-SHA256 großer Dateien, der Inhalt aller übrigen. Ein Commit ist
  unveränderlich; den Commit legt ein Mensch im PR fest.
- Dateien von RapidOCR mit dem SHA256, den `default_models.yaml` des rapidocr-Pakets im Image für
  sie nennt; das Paket stammt aus der Lockfile des Basis-Images. Das Wörterbuch
  `ppocrv6_dict.txt` hat dort keine Prüfsumme. Der Abgleich lädt es von der dort genannten
  ModelScope-Adresse am Tag `v3.10.0`, also aus **derselben Quelle** wie der Bau: Er belegt nur,
  dass die Quelle seither dasselbe liefert, nicht ihre Echtheit. Eine zweite, unabhängige Quelle
  mit Prüfsumme gibt es dafür bisher nicht. Das Wörterbuch ist eine Textdatei mit den erkennbaren
  Zeichen, kein ausführbarer Inhalt; eine Fälschung verfälschte die Texterkennung, sie führte keinen
  Code aus.

Eine Zeile ohne solche Quelle lässt die Prüfung scheitern. Die übrigen OCR-Modelle des
Basis-Images (EasyOCR, die kleinen PP-OCRv6-Modelle, PyTorch-Checkpoints) und das Paket
`ray-haproxy` (GPL-2.0) entfernt der Bau, bevor er das Dateisystem in eine Schicht übernimmt; sie
werden nicht ausgeliefert ([releases.md](releases.md#basis-images)).

**Lizenzprüfung.** `.github/scripts/image_licenses.sh ocr` prüft die Python-Pakete der Image-SBOM
(`pkg:pypi`) und die Modelle aus `ocr/models.cdx.json` mit `check_licenses.py` gegen
`.github/licenses/`, wie bei Backend und Frontend; die Betriebssystempakete des Basis-Images sind
ausgenommen, wie dort. Sie läuft in `ocr-image.yml` bei jedem PR und im Release-Job `image-sbom`.

## Sandbox-Image

`ghcr.io/criew/opaa-sandbox` (`sandbox/Dockerfile`) bringt Python mit den Dokumentbibliotheken aus
`sandbox/requirements.txt` (mit Hashes), LibreOffice Writer und Schriften aus Debian mit. Wie beim
OCR-Image wird die Stückliste aus dem Image gelesen, weil die Debian-Pakete erst beim Bau
feststehen:

| Teil | Ort |
|---|---|
| CycloneDX-SBOM des Images (Betriebssystem- und Python-Pakete, Trivy) | je Release `opaa-sandbox-X.Y.Z.cdx.json` am GitHub-Release, aus dem veröffentlichten Image per Digest (`linux/amd64`), **attestiert**; bei jedem PR unter `sandbox/` als CI-Artefakt `sbom-sandbox-<arch>` von `sandbox-image.yml`, 90 Tage |
| Lizenzübersicht | je Release `opaa-sandbox-X.Y.Z-lizenzen.md` am GitHub-Release, **attestiert**; im PR im selben CI-Artefakt |

**Lizenzprüfung.** `.github/scripts/image_licenses.sh sandbox` prüft die Python-Pakete der
Image-SBOM gegen `.github/licenses/`; LibreOffice und die übrigen Betriebssystempakete sind
ausgenommen, wie beim OCR-Image. Sie läuft in `sandbox-image.yml` bei jedem PR, der das Image
berührt, und im Release-Job `image-sbom`.

## Lokal erzeugen

```bash
# Backend (aus backend/)
./gradlew cyclonedxBom

# cdxgen (aus .github/tools/cdxgen/)
pnpm install --frozen-lockfile --ignore-scripts --no-optional

# Frontend (aus frontend/)
pnpm install --frozen-lockfile
../.github/tools/cdxgen/node_modules/.bin/cdxgen -t pnpm --no-babel --required-only --project-name opaa-frontend -o bom.json .
```

## Lizenzprüfung

Die CI prüft bei jedem PR, der Abhängigkeiten berührt, und bei jedem Push auf `main` die Lizenzen
aller ausgelieferten Abhängigkeiten gegen eine Freigabeliste und erzeugt dabei eine
Lizenzübersicht. Die Prüfung läuft in den Jobs `backend-build` (über den Required Check
`backend`) und `frontend` von `.github/workflows/ci.yml`. Ein Renovate-PR, der eine Abhängigkeit
mit nicht freigegebener Lizenz einbringt, wird deshalb nicht automatisch gemergt; gepflegt werden
muss dafür nichts.

| Teil | Ort |
|---|---|
| Prüfung | `.github/scripts/check_licenses.py`, Selbstprobe `test_check_licenses.py` |
| Freigabeliste (SPDX-Kennungen) | `.github/licenses/allowed.txt` |
| Ausnahmeliste, eine Zeile je Paket mit Begründung | `.github/licenses/exceptions.txt` |
| Lizenzübersicht (Markdown, generiert) | CI-Artefakte `license-report-backend` und `license-report-frontend`, 90 Tage; für OCR- und Sandbox-Image siehe [OCR-Image](#ocr-image) und [Sandbox-Image](#sandbox-image) |

Geprüft wird derselbe Umfang wie in den SBOMs, nur Laufzeit-Abhängigkeiten:

- **Backend:** die CycloneDX-SBOM, die `./gradlew build` ohnehin erzeugt
  (`backend/build/reports/cyclonedx/application.cdx.json`); die eigenen Module `io.opaa` sind
  ausgenommen.
- **Frontend:** `pnpm licenses list --prod --json`. Die cdxgen-SBOM taugt dafür nicht, weil sie
  für einen Teil der Pakete keine Lizenz enthält. `--prod` erfasst nur, was als `dependencies`
  deklariert ist. Vite kopiert aber auch `public/` unverändert in den Build, darunter
  `public/mockServiceWorker.js` aus `msw` (devDependency, MIT). Der Worker dient nur
  Entwicklungsläufen mit `VITE_ENABLE_MOCKS`, deshalb löscht `frontend/Dockerfile` ihn nach dem
  Build, und das Image enthält ihn nicht. Wer eine Datei aus einem devDependency-Paket nach
  `public/` legt und ausliefert, muss deren Lizenz selbst prüfen.
- **OCR-Image:** Python-Pakete und Modelle, siehe [OCR-Image](#ocr-image).
- **Sandbox-Image:** Python-Pakete, siehe [Sandbox-Image](#sandbox-image).
- **e2e/** wird nicht ausgeliefert und nicht geprüft.

Eine Abhängigkeit besteht, wenn ihr Lizenzausdruck mit der Freigabeliste erfüllt ist (`A OR B`:
eine Seite, `A AND B`: beide, `A WITH <Zusatz>`: `A`). Mehrere Lizenzangaben eines Pakets in der
SBOM gelten als Wahlmöglichkeit, wie bei einem doppelt lizenzierten Maven-POM. Fehlt die Lizenz,
meldet die Prüfung `NOASSERTION`. Sonst besteht das Paket nur über eine Ausnahme, die genau seine
heutige Lizenz nennt. Die Freigabeliste folgt den Lizenzen, die die FSF als frei und mit GPLv3
verträglich führt; Begründungen stehen im Kopf der Datei.

### Vorgehen bei einem Befund

Schlägt die Prüfung fehl, nennt das Log jede Abhängigkeit mit `NOT ALLOWED`, ihrer Version und
ihrer Lizenz; die Lizenzübersicht im Artefakt markiert sie als „nicht freigegeben“.

1. **Herkunft klären:** Welche direkte Abhängigkeit zieht das Paket herein
   (`./gradlew dependencyInsight --configuration runtimeClasspath --dependency <name>` bzw.
   `pnpm why <name>`)?
2. **Lizenzangabe prüfen:** Steht im POM oder in der `package.json` nur ein Name statt einer
   SPDX-Kennung, oder ordnet das SBOM-Plugin falsch zu, genügt eine Ausnahme mit der richtigen
   Einordnung als Begründung.
3. **Entscheiden:** Das Paket vermeiden (andere Version, andere Bibliothek, Ausschluss der
   transitiven Abhängigkeit) oder eine Ausnahme eintragen. Eine Ausnahme ist eine Zeile in
   `.github/licenses/exceptions.txt`:

   ```text
   pkg:maven/<group>/<artifact> | <Lizenz, wie sie die Prüfung meldet> | <Begründung>
   pkg:npm/<paket> | <Lizenz> | <Begründung>
   ```

   Der purl steht ohne Version; ein `*` am Ende deckt alle Artefakte einer Gruppe ab. Ändert ein
   späteres Update die Lizenz, greift die Ausnahme nicht mehr und die Prüfung schlägt erneut an.
4. **Freigeben lassen:** Ausnahme und Erweiterung der Freigabeliste gehen im Review an einen
   Maintainer. Eine rechtliche Einzelfallbewertung trifft die Prüfung nicht; sie macht nur
   sichtbar, wo eine nötig ist.

**Renovate-PRs** mit Befund bleiben offen, weil der Required Check rot ist. Wer den PR übernimmt,
geht wie oben vor und pusht die Ausnahme auf den Renovate-Branch oder schließt den PR, wenn das
Update abgelehnt wird. Ein Hinweis `warning: unused exception` im Log bedeutet, dass ein Paket
entfallen ist; die Zeile kann bei Gelegenheit entfernt werden, die Prüfung scheitert daran nicht.

Lokal prüfen (aus dem Repository-Wurzelverzeichnis, nach `./gradlew build` bzw. `pnpm install`):

```bash
python3 .github/scripts/check_licenses.py --allowed .github/licenses/allowed.txt \
  --exceptions .github/licenses/exceptions.txt \
  --cyclonedx backend/build/reports/cyclonedx/application.cdx.json --ignore 'pkg:maven/io.opaa/*' \
  --title Backend --report /tmp/licenses-backend.md

(cd frontend && pnpm licenses list --prod --json) > /tmp/pnpm-licenses.json
python3 .github/scripts/check_licenses.py --allowed .github/licenses/allowed.txt \
  --exceptions .github/licenses/exceptions.txt --pnpm /tmp/pnpm-licenses.json \
  --title Frontend --report /tmp/licenses-frontend.md
```
