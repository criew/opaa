"""Self-check for renovate_log_check.py and its wiring in renovate.yml.

Renovate reports a branch it cannot push or update only as a WARN line and still exits 0. The
workflow therefore has Renovate write its log as JSON lines and fails on such records afterwards.
These cases pin which records turn the run red, that no credential reaches the job log, and that
the workflow hands Git the token for the repository even when Git drops it from the remote URL.
"""

import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / ".github" / "scripts" / "renovate_log_check.py"
WORKFLOW = ROOT / ".github" / "workflows" / "renovate.yml"

# The record Renovate wrote for every branch from 19.10.2026 on, shortened.
PUSH_FAILURE = {
    "name": "renovate",
    "level": 40,
    "repository": "criew/opaa",
    "branch": "renovate/jackson-monorepo",
    "err": {
        "task": {"commands": ["push", "origin", "renovate/jackson-monorepo"]},
        "message": "Pushing to https://github.com/criew/opaa.git\n"
        "warning: redirecting to https://github.com/criew/opaa.git/\n"
        "POST git-receive-pack (717 bytes)\n"
        "fatal: could not read Username for 'https://github.com': No such device or address",
    },
    "msg": "Error updating branch",
}
FINISHED = {"level": 30, "repository": "criew/opaa", "result": "done", "msg": "Repository finished"}
BRANCH_CREATED = {"level": 30, "branch": "renovate/a", "msg": "Branch created"}
GRADLE_WARNING = {
    "level": 40,
    "branch": "renovate/gradle-9.x",
    "msg": "Error executing gradle wrapper update command. This may not necessarily be a blocker",
}


def run_check(tmp_path: Path, *records: dict, raw: str = "") -> subprocess.CompletedProcess:
    log = tmp_path / "renovate.ndjson"
    log.write_text("".join(json.dumps(r) + "\n" for r in records) + raw, encoding="utf-8")
    return subprocess.run(
        [sys.executable, SCRIPT.as_posix(), log.as_posix()],
        capture_output=True,
        text=True,
        check=False,
    )


def test_a_clean_run_passes(tmp_path: Path) -> None:
    result = run_check(tmp_path, BRANCH_CREATED, GRADLE_WARNING, FINISHED)

    assert result.returncode == 0, result.stdout + result.stderr


def test_a_branch_that_cannot_be_pushed_fails_the_run(tmp_path: Path) -> None:
    result = run_check(tmp_path, PUSH_FAILURE, FINISHED)

    assert result.returncode == 1
    assert "::error::" in result.stdout
    assert "renovate/jackson-monorepo" in result.stdout
    assert "could not read Username" in result.stdout


def test_an_update_failure_without_error_object_fails_the_run(tmp_path: Path) -> None:
    record = {"level": 40, "branch": "renovate/b", "msg": "Error updating branch: update failure"}

    assert run_check(tmp_path, record, FINISHED).returncode == 1


def test_a_failed_pr_fails_the_run(tmp_path: Path) -> None:
    record = {"level": 50, "branch": "renovate/c", "err": {"message": "x"}, "msg": "Error ensuring PR"}

    assert run_check(tmp_path, record, FINISHED).returncode == 1


def test_any_error_or_fatal_record_fails_the_run(tmp_path: Path) -> None:
    assert run_check(tmp_path, {"level": 50, "msg": "Repository has unknown error"}, FINISHED).returncode == 1
    assert run_check(tmp_path, {"level": 60, "msg": "Fatal error"}, FINISHED).returncode == 1


def test_a_run_without_finished_repository_fails(tmp_path: Path) -> None:
    assert run_check(tmp_path, BRANCH_CREATED).returncode == 1


def test_a_repository_that_automerged_a_second_time_passes(tmp_path: Path) -> None:
    # After one branch automerge Renovate restarts the repository once; a second one in the
    # restarted job ends the run with result "automerged" (npm merges Renovate-side here).
    finished = dict(FINISHED, result="automerged")

    assert run_check(tmp_path, BRANCH_CREATED, finished).returncode == 0


