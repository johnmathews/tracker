# Deploys: both containers stop by themselves

> Purpose
>
> Records why every deploy took the tracker offline for 10 to 20 seconds (JOH-38), how the cause
> was established on 2026-12-21, and the shutdown limits added to both images.

## 1. The symptom

On 2026-12-14 the SRE agent saw `fitness-api` get SIGTERM and then SIGKILL 10 seconds later, on
three deploys. The web container `fitness` did the same with SIGQUIT. The uptime probe logged 502s
in those minutes. The issue guessed that the API's signal never reached the server.

## 2. The cause

- **The signal arrives.** `api/Dockerfile` runs uvicorn in exec form, so uvicorn is PID 1. Loki
  shows it log `Shutting down` the second SIGTERM arrives.
- **Open requests hold it.** Next it logs `Waiting for connections to close`, and nothing more
  until the kill. uvicorn sets no limit on that wait by default.
- **The open requests are MCP calls.** At every API stop this week (seven of them), nginx logged
  two to five `POST /api/mcp` requests from `claude-code` and `Claude-User` as "upstream
  prematurely closed connection while reading upstream". Each had a 200 and part of a body (407 to
  10,276 bytes). One started at 14:18:26 on 2026-12-14 and was still open at the 14:36:50 kill.
- **nginx waits on the same requests.** SIGQUIT is nginx's graceful stop. At 22:51 on 2026-12-14,
  one worker waited 8 seconds and exited the moment the API died.
- **Ruled out:** MCP GET streams, which the handover suspected. The server is stateless with JSON
  responses, and answers GET with 405. Ask's event stream could hold a connection the same way, but
  none was open at these deploys.
- **Not established:** why the clients stop reading partway through a response. Local load with
  120 concurrent calls, 67 of them aborted mid-flight, left nothing open. The limits make it
  irrelevant to deploys.

## 3. Reproducing it

Two things hid the fault locally:

- Docker Desktop's port forwarder reads everything a container sends, so a stalled client on the
  Mac never pushes back. The stalled client has to run inside the compose network.
- The local containers had `StopTimeout=1`, so `docker compose stop` killed them after 1 second.
  The measurements use `docker stop -t 10`, as production's default.

The stalled client is a container from the API image. It opens four connections, each pipelining
40 `tools/list` requests (about 80 kB each), and never reads.

| `docker stop -t 10`  | Before            | After         |
| -------------------- | ----------------- | ------------- |
| API, idle            | about 1 s, exit 0 | 0.8 s, exit 0 |
| API, stalled client  | 11.2 s, exit 137  | 3.9 s, exit 0 |
| web, idle            | 0.3 s, exit 0     | 0.5 s, exit 0 |
| web, stalled client  | 11.8 s, exit 137  | 3.5 s, exit 0 |

## 4. The fix

- **API:** `--timeout-graceful-shutdown 3` in the `CMD`. After 3 seconds uvicorn cancels the
  remaining requests and runs the app's shutdown, which waits at most `STOP_WAIT` (5 s) for a
  running backup. `api/tests/test_image.py` checks the two add up to under 10 seconds.
- **Web:** `CMD ["nginx", "-g", "daemon off; worker_shutdown_timeout 3s;"]`. The directive is valid
  only in nginx's main context, and the base image's `nginx.conf` has no include there, so `-g`
  is the only way in without replacing that file. `nginx.spec.ts` pins the `CMD`.
- **Smoke test:** `scripts/compose-smoke.sh` now holds stalled responses open on each container
  and fails unless `docker stop -t 10` ends in 7 seconds or less with exit 0. Run against the old
  images, it failed with "web took 11s to stop with exit 137".

The fix lives in the images because production's compose file is in the home-server repo.

## 5. Left for later

- **Zero-downtime deploys.** Even a 1-second stop is an outage while the new container starts.
  Starting the new container before stopping the old one belongs to the home-server repo's
  compose file and its What's Up Docker setup. JOH-38 lists it as optional.
