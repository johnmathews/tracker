import shutil
import sqlite3
import subprocess
import sys
import time
from contextlib import closing
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from tracker_api import backup, db, logins, oauth
from tracker_api.app import create_app
from tracker_api.backup import BackupThread, backup_once, migrate_with_copy
from tracker_api.config import Config

from .conftest import START, Clock
from .test_oauth import StubFetch, connect_claude, make_user, refresh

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


def test_a_copy_cut_short_is_never_taken_for_the_day_s_copy(
    config: Config, conn: sqlite3.Connection, clock: Clock, monkeypatch: pytest.MonkeyPatch
) -> None:
    """It stays under another name, so the next pass still writes the day's copy."""
    conn.execute("INSERT INTO users (username, password_hash, created_at) VALUES ('a', 'h', 0)")
    real = sqlite3.connect

    def cut_short(path: Path) -> sqlite3.Connection:
        c = real(path)
        config.backup_dir.mkdir(exist_ok=True)
        # Stops the copy once its file has something in it, as a full disk or a kill would.
        c.set_progress_handler(
            lambda: int(any(p.stat().st_size for p in config.backup_dir.iterdir())), 1
        )
        return c

    with monkeypatch.context() as patch:
        patch.setattr(sqlite3, "connect", cut_short)
        with pytest.raises(sqlite3.OperationalError, match="interrupted"):
            backup_once(config.db_path, config.backup_dir, clock(), keep=7)
    assert list(config.backup_dir.iterdir()) != []  # part of a copy is there
    assert list(config.backup_dir.glob("*.db")) == []
    written = backup_once(config.db_path, config.backup_dir, clock(), keep=7)
    assert written is not None
    copy = sqlite3.connect(written)
    assert copy.execute("SELECT username FROM users").fetchall() == [("a",)]
    copy.close()


