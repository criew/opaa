#!/usr/bin/env python3
"""Builds the update package of a release (docs/releases.md, "Update-Paket").

    update_package.py previous --tag <vX.Y.Z[-pre]> [--commit <ref>]
    update_package.py lts-previous --tag <vX.Y.Z[-pre]> [--commit <ref>]
    update_package.py build --tag <vX.Y.Z[-pre]> --out <dir> [--previous <ref>]
                            [--labelled-prs <file>] [--repository <owner/name>]
                            [--accessibility <dir>]
    update_package.py operations --from <ref> [--to <ref>] --out <dir> [--delta-json <file>]
    update_package.py links
    update_package.py diagrams

`previous` prints the final release tag vX.Y.Z the package compares with: the highest one below
the version of --tag among the tags reachable from --commit (default: the tag). Pre-release tags
never count; it prints nothing before the first final release.

`lts-previous` prints, for an LTS release X.Y.0 or its candidates, the newest final tag of the
previous LTS line, wherever it lies; which lines are LTS says .github/support-lines.json of --commit.
It prints nothing for any other release. `build` compares with it a second time into delta-lts/ and
betrieb-lts/.

`build` describes the checked-out commit. If the tag exists it must point there; otherwise the run
is a trial and the package says so. It renders fact sheets, manifest delta and backend SBOM with
Gradle and the frontend SBOM with cdxgen, checks the licenses of backend and frontend (the
node_modules of frontend/ and .github/tools/cdxgen/ must be installed) and writes
opaa-update-paket-<version>.tar.gz with its .sha256 file and both SBOMs into --out; the package
holds the SBOMs under sbom/. Without a previous final release the delta starts from the oldest root
commit, which has no manifest.
The templates of docs/behoerden/ go to vorlagen/, the update note also to the top, the handbook of
docs/handbuch/ to handbuch/, both without their blocks marked as repository only. In templates, fact
sheet placeholders become links to faktenblaetter/; in templates and handbook, links into the
package stay relative and links out of it point to the tag (of a trial: the commit) in --repository,
outside code; an unknown sheet or anchor or a link to nothing fails the run. Beside every Markdown
file lies its HTML page, with index.html as start page (package_html.py); a link of the HTML version
to a missing file or anchor fails the run. Mermaid diagrams of templates, handbook and fact sheets
show as SVG, drawn in Chromium by .github/tools/mermaid/ (installed like cdxgen), and a diagram that
does not render fails the run; fact sheet diagrams are drawn only here, as fact sheets exist only in
the release run. Links of the delta point into --repository. The axe results of the release run
(--accessibility, one directory per run, accessibility_report.py) become barrierefreiheit/; without
them the report says the version was not checked. Dates and file metadata come from the commit, so
the same commit yields the same files, except the date and results of the accessibility run and the
diagram SVGs, whose measured sizes follow the Chrome version and fonts of the run (render.mjs fixes
the font to the metric-compatible Arial or Liberation Sans).

`operations` writes the files of betrieb/ for any two references (default --to: HEAD): break and
preparation, reindexing, schema migration, new ports and egress targets, answer quality. Every
value is read from Git at the two commits from the repository root, never from the working tree;
data flows come from the manifest delta (--delta-json, as `./gradlew complianceDelta` writes it)
and are reported as not determined without it. A delta of other commits or a missing --delta-json
file fails the run. `build` writes the same files for its interval into the package.

`links` checks the links of docs/behoerden/ and docs/handbuch/ as the package and its HTML version
would hold them, without fact sheets, and prints every link that would fail `build`; CI runs it on
every pull request.

`diagrams` renders every Mermaid diagram of docs/behoerden/ and docs/handbuch/ as `build` does and
prints every one that would fail it, as well as every id that repeats on a page; CI runs it on every
pull request that touches them.

Exit codes: 0 success, 1 failure, 2 usage. Standard library only, except `build`, `links` and
`diagrams`, which need markdown-it-py for the HTML version (.github/requirements-release.txt).
"""

from __future__ import annotations

import argparse
import datetime
import gzip
import hashlib
import io
import json
import os
import posixpath
import re
import subprocess
import sys
import tarfile
import tempfile
import urllib.parse
import uuid
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RELEASE_VERSION = ROOT / "deploy" / "helm" / "ci" / "release-version.sh"
CHECK_LICENSES = ROOT / ".github" / "scripts" / "check_licenses.py"
TEMPLATES = ROOT / "docs" / "behoerden"
HANDBOOK = ROOT / "docs" / "handbuch"
UPDATE_NOTE = "09-betrieb-update/update-vermerk.md"
TEMPLATE_DIR = "vorlagen/"
HANDBOOK_DIR = "handbuch/"
FACT_SHEET_DIR = "faktenblaetter/"
# A block between these two lines, each on a line of its own outside fenced code, speaks about the
# repository and is left out of the package, such as the note that it holds the development state.
REPOSITORY_ONLY = ("<!-- nur-im-repository -->", "<!-- /nur-im-repository -->")
# Rules for authors of docs/behoerden/ and docs/handbuch/, no content; excluded at their top level only.
AUTHOR_RULES = ("AGENTS.md", "CLAUDE.md")
MANIFEST_PATH = "backend/src/main/resources/compliance/manifest/"
SUPPORT_LINES = ".github/support-lines.json"
LTS_DELTA_DIR = "delta-lts/"
LTS_OPERATIONS_DIR = "betrieb-lts/"
FACT_SHEETS = Path("backend/build/compliance/faktenblaetter")
DELTA = Path("backend/build/compliance/delta")
DELTA_FILES = ("manifest-delta.md", "manifest-delta.json")
CYCLONEDX = Path("backend/build/reports/cyclonedx/application.cdx.json")
# cdxgen as installed from its own lockfile (CDXGEN_INSTALL in that directory); sbom.yml for main
# installs and calls it the same way, test_update_package.py holds both equal.
CDXGEN_TOOL = Path(".github/tools/cdxgen")
CDXGEN = CDXGEN_TOOL / "node_modules" / ".bin" / "cdxgen"
CDXGEN_INSTALL = "pnpm install --frozen-lockfile --ignore-scripts --no-optional"
# Mermaid and playwright-core from their own lockfile (same install as cdxgen); render.mjs draws
# the diagrams of the HTML version in Chromium: $CHROMIUM, otherwise the installed Google Chrome.
MERMAID_TOOL = Path(".github/tools/mermaid")
MERMAID_RENDER = MERMAID_TOOL / "render.mjs"
SBOM_DIR = "sbom/"
DEFAULT_REPOSITORY = "criew/opaa"
PREFIX = "opaa-update-paket-"
NOTICE = "> Fakten aus dem Code; rechtliche Bewertung bleibt bei der Behörde."
UPGRADE_NOTES = "docs/upgrade-notes/"
MIGRATIONS = "backend/src/main/resources/db/migration/"
LIQUIBASE_CHANGELOG = "backend/src/main/resources/db/changelog/"
CHART_VALUES = "deploy/helm/opaa/values.yaml"
CHART_TEMPLATES = "deploy/helm/opaa/templates/"
BASELINES = "eval/baseline/"
OUTBOUND = MANIFEST_PATH + "outbound.yaml"
EMBEDDING_MODEL = "spring.ai.openai.embedding.model"
OPERATIONS_FILES = ("antwortqualitaet.md", "betriebsfolgen.md")
NOT_MEASURED = "nicht gemessen"
BARE = "Stand ohne Fakten-Manifest"
PLACEHOLDER = re.compile(r"\{\{faktenblatt:([a-z0-9-]+)(?:#([a-z0-9-]+))?\}\}")
LEFTOVER = re.compile(r"\{\{\s*faktenblatt[^\n]{0,40}", re.IGNORECASE)
ANCHOR = re.compile(r'<a id="([^"]+)"></a>')
FENCE = re.compile(r" {0,3}(`{3,}|~{3,})")
CODE_SPAN = re.compile(r"(?<!`)(`+)(?!`)(.+?)(?<!`)\1(?!`)", re.DOTALL)
INLINE_LINK = re.compile(r"(\]\(\s*)(<[^>\n]*>|[^\s()<>]+)")
REFERENCE_LINK = re.compile(r"^( {0,3}\[[^\]\n]+\]:[ \t]*)(<[^>\n]*>|\S+)", re.MULTILINE)
SCHEME = re.compile(r"[a-zA-Z][a-zA-Z0-9+.-]*:")
COMMIT_ID = re.compile(r"[0-9a-f]{7,64}")


class PackageError(Exception):
    """A failure the run reports with its message alone."""


def run(args: list[str], cwd: Path, stdout=subprocess.PIPE) -> str:
    result = subprocess.run(args, cwd=cwd, stdout=stdout, stderr=subprocess.PIPE, text=True,
                            encoding="utf-8")
    if result.returncode != 0:
        raise PackageError(f"{' '.join(args)} failed ({result.returncode}): {result.stderr.strip()}")
    return result.stdout if stdout is subprocess.PIPE else ""


def git(repo: Path, *args: str) -> str:
    return run(["git", *args], repo).strip()


def resolve(repo: Path, ref: str) -> str | None:
    """The commit `ref` points to, None for an unknown reference."""
    result = subprocess.run(
        ["git", "rev-parse", "--verify", "--quiet", "--end-of-options", f"{ref}^{{commit}}"],
        cwd=repo, capture_output=True, text=True,
    )
    return result.stdout.strip() if result.returncode == 0 else None


def release_version(tag: str) -> str | None:
    """X.Y.Z[-pre] for a release tag, None for anything else (release-version.sh is the format)."""
    result = subprocess.run(["bash", str(RELEASE_VERSION), tag], capture_output=True, text=True)
    return result.stdout.strip() if result.returncode == 0 else None


def core(version: str) -> tuple[int, int, int]:
    major, minor, patch = version.split("-", 1)[0].split(".")
    return int(major), int(minor), int(patch)


