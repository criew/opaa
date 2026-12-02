"""Self-check for offline_bundle.sh and the wiring of the offline bundle into the release run.

The bundle is built only on a release tag or in the labelled trial (offline-bundle-probe.yml), so
these cases cover what runs without registry and signing: checksums, packing, the split at the size
limit of a release asset and the signer the handbook pins.
"""

import os
import re
import shutil
import subprocess
import tarfile
from pathlib import Path

import pytest

HERE = Path(__file__).resolve().parent
SCRIPT = HERE / "offline_bundle.sh"
README = HERE / "offline_bundle_readme.md"
WORKFLOWS = HERE.parent / "workflows"
BASH = shutil.which("bash")

pytestmark = pytest.mark.skipif(BASH is None, reason="bash is required")


def run(*args: str, env: dict | None = None) -> subprocess.CompletedProcess:
    return subprocess.run(
        [BASH, SCRIPT.as_posix(), *args],
        capture_output=True, text=True, env={**os.environ, **(env or {})},
    )


@pytest.fixture
def bundle(tmp_path: Path) -> Path:
    root = tmp_path / "opaa-offline-1.2.3"
    (root / "images").mkdir(parents=True)
    (root / "images" / "opaa-backend-1.2.3.oci.tar").write_bytes(os.urandom(8192))
    (root / "chart").mkdir()
    (root / "chart" / "opaa-1.2.3.tgz").write_bytes(b"chart")
    (root / "DIGESTS").write_text("ghcr.io/criew/opaa-backend:1.2.3@sha256:00\n", encoding="utf-8")
    (root / "SHA256SUMS.sigstore.json").write_text("{}", encoding="utf-8")
    return root


def listed_name(line: str) -> str:
    """The file name of a sha256sum line; the marker before it is " " or, in binary mode, "*"."""
    match = re.fullmatch(r"[0-9a-f]{64} [ *](.+)", line)
    assert match, line
    return match.group(1)


def sha256sum_check(directory: Path) -> int:
    return subprocess.run(
        [BASH, "-c", "sha256sum -c --quiet SHA256SUMS"], cwd=directory, capture_output=True,
    ).returncode


def test_sums_covers_every_file_but_itself_and_its_attestation(bundle: Path) -> None:
    assert run("sums", bundle.as_posix()).returncode == 0

    listed = [listed_name(line) for line in
              (bundle / "SHA256SUMS").read_text(encoding="utf-8").splitlines()]
    assert listed == ["DIGESTS", "chart/opaa-1.2.3.tgz", "images/opaa-backend-1.2.3.oci.tar"]
    assert sha256sum_check(bundle) == 0


def test_one_changed_byte_of_an_image_archive_fails_the_checksums(bundle: Path) -> None:
    run("sums", bundle.as_posix())
    archive = bundle / "images" / "opaa-backend-1.2.3.oci.tar"
    data = bytearray(archive.read_bytes())
    data[4096] ^= 0xFF
    archive.write_bytes(bytes(data))

    assert sha256sum_check(bundle) != 0


def test_pack_names_the_archive_after_the_directory(bundle: Path, tmp_path: Path) -> None:
    run("sums", bundle.as_posix())
    out = tmp_path / "out"

    result = run("pack", bundle.as_posix(), out.as_posix())

    assert result.returncode == 0, result.stderr
    archive = out / "opaa-offline-1.2.3.tar"
    assert result.stdout.strip().endswith("opaa-offline-1.2.3.tar")
    with tarfile.open(archive) as tar:
        names = tar.getnames()
    assert "opaa-offline-1.2.3/SHA256SUMS" in names
    assert "opaa-offline-1.2.3/SHA256SUMS.sigstore.json" in names
    assert all(name.startswith("opaa-offline-1.2.3") for name in names)
    sums = (out / "opaa-offline-1.2.3.tar.sha256").read_text(encoding="utf-8")
    assert listed_name(sums.strip()) == "opaa-offline-1.2.3.tar"


def test_split_cuts_an_archive_above_the_limit_into_parts_that_join_again(bundle: Path, tmp_path: Path) -> None:
    out = tmp_path / "out"
    archive = Path(run("pack", bundle.as_posix(), out.as_posix()).stdout.strip())
    whole = archive.read_bytes()

    result = run("split", archive.as_posix(), env={"OFFLINE_BUNDLE_MAX_BYTES": "4000"})

    assert result.returncode == 0, result.stderr
    assert not archive.exists()
    parts = sorted(out.glob("opaa-offline-1.2.3.tar.part-*"))
    assert [part.name[-2:] for part in parts] == [f"{index:02d}" for index in range(len(parts))]
    assert len(parts) >= 3
    assert all(part.stat().st_size <= 4000 for part in parts)
    assert b"".join(part.read_bytes() for part in parts) == whole
    assert listed_name((out / "opaa-offline-1.2.3.tar.sha256").read_text(encoding="utf-8").strip()) == archive.name

    joined = run("join", archive.as_posix())

    assert joined.returncode == 0, joined.stderr
    assert archive.read_bytes() == whole
    assert not list(out.glob("opaa-offline-1.2.3.tar.part-*"))
    assert subprocess.run(
        [BASH, "-c", "sha256sum -c --quiet opaa-offline-1.2.3.tar.sha256"], cwd=out,
    ).returncode == 0


