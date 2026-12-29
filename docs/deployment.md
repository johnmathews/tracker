# Deployment

> Purpose
>
> How the app and its API are built into containers, what they serve, and how CI publishes them.

## 1. Image

`Dockerfile` has two stages. The `node:22-alpine` stage installs npm 11, runs `npm ci`, and runs
`npm run build`, which fails on a type error or a bundling error. It is pinned to `$BUILDPLATFORM`:
static files are identical for every target, so it runs once, natively. The runtime stage is
`nginxinc/nginx-unprivileged:1.29-alpine`, which runs as the non-root `nginx` user (uid 101) on port
**8080**. `.dockerignore` keeps dependencies, build output, git and CI metadata, docs, the journal,
the design handoff, local tooling directories, `api/` and `fixtures/` out of the build context.

The image is multi-architecture (`linux/amd64`, `linux/arm64`). Only the runtime stage is assembled
per target, and it holds nothing but `COPY` steps, so no QEMU emulation is needed.

```bash
docker build -t tracker .        # host architecture, loaded locally
docker run -p 8080:8080 tracker
```

To check both platforms build, run
`docker buildx build --platform linux/amd64,linux/arm64 -t tracker .`. A multi-platform
result stays in the build cache unless the builder supports loading it (Docker Desktop with the
containerd image store) or `--push` sends it to a registry.

**The API image** (`api/Dockerfile`, context `api/`) also builds without QEMU. Its build stage
runs on the build machine's platform and has uv install the locked dependencies as wheels for the
target (`x86_64-` or `aarch64-manylinux_2_28`). Every dependency ships binary wheels for both,
so nothing compiles. The runtime stage is `python:3.13-slim`, running as uid 10001 with `/data`
as its volume and uvicorn on port **8000**. `tracker-admin` is on the `PATH`, and the `HEALTHCHECK`
calls `/api/healthz` with Python's `urllib` (the slim image has no curl).

**Stopping.** `docker stop` sends a signal, waits 10 seconds, then sends SIGKILL. Each image
bounds its own shutdown, so a deploy never waits for that kill. The fix lives in the images
because production's compose file is in the home-server repo.

- **The API.** uvicorn is PID 1 (exec-form `CMD`), so SIGTERM reaches it directly. It stops
  accepting connections and waits for open requests. `--timeout-graceful-shutdown 3` cancels what
  is left after 3 seconds. The app's shutdown then runs, and waits at most 5 seconds for a running
  backup (`STOP_WAIT` in `backup.py`). `api/tests/test_image.py` checks that the two together stay
  under 10 seconds.
- **The web image.** Docker stops nginx with SIGQUIT, a graceful stop that waits for open requests.
  The image's `CMD` adds `worker_shutdown_timeout 3s` through `nginx -g`, which closes what is left
  after 3 seconds. The directive is valid only in nginx's main context, and the base image's
  `nginx.conf` has no include there. `nginx.spec.ts` pins the `CMD`.

Without these limits, neither container ever finished by itself on a deploy (JOH-38). On
2026-12-14 the API logged `Waiting for connections to close` and was killed 10 seconds later, on
all three deploys. At each kill nginx logged two to five `POST /api/mcp` requests from Claude Code
and claude.ai still open, with part of a response sent. One of them had been open for 18 minutes.
nginx's own graceful stop waited on the same proxied requests. Why those clients stop reading
was not established, and the limits don't depend on it. On 2026-12-21, with stalled `tools/list`
responses held open inside the compose network, `docker stop -t 10` took 11.2 s for the API and
11.8 s for nginx, both ending in SIGKILL (exit 137). With the limits it took 3.9 s and 3.5 s, both
exit 0. With nothing open, both stop in under a second.

**Time zone.** `TIMEZONE` (default `Europe/Amsterdam`, [api.md](api.md) §6) is the zone in which
the MCP tools count today and this week. The container's clock stays in UTC. The slim image
ships the IANA zone files (checked on 2026-11-01, and on every build by the arm64 smoke test), so
any zone name works, and an unknown one stops the API at startup, as any bad setting does.

**Requests at once.** The API takes 40 at a time (`--limit-concurrency` in `api/Dockerfile`, K472), so that they
fit in its memory. Past that it answers a plain 503, which the app treats as offline and tries again. The
health check gets the 503 too, so a container that stays full reads as unhealthy. nginx passes a request on only
once its whole body has arrived, so a slow upload doesn't take a place. The smoke test checks the limit.

