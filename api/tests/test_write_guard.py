"""Every route that writes refuses a request from another origin (docs/api.md §3)."""

import re

from fastapi import FastAPI
from fastapi.routing import APIRoute
from fastapi.testclient import TestClient

from tracker_api import oauth_api


def writing_routes(app: FastAPI) -> list[tuple[str, str]]:
    """Each REST route's method and path that is not a read. OAuth's form endpoints have a rule of
    their own (`form_refusal`), and MCP's is not an `APIRoute`."""
    return [
        (method, route.path)
        for route in app.routes
        if isinstance(route, APIRoute) and route.path not in oauth_api.FORM_PATHS
        for method in sorted((route.methods or set()) - {"GET", "HEAD"})
    ]


def test_every_write_needs_the_app_s_origin(client: TestClient) -> None:
    app = client.app
    assert isinstance(app, FastAPI)
    found = writing_routes(app)
    assert {method for method, _ in found} == {"POST", "PUT", "PATCH", "DELETE"}
    for method, path in found:
        url = re.sub(r"{[^}]+}", "x", path)
        for origin in ("", "https://evil.example"):
            r = client.request(method, url, json={}, headers={"Origin": origin})
            assert (r.status_code, r.json()) == (403, {"error": "origin"}), f"{method} {path}"