def previous_final_tag(repo: Path, tag: str, commit: str) -> str | None:
    """The highest final tag below the version of `tag` that `commit` contains."""
    version = release_version(tag)
    if version is None:
        raise PackageError(f"{tag} is no release tag vX.Y.Z or vX.Y.Z-<pre> (docs/releases.md)")
    sha = resolve(repo, commit)
    if sha is None:
        raise PackageError(f"unknown commit {commit!r} (checked out with tags and history?)")
    best: tuple[tuple[int, int, int], str] | None = None
    for candidate in git(repo, "tag", "--list", "--merged", sha, "v*").splitlines():
        candidate_version = release_version(candidate)
        if candidate == tag or candidate_version is None or "-" in candidate_version:
            continue
        key = core(candidate_version)
        if key < core(version) and (best is None or key > best[0]):
            best = (key, candidate)
    return best[1] if best else None


def line_key(line: str) -> tuple[int, int]:
    major, minor = line.split(".")
    return int(major), int(minor)


def support_lines(repo: Path, commit: str) -> dict[str, str]:
    """The kind ("lts" or "normal") of every line in the list of lines at `commit`, empty without it."""
    if not git(repo, "ls-tree", "--name-only", "--full-tree", commit, "--", SUPPORT_LINES):
        return {}
    try:
        entries = json.loads(read_at(repo, commit, SUPPORT_LINES))["lines"]
        kinds = {entry["line"]: entry["kind"] for entry in entries}
        for line in kinds:
            line_key(line)
    except (ValueError, KeyError, TypeError, AttributeError) as error:
        raise PackageError(f"{SUPPORT_LINES} at {commit} is malformed: {error!r}") from error
    return kinds


def lts_previous_tag(repo: Path, tag: str, commit: str) -> str | None:
    """For an LTS release X.Y.0 and its candidates, the newest final tag of the previous LTS line,
    wherever it lies (its patch releases are on release/A.B, outside the history of main); None for
    any other release or without a previous LTS line with a final release. Which lines are LTS says
    the list of lines in `commit` (docs/releases.md, "Liste der Linien")."""
    version = release_version(tag)
    if version is None:
        raise PackageError(f"{tag} is no release tag vX.Y.Z or vX.Y.Z-<pre> (docs/releases.md)")
    sha = resolve(repo, commit)
    if sha is None:
        raise PackageError(f"unknown commit {commit!r} (checked out with tags and history?)")
    major, minor, patch = core(version)
    own = f"{major}.{minor}"
    kinds = support_lines(repo, sha)
    if patch != 0 or kinds.get(own) != "lts":
        return None
    earlier = [line for line, kind in kinds.items() if kind == "lts" and line_key(line) < line_key(own)]
    if not earlier:
        return None
    line = max(earlier, key=line_key)
    found = newest_final_of_line(repo, line)
    if found is None and any(newest_final_of_line(repo, older) for older in earlier if older != line):
        # The comparison never falls back to an older LTS line; the run says so instead of staying silent.
        print(f"::warning::Kein LTS-Vergleich für {tag}: die vorige LTS-Linie {line} hat kein finales"
              " Release, eine ältere LTS-Linie schon", file=sys.stderr)
    return found


def newest_final_of_line(repo: Path, line: str) -> str | None:
    """The highest final tag vX.Y.Z of the line X.Y, wherever it lies."""
    best: tuple[tuple[int, int, int], str] | None = None
    for candidate in git(repo, "tag", "--list", f"v{line}.*").splitlines():
        candidate_version = release_version(candidate)
        if candidate_version is None or "-" in candidate_version:
            continue
        key = core(candidate_version)
        if (key[0], key[1]) == line_key(line) and (best is None or key > best[0]):
            best = (key, candidate)
    return best[1] if best else None


def empty_base(repo: Path, commit: str) -> str:
    """The oldest root commit of `commit`; the delta of a first release starts there."""
    root = git(repo, "rev-list", "--max-parents=0", commit).splitlines()[-1]
    if git(repo, "ls-tree", "--name-only", root, "--", MANIFEST_PATH):
        raise PackageError(f"root commit {root} already holds a manifest; give --previous")
    return root


@dataclass(frozen=True)
class Side:
    """One end of the interval: the reference as named, its commit and its release version (None
    for anything that is no release tag). `bare` marks a commit without manifest named by its id,
    such as the root commit a first final release compares with."""

    label: str
    commit: str
    version: str | None
    bare: bool = False

    @property
    def name(self) -> str:
        """The side as headings and prose name it."""
        return bare_name(self.commit) if self.bare else self.label


def files_at(repo: Path, commit: str, directory: str) -> list[str]:
    """Paths from the repository root, whatever the working directory of `repo`."""
    return sorted(git(repo, "ls-tree", "-r", "--full-tree", "--name-only", commit, "--", directory)
                  .splitlines())


def read_at(repo: Path, commit: str, path: str) -> str:
    return run(["git", "cat-file", "blob", f"{commit}:{path}"], repo)


def version_key(version: str) -> tuple:
    """Semantic Versioning precedence: a pre-release sorts before its final release."""
    pre = version.partition("-")[2]
    ids = tuple((0, int(p), "") if p.isdigit() else (1, 0, p) for p in pre.split(".")) if pre else ()
    return core(version), 0 if pre else 1, ids


def bare_name(commit: str) -> str:
    return f"{BARE} (Commit `{commit[:7]}`)"


def names_bare_commit(label: str, commit: str, has_manifest: bool) -> bool:
    """Whether `label` is the id of `commit` without manifest; ManifestDeltaRenderer applies the
    same rule, both checked against backend/src/test/resources/compliance/delta/bare-commit-names.json."""
    return not has_manifest and COMMIT_ID.fullmatch(label) is not None and commit.startswith(label)


def is_bare(repo: Path, label: str, commit: str) -> bool:
    return names_bare_commit(label, commit, bool(files_at(repo, commit, MANIFEST_PATH)))


def where(side: Side) -> str:
    return f"`{side.label}` (Commit `{side.commit}`)"


def cell(value: object) -> str:
    """A value as table text; the manifest delta carries booleans as strings."""
    if isinstance(value, bool) or value in ("true", "false"):
        return "ja" if value in (True, "true") else "nein"
    if isinstance(value, float):
        return f"{value:.3f}".replace(".", ",")
    if value is None:
        return "keine Angabe"
    text = value if isinstance(value, str) else json.dumps(value, ensure_ascii=False, sort_keys=True)
    return " ".join(text.split()).replace("|", "\\|")


def header(title: str, previous: Side, current: Side) -> list[str]:
    return [
        "---",
        "erzeugung: generiert",
        f"gilt-fuer: {current.label}",
        f"commit: {current.commit}",
        f"vergleich: {previous.label}",
        f"vergleich-commit: {previous.commit}",
        "---",
        "",
        f"# {title} OPAA {current.name} gegenüber {previous.name}",
        "",
        NOTICE,
        "",
    ]


# --- Break and preparation (docs/upgrade-notes/) --------------------------------------------------

NO_PREPARATION = re.compile(r"\s*Keine Vorbereitung nötig\.?\s*")
REINDEXING_MARK = re.compile(
    r"^\s*(?:[-*]\s+)?(?:\*\*)?Neuindizierung:(?:\*\*)?\s*(ja|nein)\b[\s,.;:–-]*(.*?)\s*(?:\*\*)?\s*$",
    re.IGNORECASE | re.MULTILINE,
)


@dataclass(frozen=True)
class Note:
    version: str
    path: str
    text: str

    @property
    def prepares(self) -> bool:
        """Whether the note asks for more than "Keine Vorbereitung nötig."; a reindexing line alone
        is no preparation."""
        return NO_PREPARATION.fullmatch(REINDEXING_MARK.sub("", self.text)) is None


def upgrade_notes(repo: Path, previous: Side, current: Side) -> list[Note]:
    """The notes of every version in (previous, current]: by version where the comparison is a
    release, else the files the comparison does not hold. A final X.Y.Z note replaces those of its
    pre-releases, as it names every step since the previous final release (docs/releases.md)."""
    before = set(files_at(repo, previous.commit, UPGRADE_NOTES))
    found: dict[str, str] = {}
    for path in files_at(repo, current.commit, UPGRADE_NOTES):
        name = path[len(UPGRADE_NOTES):]
        version = release_version("v" + name[:-3]) if name.endswith(".md") and "/" not in name else None
        if version is None:
            continue
        if current.version and version_key(version) > version_key(current.version):
            continue
        if previous.version and version_key(version) <= version_key(previous.version):
            continue
        if not previous.version and path in before:
            continue
        found[version] = path
    finals = {v for v in found if "-" not in v}
    chosen = sorted((v for v in found if "-" not in v or v.split("-", 1)[0] not in finals), key=version_key)
    return [Note(v, found[v], read_at(repo, current.commit, found[v]).strip()) for v in chosen]


def notes_source(previous: Side, current: Side) -> str:
    bound = f"über `{previous.version}`" if previous.version else f"die {where(previous)} nicht enthält"
    return (f"Quelle: `{UPGRADE_NOTES}<Version>.md` im Stand {where(current)}, jede Version {bound}"
            f" bis zur eigenen; ein Hinweis zu X.Y.Z ersetzt die seiner Vorab-Releases"
            " (`docs/releases.md`, „Vorbereitung für Bestandsinstallationen“).")


def break_section(notes: list[Note], previous: Side, current: Side) -> list[str]:
    lines = ["## Bruch und Vorbereitung", ""]
    preparing = [n for n in notes if n.prepares]
    if preparing:
        lines.append(f"**Ja.** Vor dem Update ist etwas vorzubereiten, nach den Upgrade-Hinweisen zu "
                     f"{', '.join(n.version for n in preparing)}. Wer Versionen überspringt, erledigt"
                     " die Schritte aller Hinweise.")
    elif notes:
        lines.append(f"**Nein.** Die Upgrade-Hinweise zu {', '.join(n.version for n in notes)}"
                     " verlangen keine Vorbereitung.")
    else:
        lines.append("**Nein.** Kein Upgrade-Hinweis im Intervall; ohne Hinweis verlangt ein Release"
                     " keine Vorbereitung.")
        if current.version and re.fullmatch(r"\d+\.\d+\.0", current.version):
            lines.append(f"Für das finale Release {current.version} fehlt der Pflicht-Hinweis; so"
                         " veröffentlicht der Release-Lauf es nicht.")
    lines += ["", "Als Bruch gilt, was eine Bestandsinstallation zu Handarbeit zwingt; diese Schritte"
              " nennt der Upgrade-Hinweis jeder Version.", "", notes_source(previous, current), ""]
    for note in preparing:
        lines += [f"### Vorbereitung für {note.version}", "", note.text, ""]
    return lines