def test_split_keeps_an_archive_within_the_limit_whole(bundle: Path, tmp_path: Path) -> None:
    out = tmp_path / "out"
    archive = Path(run("pack", bundle.as_posix(), out.as_posix()).stdout.strip())

    result = run("split", archive.as_posix())

    assert result.returncode == 0, result.stderr
    assert archive.exists()
    assert not list(out.glob("*.part-*"))


def test_join_without_archive_or_parts_fails(tmp_path: Path) -> None:
    result = run("join", (tmp_path / "opaa-offline-1.2.3.tar").as_posix())

    assert result.returncode == 1
    assert "neither" in result.stderr


def test_the_bundle_carries_the_ocr_and_sandbox_images_and_their_sboms() -> None:
    script = SCRIPT.read_text(encoding="utf-8")

    assert "for name in backend frontend ocr sandbox; do\n    source=" in script
    assert "for name in backend frontend ocr sandbox; do\n    sbom=" in script
    assert "for name in ocr sandbox; do\n    licenses=" in script
    assert 'licenses="$UPDATE_PACKAGE_DIR/opaa-$name-$version-lizenzen.md"' in script
    assert 'for name in "${images[@]}"; do' in script


def test_the_bundle_reads_a_private_package_with_the_token_of_its_job() -> None:
    collect = job("offline-bundle.yml", "collect")

    assert collect.index("skopeo login ghcr.io") < collect.index("offline_bundle.sh collect")
    assert "--pattern 'opaa-*-lizenzen.md'" in collect


def test_the_release_splits_the_bundle_after_attesting_it() -> None:
    attest = job("offline-bundle.yml", "attest")

    assert attest.index("id: archive") < attest.index("offline_bundle.sh split")
    assert "offline_bundle.sh join" not in attest


def test_the_default_limit_stays_below_two_gibibytes() -> None:
    limit = int(re.search(r"OFFLINE_BUNDLE_MAX_BYTES:-(\d+)", SCRIPT.read_text(encoding="utf-8")).group(1))

    assert limit < 2 * 1024**3


def job(workflow: str, name: str) -> str:
    text = (WORKFLOWS / workflow).read_text(encoding="utf-8")
    match = re.search(rf"^  {re.escape(name)}:\n(.*?)(?=^  [a-z][a-z-]*:\n|\Z)", text, re.M | re.S)
    assert match, f"job {name} missing in {workflow}"
    return match.group(1)


def test_the_release_carries_the_offline_bundle() -> None:
    bundle_job = job("publish-images.yml", "offline-bundle")
    assert "uses: ./.github/workflows/offline-bundle.yml" in bundle_job
    assert "if: startsWith(github.ref, 'refs/tags/v')" in bundle_job
    assert "update-package-from-run: true" in bundle_job
    assert re.search(r"needs: \[prepare, image-attestation, chart-attestation, update-package-attestation, image-sbom-attestation\]", bundle_job)

    release = job("publish-images.yml", "release")
    assert re.search(r"needs: \[.*\boffline-bundle\b.*\]", release)
    assert "name: offline-bundle" in release
    assert '"$RUNNER_TEMP"/offline-bundle/*' in release


def test_only_the_attest_job_holds_the_signing_token() -> None:
    collect = job("offline-bundle.yml", "collect")
    attest = job("offline-bundle.yml", "attest")

    assert "id-token" not in collect
    assert "id-token: write" in attest
    assert attest.count("uses: actions/attest@") == 2
    assert "offline_bundle.sh collect" not in attest


def test_the_instructions_pin_the_workflow_that_signs() -> None:
    readme = README.read_text(encoding="utf-8")

    assert "--signer-workflow @REPO@/.github/workflows/offline-bundle.yml" in readme
    assert "--source-ref refs/tags/v@VERSION@" in readme
    assert "--custom-trusted-root" in readme
    assert (WORKFLOWS / "offline-bundle.yml").is_file()


def test_the_release_notes_name_the_bundle_and_the_instructions(tmp_path: Path) -> None:
    notes = subprocess.run(
        [BASH, "deploy/helm/ci/release-notes.sh", "criew/opaa", "v1.2.4"],
        cwd=HERE.parents[1], capture_output=True, text=True, check=True,
        env={**os.environ, "UPGRADE_NOTES_DIR": tmp_path.as_posix()},
    ).stdout

    assert "`opaa-offline-1.2.4.tar`" in notes
    assert "images-und-laufzeit.md#installation-ohne-internetzugang" in notes


