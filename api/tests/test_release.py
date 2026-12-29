"""How a commit's images become `latest`, which production pulls (docs/deployment.md §3): the order
of docker.yml's jobs, and scripts/move-latest.sh, run on a real history with a stand-in for
`docker`."""

import json
import os
import re
import subprocess
from dataclasses import dataclass
from pathlib import Path

import pytest

ROOT = Path(__file__).parents[2]
API = "ghcr.io/johnmathews/tracker-api"
WEB = "ghcr.io/johnmathews/tracker"

#: Answers `inspect` from $LIVE, a JSON object of image to commit, and writes down every `create`.
FAKE_DOCKER = """#!/usr/bin/env python3
import json, os, sys
args = sys.argv[1:]
assert args[:2] == ["buildx", "imagetools"], args
if args[2] == "inspect":
    commit = json.loads(os.environ["LIVE"]).get(args[3])
    if commit is None:
        sys.exit("not found")
    image = {"config": {"Labels": {"org.opencontainers.image.revision": commit}}}
    print(json.dumps({"linux/amd64": image, "linux/arm64": image}))
else:
    assert args[2] == "create", args
    with open(os.environ["MOVED"], "a") as f:
        f.write(" ".join(args[3:]) + "\\n")
"""


def job(name: str) -> str:
    """One job of docker.yml, as text and without its comments."""
    text = (ROOT / ".github/workflows/docker.yml").read_text()
    found = re.search(rf"^  {name}:\n((?:(?:    .*|  #.*)?\n)+)", text, re.MULTILINE)
    assert found is not None, f"docker.yml has no job {name}"
    return re.sub(r"^ *#.*\n", "", found.group(1), flags=re.MULTILINE)


def test_nothing_is_latest_until_both_images_have_started() -> None:
    """An image that builds and doesn't start must never reach production."""
    assert "latest" not in job("publish").replace("ubuntu-latest", "").replace("latest=false", "")
    assert "needs: publish\n" in job("start")
    assert "scripts/compose-smoke.sh" in job("start")
    assert "needs: [publish, start]\n" in job("latest")
    assert "scripts/move-latest.sh" in job("latest")


@dataclass
class Release:
    repo: Path
    old: str
    middle: str
    new: str
    aside: str

    def move(self, sha: str, live: dict[str, str]) -> tuple[int, list[str]]:
        """The script's exit code, and the tags it moved, in order."""
        moved = self.repo / "moved"
        done = subprocess.run(  # noqa: S603
            ["bash", str(ROOT / "scripts/move-latest.sh"), sha],  # noqa: S607
            cwd=self.repo,
            env={
                **os.environ,
                "PATH": f"{self.repo / 'bin'}:{os.environ['PATH']}",
                "LIVE": json.dumps({f"{image}:latest": commit for image, commit in live.items()}),
                "MOVED": str(moved),
            },
            capture_output=True,
            text=True,
        )
        return done.returncode, moved.read_text().splitlines() if moved.exists() else []


def tags(sha: str) -> list[str]:
    """What moving both images to a commit asks for: the API, then the web app."""
    return [f"-t {image}:latest {image}:sha-{sha[:7]}" for image in (API, WEB)]


@pytest.fixture
def release(tmp_path: Path) -> Release:
    def git(*args: str) -> str:
        who = ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false"]
        return subprocess.run(  # noqa: S603
            ["git", *who, *args],  # noqa: S607
            cwd=tmp_path,
            check=True,
            capture_output=True,
            text=True,
        ).stdout.strip()

    def commit(message: str) -> str:
        git("commit", "--allow-empty", "-m", message)
        return git("rev-parse", "HEAD")

    git("init", "-b", "main")
    old, middle, new = commit("old"), commit("middle"), commit("new")
    git("checkout", "-b", "aside", old)
    docker = tmp_path / "bin" / "docker"
    docker.parent.mkdir()
    docker.write_text(FAKE_DOCKER)
    docker.chmod(0o755)
    return Release(tmp_path, old, middle, new, commit("aside"))


def test_a_newer_commit_moves_both_the_api_first(release: Release) -> None:
    assert release.move(release.new, {API: release.old, WEB: release.old}) == (
        0,
        tags(release.new),
    )


def test_an_older_commit_moves_nothing(release: Release) -> None:
    """Two pushes whose CI ends out of order, or an old run started again."""
    assert release.move(release.old, {API: release.new, WEB: release.new}) == (0, [])


def test_a_run_that_stopped_half_way_can_run_again(release: Release) -> None:
    """The API moved and the web app didn't: the same commit again brings both together."""
    assert release.move(release.new, {API: release.new, WEB: release.old}) == (
        0,
        tags(release.new),
    )


def test_neither_moves_when_one_is_already_newer(release: Release) -> None:
    assert release.move(release.middle, {API: release.old, WEB: release.new}) == (0, [])


@pytest.mark.parametrize("known", ["aside", "nothing"])
def test_it_fails_when_it_cannot_tell(release: Release, known: str) -> None:
    """`latest` from outside main's history, or one that can't be read, is for a person to look
    at."""
    live = {API: release.old} | ({WEB: release.aside} if known == "aside" else {})
    code, moved = release.move(release.new, live)
    assert code != 0
    assert moved == []