# --- Reindexing -----------------------------------------------------------------------------------

def read_baselines(repo: Path, commit: str) -> dict[str, dict | None]:
    """eval/baseline/*.json by file name; None for a file that is no JSON object."""
    found: dict[str, dict | None] = {}
    for path in files_at(repo, commit, BASELINES):
        name = path[len(BASELINES):]
        if "/" in name or not name.endswith(".json"):
            continue
        try:
            value = json.loads(read_at(repo, commit, path))
        except ValueError:
            value = None
        found[name] = value if isinstance(value, dict) else None
    return found


def pipeline_versions(baselines: dict[str, dict | None]) -> tuple[str, dict[str, str]] | None:
    """The registered ingestion pipelines with their versions, from the first baseline naming them;
    PipelinePathIsolationTest holds the fingerprint equal to the code."""
    for name, value in sorted(baselines.items()):
        points = (value or {}).get("fixedPoints") or {}
        fingerprint = points.get("ingestionPipelineFingerprint") or (points.get("pipeline") or {}).get(
            "ingestionPipelineFingerprint")
        if isinstance(fingerprint, str) and fingerprint:
            pairs = (part.rpartition(":") for part in fingerprint.split(","))
            return name, {fmt: ver for fmt, _, ver in pairs}
    return None


def delta_changes(delta_json: Path | None, previous: Side, current: Side) -> list[dict] | None:
    """The changes of a manifest delta written for exactly this interval; None without a delta."""
    if delta_json is None:
        return None
    if not delta_json.is_file():
        raise PackageError(f"manifest delta {delta_json} is missing")
    try:
        delta = json.loads(delta_json.read_text(encoding="utf-8"))
    except ValueError as error:
        raise PackageError(f"{delta_json} is no JSON: {error}") from error
    for end, side in (("from", previous), ("to", current)):
        commit = ((delta.get(end) if isinstance(delta, dict) else None) or {}).get("commit")
        if commit != side.commit:
            raise PackageError(f"{delta_json} compares {end} commit {commit}, the interval has"
                               f" {side.commit} ({side.label})")
    changes = delta.get("changes")
    if not isinstance(changes, list):
        raise PackageError(f"{delta_json} holds no list 'changes'")
    return changes


def reindexing_section(notes: list[Note], baselines: tuple[dict, dict], changes: list[dict] | None,
                       previous: Side, current: Side) -> list[str]:
    lines = ["## Neuindizierung", ""]
    marks = [(n, m) for n in notes if n.prepares for m in REINDEXING_MARK.finditer(n.text)]
    needed = [(n, m.group(2)) for n, m in marks if m.group(1).lower() == "ja"]
    unmarked = [n for n in notes if n.prepares and not REINDEXING_MARK.search(n.text)]
    if needed:
        lines.append(f"Neuindizierung: **nötig**, nach dem Upgrade-Hinweis zu "
                     f"{', '.join(dict.fromkeys(n.version for n, _ in needed))}.")
        for note, estimate in needed:
            lines.append(f"Dauerschätzung ({note.version}): {estimate}" if estimate
                         else f"Dauerschätzung ({note.version}): nicht angegeben.")
    elif unmarked:
        lines += [f"Neuindizierung: nicht gekennzeichnet. Der Upgrade-Hinweis zu "
                  f"{', '.join(n.version for n in unmarked)} trägt keine Zeile „Neuindizierung: ja“"
                  " oder „Neuindizierung: nein“; ob eine nötig ist, steht allenfalls in seinem Text"
                  " unter „Bruch und Vorbereitung“.", "Dauerschätzung: nicht angegeben."]
    else:
        lines.append("Neuindizierung: nicht nötig. Eine Neuindizierung ist ein Bruch und stünde im"
                     " Upgrade-Hinweis; keiner im Intervall verlangt sie.")
    lines += ["", "Einen Richtwert der Dauer aus der Evaluierung gibt es nicht: Die Retrieval-Regression"
              " legt ihre Laufzeit nur als Freitext ab, gemessen mit einem kleinen Modell auf CPU, und"
              " sie ist auf den Embedding-Endpunkt einer Installation nicht übertragbar. Die Schätzung"
              " stammt deshalb nur aus dem Upgrade-Hinweis.", "", notes_source(previous, current), ""]

    lines += ["### Nachzug", ""]
    before, after = (pipeline_versions(b) for b in baselines)
    if before is None or after is None:
        missing = where(previous if before is None else current)
        lines.append(f"Versionen der Verarbeitung je Format: nicht ermittelt, kein Abdruck im Stand {missing}.")
    else:
        moved = [f"`{fmt}` {before[1][fmt]} → {after[1][fmt]}" for fmt in sorted(after[1])
                 if fmt in before[1] and before[1][fmt] != after[1][fmt]]
        if moved:
            lines.append(f"Die Verarbeitung dieser Formate hat eine neue Version: {', '.join(moved)}."
                         " Bibliotheken mit solchen Dokumenten zeigen „Nachzug ausstehend“; der Nachzug"
                         " zerlegt sie aus dem Original neu, ohne Neuindizierung. Bis dahin bleiben sie"
                         " in der älteren Fassung durchsuchbar.")
        else:
            lines.append("Keine Verarbeitung eines Formats hat eine neue Version; es ist kein Nachzug nötig.")
    sources = " und ".join(dict.fromkeys(f"`{BASELINES}{found[0]}`" for found in (before, after) if found))
    lines += ["", f"Quelle: Feld `ingestionPipelineFingerprint` der Baselines in `{BASELINES}`"
              + (f" ({sources})" if sources else "") + f", in {where(previous)} und {where(current)};"
              " `PipelinePathIsolationTest` hält es gleich den registrierten Pipelines.", ""]

    lines += ["### Neueinbettung", ""]
    if changes is None:
        lines.append("Vorgabe des Embedding-Modells: nicht ermittelt, ohne Manifest-Delta.")
    else:
        model = [c for c in changes if c.get("section") == "settings" and c.get("id") == EMBEDDING_MODEL
                 and c.get("kind") == "CHANGED" and c.get("field") == "defaultValue"]
        if model:
            lines.append(f"Die Vorgabe des Embedding-Modells ändert sich: `{cell(model[0].get('before'))}`"
                         f" → `{cell(model[0].get('after'))}`. Eine Installation, die das Modell nicht"
                         " selbst setzt, erkennt den Wechsel beim Start und verlangt eine Neueinbettung"
                         " aus der Administration, keine Neuindizierung.")
        else:
            lines.append("Die Vorgabe des Embedding-Modells bleibt; es ist keine Neueinbettung nötig.")
    lines += ["", f"Quelle: Eintrag `{EMBEDDING_MODEL}` unter `settings` im Fakten-Manifest beider"
              " Stände, gelesen über `delta/manifest-delta.json`.", ""]
    return lines


# --- Schema migration (Flyway) -------------------------------------------------------------------

MIGRATION_NAME = re.compile(r"V([0-9][0-9._]*)__[^/]*\.sql")


def migrations(repo: Path, commit: str) -> dict[str, str]:
    """Every Flyway migration by its version, with its area, the directory below db/migration/."""
    found: dict[str, str] = {}
    for path in files_at(repo, commit, MIGRATIONS):
        name = path.rsplit("/", 1)[-1]
        match = MIGRATION_NAME.fullmatch(name)
        if match is None:
            continue
        relative = path[len(MIGRATIONS):]
        area = relative.split("/", 1)[0] if "/" in relative else relative
        found[match.group(1).replace("_", ".")] = area
    return found


def migration_section(repo: Path, previous: Side, current: Side) -> list[str]:
    before = migrations(repo, previous.commit)
    after = migrations(repo, current.commit)
    added = sorted((v for v in after if v not in before), key=migration_order)
    removed = sorted((v for v in before if v not in after), key=migration_order)
    lines = ["## Schemamigration", ""]
    if files_at(repo, previous.commit, LIQUIBASE_CHANGELOG):
        lines += [f"{where(previous)} verwaltet das Datenbankschema noch mit Liquibase, der neue Stand mit"
                  f" Flyway, beginnend mit einer Baseline je Modul ({len(after)} Migrationen). Das Update"
                  " ist ein Neuaufsetzen der Datenbank; der Upgrade-Hinweis sagt das."]
    elif added:
        lines += [f"{len(added)} neue Migrationen; Flyway führt sie beim ersten Start der neuen Version"
                  " aus. Bereich ist das Modul, dem die Tabellen gehören.", "",
                  "| Bereich | Migrationen | Versionen |", "|---|---|---|"]
        for area in sorted({after[v] for v in added}):
            versions = [v for v in added if after[v] == area]
            lines.append(f"| {area} | {len(versions)} | {', '.join(f'`{v}`' for v in versions)} |")
        lines += ["", f"Schemaänderungen laufen nur vorwärts. **Vor dem Update die Datenbank sichern:**"
                  f" Zurück auf {previous.name} geht es nur über diese Sicherung."]
    else:
        lines.append("Keine neuen Migrationen: Das Update ändert das Datenbankschema nicht.")
    if removed:
        lines += ["", f"{len(removed)} Migrationen des Vergleichsstands fehlen im neuen Stand, etwa weil"
                  " die Historie zu einer neuen Baseline zusammengefasst ist. Dann ist das Update ein"
                  " Neuaufsetzen; der Upgrade-Hinweis sagt das."]
    lines += ["", f"Quelle: Versionen der Skripte unter `{MIGRATIONS}` in {where(previous)}"
              f" und {where(current)}; neu ist jede Version, die nur der neue Stand hat.", ""]
    return lines


def migration_order(version: str) -> tuple[int, ...]:
    return tuple(int(part) for part in version.split("."))


# --- Ports (chart) and egress targets (manifest) --------------------------------------------------

VALUES_LINE = re.compile(r"^(\s*)(-\s+)?([A-Za-z0-9_.-]+):\s*(.*?)\s*$")
CONTAINER_PORT = re.compile(r"^\s*(?:-\s+)?containerPort:\s*(.+?)\s*$", re.MULTILINE)


