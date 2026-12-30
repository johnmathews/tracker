"""The turns a request takes when its body or its answer can take much memory (docs/api.md §3): one
large body at a time, one such answer at a time, and how many may wait."""

import asyncio
import gc
import json
from collections import Counter
from collections.abc import AsyncIterator, Callable
from contextlib import AbstractAsyncContextManager, AsyncExitStack, asynccontextmanager
from dataclasses import dataclass
from weakref import WeakValueDictionary

from fastapi import Response
from fastapi.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send
from starlette.types import Message as AsgiMessage

from .mcp_tools import TrackerAccess

#: A body over this is parsed and handled one at a time, so the memory they take doesn't add up.
LARGE_BODY = 32 << 10


#: The most large answers one account waits for at once, the one being made included.
#: A week with several programmes reads each run at once, and an agent marks a day's items at once.
MAX_PLACES = 12
#: The most all accounts wait for together. The server takes 40 requests at once (api/Dockerfile),
#: so the rest is for requests that take little. Page loads are counted apart: programmes that
#: wait never keep a page from loading.
MAX_SUMS = 20
MAX_READS = 15


class Busy(Exception):
    """The account waits for MAX_PLACES large answers already, or everybody for MAX_SUMS or
    MAX_READS. The 503 has no error code, which the app reads as offline."""


def busy_response() -> Response:
    return Response("busy", 503, {"Retry-After": "5"}, media_type="text/plain")


AGENT_BUSY = "the server is busy, so nothing was done. Send this call again in a few seconds."


def agent_busy(body: bytes) -> Response:
    """Busy for an agent's call. An MCP client shows a JSON-RPC error's words and hides a 503's,
    so a call with an id gets the error. A large body isn't parsed here: no turn is held."""
    try:
        sent = json.loads(body) if len(body) <= LARGE_BODY else None
    except ValueError:
        sent = None
    call_id = sent.get("id") if isinstance(sent, dict) else None
    if not isinstance(call_id, str | int):
        return busy_response()
    error = {"code": -32000, "message": AGENT_BUSY}
    return JSONResponse({"jsonrpc": "2.0", "id": call_id, "error": error})


class AgentCalls:
    """Takes the turns an agent's call needs, as a route does: `turn` for a large body, its
    account's `place`, then `one_sum`. The SDK calls it once the token is checked and the whole
    body has been read, so nobody holds a turn while sending one. An answer is one JSON message,
    made before any of it is sent, so `turn` and `one_sum` go back then."""

    def __init__(
        self,
        app: ASGIApp,
        turn: Callable[[int], AbstractAsyncContextManager[None]],
        place: Callable[[int], AbstractAsyncContextManager[None]],
        one_sum: asyncio.Semaphore,
    ) -> None:
        self.app = app
        self.turn = turn
        self.place = place
        self.one_sum = one_sum

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        first: AsgiMessage | None = await receive()

        async def replay() -> AsgiMessage:
            nonlocal first
            if first is None:
                return await receive()
            message, first = first, None
            return message

        async def answer(message: AsgiMessage) -> None:
            await turns.aclose()
            await send(message)

        assert first is not None
        body, access = first.get("body", b""), scope["user"].access_token
        assert isinstance(access, TrackerAccess)
        try:
            async with AsyncExitStack() as kept, AsyncExitStack() as turns:
                await turns.enter_async_context(self.turn(len(body)))
                await kept.enter_async_context(self.place(access.user.user_id))
                await turns.enter_async_context(self.one_sum)
                await self.app(scope, replay, answer)
        except Busy:
            await agent_busy(body)(scope, receive, send)


@dataclass(frozen=True)
class Queues:
    """One server's turns. The order is always `turn`, `place`, then `one_sum` or `one_read`."""

    turn: Callable[[int], AbstractAsyncContextManager[None]]
    place: Callable[..., AbstractAsyncContextManager[None]]
    imports: asyncio.Semaphore
    one_sum: asyncio.Semaphore
    one_read: asyncio.Semaphore


def open_queues() -> Queues:
    one_large = asyncio.Semaphore(1)
    imports = asyncio.Semaphore(1)
    one_sum = asyncio.Semaphore(1)
    one_read = asyncio.Semaphore(1)
    own_places: WeakValueDictionary[int, asyncio.Semaphore] = WeakValueDictionary()
    #: How many of its MAX_PLACES each account has taken.
    places: Counter[int] = Counter()
    #: How many page loads (True) and other large answers (False) everybody has waiting.
    waiting: Counter[bool] = Counter()

    @asynccontextmanager
    async def turn(size: int) -> AsyncIterator[None]:
        """Held while a body is parsed and its write runs. One over LARGE_BODY waits for the one
        before. A refused request's exception keeps its parsed body until a garbage collection, so
        what the last one left goes first."""
        if size <= LARGE_BODY:
            yield
            return
        async with one_large:
            gc.collect()
            yield

    @asynccontextmanager
    async def place(user_id: int, *, reads: bool = False) -> AsyncIterator[None]:
        """An account's place in the queue for an answer that can take much memory: a programme's
        weeks, a Work chart, an import, an account's whole data. Held until the answer is sent, so
        an account has one such answer in memory at a time. Raises Busy past MAX_PLACES, or past
        everybody's MAX_SUMS, or MAX_READS for a page load (`reads`).

        The order is always `turn`, `place`, then `one_sum` or `one_read`, so no two requests wait
        for each other."""
        most = MAX_READS if reads else MAX_SUMS
        if places[user_id] >= MAX_PLACES or waiting[reads] >= most:
            raise Busy
        places[user_id] += 1
        waiting[reads] += 1
        try:
            async with own_places.setdefault(user_id, asyncio.Semaphore(1)):
                yield
        finally:
            waiting[reads] -= 1
            places[user_id] -= 1
            if not places[user_id]:
                del places[user_id]

    return Queues(turn, place, imports, one_sum, one_read)
