"""Fails a Renovate run whose JSON log (LOG_FILE) shows branches it could not write.

Renovate logs a branch it cannot push or update as a WARN record and still exits 0. This script
reads the log file of one run, one JSON record per line, and exits 1 if

  - a record says "Error updating branch" (also ": update failure") or "Error ensuring PR",
  - a record has level error or fatal (bunyan level >= 50),
  - no "Repository finished" record exists or its result is not a success (SUCCESS_RESULTS),
  - the file is missing, empty or holds a line that is no JSON object.

Each finding becomes a GitHub error annotation with branch and the first line of the error. URL
credentials are replaced by "***" before anything is printed; Renovate redacts its token already.

usage: renovate_log_check.py <log file>
"""

import json
import re
import sys
from pathlib import Path

ERROR_LEVEL = 50
BRANCH_FAILURES = ("Error updating branch", "Error ensuring PR")
URL_CREDENTIALS = re.compile(r"(?i)\b([a-z][a-z0-9+.-]*://)[^/\s@]+@")
MAX_DETAIL = 300
# Repository results of lib/workers/repository/result.ts that mean the run did its work: "done",
# and "automerged" when Renovate merged a branch itself a second time in one run (npm with
# platformAutomerge: false). "onboarding" and the RepositoryErrors ("disabled", "empty",
# "no-package-files", ...) stay failures: this repository has its config on main and package
# files, so each of them means Renovate skipped the updates.
SUCCESS_RESULTS = ("done", "automerged")


def redact(text: str) -> str:
    return URL_CREDENTIALS.sub(r"\1***@", text)


def annotation(text: str) -> str:
    """Escapes a value for a workflow command, so it cannot end the line and start another."""
    return redact(text).replace("%", "%25").replace("\r", "%0D").replace("\n", "%0A")


def error_detail(record: dict) -> str:
    err = record.get("err")
    message = err.get("message") if isinstance(err, dict) else None
    if not isinstance(message, str):
        return ""
    lines = [line for line in message.splitlines() if line.strip()]
    # Git's own reason ("fatal: ...") says more than the "Pushing to" line in front of it.
    fatal = [line for line in lines if line.startswith(("fatal:", "error:"))]
    return (fatal or lines or [""])[0][:MAX_DETAIL]


def findings(records: list[dict]) -> list[str]:
    found = []
    finished = [r for r in records if r.get("msg") == "Repository finished"]
    for record in records:
        msg = str(record.get("msg", ""))
        level = record.get("level")
        if msg.startswith(BRANCH_FAILURES) or (isinstance(level, int) and level >= ERROR_LEVEL):
            parts = [msg]
            if record.get("branch"):
                parts.append(f"branch={record['branch']}")
            if record.get("baseBranch"):
                parts.append(f"baseBranch={record['baseBranch']}")
            detail = error_detail(record)
            if detail:
                parts.append(detail)
            found.append(" | ".join(parts))
    if not finished:
        found.append("Renovate hat kein Repository abgeschlossen (kein 'Repository finished').")
    for record in finished:
        if record.get("result") not in SUCCESS_RESULTS:
            found.append(
                f"Repository {record.get('repository', '?')} endete mit result={record.get('result')!r}."
            )
    return found


def read_records(path: Path) -> list[dict]:
    records = []
    for number, line in enumerate(path.read_text(encoding="utf-8").splitlines(), start=1):
        if not line.strip():
            continue
        try:
            record = json.loads(line)
        except json.JSONDecodeError as exc:
            raise ValueError(f"line {number} is no JSON: {exc.msg}") from None
        if not isinstance(record, dict):
            raise ValueError(f"line {number} is no JSON object")
        records.append(record)
    return records


def main(argv: list[str]) -> int:
    if len(argv) != 2:
        print(__doc__, file=sys.stderr)
        return 2
    path = Path(argv[1])
    if not path.is_file():
        print(f"::error::Renovate-Log {annotation(str(path))} fehlt; LOG_FILE wurde nicht geschrieben.")
        return 1
    try:
        records = read_records(path)
    except ValueError as exc:
        print(f"::error::Renovate-Log nicht lesbar: {annotation(str(exc))}")
        return 1
    if not records:
        print("::error::Renovate-Log ist leer.")
        return 1

    written = sum(1 for r in records if r.get("msg") in ("Branch created", "Branch updated"))
    prs = sum(1 for r in records if r.get("msg") in ("PR created", "PR updated"))
    print(f"Renovate-Log: {len(records)} Einträge, {written} Branches geschrieben, {prs} PRs angelegt oder aktualisiert.")

    found = findings(records)
    for finding in found:
        print(f"::error::{annotation(finding)}")
    if found:
        print(
            f"{len(found)} Fehler im Renovate-Log: Branches oder PRs wurden nicht geschrieben "
            "(docs/renovate.md, Typische Fehlerbilder)."
        )
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
