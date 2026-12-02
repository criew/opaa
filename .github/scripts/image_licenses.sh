#!/usr/bin/env bash
# License check of the OCR image opaa-ocr and the sandbox image opaa-sandbox (docs/sbom.md,
# "Lizenzprüfung"): the Python packages of the image's CycloneDX SBOM (components with a pkg:pypi
# purl, as Trivy reads them from the package metadata), for ocr also the baked-in models listed in
# ocr/models.cdx.json, checked by check_licenses.py against .github/licenses/. The operating system
# packages of the base image are out of scope, like the OS of the backend and frontend images; in
# the sandbox image that includes LibreOffice. Exit code as check_licenses.py.
#
#   .github/scripts/image_licenses.sh <ocr|sandbox> <image SBOM, CycloneDX JSON> <report.md>
set -euo pipefail

if (($# != 3)); then
  echo "Usage: $0 <ocr|sandbox> <sbom.cdx.json> <report.md>" >&2
  exit 2
fi
image="$1"
sbom="$2"
report="$3"
root="$(cd "$(dirname "$0")/../.." && pwd)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

extra=()
case "$image" in
ocr)
  title=OCR
  extra=(--cyclonedx "$root/ocr/models.cdx.json")
  ;;
sandbox) title=Sandbox ;;
*)
  echo "unknown image '$image'; expected ocr or sandbox" >&2
  exit 2
  ;;
esac

jq '{bomFormat, specVersion, components: [.components[]? | select((.purl // "") | startswith("pkg:pypi/"))]}' \
  "$sbom" >"$work/python.cdx.json"
count="$(jq '.components | length' "$work/python.cdx.json")"
# An SBOM without Python packages means the scan missed the environment, not a clean result.
if ((count == 0)); then
  echo "no pkg:pypi component in $sbom; the SBOM does not cover the Python environment" >&2
  exit 2
fi
if [[ "$image" == ocr ]]; then
  echo "$count Python packages, $(jq '.components | length' "$root/ocr/models.cdx.json") models"
else
  echo "$count Python packages"
fi

python3 "$root/.github/scripts/check_licenses.py" \
  --allowed "$root/.github/licenses/allowed.txt" \
  --exceptions "$root/.github/licenses/exceptions.txt" \
  --cyclonedx "$work/python.cdx.json" \
  "${extra[@]}" \
  --title "$title" \
  --report "$report"
