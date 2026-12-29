#!/usr/bin/env bash
# End-to-end check of both images behind nginx, as production runs them (docs/deployment.md).
# Builds and starts docker-compose.yml, signs a user up through the /api proxy, writes and reads
# data, checks the write guard, checks the API turns away requests past its limit and carries on,
# checks each container stops promptly while a client holds a response open, then checks nginx still
# serves the app with the API stopped.
# With WEB_IMAGE and API_IMAGE set, it starts those images instead of building any: docker.yml
# does, for the two it has just pushed, before production may pull them.
# Used by CI (docker.yml) and runnable locally. Leaves nothing running.
set -euo pipefail

BASE=http://localhost:8083
ORIGIN=http://localhost:8083
JAR=$(mktemp)
PROJECT=ep-smoke

files=(-f docker-compose.yml -f scripts/compose-smoke.yml)
up=(--build)
if [ -n "${WEB_IMAGE:-}${API_IMAGE:-}" ]; then
  files+=(-f scripts/compose-smoke.images.yml)
  up=(--pull always)
fi
compose() { docker compose -p "$PROJECT" "${files[@]}" "$@"; }
cleanup() { compose down -v --remove-orphans >/dev/null 2>&1 || true; rm -f "$JAR"; }
trap cleanup EXIT

fail() { echo "FAIL: $*" >&2; compose logs --tail 50 >&2 || true; exit 1; }
expect_status() { # expect_status <want> <curl args...>
  local want=$1; shift
  local got
  got=$(curl -s -o /dev/null -w '%{http_code}' "$@")
  [ "$got" = "$want" ] || fail "expected $want, got $got for: $*"
}
post() { curl -s -b "$JAR" -c "$JAR" -H "Origin: $ORIGIN" -H 'Content-Type: application/json' "$@"; }

compose up -d "${up[@]}" --wait --wait-timeout 120 || fail "the containers did not start"
echo "stack up"

expect_status 200 "$BASE/"
[ "$(curl -s "$BASE/api/healthz")" = '{"ok":true}' ] || fail "healthz through nginx"
cc=$(curl -s -D - -o /dev/null "$BASE/api/healthz" | grep -ci '^cache-control: no-store')
[ "$cc" = 1 ] || fail "expected exactly one Cache-Control: no-store on /api/, got $cc"

token=$(compose exec -T fitness-api tracker-admin invite smoke@example.com | sed -n 's|.*/#/invite/||p')
[ -n "$token" ] || fail "no invite token"
body=$(printf '{"token":"%s","password":"correct horse battery"}' "$token")
[ "$(post -d "$body" "$BASE/api/invites/redeem")" = '{"username":"smoke@example.com"}' ] || fail "redeem through nginx"
# The body the app sends: a mark, and `done` for an API from before marks had kinds.
post -X PUT -d '{"mark":"partial","done":true}' "$BASE/api/ticks/exercise/2026-10-19/pu/0" \
  | grep -q '"days":\["partial"' || fail "tick through nginx"
curl -s -b "$JAR" "$BASE/api/state" | grep -q '"pu":\["partial"' || fail "state through nginx"
expect_status 403 -b "$JAR" -X PUT -H 'Origin: http://evil.example' -H 'Content-Type: application/json' \
  -d '{"done":true}' "$BASE/api/ticks/exercise/2026-10-19/pu/1"
echo "sign-up, write, read and the origin check work through nginx"

# The API takes a limited number of requests at once and answers 503 past it (K472). The client opens
# more connections than that from inside the compose network, then asks on each of them.
CROWD='
import collections, socket
held = [socket.create_connection(("fitness-api", 8000), timeout=20) for _ in range(60)]
for s in held:
    s.sendall(b"GET /api/healthz HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n")
print(collections.Counter(s.recv(12)[9:12].decode() for s in held)["503"])
'
api=$(compose ps -q fitness-api)
started=$(docker inspect -f '{{.State.StartedAt}}' "$api")
refused=$(docker run --rm --network "${PROJECT}_default" --entrypoint python \
  "$(compose images -q fitness-api)" -c "$CROWD")
[ "$refused" -gt 0 ] || fail "60 requests at once were all taken: the API has no limit"
[ "$(curl -s "$BASE/api/healthz")" = '{"ok":true}' ] || fail "healthz after 60 requests at once"
[ "$(docker inspect -f '{{.State.StartedAt}}' "$api")" = "$started" ] || fail "the API restarted"
echo "of 60 requests at once the API refused $refused, and carried on"

# A client that stops reading an MCP response holds the request open. Each container must still
# exit by itself well inside Docker's 10 s grace period, not wait for SIGKILL (JOH-38). The
# client runs in the compose network from the API image, and each of its connections pipelines
# tools/list requests (about 80 kB each) without reading, so the responses back up into both
# containers.
mcp_token=$(compose exec -T fitness-api tracker-admin token create smoke@example.com --name smoke | grep '^trk_')
[ -n "$mcp_token" ] || fail "no MCP token"
STALL='
import json, socket, sys, time
host, port, token = sys.argv[1], int(sys.argv[2]), sys.argv[3]
body = json.dumps({"jsonrpc": "2.0", "id": 1, "method": "tools/list"}).encode()
one = (f"POST /api/mcp HTTP/1.1\r\nHost: localhost\r\nAuthorization: Bearer {token}\r\n"
       "Content-Type: application/json\r\nAccept: application/json, text/event-stream\r\n"
       f"Content-Length: {len(body)}\r\n\r\n").encode() + body
held = []
for _ in range(4):
    s = socket.socket()
    s.setsockopt(socket.SOL_SOCKET, socket.SO_RCVBUF, 2048)
    s.connect((host, port))
    s.sendall(one * 40)
    held.append(s)
print("held", flush=True)
time.sleep(60)
'
stopped_promptly() { # stopped_promptly <service> <host:port the stalled client reads from>
  local service=$1 container stall elapsed code
  container=$(compose ps -q "$service")
  stall=$(docker run -d --rm --network "${PROJECT}_default" --entrypoint python \
    "$(compose images -q fitness-api)" -c "$STALL" "${2%:*}" "${2#*:}" "$mcp_token")
  sleep 5
  docker logs "$stall" 2>&1 | grep -q held || fail "the stalled client did not connect to $2"
  SECONDS=0
  docker stop -t 10 "$container" >/dev/null
  elapsed=$SECONDS
  docker rm -f "$stall" >/dev/null 2>&1 || true
  code=$(docker inspect -f '{{.State.ExitCode}}' "$container")
  [ "$code" = 0 ] && [ "$elapsed" -le 7 ] \
    || fail "$service took ${elapsed}s to stop with exit $code, holding a stalled MCP response"
  echo "$service stopped in ${elapsed}s, exit 0, with stalled MCP responses held open"
}
stopped_promptly web web:8080
compose up -d --wait --wait-timeout 60 web >/dev/null
stopped_promptly fitness-api fitness-api:8000
# 502 when the address is refused, 504 when nginx's cached address times out (3 s): the client
# treats both as offline. Either way it must answer quickly, not after nginx's default 60 s.
down=$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 "$BASE/api/healthz")
case "$down" in 502 | 504) ;; *) fail "expected 502 or 504 with the API down, got $down" ;; esac
expect_status 200 "$BASE/"
echo "with the API down, /api/ answers $down quickly and nginx still serves the app"
echo "OK"
