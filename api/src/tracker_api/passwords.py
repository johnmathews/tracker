"""Hashing passwords one at a time, and the short queue in front of it (docs/api.md §4)."""

import secrets
import threading
from collections.abc import Iterator
from contextlib import contextmanager

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError

from .clients import CLIENT, Client
from .identity import AuthError

#: argon2id at argon2-cffi's defaults (RFC 9106 low-memory: 64 MiB, 3 passes, parallelism 4).
DEFAULT_HASHER = PasswordHasher()
HASHER = DEFAULT_HASHER
# One hash at a time: each takes 64 MiB, and the container's memory limit is sized for one.
_HASHING = threading.Semaphore(1)
# Logins wait for the hasher on a worker thread. Bounding the queue and the wait keeps a flood of
# logins from occupying every thread the API has; the excess gets 503 `busy` instead.
MAX_WAITING = 8
HASH_WAIT = 5.0
_WAITING = threading.BoundedSemaphore(MAX_WAITING)
# Clients that hold a place in the hasher queue now. A vouched client holds at most one, so one
# address cannot fill the queue and turn everyone else's sign-in away.
_QUEUED: set[str] = set()
_QUEUED_LOCK = threading.Lock()


@contextmanager
def _one_place(client: Client | None) -> Iterator[None]:
    """Hold the vouched client's one place in the queue, or raise AuthError `busy`."""
    if client is None or not client.vouched:
        yield
        return
    with _QUEUED_LOCK:
        if client.key in _QUEUED:
            raise AuthError("busy", retry_after=1)
        _QUEUED.add(client.key)
    try:
        yield
    finally:
        with _QUEUED_LOCK:
            _QUEUED.discard(client.key)


@contextmanager
def _hashing() -> Iterator[None]:
    """Hold the hasher, or raise AuthError `busy` when the client already has a place in the
    queue, the queue is full or the wait too long."""
    with _one_place(CLIENT.get()):
        if not _WAITING.acquire(blocking=False):
            raise AuthError("busy", retry_after=1)
        try:
            if not _HASHING.acquire(timeout=HASH_WAIT):
                raise AuthError("busy", retry_after=1)
            try:
                yield
            finally:
                _HASHING.release()
        finally:
            _WAITING.release()


def hash_password(password: str) -> str:
    with _hashing():
        return HASHER.hash(password)


def verify_password(password_hash: str, password: str) -> bool:
    with _hashing():
        try:
            return HASHER.verify(password_hash, password)
        except (VerificationError, InvalidHashError):
            return False


_dummy_hash: str | None = None


def dummy_hash() -> str:
    """A real hash to verify against for unknown users, so they cost the same time."""
    global _dummy_hash
    if _dummy_hash is None:
        _dummy_hash = hash_password(secrets.token_urlsafe(16))
    return _dummy_hash
