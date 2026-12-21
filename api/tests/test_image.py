"""The API image's command (api/Dockerfile), which nothing else checks before a deploy."""

import json
import re
from pathlib import Path

from tracker_api.backup import STOP_WAIT

DOCKERFILE = Path(__file__).parents[1] / "Dockerfile"
#: Docker's default: `docker stop` sends SIGKILL this long after SIGTERM.
DOCKER_GRACE = 10


def command() -> list[str]:
    """The exec-form CMD, with its line continuations joined."""
    text = DOCKERFILE.read_text().replace("\\\n", " ")
    found = re.search(r"^CMD (\[.*\])$", text, re.MULTILINE)
    assert found is not None, "api/Dockerfile has no exec-form CMD"
    cmd: list[str] = json.loads(found.group(1))
    return cmd


def test_uvicorn_is_pid_1_so_it_gets_sigterm() -> None:
    """Exec form, with no shell in between, so `docker stop`'s SIGTERM reaches uvicorn."""
    assert command()[:3] == ["python", "-m", "uvicorn"]


def test_shutdown_ends_inside_dockers_grace_period() -> None:
    """uvicorn waits for open requests with no limit by default, and a client that stops reading
    an MCP response holds one open, so every deploy waited 10 s for SIGKILL (JOH-38). The limit
    plus the app's own shutdown must finish before Docker's SIGKILL."""
    cmd = command()
    assert "--timeout-graceful-shutdown" in cmd
    timeout = int(cmd[cmd.index("--timeout-graceful-shutdown") + 1])
    assert 0 < timeout <= 3
    assert timeout + STOP_WAIT < DOCKER_GRACE