**Memory.** Measured on the API image on 2026-10-24 by reading the container's
`memory.peak` cgroup file:

| State                                              | Peak    |
| -------------------------------------------------- | ------- |
| idle after start                                   | 43 MiB  |
| one argon2 hash (invite redemption)                | 107 MiB |
| three sequential logins, then four concurrent ones | 109 MiB |

The four concurrent logins finished at 37, 67, 95 and 123 ms. The hashing semaphore runs them one
after another, so the peak stays at one hash's 64 MiB.

The MCP SDK raised these on 2026-11-01. Measured the same way, after a sign-up, a login and ten
MCP tool calls, the peak was 126 MiB in three runs. On the image before MCP it was 108–111 MiB.
Resting memory rose from about 44 MiB to about 60 MiB. One run, the first start after a build,
read 140 MiB.

On 2026-12-29 the API rested at 104 MiB. Give it **`mem_limit: 256m`**, as the compose example in the README
does (K472). The web container's 64m would be killed by the first login.

`docker compose up --build` runs both images locally: the app on `http://localhost:8083` and the API
on `http://localhost:8000`, with the API's data in the `api-data` volume. Create a first account at
`http://localhost:8083/#/signup`, or mint an invite with
`docker compose exec fitness-api tracker-admin invite <email>`.

Sign-up is open by default: anyone who can reach the app can create an account until `MAX_USERS`
(default 50) exist. Set `MAX_USERS: '0'` on the API to keep it to invites ([api.md](api.md) §4 and
§6).

Try the demo is on by default: a visitor gets a demo account of their own, deleted on sign-out or
after 24 hours. At most `MAX_GUESTS` (default 20) exist at once, and one client may make
`GUESTS_PER_CLIENT_HOUR` (default 3) an hour. They don't count towards `MAX_USERS`. Set
`MAX_GUESTS: '0'` on the API to turn the demo off; the sign-in screen then hides the button
([api.md](api.md) §4 and §6, [the spec](specs/2026-12-05-visitor-demo.md)).

Deploy the API before the web app: a new web app against an old API gets 404 on `/auth/guest`.
Migration 24 only adds columns.

Behind Cloudflare, set `CLIENT_IP_HEADER: CF-Connecting-IP` and `TRUSTED_PROXIES` (the web
container's Docker network, which is the API's only peer) on the API, so lockout, the hasher
queue and the demo's hourly limit tell visitors apart ([api.md](api.md) §4 and §6). Without them, every request reaches the API
from the web container's address and counts as one client. Set them only when Cloudflare is the
only way in: the host's own port for the web container should admit only the reverse proxy, and
every route the reverse proxy has to the app should come from Cloudflare.

**The production host is a public demo.** `https://tracker.itsa-pizza.com` is open to anyone:
a visitor can sign up, or try the demo, and use the tracker with their own account, which sees
only its own data.
Ask is on only for accounts `tracker-admin ask` lets in ([api.md](api.md) §3.2), so a new account
does not get it.

## 2. nginx

`nginx.conf` serves `dist/` and proxies the API:

- `/api/*`: forwarded to `fitness-api:8000`, the API container, on the same Docker network. The
  upstream is a variable resolved through Docker's DNS (`resolver 127.0.0.11`), so nginx starts and
  keeps serving the app while the API is down. `/api/` then answers 502, or 504 within 3 seconds
  while nginx still holds the stopped container's address (`proxy_connect_timeout 3s`); the client
  treats both as offline. Bodies are capped at 6 MiB, the API's limit for an import; the API holds every other write to 512 KiB. The API's own `Cache-Control` is
  hidden and the server-level `no-store` sent instead, so each response carries exactly one.
- `/.well-known/oauth-protected-resource/api/mcp`, `/.well-known/oauth-protected-resource` and
  `/.well-known/oauth-authorization-server`: OAuth's discovery documents ([api.md](api.md) §3.3),
  forwarded to the API the same way as `/api/`, with the same single `no-store` header. These
  three paths are exact matches. Any other `/.well-known/` path is a 404, not the app's
  `index.html`. The Vite dev server proxies the same three paths.
- `/assets/*`: hashed bundles with `Cache-Control: public, max-age=31536000, immutable`; a missing
  asset returns 404 rather than falling back.
- Everything else gets `Cache-Control: no-cache`, so a new deploy takes effect on the next load.
  Unknown paths fall back to `index.html`.