def value_ports(text: str) -> dict[str, list[str]]:
    """Keys ending in 'port' with a number in values.yaml, by dotted path; block style only."""
    stack: list[tuple[int, str]] = []
    found: dict[str, set[str]] = {}
    for line in text.splitlines():
        if not line.strip() or line.lstrip().startswith("#"):
            continue
        match = VALUES_LINE.match(line)
        if match is None:
            continue
        indent = len(match.group(1)) + len(match.group(2) or "")
        while stack and stack[-1][0] >= indent:
            stack.pop()
        stack.append((indent, match.group(3)))
        value = match.group(4).split(" #", 1)[0].strip()
        if match.group(3).lower().endswith("port") and value.isdigit():
            found.setdefault(".".join(k for _, k in stack), set()).add(value)
    return {path: sorted(values) for path, values in found.items()}


def container_ports(repo: Path, commit: str) -> dict[str, list[str]]:
    """Every containerPort line of the chart templates, as text: most name a value of values.yaml."""
    return {
        f"`containerPort: {match.group(1)}` in `{path}`": []
        for path in files_at(repo, commit, CHART_TEMPLATES)
        for match in CONTAINER_PORT.finditer(read_at(repo, commit, path))
    }


def compared(before: dict[str, list[str]], after: dict[str, list[str]], show_values: bool) -> list[str]:
    lines = []
    for key in sorted(set(before) | set(after)):
        old, new = before.get(key), after.get(key)
        if old == new:
            continue
        if old is None:
            lines.append(f"- {key}{': ' + ', '.join(new) if show_values else ''} — neu")
        elif new is None:
            lines.append(f"- {key}{': ' + ', '.join(old) if show_values else ''} — entfällt")
        else:
            lines.append(f"- {key}: {', '.join(old)} → {', '.join(new)} — geändert")
    return lines


def egress_section(repo: Path, changes: list[dict] | None, previous: Side, current: Side) -> list[str]:
    def values(side: Side) -> dict[str, list[str]]:
        has = CHART_VALUES in files_at(repo, side.commit, CHART_VALUES)
        ports = value_ports(read_at(repo, side.commit, CHART_VALUES)) if has else {}
        return {f"`{path}`": v for path, v in ports.items()}

    lines = ["## Neue Ports und Egress-Ziele", "", "### Ports im Helm-Chart", ""]
    ports = compared(values(previous), values(current), True) + compared(
        container_ports(repo, previous.commit), container_ports(repo, current.commit), False)
    lines += ports or ["Keine neuen, geänderten oder entfallenen Ports im Chart."]
    lines += ["", f"Quelle: Schlüssel auf `port` mit Zahlenwert in `{CHART_VALUES}` (Voreinstellungen) und"
              f" `containerPort` in `{CHART_TEMPLATES}`, in {where(previous)} und {where(current)}.", ""]

    lines += ["### Egress-Ziele", ""]
    if changes is None:
        lines.append("Ausgehende Datenflüsse: nicht ermittelt, ohne Manifest-Delta.")
    else:
        flows = []
        for change in (c for c in changes if c.get("section") == "dataFlows"):
            kind, field, flow = change.get("kind"), change.get("field"), f"`{change.get('id')}`"
            if kind == "ADDED":
                entry = change.get("after") or {}
                flows.append(f"- **Neu:** {flow}: {cell(entry.get('target'))}; über den Ausgangsproxy:"
                             f" {cell(entry.get('viaOutboundProxy'))}")
            elif kind == "REMOVED":
                flows.append(f"- **Entfällt:** {flow}: {cell((change.get('before') or {}).get('target'))}")
            elif field == "target":
                flows.append(f"- **Ziel geändert:** {flow}: vorher „{cell(change.get('before'))}“,"
                             f" jetzt „{cell(change.get('after'))}“")
            elif field == "viaOutboundProxy":
                flows.append(f"- **Weg geändert:** {flow}: über den Ausgangsproxy vorher"
                             f" {cell(change.get('before'))}, jetzt {cell(change.get('after'))}")
        lines += flows or ["Keine neuen, geänderten oder entfallenen Ziele ausgehender Datenflüsse."]
        lines += ["", "Ein Ziel ist eine Rolle, keine Adresse; welche Adresse dahintersteht, legt die"
                  " Konfiguration der Installation fest (Faktenblatt Datenflüsse)."]
    lines += ["", f"Quelle: Abschnitt `dataFlows` des Fakten-Manifests (`{OUTBOUND}`) in {where(previous)}"
              f" und {where(current)}, gelesen über `delta/manifest-delta.json`.", ""]
    return lines


# --- Answer quality (eval/baseline/) --------------------------------------------------------------

METRIC = re.compile(r"(hitRate|mrr|ndcg|recall)(?:At(\d+))?")
METRIC_NAMES = {"hitRate": "Hit Rate", "mrr": "MRR", "ndcg": "nDCG", "recall": "Recall"}


def baseline_title(name: str) -> str:
    stem = name[:-5]
    if stem.startswith("pipeline-") and stem.endswith("-conversations"):
        return f"Mehrrunden-Pfad, {stem[len('pipeline-'):-len('-conversations')]}"
    if stem.startswith("pipeline-"):
        return f"Pipeline-Pfad, {stem[len('pipeline-'):]}"
    return f"Rohvektor-Pfad, {stem}"


def metrics(value: dict | None) -> dict[str, object]:
    overall = ((value or {}).get("groups") or {}).get("overall") or {}
    found = {k: v for k, v in overall.items() if METRIC.fullmatch(k)}
    order = list(METRIC_NAMES)
    return dict(sorted(found.items(), key=lambda kv: (order.index(METRIC.fullmatch(kv[0]).group(1)), kv[0])))


def metric_name(key: str) -> str:
    match = METRIC.fullmatch(key)
    return METRIC_NAMES[match.group(1)] + (f"@{match.group(2)}" if match.group(2) else "")


def contract(value: dict | None) -> object:
    return next((v for k, v in (value or {}).items() if k.endswith("easurementContractVersion")), None)


def quality(sides: tuple[dict, dict], previous: Side, current: Side) -> str:
    lines = header("Antwortqualität", previous, current)
    lines += [
        "Die Kennzahlen stammen aus der Retrieval-Regression: Sie messen, ob die Suche zu festen Fragen"
        " die erwarteten Dokumente findet. Die Antwort des Modells messen sie nicht; sie kann aber nur"
        " belegen, was die Suche findet.",
        "",
        "Je Version stehen hier die Referenzwerte (Baselines) aus ihrem Stand im Repository: der zuletzt"
        " angenommene Messlauf mit Datum. Der nächtliche Lauf prüft den Code gegen diese Werte mit"
        " Toleranz (ADR-0013) und meldet eine Verschlechterung darüber als Regression. Ein Wert, den es"
        " in einem Stand nicht gibt, steht als „nicht gemessen“ da.",
        "",
        "**Messlauf auf dem Commit dieser Version: nicht gemessen.** Die Ergebnisse der einzelnen Läufe"
        " liegen nur als Artefakte am Workflow-Lauf, 90 Tage lang, nicht im Repository. Für einen"
        " Messwert genau dieser Version bräuchte es einen Messbericht je Release im Repository oder am"
        " Release.",
        "",
        f"Quelle: `{BASELINES}*.json` in {where(previous)} und {where(current)}, Gruppe `overall`;"
        " Verfahren in ADR-0011 (Suchqualitätsmessung), Lauf"
        " `.github/workflows/retrieval-regression.yml`.",
        "",
    ]
    names = sorted(set(sides[0]) | set(sides[1]))
    if not names:
        lines += ["## Retrieval-Regression", "", f"Alle Werte: {NOT_MEASURED}, in keinem der beiden Stände"
                  f" liegt eine Baseline unter `{BASELINES}`.", ""]
    for name in names:
        old, new = sides[0].get(name), sides[1].get(name)

        def value(entry: dict | None, present: bool, getter) -> str:
            if not present:
                return NOT_MEASURED
            if entry is None:
                return "nicht lesbar"
            found = getter(entry)
            return NOT_MEASURED if found is None else cell(found)

        def provenance(entry: dict) -> object:
            origin = entry.get("provenance") or {}
            return origin.get("sourcePullRequest") or origin.get("sourceReportRunStartedAt")

        present = (name in sides[0], name in sides[1])
        rows = [("Messdatum", lambda e: e.get("measuredAt")), ("Messlauf", provenance),
                ("Messvertrag", contract)]
        keys = list(dict.fromkeys([*metrics(old), *metrics(new)]))
        rows += [(metric_name(k), lambda e, k=k: metrics(e).get(k)) for k in keys]
        lines += [f"## {baseline_title(name)}", "", f"Datei `{BASELINES}{name}`, Gruppe `overall`.", "",
                  f"| Kennzahl | {previous.name} | {current.name} |", "|---|---|---|"]
        for title, getter in rows:
            lines.append(f"| {title} | {value(old, present[0], getter)} | {value(new, present[1], getter)} |")
        lines.append("")
        if old is None or new is None:
            missing = where(previous if old is None else current)
            lines.append(f"Nicht vergleichbar: Im Stand {missing} gibt es keine lesbare Baseline dieses Pfads.")
        else:
            points = (old.get("fixedPoints") or {}, new.get("fixedPoints") or {})
            moved = sorted(k for k in set(points[0]) | set(points[1]) if points[0].get(k) != points[1].get(k))
            if contract(old) != contract(new):
                moved.insert(0, "Messvertrag")
            lines.append(f"Vergleichbar: nein, Messgrundlage geändert ({', '.join(f'`{m}`' for m in moved)}). Jede"
                         " Spalte gilt unter ihrer eigenen Messgrundlage." if moved
                         else "Vergleichbar: ja, gleiche Messgrundlage.")
        lines.append("")
    return "\n".join(lines).rstrip() + "\n"


