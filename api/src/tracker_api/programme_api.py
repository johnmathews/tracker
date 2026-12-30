"""The routes for programmes, their runs and the shared library
(docs/specs/2026-11-17-programmes.md §11.2)."""

import sqlite3
from typing import Annotated, Any

from fastapi import Depends, FastAPI, Response

from . import (
    identity,
    programme_library,
    run_changes,
    run_store,
    store,
)
from .edits import new_id
from .http_errors import ApiError, problems_json
from .programme import SCHEMA_PATH, ProgrammeError, ProgrammeInvalid
from .routing import Routing


def register(app: FastAPI, routing: Routing) -> None:
    """Add the programme routes to the API."""
    config = routing.config
    now = routing.now
    Conn = Annotated[sqlite3.Connection, Depends(routing.conn)]
    User = Annotated[identity.SessionUser, Depends(routing.user)]
    Body = Annotated[dict[str, Any], Depends(routing.body, scope="function")]
    SumTurn = Annotated[None, Depends(routing.sum_turn, scope="function")]

    # --- the programme library (docs/specs/2026-11-17-programmes.md §3.4, §11.2) ----------------

    schema = SCHEMA_PATH.read_bytes()

    @app.get("/api/programme.schema.json")
    def programme_schema() -> Response:
        """The format's JSON Schema, the committed file. Public: an agent reads the format
        before it has a token."""
        return Response(schema, media_type="application/schema+json")

    @app.get("/api/programmes")
    def programmes(user: User, conn: Conn) -> dict[str, Any]:
        """The library, the programme changed last first, without the documents. For an admin,
        each summary carries `shared`: the shared programme it was published as, `{id,
        updatedAt}`, or null. Nobody else's summaries carry the field."""
        summaries = programme_library.list_programmes(conn, user.id)
        if not user.admin:
            return {"programmes": summaries}
        refs = programme_library.shared_refs(conn, user.id)
        return {"programmes": [{**s, "shared": refs.get(s["id"])} for s in summaries]}

    @app.post("/api/programmes", status_code=201)
    def add_programme(body: Body, user: User, conn: Conn) -> programme_library.ProgrammeRecord:
        """`{doc}` → the stored programme with a new id, at rev 1. A document with problems gets
        400 `invalid` with every one in `errors` and is not stored; one over the size cap 413
        `too-large`; past the library's cap 409 `too-many`; past the account's quota 413
        `quota`."""
        return programme_library.add_programme(
            conn,
            user.id,
            body.get("doc"),
            config.clock(),
            quota=config.user_quota_bytes,
            make_id=new_id,
        )

    @app.post("/api/programmes/validate")
    def validate_programme(body: Body, user: User) -> dict[str, list[dict[str, str]]]:
        """`{doc}` → `{errors}`, every problem an add would refuse it for ([] for none). Stores
        nothing."""
        return {"errors": problems_json(programme_library.programme_problems(body.get("doc")))}

    @app.post("/api/programmes/draft")
    def draft_programme(body: Body, user: User, _: SumTurn) -> dict[str, Any]:
        """`{doc}` → `{errors, plan}`: validate's errors, and the weeks a start today would write
        at the document's own values, as the shared preview's `plan`. A cell over a week limit
        carries `limits`; any other problem makes `plan` null. Stores nothing (builder spec S1,
        S2)."""
        errors, plan = run_changes.draft_programme(body.get("doc"), when=now())
        return {"errors": problems_json(errors), "plan": plan}

    @app.get("/api/programmes/{programme_id}")
    def programme(programme_id: str, user: User, conn: Conn) -> programme_library.ProgrammeRecord:
        found = programme_library.load_programme(conn, user.id, programme_id)
        if found is None:
            raise ApiError(404, "not-found")
        return found

    @app.put("/api/programmes/{programme_id}")
    def replace_programme(
        programme_id: str, body: Body, user: User, conn: Conn
    ) -> programme_library.ProgrammeRecord:
        """`{doc, rev}` → the programme at its next rev. The document's problems come before
        the revision: a stale `rev` gets 409 `{"error": "conflict", "programme": p, "rev": n}`
        with the server's copy, unless that copy already holds the document sent."""
        rev = body.get("rev")
        if type(rev) is not int or rev < 0:
            raise ApiError(400, "invalid")
        result = programme_library.replace_programme(
            conn,
            user.id,
            programme_id,
            body.get("doc"),
            rev,
            config.clock(),
            quota=config.user_quota_bytes,
        )
        if result is None:
            raise ApiError(404, "not-found")
        if isinstance(result, programme_library.ProgrammeConflict):
            raise ApiError(409, "conflict", programme=result.programme, rev=result.programme["rev"])
        return result.programme

    @app.delete("/api/programmes/{programme_id}", status_code=204)
    def delete_programme(programme_id: str, user: User, conn: Conn) -> None:
        """Runs started from it keep their own copy."""
        if not programme_library.delete_programme(conn, user.id, programme_id):
            raise ApiError(404, "not-found")

    # --- programme runs (docs/specs/2026-11-17-programmes.md §4 to §8, §11.2) --------------------

    def preview_flag(body: dict[str, Any]) -> bool:
        flag = body.get("preview", True)
        if not isinstance(flag, bool):
            raise ProgrammeInvalid([ProgrammeError("preview", "give true or false.")])
        return flag

    @app.post("/api/programmes/{programme_id}/preview")
    def preview_programme(
        programme_id: str, body: Body, user: User, conn: Conn, _: SumTurn
    ) -> dict[str, Any]:
        """`{params?, start?}` → what starting it would write, writing nothing: `{start, end,
        weeks, params, endsShort, grid}`. Problems as a start's."""
        found = run_changes.preview_programme(
            conn,
            user.id,
            programme_id,
            start=body.get("start"),
            params=body.get("params"),
            when=now(),
        )
        if found is None:
            raise ApiError(404, "not-found")
        return found

    @app.post("/api/programmes/{programme_id}/start", status_code=201)
    def start_programme(
        programme_id: str, body: Body, user: User, conn: Conn, _: SumTurn
    ) -> dict[str, Any]:
        """`{params?, start?, name?}` → 201 `{tracker, run}`: a new tracker of the programme's
        kind, its run and every week written. The start is today or later (today without it),
        the name the programme's without one. Problems get 400 `invalid` with every one in
        `errors`; past the tracker cap 409 `too-many`; past the quota 413 `quota`."""
        started = run_changes.start_programme(
            conn,
            user.id,
            programme_id,
            start=body.get("start"),
            params=body.get("params"),
            name=body.get("name"),
            when=now(),
            quota=config.user_quota_bytes,
            make_id=new_id,
        )
        if started is None:
            raise ApiError(404, "not-found")
        return {"tracker": started.tracker, "run": started.run}

    @app.get("/api/runs/{tracker_id}")
    def read_run(tracker_id: str, user: User, conn: Conn, _: SumTurn) -> dict[str, Any]:
        """The run: its state, clocks, log, what ends short, and the grid. 404 for a tracker
        that isn't a programme tracker of the account."""
        found = run_store.read_run(conn, user.id, tracker_id, now())
        if found is None:
            raise ApiError(404, "not-found")
        return found

    @app.post("/api/runs/{tracker_id}/changes")
    def change_run(
        tracker_id: str, body: Body, user: User, conn: Conn, _: SumTurn
    ) -> dict[str, Any]:
        """`{change, from, reason?, preview?, rev?}` (§7.3). A preview (the default) writes
        nothing and returns `{preview: true, rev, change, cells, blocking, endsShort, undoes,
        deletes, grid}`. `preview: false` with the preview's `rev` applies it and returns
        `{preview: false, change, run}`. A stale `rev` gets 409 `{"error": "conflict", rev,
        preview}` with the change previewed again; a run ended by End programme 409 `ended`;
        problems 400 `invalid` with `errors`, the change's own at `change.…`."""
        confirm = not preview_flag(body)
        try:
            result = run_changes.change_run(
                conn,
                user.id,
                tracker_id,
                body.get("change"),
                body.get("from"),
                reason=body.get("reason"),
                confirm=confirm,
                rev=body.get("rev"),
                when=now(),
                quota=config.user_quota_bytes,
            )
        except store.StaleRun as e:
            raise ApiError(409, "conflict", rev=e.preview["rev"], preview=e.preview) from None
        if result is None:
            raise ApiError(404, "not-found")
        return result

    @app.post("/api/runs/{tracker_id}/end")
    def end_run(tracker_id: str, body: Body, user: User, conn: Conn, _: SumTurn) -> dict[str, Any]:
        """End programme: `{from?, reason?}` → `{tracker, run}`. From today (the default) or a
        later day; the run's history stays. A second end gets 409 `ended`."""
        ended = run_changes.end_run(
            conn, user.id, tracker_id, body.get("from"), reason=body.get("reason"), when=now()
        )
        if ended is None:
            raise ApiError(404, "not-found")
        return {"tracker": ended.tracker, "run": ended.run}

    @app.post("/api/runs/{tracker_id}/restart")
    def restart_run(
        tracker_id: str, body: Body, user: User, conn: Conn, _: SumTurn
    ) -> dict[str, Any]:
        """`{start?, name?, preview?, rev?}` (K164, K167). A preview (the default) writes nothing
        and returns `{preview: true, rev, restart}`. `preview: false` with the preview's `rev`
        starts the run again from week 1 as a new tracker, ends the old run from the new start
        when it is still going then, and returns `{preview: false, tracker, run, old}`: the new
        tracker and run, and the old tracker. A stale `rev` gets 409 `{"error": "conflict", rev,
        preview}`; problems 400 `invalid`; past the tracker cap 409 `too-many`; past the quota
        413 `quota`."""
        confirm = not preview_flag(body)
        start, name, when = body.get("start"), body.get("name"), now()
        try:
            if not confirm:
                preview = run_changes.preview_restart(
                    conn, user.id, tracker_id, start=start, name=name, when=when
                )
                if preview is None:
                    raise ApiError(404, "not-found")
                return preview
            out = run_changes.restart_run(
                conn,
                user.id,
                tracker_id,
                start=start,
                name=name,
                rev=body.get("rev"),
                when=when,
                quota=config.user_quota_bytes,
                make_id=new_id,
            )
        except store.StaleRun as e:
            raise ApiError(409, "conflict", rev=e.preview["rev"], preview=e.preview) from None
        if out is None:
            raise ApiError(404, "not-found")
        return {"preview": False, "tracker": out.new.tracker, "run": out.new.run, "old": out.old}

    @app.post("/api/runs/{tracker_id}/reopen")
    def reopen_run(
        tracker_id: str, body: Body, user: User, conn: Conn, _: SumTurn
    ) -> dict[str, Any]:
        """`{from?, reason?, preview?, rev?}` (K165, K167). A preview (the default) writes nothing
        and returns `{preview: true, rev, reopen}`. `preview: false` with the preview's `rev`
        carries the run on from the day and returns `{preview: false, tracker, run}`. A run End
        programme didn't stop part way gets 409 `{"error": "cant-reopen", finished, restarted}`;
        a stale `rev` 409 `{"error": "conflict", rev, preview}`; problems 400 `invalid`; past the
        quota 413 `quota`."""
        confirm = not preview_flag(body)
        on, reason, when = body.get("from"), body.get("reason"), now()
        try:
            if not confirm:
                preview = run_changes.preview_reopen(
                    conn, user.id, tracker_id, on, reason=reason, when=when
                )
                if preview is None:
                    raise ApiError(404, "not-found")
                return preview
            out = run_changes.reopen_run(
                conn,
                user.id,
                tracker_id,
                on,
                reason=reason,
                rev=body.get("rev"),
                when=when,
                quota=config.user_quota_bytes,
            )
        except store.StaleRun as e:
            raise ApiError(409, "conflict", rev=e.preview["rev"], preview=e.preview) from None
        if out is None:
            raise ApiError(404, "not-found")
        return {"preview": False, "tracker": out.tracker, "run": out.run}

    # --- the shared library (docs/specs/2026-11-19-shared-library.md §5) -----------------------

    def need_admin(user: identity.SessionUser) -> None:
        """S1: the account's flag, read with the session on this request. Checked before the id,
        so a non-admin learns nothing about which ids exist."""
        if not user.admin:
            raise ApiError(403, "not-admin")

    @app.get("/api/shared-programmes")
    def shared_programmes(
        user: User, conn: Conn
    ) -> dict[str, list[programme_library.SharedSummary]]:
        """`{programmes}`, the newest publish first, without the documents. No owner (S2)."""
        return {"programmes": programme_library.list_shared(conn)}

    @app.get("/api/shared-programmes/{shared_id}")
    def shared_programme(
        shared_id: str, user: User, conn: Conn
    ) -> dict[str, programme_library.SharedRecord]:
        found = programme_library.load_shared(conn, shared_id)
        if found is None:
            raise ApiError(404, "not-found")
        return {"programme": found}

    @app.get("/api/shared-programmes/{shared_id}/preview")
    def shared_preview(shared_id: str, user: User, conn: Conn, _: SumTurn) -> dict[str, Any]:
        """`{programme, plan}`: the shared programme with its document, and its plan as a
        start's preview at its own values from today (K173). Writes nothing; no owner (S2)."""
        found = run_changes.preview_shared(conn, shared_id, when=now())
        if found is None:
            raise ApiError(404, "not-found")
        return found

    @app.post("/api/shared-programmes/{shared_id}/copy", status_code=201)
    def copy_shared(shared_id: str, user: User, conn: Conn) -> programme_library.ProgrammeRecord:
        """201 with the new library programme, as `POST /api/programmes` answers: past the
        library's cap 409 `too-many`, past the account's quota 413 `quota`."""
        copied = programme_library.copy_shared(
            conn,
            user.id,
            shared_id,
            config.clock(),
            quota=config.user_quota_bytes,
            make_id=new_id,
        )
        if copied is None:
            raise ApiError(404, "not-found")
        return copied

    @app.post("/api/programmes/{programme_id}/publish")
    def publish_programme(programme_id: str, body: Body, user: User, conn: Conn) -> dict[str, Any]:
        """Admin only. `{preview?, rev?}`. A preview (the default) writes nothing and returns
        `{preview: true, rev, publish: {programme, replaces}}`. `preview: false` with the
        preview's `rev` publishes the snapshot and returns `{preview: false, shared: {id,
        updatedAt}}`. A stale `rev` gets 409 `{"error": "conflict", rev, preview}`."""
        need_admin(user)
        confirm = not preview_flag(body)
        try:
            out = programme_library.publish_programme(
                conn,
                user.id,
                programme_id,
                confirm=confirm,
                rev=body.get("rev"),
                now=config.clock(),
                make_id=new_id,
            )
        except programme_library.StalePublish as e:
            raise ApiError(409, "conflict", rev=e.preview["rev"], preview=e.preview) from None
        if out is None:
            raise ApiError(404, "not-found")
        return out

    @app.delete("/api/shared-programmes/{shared_id}", status_code=204)
    def unpublish(shared_id: str, user: User, conn: Conn) -> None:
        """Admin only. Copies already made stay."""
        need_admin(user)
        if not programme_library.unpublish(conn, shared_id):
            raise ApiError(404, "not-found")
