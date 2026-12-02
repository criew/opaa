"""Release builds of publish-images.yml take nothing from the GitHub Actions cache.

Every job that runs on main may write to that cache, whatever scope its entries name, and a run on
a release tag restores from main's cache (docs/renovate.md). Only a release shows the difference
and no pull request runs one, so these checks keep the condition from being dropped unnoticed.
"""

import re
from pathlib import Path

WORKFLOW = Path(__file__).resolve().parents[1] / "workflows" / "publish-images.yml"
CONDITIONAL_GHA = re.compile(
    r"\$\{\{ github\.ref_type != 'tag' && matrix\.image\.cache && format\('type=gha,[^']*scope=\{0\}-\{1\}', "
    r"matrix\.image\.name, matrix\.platform\.arch\) \|\| '' \}\}"
)


def cache_inputs() -> dict[str, str]:
    text = WORKFLOW.read_text(encoding="utf-8")
    return dict(re.findall(r"^\s*(cache-from|cache-to):\s*(.*?)\s*$", text, re.M))


def test_build_reads_and_writes_the_gha_cache_only_outside_release_tags() -> None:
    inputs = cache_inputs()

    assert set(inputs) == {"cache-from", "cache-to"}
    for key, value in inputs.items():
        assert CONDITIONAL_GHA.fullmatch(value), f"{key}: {value}"
    assert "mode=max" in inputs["cache-to"]


def test_no_unconditional_gha_cache_reference_remains() -> None:
    lines = [
        line
        for line in WORKFLOW.read_text(encoding="utf-8").splitlines()
        if "type=gha" in line and not line.lstrip().startswith("#")
    ]

    assert len(lines) == 2
    assert all("github.ref_type != 'tag'" in line for line in lines)


def test_the_ocr_and_sandbox_images_never_use_the_gha_cache() -> None:
    # The OCR base layers of about 2 GB per architecture would fill the cache of the whole
    # repository; the sandbox image takes the OS security updates of the build day in its first layer.
    text = WORKFLOW.read_text(encoding="utf-8")
    entries = re.findall(
        r"- name: (\w+)\n\s+dockerfile: (\S+)\n\s+context: (\S+)\n\s+cache: (true|false)", text)

    assert ("ocr", "ocr/Dockerfile", ".", "false") in entries
    assert ("sandbox", "sandbox/Dockerfile", "sandbox", "false") in entries
    assert {name for name, _, _, cache in entries if cache == "true"} == {"backend", "frontend"}


def test_every_trivy_step_turns_its_cache_off() -> None:
    # trivy-action keeps its binary and databases in the gha cache unless told otherwise; the jobs
    # calling it here run on release tags.
    text = WORKFLOW.read_text(encoding="utf-8")
    steps = [step for step in re.split(r"\n\s+- (?=uses:|name:)", text) if "aquasecurity/trivy-action@" in step]

    assert steps
    for step in steps:
        assert re.search(r"^\s+cache: 'false'$", step, re.M), step