def operations(repo: Path, previous: Side, current: Side, delta_json: Path | None) -> dict[str, str]:
    """The files of betrieb/ for the interval from `previous` to `current`, by file name."""
    notes = upgrade_notes(repo, previous, current)
    changes = delta_changes(delta_json, previous, current)
    baselines = (read_baselines(repo, previous.commit), read_baselines(repo, current.commit))
    lines = header("Betriebsfolgen", previous, current)
    lines += [
        f"Was ein Update von {previous.name} auf {current.name} für den Betrieb bedeutet. Jede Angabe"
        " nennt ihre Quelle; gelesen wird aus Git im Stand beider Commits, nicht aus einem Arbeitsstand.",
        "",
        *break_section(notes, previous, current),
        *reindexing_section(notes, baselines, changes, previous, current),
        *migration_section(repo, previous, current),
        *egress_section(repo, changes, previous, current),
    ]
    return {
        "antwortqualitaet.md": quality(baselines, previous, current),
        "betriebsfolgen.md": "\n".join(lines).rstrip() + "\n",
    }


def write_operations(files: dict[str, str], out: Path) -> list[Path]:
    out.mkdir(parents=True, exist_ok=True)
    written = []
    for name in OPERATIONS_FILES:
        target = out / name
        target.write_text(files[name], encoding="utf-8")
        written.append(target)
    return written


@dataclass(frozen=True)
class Release:
    """What the package describes and what it compares with."""

    version: str
    tag: str
    commit: str
    previous: str | None
    previous_commit: str
    trial: bool
    repository: str
    epoch: int
    # True when --previous named the comparison; only an automatic one is called the previous release.
    previous_given: bool = False
    # True when the given comparison is a commit id without manifest (Side.bare).
    previous_bare: bool = False
    # An LTS release and its candidates: the newest release of the previous LTS line, compared
    # with a second time under delta-lts/ and betrieb-lts/.
    lts_previous: str | None = None
    lts_previous_commit: str | None = None


def ref(name: str, target: str | None = None) -> str:
    """A table entry of the readme: `name` as code, linked to `target` (default: `name`) in the package."""
    return f"[`{name}`]({target or name})"


def readme(release: Release) -> str:
    name = PREFIX + release.version
    target = release.commit if release.trial else release.tag
    lines = [
        "---",
        "erzeugung: generiert",
        f"gilt-fuer: {release.version}",
        f"commit: {release.commit}",
        f"vorgaenger: {release.previous or 'keiner'}",
        f"vorgaenger-commit: {release.previous_commit}",
        *([f"vorgaenger-lts: {release.lts_previous}",
           f"vorgaenger-lts-commit: {release.lts_previous_commit}"] if release.lts_previous else []),
        "---",
        "",
        f"# Update-Paket OPAA {release.version}",
        "",
        NOTICE,
        "",
    ]
    if release.trial:
        lines += [
            f"> **Probelauf:** Das Tag `{release.tag}` gibt es nicht. Das Paket beschreibt den Commit",
            f"> `{release.commit}` und ist kein veröffentlichtes Release.",
            "",
        ]
    lines.append(
        f"Dieses Paket gehört zu OPAA {release.version} (Commit `{release.commit}`). Es enthält die"
        " Fakten dieser Version und ihre Änderungen gegenüber"
        + (
            f" dem {bare_name(release.previous_commit)}."
            if release.previous and release.previous_given and release.previous_bare
            else f" {release.previous}."
            if release.previous and release.previous_given
            else f" {release.previous}, dem vorigen finalen Release."
            if release.previous
            else f" dem {bare_name(release.previous_commit)}: Es gibt kein voriges finales"
            " Release, deshalb erscheint im Delta jeder Eintrag als neu."
        )
    )
    lines += [
        "",
        "Zum Lesen [`index.html`](index.html) im Browser öffnen, auch ohne Internetzugang. Die"
        " Markdown-Dateien dienen zum Weiterbearbeiten.",
        "",
        "| Datei | Inhalt |",
        "|---|---|",
        f"| {ref('index.html')} | Startseite der HTML-Fassung |",
        f"| {ref('delta/manifest-delta.md')} | Änderungen der Fakten mit Stufenvorschlag, Bezug zu VVT, DSFA"
        " und Sicherheitskonzept und den als datenrelevant gekennzeichneten Pull Requests |",
        f"| {ref('delta/manifest-delta.json')} | dieselben Änderungen einzeln, für Werkzeuge |",
        f"| {ref('betrieb/betriebsfolgen.md')} | Bruch und Vorbereitung, Neuindizierung, Schemamigration, neue"
        " Ports und Egress-Ziele, je mit Quelle |",
        f"| {ref('betrieb/antwortqualitaet.md')} | Kennzahlen der Retrieval-Regression beider Versionen mit"
        " Messdatum; fehlende Werte stehen als „nicht gemessen“ da |",
        *([
            f"| {ref(LTS_DELTA_DIR + 'manifest-delta.md')} | wie `delta/manifest-delta.md`, aber gegenüber"
            f" {release.lts_previous}, dem jüngsten Release der vorigen LTS-Linie |",
            f"| {ref(LTS_DELTA_DIR + 'manifest-delta.json')} | dieselben Änderungen einzeln, für Werkzeuge |",
            f"| {ref(LTS_OPERATIONS_DIR + 'betriebsfolgen.md')} | Betriebsfolgen gegenüber {release.lts_previous} |",
            f"| {ref(LTS_OPERATIONS_DIR + 'antwortqualitaet.md')} | Antwortqualität gegenüber"
            f" {release.lts_previous} |",
        ] if release.lts_previous else []),
        f"| {ref('faktenblaetter/', 'index.html#faktenblaetter')} | die Faktenblätter dieser Version und"
        f" {ref('faktenblaetter.json', 'faktenblaetter/faktenblaetter.json')} |",
        f"| {ref('barrierefreiheit/pruefbericht.md')} | Prüfbericht der automatisierten Barrierefreiheitsprüfung"
        " mit axe-core an dieser Version: geprüfte Seiten und Zustände je im Farbschema ihres Szenarios,"
        " ein Teil davon in beiden, und welche Zustände nur in einem; dazu Regeln und Befunde |",
        f"| {ref('lizenzen/', 'index.html#nachweise')} | Lizenzübersicht der ausgelieferten Abhängigkeiten"
        " von Backend und Frontend |",
        f"| {ref(SBOM_DIR, 'index.html#nachweise')} | Stücklisten (SBOM, CycloneDX) der ausgelieferten"
        f" Abhängigkeiten, {ref(sbom_name('backend', release), SBOM_DIR + sbom_name('backend', release))}"
        f" und {ref(sbom_name('frontend', release), SBOM_DIR + sbom_name('frontend', release))};"
        " dieselben Dateien hängen am GitHub-Release |",
        f"| {ref('update-vermerk.md')} | Vorlage für den Update-Vermerk der Behörde |",
        f"| {ref(TEMPLATE_DIR, TEMPLATE_DIR + 'README.md')} | alle Vorlagen für Behörden mit ihren"
        " Ordnerübersichten; Faktenblatt-Verweise führen auf `faktenblaetter/`, Handbuch-Verweise auf"
        " `handbuch/`, andere Verweise ins Repository auf den Stand dieser Version |",
        f"| {ref(HANDBOOK_DIR, HANDBOOK_DIR + 'README.md')} | das Handbuch dieser Version; Verweise auf andere"
        " Dokumentation führen auf deren Stand in dieser Version |",
        f"| {ref('SHA256SUMS')} | Prüfsummen aller Dateien des Pakets |",
        "",
        *([
            "## Welcher Vergleich für wen",
            "",
            ("Dieser Release-Kandidat" if "-" in release.version else "Dieses Release")
            + " eröffnet eine LTS-Linie. Das Paket vergleicht deshalb zweimal:",
            "",
            f"- `delta/` und `betrieb/` gegenüber {release.previous or 'dem Vergleichsstand oben'}:"
            f" für eine Installation auf {release.previous or 'diesem Stand'}, die jedem"
            " Funktionsrelease folgt.",
            f"- `{LTS_DELTA_DIR}` und `{LTS_OPERATIONS_DIR}` gegenüber {release.lts_previous}, dem"
            " jüngsten Release der vorigen LTS-Linie: für eine Installation, die nur LTS-Linien"
            " betreibt und von dort direkt auf dieses Release wechselt. Dieses Delta umfasst alle"
            " Änderungen dazwischen, auch die des dazwischenliegenden Funktionsrelease. Eine Änderung,"
            " die als Backport schon unverändert in der vorigen LTS-Linie steckt, führt es nicht noch"
            " einmal auf; musste der Backport angepasst werden, steht sie dort ein zweites Mal.",
            "",
            "Wer eine andere Version betreibt, erzeugt das Delta für sein Versionspaar selbst (unten).",
            "",
        ] if release.lts_previous else []),
        "## Prüfen",
        "",
        "```bash",
        f"gh attestation verify {name}.tar.gz --repo {release.repository} \\",
        f"  --signer-workflow {release.repository}/.github/workflows/publish-images.yml"
        f" --source-ref refs/tags/{release.tag}",
        "sha256sum -c SHA256SUMS   # im entpackten Verzeichnis",
        "```",
        "",
        "## Delta für ein anderes Versionspaar",
        "",
        "Aus `backend/` eines Checkouts mit Tags:",
        "",
        "```bash",
        f"./gradlew complianceDelta -PfromRef=<älteres Tag> -PtoRef={target}",
        "```",
        "",
        "Betriebsfolgen und Antwortqualität dazu aus der Wurzel desselben Checkouts:",
        "",
        "```bash",
        f"python3 .github/scripts/update_package.py operations --from <älteres Tag> --to {target} \\",
        "  --out <Verzeichnis> --delta-json backend/build/compliance/delta/manifest-delta.json",
        "```",
        "",
        "## Abgleich mit der eigenen Installation",
        "",
        "Ob eine Änderung des Deltas die eigene Installation betrifft, zeigt der Abgleich mit ihrer"
        " Auskunft über die Datenerhebung (JSON-Fassung), aus `backend/` eines Checkouts im Stand"
        f" dieser Version (`{target}`):",
        "",
        "```bash",
        "./gradlew complianceInstanceMatch -Pdelta=<Paket>/delta/manifest-delta.json \\",
        "  -Pexport=<auskunft.json> [-PpreviousExport=<frühere auskunft.json>]",
        "```",
        "",
    ]
    return "\n".join(lines)


def sheet_title(text: str, name: str) -> str:
    """The link text "Faktenblatt <Titel>" from the heading `# Faktenblatt: <Titel>` of a sheet."""
    heading = next((line[2:].strip() for line in text.splitlines() if line.startswith("# ")), "")
    title = heading.removeprefix("Faktenblatt:").strip()
    return f"Faktenblatt {title}" if title else f"Faktenblatt `{name}`"