- `/healthz` returns `200 ok`; the image's `HEALTHCHECK` polls it with BusyBox `wget`.
- On `docker stop`, open requests get 3 seconds to finish before nginx closes them
  (`worker_shutdown_timeout`, set in the `Dockerfile`'s `CMD`, §1).
- Every response carries `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer` and a
  Content-Security-Policy of `default-src 'self'`. `script-src` also allows
  `https://static.cloudflareinsights.com`: Cloudflare's edge injects its Web Analytics beacon into
  the page, and the beacon reports to this origin's `/cdn-cgi/rum`, which `default-src` covers.
  `style-src` also allows `'unsafe-inline'`, which
  the production bundle no longer needs: it writes no `style` attribute into markup and adds no
  `<style>` element. Its inline styles all go through the CSSOM, which CSP does not govern:
  Reka UI positions the popover through a Vue `:style` binding (which writes `element.style`), and a dialog
  locks scrolling through `document.body.style`. Dropping it is a change to `nginx.conf` and to
  `nginx.spec.ts`, which pins the policy.
- gzip compresses HTML, CSS, JavaScript and SVG.

All headers are set once at server level; `Cache-Control` varies through a `map` on `$uri`. A
`location` that declared its own `add_header` would silently drop the inherited ones.

## 3. CI and publishing

| Workflow                           | Trigger                           | Does                                                                                                                                                                                                                                                                                                    |
| ---------------------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.github/workflows/ci.yml` `check` | pull request, push to `main`      | `npm audit --omit=dev` (what the app ships), lint, format, types, tests with coverage, build, no style guide in the build, the design-system gate, "tokens.css is current" (`npm run tokens`, then `git diff --exit-code src/styles/tokens.css`) and "App icon is current" (`python3 scripts/app_icon.py --check`)                                   |
| `.github/workflows/ci.yml` `e2e`   | pull request, push to `main`      | four shards, each installing Chromium and running a quarter of `npm run test:e2e` (Playwright with axe, §3.3 of [development.md](development.md)): a 15-minute timeout, one retry for a failing test, and `test-results/` uploaded as the `playwright-traces-<shard>` artifact (kept 7 days) on failure |
| `.github/workflows/ci.yml` `api`   | pull request, push to `main`      | ruff, mypy, pytest with coverage on four workers, `pip-audit`                                                                                                                                                                                                                                           |
| `.github/workflows/docker.yml`     | pull request, CI passed on `main` | `build` and `compose` on PRs. After CI succeeds on a push to `main`: `publish` (once per image), `start` (once per architecture), then `latest`                                                                                                                                                         |

**On a pull request**, `build` builds both images for `linux/amd64` and `linux/arm64` without pushing.
For the API it also starts the amd64 image, which must answer `/api/healthz`, and has the arm64 image,
under QEMU, import its native modules. `compose` runs `scripts/compose-smoke.sh` (§4) on images it
builds for the runner's own architecture.

**The release** (K469) runs on `workflow_run`, after the `CI` workflow succeeds on a push to `main`. The
home server deploys `latest` by itself (What's Up Docker), so moving that tag is the deploy, and it
comes last:

1. `publish` builds each image for both architectures and pushes it to
   `ghcr.io/johnmathews/tracker` or `ghcr.io/johnmathews/tracker-api` as `sha-<short sha>` only.
2. `start` runs `scripts/compose-smoke.sh` on the two pushed images, on an amd64 runner and on an
   arm64 one. An image that builds and doesn't start stops the release here.
3. `latest` runs `scripts/move-latest.sh`, which points both `latest` tags at those same images, the
   API's first.

- **An older commit never replaces a newer one.** Each image is labelled with its commit. The script
  reads the commit `latest` has now, and moves nothing when that one is newer. So a slow CI run, or an
  old run started again, can't take production back. Releases wait for each other in the
  `move-latest` concurrency group.
- **When one image fails, neither moves.** If the job stops between the two tags, the API is the newer
  one, which is the safe order (§3.1). Run the job again to finish.
- **To go back a version**, revert the commit on `main`, or name an older `sha-` tag in the host's
  compose file. Starting an old run again does nothing.

Every job checks out, tags and labels exactly the commit CI passed (`workflow_run.head_sha`;
`github.sha` would be the default branch's newest commit). Only `publish` and `latest` are granted
`packages: write`, and they log in to `ghcr.io` with `GITHUB_TOKEN`. Every checkout sets
`persist-credentials: false`.

Before
2026-10-24 the project was called exercise-planner and published `exercise-planner` and
`exercise-planner-api`; until 2026-10-26 it was fitness-planner and published `fitness-planner` and
`fitness-planner-api` (K44). Those images still exist but no longer update, so a host's compose
file must pull `tracker` and `tracker-api`, or it silently stops getting deploys.

### 3.1 Item details: the API first (2026-11-01)

The release that adds item details (P26 in [decisions.md](decisions.md)) needs `tracker-api`
updated before `tracker`. Both images come from the same release, so pull and restart the API
first, then the web.

- **Why the API first.** The new app saves notes and fields with `PUT /api/details/…`, which an
  older API answers 404. The app keeps that write and every write queued behind it, retrying with
  the backoff (`sync.ts`, P28), so nothing is lost. Syncing stalls until the API is updated, and the
  app shows itself as offline with the changes waiting.
- **Migrations 7 to 12 run when the API starts.** `db.migrate` runs in the app's startup, and in
  every `tracker-admin` command, before anything is served. Each step commits with its schema
  version under the write lock, so the API and a `tracker-admin` command starting together can't
  both apply it. A database not yet at step 6 (`api_tokens`, the MCP release) takes it first.
  Step 7 creates `item_details` and copies each item's latest note into it ([api.md](api.md) §2).
  Step 8 adds the nullable `settings.item_sections` (each type's item-page arrangement, K66);
  existing rows read as NULL, every page as it was. Steps 9 to 11 are Ask's: step 9 adds
  `settings.goals` (`''`, no goals, for every saved row), step 10 `ask_log` and step 11
  `ask_conversations` and `ask_turns`. Step 12 adds OAuth's five tables (`oauth_requests`,
  `oauth_grants`, `oauth_retired`, `oauth_codes`, `oauth_access`). They only add, so they reshape
  nothing.
- **Settings from the new app reach an older API safely.** An API from before step 8 ignores the
  `itemSections` key, so an arrangement made before the API updates is not saved there and the
  next read puts the pages back to the default. Updating the API first avoids it. Once it is
  updated, a tab on the old app sends settings without `itemSections`, and the API keeps the saved
  arrangement.
- **Treat it as one-way.** Rolling the API back leaves `item_details` unused. Plans keep their
  notes in `items_json` only until each plan is next written through the new API, so after a few
  days of use an older API would show most notes as gone.
- **Tabs on the old app.** Until a browser loads the new app (nginx sends `index.html` with
  `no-cache`, so the next load does), a tab still open on the old code shows no notes, and a note
  edited there is dropped, because the new API keeps no notes on plan items.

### 3.2 Notes and details by week: the API first (2026-11-30)

The release that gives Notes and Details their week (K194 in [decisions.md](decisions.md)) needs
`tracker-api` updated before `tracker`, as in §3.1.

- **Why the API first.** The new app saves with `PUT /api/details/{section}/{item}/{week}`, which
  an older API answers 404. The app keeps that write queued and retries it, so nothing is lost, but
  syncing stalls until the API is updated.
- **Migration 20 runs when the API starts.** It rebuilds `item_details` with a `week` in its key
  and puts each item's document at its tracker's first plan or tick week, so every week shows what
  it showed before ([api.md](api.md) §2).
- **Tabs on the old app keep working.** `GET /state` still sends `details` and `detailRevs` as each
  item's current-week document, and the old `PUT /api/details/{section}/{item}` writes the current
  week.
- **Rolling back** needs `db.REVERT_WEEK_DETAILS` run in one transaction before the older API
  starts. It keeps each item's latest week's row, so edits made to earlier weeks since are lost. It
  fits a database at version 20 only. On a later one it leaves the later columns behind, and the
  current API then can't start on it: restore a copy instead (§4.1).
- **Server pins (K195) need no order.** An older API ignores `pin` and answers `{rev}`, and the
  app then sends its own pins as before. A tab on the older app sends no `pin`, and the new API
  stores only the week it is sent.

## 4. Data and hosting

Each user's data lives in the API's SQLite database (`api.md` §2), backed up daily with
`VACUUM INTO` and by PBS. Each browser keeps a per-user cache in `localStorage` so the app opens
instantly and works offline (`architecture.md` §7). Moving to a new hostname now only costs that
cache: signing in again fetches everything from the server. Settings → Export still saves a JSON
copy of one person's data.

**Email** (`api.md` §4.1) is off until the API gets `RESEND_API_KEY` and `MAIL_FROM`. To turn it
on:

1. In Resend, add the sending domain. This planner sends from `fitness.itsa-pizza.com`, its own
   subdomain, which keeps the root domain's mail reputation apart.
2. Add the records Resend shows in Cloudflare, all **DNS only**, with the names exactly as Resend
   gives them: a TXT for DKIM and an MX and a TXT (SPF) for bounces. For the root domain they are
   `resend._domainkey` and `send`; for a subdomain they carry it: here `resend._domainkey.fitness`
   and `send.fitness`. Wait until Resend says the domain is verified.
3. Create an API key with **sending access**, limited to that domain, and keep it in the
   home-server vault; the compose template passes it to `fitness-api` with
   `MAIL_FROM=Tracker <planner@fitness.itsa-pizza.com>`.
4. Redeploy the API. `GET /api/auth/options` then answers `{"mail": true}`, and the sign-in screen
   shows "Forgot your password?".

A failed send never shows to the person; it is logged by the API as `confirm email not sent` or
`reset email not sent` with the status and the name of Resend's error, never its message, which may
hold the address. `docker logs fitness-api` is the place to look.
Resend's own dashboard lists every email it accepted.

**Ask** (`api.md` §3.2) is off until the API gets `ANTHROPIC_API_KEY`. To turn it on:

1. In the Anthropic Console, create an API key for Tracker in a workspace of its own, so its
   usage and limits stand apart.
2. In the same workspace, set a monthly spend limit. The app caps questions (`ASK_PER_DAY` per
   account and `ASK_PER_DAY_TOTAL` for everyone), but the Console's limit is the one that holds
   whatever the app does.
3. Keep the key in the home-server vault, and have the compose template pass it to `fitness-api`
   as `ANTHROPIC_API_KEY`. `ASK_MODEL`, `ASK_PER_DAY` and `ASK_PER_DAY_TOTAL` keep their defaults
   unless set. Leave `ANTHROPIC_LOG` unset: at `debug` the SDK logs every request body.
4. Redeploy the API.
5. Let each account in: `docker compose exec fitness-api tracker-admin ask <email>`, and `ask --off
   <email>` to stop one. No account may ask until then. `GET /api/auth/options` answers `"ask": true`
   to that account's session, and the app shows it Ask.

Each question logs its rounds with Anthropic's request ids and token counts, and a line
`ask ended stop=… rounds=…` with the totals; none holds what was asked or answered. A line
`ask upstream refused` at error level usually means a bad or revoked key. Unsetting the key and
redeploying turns Ask off again; nothing else changes.

For a local stack, `docker-compose.yml` passes `ANTHROPIC_API_KEY` from the shell that runs it,
and leaves Ask off when the shell has none. A local API started with `uv run uvicorn` reads it the
same way.

The web container must reach the API as `fitness-api` on a shared Docker network: `nginx.conf`
names that host. `docker-compose.yml` does this locally, and the home-server compose file does it
in production.

`scripts/compose-smoke.sh` builds and starts both images with `docker-compose.yml` and checks the
whole path through nginx:

- a user redeems a `tracker-admin` invite, writes a tick and reads it back;
- a write from a foreign `Origin` gets 403;
- of 60 requests at once some get a 503, and the API answers afterwards without having restarted (§1, K472);
- with a client in the compose network holding `tools/list` responses open without reading them,
  `docker stop -t 10` stops each container in 7 seconds or less with exit 0 (§1, Stopping);
- with the API stopped, `/api/` answers 502 or 504 within seconds while nginx still serves the app.

CI runs it on every pull request and in every release (§3). Locally it takes about a minute and leaves
nothing running. With `WEB_IMAGE` and `API_IMAGE` set it starts those images and builds none, which
checks what is live:

```bash
WEB_IMAGE=ghcr.io/johnmathews/tracker:latest API_IMAGE=ghcr.io/johnmathews/tracker-api:latest \
  scripts/compose-smoke.sh
```

### 4.1 Restoring a backup

For a database that is damaged, or that a migration filled with wrong data. Everything written since the
copy was made is lost.

**The copies** are in the data directory's `backup/` ([api.md](api.md) §7):

- `fitness-YYYYMMDD.db`: one a day, made just after midnight UTC or at the first start of that day.
- `before-migration-YYYYMMDD-vN.db`: made before a new version changed anything, as the API started or a
  `tracker-admin` command ran.

**Steps.** Run them where the compose file is. `DATA` is the directory mounted at `/data`.

1. If a new version did the damage, put the older image's `sha-` tag in the compose file first, for both
   services. Otherwise the same migration runs again.
2. Don't push to `main` until the restore is done: a deploy starts the API again.
3. Restore:

```bash
DATA=./fitness-data
COPY=fitness-20261229.db                 # the copy to go back to
ASIDE=aside-$(date +%Y%m%d-%H%M%S)

docker compose stop fitness-api
sudo sh -ec "
  cd '$DATA'
  test -f 'backup/$COPY'
  mkdir '$ASIDE'
  mv fitness.db* '$ASIDE/'
  cp 'backup/$COPY' fitness.db
  chown 10001:10001 fitness.db
"
docker compose up -d
docker compose logs --since 1m fitness-api     # ends with "Application startup complete."
docker compose exec fitness-api tracker-admin users
```

**`mv fitness.db*` matters.** It moves `fitness.db-wal` and `fitness.db-shm` as well, which a crash
leaves behind. SQLite would play that old log onto the copy, and the API would stop with `database disk
image is malformed`. Keep the files in the `aside-` folder until everything is checked.

**Afterwards**

- People who signed in after the copy was made sign in again.
- What was undone since is back: a revoked token or connection works again, a changed password is the old
  one, and a deleted account is there. Revoke or delete those again.

These steps were run on a throwaway stack on 2026-12-29, after killing the API in the middle of writing.
`test_backup.py` runs the same steps on every push, from a copy one version old.

### 4.2 When the daily backup stops

The API logs `backup written: fitness-YYYYMMDD.db` once a day and `backup failed` when it can't write one. The
site stays up either way, so the first line needs an alert in Grafana (K470). It fires when a day's copy fails, and
when the API or its backup thread has stopped.

The rule is live since 2026-12-29 as "Tracker: no daily backup", and sends to Pushover. Its export and notes are in the
home-server repo (`documentation/grafana-alerting.md`, note 29). It runs on the Loki datasource:

- **Query** (instant): `sum(count_over_time({service_name="fitness-api"} |= "backup written" [26h])) or vector(0)`
- **Condition:** the last value is below 1
- **Pending period:** 15 minutes, evaluated every 5 minutes
- **No data, or an error:** Alerting for no data, Error for an error
- **Summary:** "The tracker has written no backup for 26 hours. Look for `backup failed` in `docker logs fitness-api`."

26 hours, because a copy is made in the first hour after midnight UTC, so two can be 25 hours apart.
`test_backup.py` holds the log line to these words.

## 5. Connecting Claude and ChatGPT (OAuth and Cloudflare)

claude.ai, Claude Code and ChatGPT connect to `https://tracker.itsa-pizza.com/api/mcp` with an
OAuth sign-in ([mcp.md](mcp.md) §4, [api.md](api.md) §3.3). Two paths must be open:

- **In:** Anthropic's and OpenAI's servers make the requests that discover the sign-in, fetch the tokens and
  call the tools, so Cloudflare must let them through (§5.1). The person's own browser, which loads
  the consent page, needs no exception.
- **Out:** to check the asking app, the API fetches its client metadata document from
  `https://claude.ai/oauth/…` or `https://chatgpt.com/oauth/client.json`, so the API's egress
  proxy must allow `claude.ai:443`, `claude.com:443` and `chatgpt.com:443` (§5.3).

Both were set up for Claude on 2026-11-03, and claude.ai and Claude Code then connected (§5.4).
ChatGPT's needs are in §5.5.

### 5.1 What to change in Cloudflare

Without a change, Cloudflare can refuse these requests at the edge. A client that is not a browser
can get `403` with the body `error code: 1010` (a browser-integrity block on the client's
signature), and the API logs nothing, because the request never reaches it. A `403` with that body
is Cloudflare's, not the tracker's. Measured on this host on 2026-11-02: Python's default user
agent got 1010 on `/api/mcp` and on `/.well-known/oauth-authorization-server`.

Anthropic publishes two outbound ranges, `160.79.104.0/21` and `153.61.208.0/20`
([IP addresses](https://platform.claude.com/docs/en/api/ip-addresses); check them again if
connections stop working). The rule in use since 2026-11-03 is a **custom rule that skips Browser
Integrity Check**, for the tracker's host and paths only:

1. In the dashboard for `itsa-pizza.com`, go to **Security › Security rules › Create rule › Custom
   rules**.
2. Name it, for example `Claude → Tracker MCP (Anthropic outbound)`, choose **Edit expression**
   and paste:

   ```text
   (http.host eq "tracker.itsa-pizza.com") and (ip.src in {160.79.104.0/21 153.61.208.0/20}) and (starts_with(http.request.uri.path, "/api/mcp") or starts_with(http.request.uri.path, "/.well-known/") or starts_with(http.request.uri.path, "/api/oauth/"))
   ```

3. Set the action to **Skip** and tick **Browser Integrity Check** (and **All Super Bot Fight Mode
   rules**, where the plan shows it). Deploy. Its place in the list does not matter while no other
   rule matches these requests.

This works only while the zone's **Bot Fight Mode** is off (Security › Settings, filter Bot
traffic); it is off. Bot Fight Mode cannot be skipped by a custom rule. If it is ever turned on,
add an **IP access rule** with the action **Allow** for each range instead (Security › Security
rules › Create rule › IP access rules); Cloudflare offers that option only once the zone has one
IP access rule, so the first may need the API.

Family-finances has a rule like this that matches `/mcp` only, and only the first range. It does not
cover the tracker, whose endpoint is `/api/mcp`.

Cloudflare does not need a rule for `/api/oauth/authorize`: the person's browser opens it.

### 5.2 Check from outside, then connect

claude.ai keeps its copy of the discovery documents for about 5 minutes. After a change, wait that
long before judging a connect.

From a machine outside the home network, with no browser user agent:

```sh
curl -s https://tracker.itsa-pizza.com/.well-known/oauth-protected-resource/api/mcp
curl -s https://tracker.itsa-pizza.com/.well-known/oauth-protected-resource
curl -s https://tracker.itsa-pizza.com/.well-known/oauth-authorization-server
curl -si -X POST https://tracker.itsa-pizza.com/api/mcp | head -5
```

The first three print JSON. Your own address is not in Anthropic's range, so this proves the
tracker answers at the edge, not that the rule lets Anthropic through; the first real connect
proves that. A `1010` here means Cloudflare also blocks `curl`. The documents' `issuer` is
`https://tracker.itsa-pizza.com` with no trailing slash, and the `resource` is
`https://tracker.itsa-pizza.com/api/mcp`.

The fourth prints `HTTP/2 401` and a `www-authenticate` header with
`resource_metadata="https://tracker.itsa-pizza.com/.well-known/oauth-protected-resource/api/mcp"`.
A 502 means the API is down. A `1010` or a Cloudflare HTML page means the edge still blocks.

The API needs no setting for this. `OAUTH_CLIENT_HOSTS` defaults to
`claude.ai,claude.com,chatgpt.com`
([api.md](api.md) §6); the API must be able to reach those hosts (§5.3).

**Connecting.** After the deploy and the check:

1. **claude.ai.** In Settings › Connectors, choose Add custom connector, paste
   `https://tracker.itsa-pizza.com/api/mcp` with nothing under advanced settings, and choose
   Connect. The tracker's consent page opens. Sign in with the account's email and password,
   leave Read only chosen, and choose Connect. claude.ai should show the connector as connected.
   Ask "How is my training going this week?" and check that it calls a tool.
2. **Claude Code.** Run `claude mcp add --transport http tracker https://tracker.itsa-pizza.com/api/mcp`,
   start `claude`, run `/mcp`, choose tracker and Authenticate, and approve in the browser.
3. **In the tracker**, Settings › Connections should list both under Apps, marked New.

If claude.ai asks for a client ID, or fails after the consent page with "invalid client" or a
registration error, it tried Dynamic Client Registration, which the tracker does not offer. Record
that and the exact text it showed. Adding registration would be a new decision (P32).

**What to look for in the API log** (`docker logs fitness-api`). A good connect logs, in order:
`oauth authorize from claude.ai: waiting for consent`, then
`oauth grant <id> approved for user <n> by https://claude.ai/…`, then the MCP calls. A refusal logs
its reason: `oauth authorize refused a client: …` (the client could not be checked),
`oauth authorize from claude.ai refused: …` (a bad request), or `oauth authorization_code refused: …`
(the code, verifier, redirect or client did not match). Nothing in these lines holds a token, a
code, a password or a request id. The access log's lines hold a request id in the path
`/api/oauth/requests/<id>`, good for 10 minutes and useless without the account's password. If none of the first line appears, the request did not reach the
API, so look at Cloudflare. A Cloudflare block never reaches the API's log.
`oauth authorize refused a client: unreachable` means the API could not fetch the client's document:
look at the egress proxy (§5.3).

### 5.3 The API's way out

The production API has no route to the internet of its own. On the home server it sits on an
internal network and goes out through `fitness-mail-proxy`, a Squid container that tunnels HTTPS
to a short allow-list of hosts and refuses everything else (the home-server repo,
`documentation/infra_vm.md`, "Tracker"). For the sign-in, that list must hold `claude.ai:443`,
`claude.com:443` and `chatgpt.com:443`, the hosts in `OAUTH_CLIENT_HOSTS`. The first two were
added on 2026-11-03 (home-server #333); `chatgpt.com` on 2026-11-04 (§5.5). Without them the page a refused app gets ends with
"(unreachable)", and `docker logs fitness-mail-proxy` shows
`TCP_DENIED/403 CONNECT claude.ai:443`. Adding a host to `OAUTH_CLIENT_HOSTS` needs the same
change in the proxy.

To check the fetch from inside the container, use the app's own code:

```sh
docker exec fitness-api python -c "from tracker_api import oauth; print(oauth.fetch_document('https://claude.ai/oauth/mcp-oauth-client-metadata').status)"
```

It prints `200`. A bare `urllib.request.urlopen` of the same URL gets `403` from claude.ai,
whose edge refuses Python's default user agent; the app sends its own (`tracker-oauth/1`).

### 5.4 The first real connect (2026-11-03)

Both clients connected in the evening of 2026-11-03, after the deploy, the Cloudflare rule (§5.1)
and the proxy change (§5.3). The API log showed, for each, `authorize` → `oauth grant … approved
for user 1 by https://claude.ai/oauth/mcp-oauth-client-metadata` (claude.ai) or
`…/claude-code-client-metadata` (Claude Code, with a `http://localhost:<port>/callback` redirect) →
`POST /api/oauth/token` 200 → `POST /api/mcp` 200. Neither tried Dynamic Client Registration
(P32). A second sign-in from Claude Code revoked its first grant through `/api/oauth/revoke`, as a
client replacing its token should.

### 5.5 ChatGPT

ChatGPT names itself by the document `https://chatgpt.com/oauth/client.json`, so it needs no
client ID or secret ([mcp.md](mcp.md) §4.4). The tracker's metadata already meets OpenAI's
issuer conditions (an issuer with no trailing slash, the same one in the protected resource
document, and `iss` on every authorization response), so ChatGPT uses its stable redirect,
`https://chatgpt.com/connector_platform_oauth_redirect`.

- **Out:** the egress proxy must allow `chatgpt.com:443` (§5.3). Check it as in §5.3 with
  `https://chatgpt.com/oauth/client.json`; it prints `200`.
- **In:** OpenAI's servers call `/.well-known/`, `/api/oauth/token` and `/api/mcp`. Whether
  Browser Integrity Check challenges them is not measured, so the first connect is tried with no
  Cloudflare change, as family-finances decided for its own (its ADR-0049 §2 item 6). If ChatGPT
  then cannot connect and **Security › Events** shows OpenAI's addresses challenged on those
  paths, give the §5.1 rule OpenAI's ranges. They are published at
  <https://openai.com/chatgpt-connectors.json> (288 prefixes on 2026-10-27, and they change), too
  many to paste into an expression, so put them in a Cloudflare IP list and add
  `or (ip.src in $<list name>)` beside the Anthropic ranges. A stale list fails closed: ChatGPT is
  challenged and no one else gains anything.

**The first real connect (2026-11-04).** ChatGPT connected after the deploy and the proxy change,
with no Cloudflare change. The API log showed `oauth authorize from chatgpt.com: waiting for
consent`, with `scope=read+write` and the stable redirect in the request, then `oauth grant …
approved for user 1 by https://chatgpt.com/oauth/client.json`, `POST /api/oauth/token` 200 and
`POST /api/mcp` 200. ChatGPT asks for every scope it discovers, so the consent page alone decides
its access. When the plugin was removed in ChatGPT, it revoked its grant through
`/api/oauth/revoke` (`ended: revoked by its client`); adding it again made a new grant.