def test_thread_backs_up_at_start_and_stops(
    config: Config, conn: sqlite3.Connection, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.set_level("INFO", logger="tracker_api")
    thread = BackupThread(config, interval=60)
    thread.start()
    deadline = time.monotonic() + 5
    while not list(config.backup_dir.glob("*.db")) and time.monotonic() < deadline:
        time.sleep(0.01)
    thread.stop()
    assert not thread.is_alive()
    assert [p.name for p in config.backup_dir.glob("*.db")] == ["fitness-20261023.db"]
    # Grafana's alert looks for these words (docs/deployment.md §4.2): change both, or neither.
    assert caplog.messages == ["backup written: fitness-20261023.db"]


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


def test_thread_goes_on_backing_up_and_sweeping(
    config: Config, conn: sqlite3.Connection, clock: Clock
) -> None:
    thread = BackupThread(config, interval=0.01)
    thread.start()
    wait_for_copy(config)
    insert_guest(conn, "guest-ended", clock.now + DAY)
    clock.advance(DAY)
    second = config.backup_dir / "fitness-20261024.db"
    deadline = time.monotonic() + 5
    while not second.exists() and time.monotonic() < deadline:
        time.sleep(0.01)
    thread.stop()
    assert second.exists()
    assert conn.execute("SELECT count(*) FROM users").fetchone()[0] == 0


def test_thread_clears_what_oauth_no_longer_needs_before_its_copy(
    config: Config, conn: sqlite3.Connection, clock: Clock
) -> None:
    """A replaced token's sealed pair is for 60 seconds, so the day's copy doesn't hold it."""
    resolver = oauth.ClientResolver(["claude.ai"], clock, StubFetch())
    first = connect_claude(conn, config, resolver, make_user(conn, config))
    second = refresh(conn, config, first.refresh_token)
    clock.advance(oauth.GRACE_SECONDS + 1)
    thread = BackupThread(config, interval=60)
    thread.start()
    wait_for_copy(config)
    thread.stop()
    (copy_path,) = config.backup_dir.glob("*.db")
    copy = sqlite3.connect(copy_path)
    assert copy.execute("SELECT grace_pair, prev_refresh_hash FROM oauth_grants").fetchall() == [
        (None, None)
    ]
    copy.close()
    assert refresh(conn, config, second.refresh_token)  # the connection goes on


def test_a_failed_sweep_does_not_stop_the_backup(
    config: Config,
    conn: sqlite3.Connection,
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
) -> None:
    def broken(*_: object) -> int:
        raise sqlite3.OperationalError("database is locked")

    monkeypatch.setattr(logins, "delete_guests", broken)
    thread = BackupThread(config, interval=60)
    thread.start()
    wait_for_copy(config)
    thread.stop()
    assert [p.name for p in config.backup_dir.glob("*.db")] == ["fitness-20261023.db"]
    assert "sweep failed" in caplog.text


def old_database(config: Config, monkeypatch: pytest.MonkeyPatch, behind: int = 1) -> int:
    """A database `behind` steps before the newest version, with one account; gives its version."""
    version = len(db.MIGRATIONS) - behind
    with monkeypatch.context() as patch:
        patch.setattr(db, "MIGRATIONS", db.MIGRATIONS[:version])
        conn = db.connect(config.db_path)
        db.migrate(conn)
    conn.execute("INSERT INTO users (username, password_hash, created_at) VALUES ('a', 'h', 0)")
    conn.close()
    return version


def version_of(path: Path) -> int:
    conn = sqlite3.connect(path)
    version: int = conn.execute("PRAGMA user_version").fetchone()[0]
    conn.close()
    return version


def test_startup_copies_the_database_before_it_migrates(
    config: Config, monkeypatch: pytest.MonkeyPatch
) -> None:
    version = old_database(config, monkeypatch)
    with TestClient(create_app(config, run_backups=False)):
        pass
    assert version_of(config.db_path) == len(db.MIGRATIONS)
    (copy_path,) = config.backup_dir.iterdir()
    assert copy_path.name == f"before-migration-20261023-v{version}.db"
    assert version_of(copy_path) == version
    copy = sqlite3.connect(copy_path)
    assert copy.execute("SELECT username FROM users").fetchall() == [("a",)]
    assert copy.execute("PRAGMA integrity_check").fetchone() == ("ok",)
    copy.close()


def test_no_copy_when_no_migration_is_pending(config: Config) -> None:
    """Neither a new database, which holds nothing yet, nor one already at the newest version."""
    for _ in range(2):
        with TestClient(create_app(config, run_backups=False)):
            pass
    assert version_of(config.db_path) == len(db.MIGRATIONS)
    assert not config.backup_dir.exists()


def test_a_migration_waits_for_its_copy(config: Config, monkeypatch: pytest.MonkeyPatch) -> None:
    """With no copy to go back to, the database stays as it was."""
    version = old_database(config, monkeypatch)
    config.backup_dir.write_text("a file where the folder goes")
    with closing(db.connect(config.db_path)) as conn, pytest.raises(OSError):
        migrate_with_copy(conn, config)
    assert version_of(config.db_path) == version


def test_nothing_else_writes_during_the_copy(
    config: Config, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A `tracker-admin` starting at the same moment can't migrate before the copy is made."""
    old_database(config, monkeypatch)
    write_copy = backup._write_copy
    refused = []

    def copy_while_another_writes(db_path: Path, target: Path) -> None:
        with closing(sqlite3.connect(db_path, timeout=0)) as other:
            try:
                other.execute("BEGIN IMMEDIATE")
            except sqlite3.OperationalError as e:
                refused.append(str(e))
        write_copy(db_path, target)

    monkeypatch.setattr(backup, "_write_copy", copy_while_another_writes)
    with closing(db.connect(config.db_path)) as conn:
        migrate_with_copy(conn, config)
    assert refused == ["database is locked"]


def test_each_start_replaces_its_own_copy_only(
    config: Config, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A step that fails restarts the API again and again: one copy per version it stops at."""
    old_database(config, monkeypatch, behind=2)
    steps = list(db.MIGRATIONS)
    monkeypatch.setattr(db, "MIGRATIONS", [*steps[:-1], "SELECT * FROM no_such_table"])
    for _ in range(3):
        with closing(db.connect(config.db_path)) as conn, pytest.raises(sqlite3.OperationalError):
            migrate_with_copy(conn, config)
    assert sorted(p.name for p in config.backup_dir.iterdir()) == [
        f"before-migration-20261023-v{len(steps) - 2}.db",
        f"before-migration-20261023-v{len(steps) - 1}.db",
    ]


def test_copies_before_a_migration_go_after_the_same_days(
    config: Config, monkeypatch: pytest.MonkeyPatch, clock: Clock
) -> None:
    """A deleted person's data leaves these copies when it leaves the daily ones (docs/api.md §7),
    and they never push a daily copy out."""
    version = old_database(config, monkeypatch)
    with closing(db.connect(config.db_path)) as conn:
        migrate_with_copy(conn, config)
    before = config.backup_dir / f"before-migration-20261023-v{version}.db"
    for d in range(7):
        backup_once(config.db_path, config.backup_dir, START + d * DAY, keep=7)
    assert before.exists()
    assert len(list(config.backup_dir.glob("fitness-*.db"))) == 7
    backup_once(config.db_path, config.backup_dir, START + 7 * DAY, keep=7)
    assert not before.exists()
    assert len(list(config.backup_dir.glob("fitness-*.db"))) == 7


#: Adds accounts and dies as a killed container does: what it wrote is still in `fitness.db-wal`.
KILLED_WRITER = """
import os, sqlite3, sys
conn = sqlite3.connect(sys.argv[1], autocommit=True)
conn.execute("PRAGMA wal_autocheckpoint = 0")
for i in range(500):
    conn.execute("INSERT INTO users (username, password_hash, created_at) VALUES (?, 'h', 0)", (i,))
os._exit(9)
"""


def test_a_backup_restores_after_a_crash(config: Config, monkeypatch: pytest.MonkeyPatch) -> None:
    """The restore steps of docs/deployment.md §4.1, from a copy one version old: the API starts on
    it, and brings it to the newest version."""
    old_database(config, monkeypatch)
    backup_copy = backup_once(config.db_path, config.backup_dir, config.clock(), keep=7)
    assert backup_copy is not None
    subprocess.run([sys.executable, "-c", KILLED_WRITER, str(config.db_path)])  # noqa: S603
    left = sorted(config.data_dir.glob("fitness.db*"))
    assert [p.name for p in left] == ["fitness.db", "fitness.db-shm", "fitness.db-wal"]

    aside = config.data_dir / "aside"
    aside.mkdir()
    for path in left:
        path.rename(aside / path.name)
    shutil.copy(backup_copy, config.db_path)

    app = create_app(config, run_backups=False)
    with TestClient(app) as client:
        assert client.get("/api/healthz").json() == {"ok": True}
    assert version_of(config.db_path) == len(db.MIGRATIONS)
    with closing(sqlite3.connect(config.db_path)) as conn:
        assert conn.execute("SELECT username FROM users").fetchall() == [("a",)]
        assert conn.execute("PRAGMA integrity_check").fetchone() == ("ok",)