def test_on_a_tag_only_the_release_run_of_that_tag_signs_a_bundle() -> None:
    collect = job("offline-bundle.yml", "collect")
    guard = collect[collect.index("name: Aufrufer prüfen"):collect.index("actions/checkout@")]

    assert '"$GITHUB_REF_TYPE" == tag' in guard
    assert '"$GITHUB_REF_NAME" != "v$VERSION"' in guard
    assert '"$GITHUB_REPOSITORY/.github/workflows/publish-images.yml@"*' in guard
    assert collect.index("name: Aufrufer prüfen") < collect.index("offline_bundle.sh collect")
    assert "github.ref_type != 'tag'" in job("offline-bundle-probe.yml", "version")


def test_a_release_run_requires_both_sboms() -> None:
    assert "REQUIRE_SBOMS: ${{ inputs.update-package-from-run }}" in job("offline-bundle.yml", "collect")
    assert '"${REQUIRE_SBOMS:-true}" == true' in SCRIPT.read_text(encoding="utf-8")


def test_a_release_run_requires_both_image_attestations() -> None:
    assert ("REQUIRE_IMAGE_ATTESTATIONS: ${{ inputs.update-package-from-run }}"
            in job("offline-bundle.yml", "collect"))
    script = SCRIPT.read_text(encoding="utf-8")
    assert '"${REQUIRE_IMAGE_ATTESTATIONS:-true}" != true' in script
    assert 'attestation "oci://$IMAGE_PREFIX-$name:$version"' in script


BACKEND = "sha256:" + "1" * 64
FRONTEND = "sha256:" + "2" * 64
SANDBOX = "sandbox:\n  enabled: false\n  image:\n    repository: ghcr.io/criew/opaa-sandbox\n" \
    f"    digest: \"{'sha256:' + '4' * 64}\"\n  runTimeout: \"\"\n"


def chart_digests(bundle: Path, tmp_path: Path, backend: str, frontend: str,
                  sandbox: str = SANDBOX) -> subprocess.CompletedProcess:
    """Runs chart-digests with a helm stub whose chart values pin the given digests."""
    (bundle / "DIGESTS").write_text(
        f"ghcr.io/criew/opaa-backend:1.2.3@{BACKEND}\nghcr.io/criew/opaa-frontend:1.2.3@{FRONTEND}\n"
        f"ghcr.io/criew/opaa-sandbox:1.2.3@sha256:{'4' * 64}\n",
        encoding="utf-8")
    values = tmp_path / "values.yaml"
    values.write_text(
        "evaluationDatabase:\n  image:\n    digest: \"\"\n"
        + sandbox
        + f"backend:\n  image:\n    repository: ghcr.io/criew/opaa-backend\n    digest: \"{backend}\"\n"
        "  replicas: 1\n"
        f"frontend:\n  image:\n    tag: \"\"\n    digest: \"{frontend}\"\n",
        encoding="utf-8")
    stub = tmp_path / "bin"
    stub.mkdir(exist_ok=True)
    (stub / "helm").write_text(f"#!/usr/bin/env bash\ncat {values.as_posix()}\n", encoding="utf-8")
    (stub / "helm").chmod(0o755)
    return run("chart-digests", bundle.as_posix(),
               env={"PATH": f"{stub.as_posix()}:{os.environ['PATH']}"})


def test_the_chart_digests_match_the_bundled_images(bundle: Path, tmp_path: Path) -> None:
    result = chart_digests(bundle, tmp_path, BACKEND, FRONTEND)

    assert result.returncode == 0, result.stderr
    assert f"pins backend to {BACKEND}" in result.stdout
    assert f"pins frontend to {FRONTEND}" in result.stdout
    assert f"pins sandbox to sha256:{'4' * 64}" in result.stdout


def test_a_sandbox_digest_other_than_the_bundled_image_fails(bundle: Path, tmp_path: Path) -> None:
    result = chart_digests(bundle, tmp_path, BACKEND, FRONTEND,
                           SANDBOX.replace("4" * 64, "5" * 64))

    assert result.returncode == 1
    assert "The chart pins sandbox to" in result.stderr


def test_a_sandbox_image_given_as_plain_reference_pins_nothing(bundle: Path, tmp_path: Path) -> None:
    result = chart_digests(bundle, tmp_path, BACKEND, FRONTEND,
                           "sandbox:\n  image: registry.example/sandbox:1\n")

    assert result.returncode == 0, result.stderr
    assert "pins no digest for sandbox" in result.stdout


def test_a_chart_digest_other_than_the_bundled_image_fails(bundle: Path, tmp_path: Path) -> None:
    result = chart_digests(bundle, tmp_path, BACKEND, "sha256:" + "3" * 64)

    assert result.returncode == 1
    assert "The chart pins frontend to" in result.stderr


def test_a_chart_without_digests_installs_by_tag(bundle: Path, tmp_path: Path) -> None:
    result = chart_digests(bundle, tmp_path, "", "")

    assert result.returncode == 0, result.stderr
    assert "pins no digest for backend" in result.stdout
