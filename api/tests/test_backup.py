import sqlite3
import time
from pathlib import Path

import pytest

from tracker_api import auth
from tracker_api.backup import BackupThread, backup_once
from tracker_api.config import Config

from .conftest import START, Clock

DAY = 86_400


def test_writes_one_consistent_copy_per_day(
    config: Config, conn: sqlite3.Connection, clock: Clock
) -> None:
    conn.execute("INSERT INTO users (username, password_hash, created_at) VALUES ('a', 'h', 0)")
    first = backup_once(config.db_path, config.backup_dir, clock(), keep=7)
    assert first is not None and first.name == "fitness-20261023.db"
    assert backup_once(config.db_path, config.backup_dir, clock() + 3600, keep=7) is None
    copy = sqlite3.connect(first)
    assert copy.execute("SELECT username FROM users").fetchall() == [("a",)]
    assert copy.execute("PRAGMA integrity_check").fetchone() == ("ok",)
    copy.close()


def test_keeps_the_newest_copies(config: Config, conn: sqlite3.Connection) -> None:
    for d in range(10):
        backup_once(config.db_path, config.backup_dir, START + d * DAY, keep=7)
    names = sorted(p.name for p in config.backup_dir.iterdir())
    assert names[0] == "fitness-20261026.db" and names[-1] == "fitness-20261101.db"
    assert len(names) == 7


def test_replaces_a_partial_copy_left_by_a_crash(
    config: Config, conn: sqlite3.Connection, clock: Clock
) -> None:
    config.backup_dir.mkdir()
    (config.backup_dir / "fitness-20261023.partial").write_text("junk")
    written = backup_once(config.db_path, config.backup_dir, clock(), keep=7)
    assert written is not None and written.exists()
    assert not (config.backup_dir / "fitness-20261023.partial").exists()


def test_thread_backs_up_at_start_and_stops(config: Config, conn: sqlite3.Connection) -> None:
    thread = BackupThread(config, interval=60)
    thread.start()
    deadline = time.monotonic() + 5
    while not list(config.backup_dir.glob("*.db")) and time.monotonic() < deadline:
        time.sleep(0.01)
    thread.stop()
    assert not thread.is_alive()
    assert [p.name for p in config.backup_dir.glob("*.db")] == ["fitness-20261023.db"]


def test_thread_survives_a_failed_backup(tmp_path: Path, caplog: pytest.LogCaptureFixture) -> None:
    # The data dir is a file, so the backup dir cannot be created.
    blocker = tmp_path / "blocked"
    blocker.write_text("")
    config = Config(data_dir=blocker, public_origin="https://x.example", clock=Clock())
    thread = BackupThread(config, interval=0.01)
    thread.start()
    time.sleep(0.05)
    thread.stop()
    assert "backup failed" in caplog.text


def insert_guest(conn: sqlite3.Connection, name: str, until: int) -> None:
    conn.execute(
        "INSERT INTO users (username, password_hash, created_at, guest_until)"
        " VALUES (?, '!guest', 0, ?)",
        (name, until),
    )


def wait_for_copy(config: Config) -> None:
    deadline = time.monotonic() + 5
    while not list(config.backup_dir.glob("*.db")) and time.monotonic() < deadline:
        time.sleep(0.01)


def test_thread_deletes_ended_guests_before_its_copy(
    config: Config, conn: sqlite3.Connection, clock: Clock
) -> None:
    """docs/api.md §4: the hourly pass deletes ended guests, so the day's copy holds none."""
    insert_guest(conn, "guest-ended", clock.now)
    insert_guest(conn, "guest-live", clock.now + 1)
    conn.execute("INSERT INTO users (username, password_hash, created_at) VALUES ('m', 'h', 0)")
    thread = BackupThread(config, interval=60)
    thread.start()
    wait_for_copy(config)
    thread.stop()
    names = {r[0] for r in conn.execute("SELECT username FROM users")}
    assert names == {"guest-live", "m"}
    (copy_path,) = config.backup_dir.glob("*.db")
    copy = sqlite3.connect(copy_path)
    assert {r[0] for r in copy.execute("SELECT username FROM users")} == names
    copy.close()


def test_a_failed_sweep_does_not_stop_the_backup(
    config: Config,
    conn: sqlite3.Connection,
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
) -> None:
    def broken(*_: object) -> int:
        raise sqlite3.OperationalError("database is locked")

    monkeypatch.setattr(auth, "delete_guests", broken)
    thread = BackupThread(config, interval=60)
    thread.start()
    wait_for_copy(config)
    thread.stop()
    assert [p.name for p in config.backup_dir.glob("*.db")] == ["fitness-20261023.db"]
    assert "guest sweep failed" in caplog.text