def outside_code(text: str, transform) -> str:
    """`text` with `transform` applied to everything outside fenced code blocks and code spans,
    which keep their content as written (CommonMark fences of ``` or ~~~, spans of equal backtick
    runs)."""
    out: list[str] = []
    prose: list[str] = []

    def flush() -> None:
        chunk, position = "".join(prose), 0
        prose.clear()
        for span in CODE_SPAN.finditer(chunk):
            out.extend([transform(chunk[position:span.start()]), span.group(0)])
            position = span.end()
        out.append(transform(chunk[position:]))

    fence = None
    for line in text.splitlines(keepends=True):
        marker = FENCE.match(line)
        if fence is None and marker:
            flush()
            fence = marker.group(1)
            out.append(line)
        elif fence is not None:
            out.append(line)
            if re.fullmatch(rf" {{0,3}}{re.escape(fence[0])}{{{len(fence)},}}[ \t]*\n?", line):
                fence = None
        else:
            prose.append(line)
    flush()
    return "".join(out)


def placeholder_links(path: str, sheets: dict[str, str]):
    """The transform of prose in the package file `path` that resolve_placeholders applies."""

    def link(match: re.Match) -> str:
        name, anchor = match.group(1), match.group(2)
        if name not in sheets:
            raise PackageError(f"{path}: placeholder {match.group(0)} names no fact sheet of the"
                               f" package ({', '.join(sorted(sheets))})")
        if anchor and anchor not in ANCHOR.findall(sheets[name]):
            raise PackageError(f"{path}: placeholder {match.group(0)} names no anchor of"
                               f" faktenblaetter/{name}.md")
        target = posixpath.relpath(f"faktenblaetter/{name}.md", posixpath.dirname(path) or ".")
        return f"[{sheet_title(sheets[name], name)}]({target}{'#' + anchor if anchor else ''})"

    def prose(chunk: str) -> str:
        resolved = PLACEHOLDER.sub(link, chunk)
        left = LEFTOVER.search(resolved)
        if left:
            raise PackageError(f"{path}: malformed placeholder {left.group(0)!r}; use"
                               " {{faktenblatt:<name>}} or {{faktenblatt:<name>#<anchor>}}")
        return resolved

    return prose


def resolve_placeholders(text: str, path: str, sheets: dict[str, str]) -> str:
    """`text` of the package file `path` with every {{faktenblatt:<name>[#<anchor>]}} outside code
    replaced by a link relative to `path` to faktenblaetter/<name>.md. `sheets` holds the text of
    each sheet by name; an unknown sheet or anchor, or anything left that looks like a placeholder,
    fails the run (docs/behoerden/AGENTS.md)."""
    return outside_code(text, placeholder_links(path, sheets))


@dataclass(frozen=True)
class Links:
    """Where links of templates and handbook lead: `packaged` maps the repository path of every file
    of both to its package path, `checkout` is the working tree they come from, `ref` the tag or
    commit in `repository` that links to anything outside the package point to."""

    checkout: Path
    packaged: dict[str, str]
    repository: str
    ref: str

    def directories(self) -> dict[str, str]:
        """Repository path of every directory the package holds files of, to its package path."""
        found: dict[str, str] = {}
        for source, path in self.packaged.items():
            source, path = posixpath.dirname(source), posixpath.dirname(path)
            while path:
                found[source] = path
                source, path = posixpath.dirname(source), posixpath.dirname(path)
        return found


def relative_links(source: str, path: str, links: Links):
    """The transform of prose that rewrites the relative links of the repository file `source` for its
    package file `path`: a target in the package stays relative, anything else in the repository
    becomes an absolute link at `links.ref`. Anchors, external links and targets that already
    resolve in the package stay as written; a target the checkout lacks fails the run."""
    directories = links.directories()
    here = posixpath.dirname(path) or "."

    def rewrite(match: re.Match) -> str:
        written = match.group(2)
        bracketed = written.startswith("<")
        target = written[1:-1] if bracketed else written
        if not target or target.startswith("#") or SCHEME.match(target):
            return match.group(0)
        file, hash_sign, anchor = target.partition("#")
        name = urllib.parse.unquote(file)
        repository_path = posixpath.normpath(
            name.lstrip("/") if name.startswith("/") else posixpath.join(posixpath.dirname(source), name))
        if repository_path == ".." or repository_path.startswith("../"):
            raise PackageError(f"{path}: link {target} leaves the repository")
        packaged = links.packaged.get(repository_path) or directories.get(repository_path)
        if packaged is not None:
            if posixpath.normpath(posixpath.join(here, name)) == packaged:
                return match.group(0)
            new = posixpath.relpath(packaged, here) + ("/" if file.endswith("/") else "")
        elif (links.checkout / repository_path).exists():
            kind = "tree" if (links.checkout / repository_path).is_dir() else "blob"
            new = (f"https://github.com/{links.repository}/{kind}/{links.ref}/"
                   f"{urllib.parse.quote(repository_path)}")
        else:
            raise PackageError(f"{path}: link {target} points to nothing in the repository"
                               f" ({repository_path})")
        new += hash_sign + anchor
        return match.group(1) + (f"<{new}>" if bracketed else new)

    def prose(chunk: str) -> str:
        return REFERENCE_LINK.sub(rewrite, INLINE_LINK.sub(rewrite, chunk))

    return prose


def render_template(text: str, source: str, path: str, sheets: dict[str, str], links: Links) -> str:
    """The template `source` as package file `path`: links rewritten, then placeholders resolved,
    both outside code only."""
    resolve = placeholder_links(path, sheets)
    rewrite = relative_links(source, path, links)
    return outside_code(text, lambda chunk: resolve(rewrite(chunk)))


def markdown_of(directory: Path) -> list[Path]:
    """Every Markdown file below `directory`, without the author rules at its top level."""
    return sorted(p for p in directory.rglob("*.md")
                  if p.is_file() and not (p.parent == directory and p.name in AUTHOR_RULES))


def sbom_name(part: str, release: Release) -> str:
    return f"opaa-{part}-{release.version}.cdx.json"


