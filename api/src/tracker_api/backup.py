"""The `VACUUM INTO` copies of the database, one a day and one before a migration (docs/api.md §7),
and the hourly sweep of ended guests (§4) and OAuth rows (§3.3) that runs before the daily one."""

import logging
import sqlite3
import threading
from datetime import UTC, datetime, timedelta
from pathlib import Path

from . import db, logins, oauth
from .config import Config
from .db import connect, transaction

log = logging.getLogger(__name__)
PREFIX = "fitness-"
#: Apart from PREFIX, so a copy made before a migration never counts as one of the daily ones.
MIGRATION_PREFIX = "before-migration-"
#: How long the app's shutdown waits for a running backup or sweep, in seconds. With uvicorn's
#: graceful limit it must end inside Docker's 10 s before SIGKILL (tests/test_image.py).
STOP_WAIT = 5


def _day(at: datetime) -> str:
    return at.strftime("%Y%m%d")


def _write_copy(db_path: Path, target: Path) -> None:
    """A consistent, compacted copy at `target`, there only once it is whole."""
    target.parent.mkdir(parents=True, exist_ok=True)
    partial = target.with_suffix(".partial")
    partial.unlink(missing_ok=True)  # a crash mid-copy leaves one behind
    conn = sqlite3.connect(db_path)
    try:
        # VACUUM INTO gives a consistent copy even while the API is writing.
        conn.execute("VACUUM INTO ?", (str(partial),))
    finally:
        conn.close()
    partial.replace(target)


def migrate_with_copy(conn: sqlite3.Connection, config: Config) -> None:
    """`db.migrate`, after a copy of the database when a step is pending and it holds anything.

    A step that fails rolls back, but one that succeeds and writes wrong data does not, and the
    newest daily copy may be a day old. No copy, no migration: a failure to write it goes up, and
    the database stays as it was. The name holds the version, so an API that restarts on a failing
    step writes the same file again, not one more each time."""
    # The write lock is held for the copy, so a `tracker-admin` starting now can't migrate first.
    # The copy reads through a connection of its own, since VACUUM can't run in a transaction.
    with transaction(conn):
        version: int = conn.execute("PRAGMA user_version").fetchone()[0]
        if 0 < version < len(db.MIGRATIONS):
            day = _day(datetime.fromtimestamp(config.clock(), UTC))
            target = config.backup_dir / f"{MIGRATION_PREFIX}{day}-v{version}.db"
            _write_copy(config.db_path, target)
            log.info("copy before migrating from version %d: %s", version, target.name)
    db.migrate(conn)


def backup_once(db_path: Path, backup_dir: Path, now: int, keep: int) -> Path | None:
    """Write today's copy unless it exists, then keep the newest `keep`, and the copies made before
    a migration for `keep` days; returns the new file."""
    today = datetime.fromtimestamp(now, UTC)
    target = backup_dir / f"{PREFIX}{_day(today)}.db"
    written = None
    if not target.exists():
        _write_copy(db_path, target)
        written = target
    for old in sorted(backup_dir.glob(f"{PREFIX}*.db"))[:-keep]:
        old.unlink()
    last = _day(today - timedelta(days=keep))
    for old in backup_dir.glob(f"{MIGRATION_PREFIX}*.db"):
        if old.name.removeprefix(MIGRATION_PREFIX)[: len(last)] <= last:
            old.unlink()
    return written


class BackupThread(threading.Thread):
    """Runs `backup_once` at start and then hourly, after a sweep of ended guests and
    OAuth rows; a copy is written once per UTC day."""

    def __init__(self, config: Config, interval: float = 3600) -> None:
        super().__init__(name="backup", daemon=True)
        self.config = config
        self.interval = interval
        self._stop_event = threading.Event()

    def sweep(self) -> None:
        """Delete ended guests (docs/api.md §4) and what OAuth no longer needs (§3.3), so the
        day's copy holds neither. A failure is logged and the backup still runs."""
        try:
            conn = connect(self.config.db_path)
            try:
                logins.delete_guests(conn, self.config, self.config.clock())
                oauth.sweep(conn, self.config)
            finally:
                conn.close()
        except Exception:
            log.exception("sweep failed")

    def run(self) -> None:
        while True:
            self.sweep()
            try:
                written = backup_once(
                    self.config.db_path,
                    self.config.backup_dir,
                    self.config.clock(),
                    self.config.backup_keep,
                )
                if written:
                    log.info("backup written: %s", written.name)
            except Exception:
                log.exception("backup failed")
            if self._stop_event.wait(self.interval):
                return

    def stop(self) -> None:
        self._stop_event.set()
        self.join(timeout=STOP_WAIT)