def test_onboarding_and_disabled_results_fail(tmp_path: Path) -> None:
    for result in ("onboarding", "disabled", "disabled-by-config", "empty", "no-package-files"):
        assert run_check(tmp_path, dict(FINISHED, result=result)).returncode == 1, result


def test_a_repository_that_did_not_finish_with_done_fails(tmp_path: Path) -> None:
    finished = dict(FINISHED, result="authentication-error")

    assert run_check(tmp_path, finished).returncode == 1


def test_a_missing_or_empty_log_fails(tmp_path: Path) -> None:
    missing = subprocess.run(
        [sys.executable, SCRIPT.as_posix(), (tmp_path / "absent.ndjson").as_posix()],
        capture_output=True,
        text=True,
        check=False,
    )

    assert missing.returncode == 1
    assert run_check(tmp_path).returncode == 1


def test_a_line_that_is_no_json_fails(tmp_path: Path) -> None:
    assert run_check(tmp_path, FINISHED, raw="not json\n").returncode == 1


def test_credentials_in_urls_never_reach_the_output(tmp_path: Path) -> None:
    record = dict(PUSH_FAILURE)
    record["err"] = {
        "message": "fatal: unable to access 'https://x-access-token:ghp_secretvalue@github.com/criew/opaa.git/'"
    }

    result = run_check(tmp_path, record, FINISHED)

    assert result.returncode == 1
    assert "ghp_secretvalue" not in result.stdout + result.stderr
    assert "x-access-token" not in result.stdout + result.stderr
    assert "https://***@github.com/criew/opaa.git/" in result.stdout


def test_annotations_cannot_inject_workflow_commands(tmp_path: Path) -> None:
    record = dict(PUSH_FAILURE, branch="renovate/x\n::add-mask::y")

    result = run_check(tmp_path, record, FINISHED)

    assert "\n::add-mask::" not in result.stdout


def workflow_step(name: str) -> str:
    text = WORKFLOW.read_text(encoding="utf-8")
    match = re.search(rf"- name: {re.escape(name)}\n(.*?)(?=\n      - |\Z)", text, re.DOTALL)
    assert match, f"step {name!r} not found in renovate.yml"
    return match.group(1)


def test_renovate_writes_its_log_to_the_file_the_check_reads() -> None:
    run_step = workflow_step("Run Renovate")
    check_step = workflow_step("Renovate-Log auswerten")

    assert "-e LOG_FILE=/tmp/renovate-run.ndjson" in run_step
    assert "-e LOG_FILE_LEVEL=info" in run_step
    assert "RENOVATE_LOG: ${{ runner.temp }}/renovate-run.ndjson" in run_step
    assert "RENOVATE_LOG: ${{ runner.temp }}/renovate-run.ndjson" in check_step
    assert '"$RENOVATE_LOG:/tmp/renovate-run.ndjson"' in run_step
    assert 'python3 .github/scripts/renovate_log_check.py "$RENOVATE_LOG"' in check_step
    assert ".github/scripts/renovate_log_check.py" in workflow_step_checkout()


def workflow_step_checkout() -> str:
    text = WORKFLOW.read_text(encoding="utf-8")
    match = re.search(r"sparse-checkout: \|\n(.*?)\n\s+sparse-checkout-cone-mode", text, re.DOTALL)
    assert match, "sparse checkout not found in renovate.yml"
    return match.group(1)


def test_git_gets_the_token_for_this_repository_only_from_a_read_only_file() -> None:
    # Git <= 2.56.0 drops the credentials of the remote URL once libcurl strips them from the
    # effective URL; the helper answers the following 401 for this repository's URL only.
    run_step = workflow_step("Run Renovate")

    assert '[credential "https://github.com/criew/opaa.git"]' in run_step
    assert "cat /run/secrets/renovate-git-token" in run_step
    assert '"$cred_dir/gitconfig:/home/ubuntu/.gitconfig:ro"' in run_step
    assert '"$cred_dir/token:/run/secrets/renovate-git-token:ro"' in run_step
    assert 'printf \'%s\' "$RENOVATE_TOKEN" >"$cred_dir/token"' in run_step
    assert "trap " in run_step