def pinned_sbom(source: Path, part: str, release: Release) -> bytes:
    """The CycloneDX SBOM `source` of `part` with time and serial number of the release instead of
    the generator run and without the generator's annotations, which name the day of the run (cdxgen
    adds a summary); so the same commit yields the same file. The described component carries the
    release version, also in its purl; its bom-ref stays. Anything else fails the run."""
    try:
        bom = json.loads(source.read_text(encoding="utf-8"))
    except (OSError, ValueError) as error:
        raise PackageError(f"{part} SBOM {source} is unreadable: {error}") from error
    if not isinstance(bom, dict) or bom.get("bomFormat") != "CycloneDX" or not bom.get("components"):
        raise PackageError(f"{part} SBOM {source} is no CycloneDX SBOM with components")
    identity = f"https://github.com/{release.repository}/commit/{release.commit}#{sbom_name(part, release)}"
    bom["serialNumber"] = f"urn:uuid:{uuid.uuid5(uuid.NAMESPACE_URL, identity)}"
    bom.pop("annotations", None)
    if not isinstance(bom.get("metadata"), dict):
        bom["metadata"] = {}
    bom["metadata"]["timestamp"] = datetime.datetime.fromtimestamp(
        release.epoch, datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    component = bom["metadata"].get("component")
    if isinstance(component, dict):
        written = component.get("version")
        purl = component.get("purl")
        if written and isinstance(purl, str) and f"@{written}" in purl:
            component["purl"] = purl.replace(f"@{written}", f"@{release.version}", 1)
        component["version"] = release.version
    return (json.dumps(bom, ensure_ascii=False, indent=2) + "\n").encode("utf-8")


def documents(templates: Path, handbook: Path, repository: str, ref: str,
              sheets: dict[str, str] | None) -> dict[str, bytes]:
    """Templates under vorlagen/, the update note at the top and the handbook under handbuch/, by
    package path, with links rewritten (relative_links) and, given the text of each fact sheet by
    name in `sheets`, placeholders resolved; without `sheets` placeholders stay as written. Both
    directories lie two levels below the checkout."""
    checkout = templates.parents[1]
    sources: dict[str, Path] = {}
    packaged: dict[str, str] = {}
    for directory, target in ((templates, TEMPLATE_DIR), (handbook, HANDBOOK_DIR)):
        prefix = directory.relative_to(checkout).as_posix() + "/"
        for file in markdown_of(directory):
            source = prefix + file.relative_to(directory).as_posix()
            sources[source], packaged[source] = file, target + source[len(prefix):]
    note = templates.relative_to(checkout).as_posix() + "/" + UPDATE_NOTE
    if note not in sources:
        raise PackageError(f"update note template {templates / UPDATE_NOTE} is missing")
    if HANDBOOK_DIR + "README.md" not in packaged.values():
        raise PackageError(f"handbook {handbook / 'README.md'} is missing")
    links = Links(checkout, packaged, repository, ref)
    files: dict[str, bytes] = {}
    for source, path in [*packaged.items(), (note, "update-vermerk.md")]:
        text = without_repository_notes(sources[source].read_bytes().decode("utf-8"), source)
        rendered = (render_template(text, source, path, sheets, links)
                    if sheets is not None and not path.startswith(HANDBOOK_DIR)
                    else outside_code(text, relative_links(source, path, links)))
        files[path] = rendered.encode("utf-8")
    return files


def without_repository_notes(text: str, source: str) -> str:
    """`text` without its blocks marked as repository only (REPOSITORY_ONLY), outside fenced code;
    paragraphs around a block stay apart. A nested, unclosed or unopened marker fails the run, so
    no repository note slips into the package and no package text is lost."""
    opening, closing = REPOSITORY_ONLY
    kept: list[str] = []
    inside, after_block, fence = False, False, None
    for number, line in enumerate(text.split("\n"), 1):
        if fence is None and line.strip() in REPOSITORY_ONLY:
            if (line.strip() == opening) == inside:
                raise PackageError(f"{source}:{number}: {line.strip()} does not pair with a marker")
            inside = not inside
            after_block = True
            continue
        if inside:
            continue
        if after_block and line.strip():
            while kept and not kept[-1].strip():
                kept.pop()
            if kept:
                kept.append("")
            after_block = False
        marker = re.match(r" {0,3}(`{3,}|~{3,})", line)
        if marker and (fence is None or (marker.group(1)[0] == fence[0] and len(marker.group(1)) >= len(fence))):
            fence = marker.group(1) if fence is None else None
        kept.append(line)
    if inside:
        raise PackageError(f"{source}: {opening} has no {closing}")
    if kept == text.split("\n"):
        return text
    return "\n".join(kept).rstrip("\n") + "\n"


def drawn(files: dict[str, bytes]) -> list[str]:
    """The Mermaid sources of templates, update note, handbook and fact sheets in the package
    `files`, the diagrams the package shows as SVG; elsewhere, such as in upgrade notes, a diagram
    stays code."""
    from package_html import mermaid_sources

    return mermaid_sources({path: content for path, content in files.items()
                            if path.startswith((TEMPLATE_DIR, HANDBOOK_DIR, FACT_SHEET_DIR))
                            or path == "update-vermerk.md"})


# Mermaid 13 ships no sanitizer; the package embeds the SVG as is, so active content fails the run.
UNSAFE_SVG = re.compile(r"<script|<foreignObject|\son[a-z]+\s*=|javascript:|url\(\s*['\"]?https?:",
                        re.IGNORECASE)


def render_diagrams(sources: list[str]) -> dict[str, str]:
    """The SVG of every Mermaid source, by source, drawn by render.mjs; a diagram that does not
    render fails the run."""
    from package_html import diagram_id

    if not (ROOT / MERMAID_TOOL / "node_modules").is_dir():
        raise PackageError(f"{MERMAID_TOOL} is not installed; run `{CDXGEN_INSTALL}` there")
    if not sources:
        return {}
    with tempfile.TemporaryDirectory() as work:
        given, taken = Path(work) / "diagrams.json", Path(work) / "svg.json"
        given.write_text(json.dumps([{"id": diagram_id(s), "source": s} for s in sources]),
                         encoding="utf-8")
        run(["node", str(ROOT / MERMAID_RENDER), str(given), str(taken)], ROOT, stdout=None)
        results = json.loads(taken.read_text(encoding="utf-8"))
    failed = [f"{source.splitlines()[0] if source else ''!r}: {result['error']}"
              for source, result in zip(sources, results) if "error" in result]
    failed += [f"{source.splitlines()[0] if source else ''!r}: active content in SVG"
               for source, result in zip(sources, results)
               if "svg" in result and UNSAFE_SVG.search(result["svg"])]
    if failed or len(results) != len(sources):
        raise PackageError("Mermaid diagrams do not render: " + "; ".join(failed or ["result incomplete"]))
    return {source: result["svg"] for source, result in zip(sources, results)}


def check_links(templates: Path, handbook: Path) -> list[str]:
    """What would stop the package for links of templates and handbook: a relative link to nothing
    in the checkout, or a link of the HTML version to a missing file or anchor. Needs no fact
    sheets, so a pull request can run it; placeholders are left to check_behoerden_headers.sh."""
    from package_html import broken_links, render

    try:
        files = documents(templates, handbook, DEFAULT_REPOSITORY, "HEAD", None)
    except PackageError as error:
        return [str(error)]
    return broken_links({**files, **render(files, "Linkprüfung")})


def assemble(
    release: Release,
    fact_sheets: Path,
    delta: Path,
    operations: Path,
    licenses: list[Path],
    sboms: dict[str, Path],
    templates: Path,
    handbook: Path,
    out: Path,
    lts_delta: Path | None = None,
    lts_operations: Path | None = None,
    accessibility: Path | None = None,
    diagrams=None,
) -> Path:
    """Writes <name>.tar.gz, <name>.tar.gz.sha256 and the SBOMs, by part such as "backend", into
    `out`; returns the archive. `templates` and `handbook` are docs/behoerden/ and docs/handbuch/ of
    the checkout the release is built from. Placeholders are resolved in template text only, links
    in template and handbook text only, never in text from elsewhere such as pull request titles or
    upgrade notes. `accessibility` holds the axe results of the release run; without it the report
    says the version was not checked. `diagrams` turns a list of Mermaid sources into their SVGs by
    source (as render_diagrams does); without it diagrams stay code."""
    import accessibility_report
    from package_html import broken_links, mermaid_sources, render, repeated_ids

    name = PREFIX + release.version
    files: dict[str, bytes] = {"LIESMICH.md": readme(release).encode()}
    sheets = sorted(p for p in fact_sheets.glob("*") if p.is_file()) if fact_sheets.is_dir() else []
    if not any(p.name == "faktenblaetter.json" for p in sheets) or len(sheets) < 2:
        raise PackageError(f"no fact sheets in {fact_sheets}")
    for sheet in sheets:
        files[f"faktenblaetter/{sheet.name}"] = sheet.read_bytes()
    for file in DELTA_FILES:
        if not (delta / file).is_file():
            raise PackageError(f"{delta / file} is missing")
        files[f"delta/{file}"] = (delta / file).read_bytes()
    for file in OPERATIONS_FILES:
        if not (operations / file).is_file():
            raise PackageError(f"{operations / file} is missing")
        files[f"betrieb/{file}"] = (operations / file).read_bytes()
    if release.lts_previous:
        if lts_delta is None or lts_operations is None:
            raise PackageError(f"the LTS comparison with {release.lts_previous} needs both"
                               f" {LTS_DELTA_DIR} and {LTS_OPERATIONS_DIR}")
        for directory, prefix, names in ((lts_delta, LTS_DELTA_DIR, DELTA_FILES),
                                         (lts_operations, LTS_OPERATIONS_DIR, OPERATIONS_FILES)):
            for file in names:
                if not (directory / file).is_file():
                    raise PackageError(f"{directory / file} of the LTS comparison is missing")
                files[prefix + file] = (directory / file).read_bytes()
    for report in licenses:
        if not report.is_file():
            raise PackageError(f"license overview {report} is missing")
        files[f"lizenzen/{report.name}"] = report.read_bytes()
    loose = {sbom_name(part, release): pinned_sbom(source, part, release)
             for part, source in sorted(sboms.items())}
    for file, content in loose.items():
        files[SBOM_DIR + file] = content
    try:
        files.update(accessibility_report.render(accessibility_report.load(accessibility), release.version,
                                                 release.commit)
                     if accessibility is not None
                     else accessibility_report.not_measured(release.version, release.commit))
    except accessibility_report.ReportError as error:
        raise PackageError(str(error)) from error
    sheets = {path[len("faktenblaetter/"):-3]: content.decode("utf-8") for path, content in files.items()
              if path.startswith("faktenblaetter/") and path.endswith(".md")}
    files.update(documents(templates, handbook, release.repository,
                           release.commit if release.trial else release.tag, sheets))
    site = render(files, f"Update-Paket OPAA {release.version}",
                  f"Probelauf: kein veröffentlichtes Release, Commit {release.commit}" if release.trial else None,
                  pending=("SHA256SUMS",),
                  diagrams=diagrams(drawn(files)) if diagrams else None)
    files.update(site)
    broken = broken_links({**files, "SHA256SUMS": b""})
    if broken:
        raise PackageError("links of the HTML version lead nowhere: " + "; ".join(broken))
    repeated = repeated_ids(site)
    if repeated:
        raise PackageError("ids repeat on a page of the HTML version: " + "; ".join(repeated))
    files["SHA256SUMS"] = "".join(
        f"{hashlib.sha256(content).hexdigest()}  {path}\n" for path, content in sorted(files.items())
    ).encode()

    out.mkdir(parents=True, exist_ok=True)
    for file, content in loose.items():
        (out / file).write_bytes(content)
    archive = out / f"{name}.tar.gz"
    with open(archive, "wb") as raw, gzip.GzipFile(
        filename="", mode="wb", fileobj=raw, mtime=release.epoch, compresslevel=9
    ) as compressed, tarfile.open(fileobj=compressed, mode="w", format=tarfile.USTAR_FORMAT) as tar:
        directories = sorted({f"{name}/{p.rsplit('/', 1)[0]}" for p in files if "/" in p} | {name})
        for directory in directories:
            tar.addfile(entry(directory, tarfile.DIRTYPE, 0o755, 0, release.epoch))
        for path, content in sorted(files.items()):
            tar.addfile(entry(f"{name}/{path}", tarfile.REGTYPE, 0o644, len(content), release.epoch),
                        io.BytesIO(content))
    digest = hashlib.sha256(archive.read_bytes()).hexdigest()
    (out / f"{name}.tar.gz.sha256").write_text(f"{digest}  {archive.name}\n", encoding="utf-8")
    return archive


def entry(path: str, kind: bytes, mode: int, size: int, mtime: int) -> tarfile.TarInfo:
    info = tarfile.TarInfo(path)
    info.type, info.mode, info.size, info.mtime = kind, mode, size, mtime
    info.uid = info.gid = 0
    info.uname = info.gname = ""
    return info


def gradle_command(version: str, day: str, from_ref: str, to_ref: str, repository: str,
                   labelled_prs: str | None) -> list[str]:
    """The Gradle run for fact sheets, delta and SBOM; the delta links into `repository`."""
    gradle = [
        "./gradlew", "complianceDocs", "complianceDelta", "cyclonedxBom",
        f"-PopaaVersion={version}", f"-PgeneratedOn={day}",
        f"-PfromRef={from_ref}", f"-PtoRef={to_ref}", f"-Prepository={repository}",
    ]
    if labelled_prs:
        gradle.append(f"-PlabelledPrs={Path(labelled_prs).resolve()}")
    return gradle


def lts_gradle_command(from_ref: str, to_ref: str, repository: str, labelled_prs: str | None) -> list[str]:
    """The second delta of an LTS release, against a release that may lie outside its history."""
    gradle = ["./gradlew", "complianceDelta", f"-PfromRef={from_ref}", f"-PtoRef={to_ref}",
              f"-Prepository={repository}"]
    if labelled_prs:
        gradle.append(f"-PlabelledPrs={Path(labelled_prs).resolve()}")
    return gradle


def frontend_sbom_command(target: Path) -> list[str]:
    """The cdxgen run in frontend/ for the SBOM of what ships: the pnpm lockfile without
    devDependencies (docs/sbom.md)."""
    return [str(ROOT / CDXGEN), "-t", "pnpm", "--no-babel", "--required-only",
            "--project-name", "opaa-frontend", "-o", str(target), "."]


def lts_comparison(repo: Path, tag: str, head: str, previous: str | None) -> str | None:
    """The base of the second comparison, None if there is none or it equals `previous`. The
    decision shows in the run: a June release whose line the list does not mark as LTS would
    otherwise look like a normal one (docs/releases.md, step 4 of the release)."""
    lts_previous = lts_previous_tag(repo, tag, head)
    if lts_previous == previous:
        lts_previous = None
    if lts_previous:
        print(f"::notice::Zweiter Vergleich mit {lts_previous}, dem jüngsten Release der vorigen LTS-Linie")
    else:
        print(f"::notice::Kein LTS-Vergleich für {tag}: Linie nicht als lts in {SUPPORT_LINES} geführt,"
              " keine vorige LTS-Linie mit finalem Release oder derselbe Vergleichsstand wie das Delta")
    return lts_previous


def copy_delta(target: Path) -> Path:
    target.mkdir()
    for file in DELTA_FILES:
        (target / file).write_bytes((ROOT / DELTA / file).read_bytes())
    return target


def comparisons(release: Release, previous: Side, current: Side, reports: Path, repository: str,
                labelled_prs: str | None) -> tuple[Path, Path, Path | None, Path | None]:
    """Copies the delta Gradle has built against `previous` and writes its operations; for an LTS
    release then builds and writes the second comparison. complianceDelta writes both deltas to
    the same directory, so the first is copied before the second is built."""
    delta_dir = copy_delta(reports / "delta")
    operations_dir = reports / "betrieb"
    write_operations(operations(ROOT, previous, current, delta_dir / "manifest-delta.json"), operations_dir)
    if not release.lts_previous:
        return delta_dir, operations_dir, None, None
    run(lts_gradle_command(release.lts_previous, current.label, repository, labelled_prs),
        ROOT / "backend", stdout=None)
    lts_delta = copy_delta(reports / "delta-lts")
    lts_operations = reports / "betrieb-lts"
    write_operations(
        operations(ROOT, Side(release.lts_previous, release.lts_previous_commit,
                              release_version(release.lts_previous)),
                   current, lts_delta / "manifest-delta.json"),
        lts_operations,
    )
    return delta_dir, operations_dir, lts_delta, lts_operations


def build(args: argparse.Namespace) -> list[Path]:
    """Builds the package; returns archive, its .sha256 file and the SBOMs beside it."""
    version = release_version(args.tag)
    if version is None:
        raise PackageError(f"{args.tag} is no release tag vX.Y.Z or vX.Y.Z-<pre> (docs/releases.md)")
    head = git(ROOT, "rev-parse", "HEAD")
    tag_commit = resolve(ROOT, args.tag)
    if tag_commit is not None and tag_commit != head:
        raise PackageError(f"{args.tag} points to {tag_commit}, the checkout is {head}")
    if args.previous:
        previous = args.previous
        from_commit = resolve(ROOT, previous)
        if from_commit is None:
            raise PackageError(f"unknown previous release {previous!r}")
    else:
        previous = previous_final_tag(ROOT, args.tag, head)
        from_commit = resolve(ROOT, previous) if previous else empty_base(ROOT, head)
    epoch = int(git(ROOT, "show", "-s", "--format=%ct", head))
    lts_previous = lts_comparison(ROOT, args.tag, head, previous)
    release = Release(
        version=version,
        tag=args.tag,
        commit=head,
        previous=previous,
        previous_commit=from_commit,
        trial=tag_commit is None,
        previous_given=bool(args.previous),
        previous_bare=bool(args.previous) and is_bare(ROOT, previous, from_commit),
        repository=args.repository,
        epoch=epoch,
        lts_previous=lts_previous,
        lts_previous_commit=resolve(ROOT, lts_previous) if lts_previous else None,
    )
    day = datetime.datetime.fromtimestamp(epoch, datetime.timezone.utc).date().isoformat()
    gradle = gradle_command(version, day, previous or from_commit, args.tag if tag_commit else head,
                            args.repository, args.labelled_prs)
    if not (ROOT / CDXGEN).exists():
        raise PackageError(f"{CDXGEN} is missing; run `{CDXGEN_INSTALL}` in {CDXGEN_TOOL}")
    if not (ROOT / MERMAID_TOOL / "node_modules").is_dir():
        raise PackageError(f"{MERMAID_TOOL} is not installed; run `{CDXGEN_INSTALL}` there")

    with tempfile.TemporaryDirectory() as work:
        reports = Path(work)
        frontend_sbom = reports / "frontend.cdx.json"
        # cdxgen reads only the lockfile and node_modules, so it runs while Gradle builds.
        with open(reports / "cdxgen.log", "w+", encoding="utf-8") as log:
            cdxgen = subprocess.Popen(frontend_sbom_command(frontend_sbom), cwd=ROOT / "frontend",
                                      stdout=log, stderr=subprocess.STDOUT)
            try:
                run(gradle, ROOT / "backend", stdout=None)
            except BaseException:
                cdxgen.kill()
                raise
            finally:
                code = cdxgen.wait()
            if code != 0:
                log.seek(0)
                raise PackageError(f"{' '.join(cdxgen.args)} failed ({code}): {log.read().strip()}")
        pnpm = reports / "pnpm-licenses.json"
        pnpm.write_text(run(["pnpm", "licenses", "list", "--prod", "--json"], ROOT / "frontend"),
                        encoding="utf-8")
        policy = ["--allowed", str(ROOT / ".github/licenses/allowed.txt"),
                  "--exceptions", str(ROOT / ".github/licenses/exceptions.txt")]
        backend = reports / "lizenzen-backend.md"
        frontend = reports / "lizenzen-frontend.md"
        run([sys.executable, str(CHECK_LICENSES), *policy, "--cyclonedx", str(ROOT / CYCLONEDX),
             "--ignore", "pkg:maven/io.opaa/*", "--title", "Backend", "--report", str(backend)],
            ROOT, stdout=None)
        run([sys.executable, str(CHECK_LICENSES), *policy, "--pnpm", str(pnpm),
             "--title", "Frontend", "--report", str(frontend)], ROOT, stdout=None)
        current = Side(args.tag if tag_commit else head, head, version)
        delta_dir, operations_dir, lts_delta, lts_operations = comparisons(
            release,
            Side(previous or from_commit, from_commit, release_version(previous) if previous else None,
                 bare=is_bare(ROOT, previous or from_commit, from_commit)),
            current, reports, args.repository, args.labelled_prs)
        sboms ={"backend": ROOT / CYCLONEDX, "frontend": frontend_sbom}
        archive = assemble(release, fact_sheets=ROOT / FACT_SHEETS, delta=delta_dir,
                           operations=operations_dir, licenses=[backend, frontend], sboms=sboms,
                           templates=TEMPLATES, handbook=HANDBOOK, out=Path(args.out),
                           lts_delta=lts_delta, lts_operations=lts_operations,
                           accessibility=Path(args.accessibility) if args.accessibility else None,
                           diagrams=render_diagrams)
        return [archive, archive.with_name(archive.name + ".sha256"),
                *(archive.with_name(sbom_name(part, release)) for part in sorted(sboms))]


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    commands = parser.add_subparsers(dest="command", required=True)
    previous = commands.add_parser("previous")
    previous.add_argument("--tag", required=True)
    previous.add_argument("--commit")
    lts = commands.add_parser("lts-previous")
    lts.add_argument("--tag", required=True)
    lts.add_argument("--commit")
    package = commands.add_parser("build")
    package.add_argument("--tag", required=True)
    package.add_argument("--out", required=True)
    package.add_argument("--previous")
    package.add_argument("--labelled-prs")
    package.add_argument("--accessibility")
    package.add_argument("--repository", default=os.environ.get("GITHUB_REPOSITORY", DEFAULT_REPOSITORY))
    consequences = commands.add_parser("operations")
    consequences.add_argument("--from", dest="from_ref", required=True)
    consequences.add_argument("--to", dest="to_ref", default="HEAD")
    consequences.add_argument("--out", required=True)
    consequences.add_argument("--delta-json")
    commands.add_parser("links")
    commands.add_parser("diagrams")
    args = parser.parse_args(argv)
    try:
        if args.command == "previous":
            repo = Path.cwd()
            found = previous_final_tag(repo, args.tag, args.commit or args.tag)
            if found:
                print(found)
        elif args.command == "lts-previous":
            found = lts_previous_tag(Path.cwd(), args.tag, args.commit or args.tag)
            if found:
                print(found)
        elif args.command == "links":
            broken = check_links(TEMPLATES, HANDBOOK)
            for problem in broken:
                print(problem)
            if broken:
                return 1
            print(f"links of {TEMPLATES.relative_to(ROOT).as_posix()} and"
                  f" {HANDBOOK.relative_to(ROOT).as_posix()} resolve in the package")
        elif args.command == "diagrams":
            from package_html import render, repeated_ids

            files = documents(TEMPLATES, HANDBOOK, DEFAULT_REPOSITORY, "HEAD", None)
            sources = drawn(files)
            repeated = repeated_ids(render(files, "Diagrammprüfung", diagrams=render_diagrams(sources)))
            for problem in repeated:
                print(f"repeated id {problem}")
            if repeated:
                return 1
            print(f"{len(sources)} Mermaid diagrams render, no id repeats on a page")
        elif args.command == "operations":
            repo = Path(git(Path.cwd(), "rev-parse", "--show-toplevel"))
            sides = []
            for ref in (args.from_ref, args.to_ref):
                sha = resolve(repo, ref)
                if sha is None:
                    raise PackageError(f"unknown reference {ref!r} (checked out with tags and history?)")
                sides.append(Side(ref, sha, release_version(ref), bare=is_bare(repo, ref, sha)))
            delta_json = Path(args.delta_json) if args.delta_json else None
            for written in write_operations(operations(repo, *sides, delta_json), Path(args.out)):
                print(written)
        else:
            for written in build(args):
                print(written)
    except PackageError as error:
        print(f"error: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
