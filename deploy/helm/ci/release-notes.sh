#!/usr/bin/env bash
# Prints the fixed part of the GitHub release notes for a release tag (publish-images.yml). The
# namespace is created with the Pod Security labels for restricted before helm install, never by
# --create-namespace. The preparation of existing installations comes from
# docs/upgrade-notes/X.Y.Z[-<pre>].md of the tagged commit; a release X.Y.0 needs the file, for
# any other a missing file means no preparation. The update package the release carries is named
# like update_package.py names it.
set -euo pipefail

if (($# != 2)); then
  echo "Usage: $0 <repository owner/name> <release tag vX.Y.Z[-<pre>]>" >&2
  exit 2
fi
repository="$1"
tag="$2"
owner="${repository%%/*}"
version="$(deploy/helm/ci/release-version.sh "$tag")"
handbook="https://github.com/${repository}/blob/${tag}/docs/handbuch"
# release-version.sh admits no slash in the version, so the file stays inside the directory.
upgrade_notes="${UPGRADE_NOTES_DIR:-docs/upgrade-notes}/${version}.md"

if [[ -L "$upgrade_notes" ]]; then
  echo "$upgrade_notes must not be a symbolic link" >&2
  exit 1
elif [[ -e "$upgrade_notes" ]]; then
  if [[ ! -f "$upgrade_notes" ]] || ! grep -q '[^[:space:]]' "$upgrade_notes"; then
    echo "$upgrade_notes must be a file naming the preparation steps; delete it if the release needs none" >&2
    exit 1
  fi
  # An open fence would swallow the rest of the notes into a code block.
  if (($(grep -c '^[[:space:]]*```' "$upgrade_notes" || true) % 2 != 0)); then
    echo "$upgrade_notes has an unclosed code fence (\`\`\`)" >&2
    exit 1
  fi
  preparation="$(cat "$upgrade_notes")"
elif [[ "$version" =~ ^[0-9]+\.[0-9]+\.0$ ]]; then
  # Only a release X.Y.0 can bring a break, so it states its preparation, if need be "none".
  echo "$upgrade_notes is missing: a release X.Y.0 names its preparation, \"Keine Vorbereitung nötig.\" if there is none (docs/releases.md)" >&2
  exit 1
else
  preparation="Keine Vorbereitung nötig."
fi

cat <<EOF
**Images** (\`linux/amd64\`, \`linux/arm64\`)
- \`ghcr.io/${owner}/opaa-backend:${version}\`
- \`ghcr.io/${owner}/opaa-frontend:${version}\`
- \`ghcr.io/${owner}/opaa-ocr:${version}\` (Texterkennung, optional)
- \`ghcr.io/${owner}/opaa-sandbox:${version}\` (Sandbox der Agenten-Werkzeuge, optional; den Sandbox-Server OpenSandbox stellt der Betrieb)

**Helm-Chart**
- \`oci://ghcr.io/${owner}/charts/opaa\`, Version \`${version}\`

Installation wie im Handbuch, Kapitel Kubernetes, [Installation](${handbook}/betrieb/kubernetes.md#installation): zuerst den Namespace mit den Labels für Pod Security \`restricted\` anlegen, dann Datenbank, Geheimnisse und Werte-Datei vorbereiten, zuletzt installieren.

\`\`\`bash
kubectl create namespace opaa
kubectl label namespace opaa \\
  pod-security.kubernetes.io/enforce=restricted \\
  pod-security.kubernetes.io/warn=restricted
# Datenbank, Geheimnisse und opaa-werte.yaml wie im Handbuch vorbereiten
helm install opaa oci://ghcr.io/${owner}/charts/opaa --version ${version} \\
  -n opaa -f opaa-werte.yaml
\`\`\`

**Herkunft prüfen**

Images, Chart, Update-Paket und Stücklisten tragen je eine signierte Provenance dieses Release-Laufs; der Chart verweist per Digest auf genau diese Images. Jede Prüfung bindet an Workflow und Tag des Release:

\`\`\`bash
gh attestation verify oci://ghcr.io/${owner}/opaa-backend:${version} --repo ${repository} \\
  --signer-workflow ${repository}/.github/workflows/publish-images.yml --source-ref refs/tags/${tag}
gh attestation verify oci://ghcr.io/${owner}/opaa-frontend:${version} --repo ${repository} \\
  --signer-workflow ${repository}/.github/workflows/publish-images.yml --source-ref refs/tags/${tag}
gh attestation verify oci://ghcr.io/${owner}/opaa-ocr:${version} --repo ${repository} \\
  --signer-workflow ${repository}/.github/workflows/publish-images.yml --source-ref refs/tags/${tag}
gh attestation verify oci://ghcr.io/${owner}/opaa-sandbox:${version} --repo ${repository} \\
  --signer-workflow ${repository}/.github/workflows/publish-images.yml --source-ref refs/tags/${tag}
gh attestation verify oci://ghcr.io/${owner}/charts/opaa:${version} --repo ${repository} \\
  --signer-workflow ${repository}/.github/workflows/publish-images.yml --source-ref refs/tags/${tag}
gh release download ${tag} --repo ${repository} --pattern 'opaa-update-paket-*' --pattern 'opaa-*.cdx.json' --pattern 'opaa-*-lizenzen.md'
gh attestation verify opaa-update-paket-${version}.tar.gz --repo ${repository} \\
  --signer-workflow ${repository}/.github/workflows/publish-images.yml --source-ref refs/tags/${tag}
gh attestation verify opaa-backend-${version}.cdx.json --repo ${repository} \\
  --signer-workflow ${repository}/.github/workflows/publish-images.yml --source-ref refs/tags/${tag}
gh attestation verify opaa-frontend-${version}.cdx.json --repo ${repository} \\
  --signer-workflow ${repository}/.github/workflows/publish-images.yml --source-ref refs/tags/${tag}
gh attestation verify opaa-ocr-${version}.cdx.json --repo ${repository} \\
  --signer-workflow ${repository}/.github/workflows/publish-images.yml --source-ref refs/tags/${tag}
gh attestation verify opaa-ocr-${version}-lizenzen.md --repo ${repository} \\
  --signer-workflow ${repository}/.github/workflows/publish-images.yml --source-ref refs/tags/${tag}
gh attestation verify opaa-sandbox-${version}.cdx.json --repo ${repository} \\
  --signer-workflow ${repository}/.github/workflows/publish-images.yml --source-ref refs/tags/${tag}
gh attestation verify opaa-sandbox-${version}-lizenzen.md --repo ${repository} \\
  --signer-workflow ${repository}/.github/workflows/publish-images.yml --source-ref refs/tags/${tag}
\`\`\`

**Vorbereitung für Bestandsinstallationen**

EOF
printf '%s\n\n' "$preparation"
cat <<EOF
Ablauf der Aktualisierung im Handbuch: für Kubernetes [Aktualisierung und Rückweg](${handbook}/betrieb/kubernetes.md#aktualisierung-und-rückweg), für Docker Compose [Vorbereitungsschritte für Bestandsinstallationen](${handbook}/betrieb/docker-compose.md#vorbereitungsschritte-für-bestandsinstallationen). Wer Versionen überspringt, prüft die Vorbereitung jedes übersprungenen Release.

**Update-Paket für Behörden**

Am Release hängt \`opaa-update-paket-${version}.tar.gz\` mit Prüfsummendatei: die Faktenblätter dieser Version, die Änderungen der Fakten seit dem vorigen finalen Release mit Stufenvorschlag, Betriebsfolgen und Antwortqualität für dasselbe Intervall, die Lizenzübersicht, die Stücklisten (SBOM) und die Vorlage für den Update-Vermerk. Die Herkunft prüfen die Befehle unter „Herkunft prüfen“. Die CycloneDX-Stücklisten der ausgelieferten Abhängigkeiten hängen zusätzlich einzeln am Release, \`opaa-backend-${version}.cdx.json\` und \`opaa-frontend-${version}.cdx.json\`, ebenso attestiert. Für das OCR-Image hängen \`opaa-ocr-${version}.cdx.json\` und seine Lizenzübersicht \`opaa-ocr-${version}-lizenzen.md\` am Release, für das Sandbox-Image \`opaa-sandbox-${version}.cdx.json\` und \`opaa-sandbox-${version}-lizenzen.md\`, alle attestiert. Das Delta für ein anderes Versionspaar erzeugt \`./gradlew complianceDelta -PfromRef=<älteres Tag> -PtoRef=${tag}\` aus \`backend/\` eines Checkouts mit Tags.

**Offline-Bündel**

Für Netze ohne Internetzugang hängt \`opaa-offline-${version}.tar\` am Release, wegen der Größengrenze für Release-Dateien in Teilen \`opaa-offline-${version}.tar.part-00\`, \`-01\`, …, die \`cat\` wieder zusammensetzt: die drei Images für \`linux/amd64\` und \`linux/arm64\` als OCI-Archive, der Chart, das Update-Paket, die Stücklisten und ihre Attestierungen, dazu \`SHA256SUMS\` mit eigener Attestierung. Prüfen und Einspielen ohne Netz: [Installation ohne Internetzugang](${handbook}/betrieb/images-und-laufzeit.md#installation-ohne-internetzugang).
EOF
