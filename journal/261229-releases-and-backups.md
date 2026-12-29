# 2026-12-29: releases and backups that can be trusted

> Purpose: what changed in how a commit reaches production and how the data comes back. The decisions are K468
> to K472.

## 1. What was asked

The review of the codebase on 29 December also looked at deploys, backups and CI. John asked for those findings
to be fixed.

## 2. What changed

- **Before a migration**, the API copies the database, and doesn't migrate without that copy (K468).
- **A release starts both images before production can have them** (K469). They are pushed under their commit, started
  together on amd64 and arm64, and then `latest` moves, the API's first.
- **`latest` never moves to an older commit**, so two pushes close together, or an old run started again, can't take
  production back.
- **Restoring a backup** has written steps ([deployment.md](../docs/deployment.md) §4.1) and a test that follows them.
- **`BACKUP_KEEP`** must be 1 or more. -1 deleted every copy, and 0 kept them for ever.
- **The two rollback scripts** in `db.py` now say in the docs which version they fit. On a later one they leave a database
  the current API can't start on.
- **CI audits the npm packages the app ships.** Development tools are left out: JOH-67 has the two known there.
- **An alert** for a daily backup that stops is described in [deployment.md](../docs/deployment.md) §4.2, for the home
  server's Grafana (K470).
- **The README** says to set the client address behind a proxy.
- **The API takes 40 requests at once** and answers 503 past that, and the docs give its container 256 MB (K472). In a
  burst uvicorn counts open connections, so it can refuse more than the ones past 40. They pass on the next try.
- **On the home server** the API's container has had 256 MB since 23:29 CET, and the alert was created that evening. In a
  dry run it stayed quiet on the live logs and fired on words that never occur. No test message was sent to a phone.

## 3. Worth knowing

- **The obvious restore breaks.** After a kill, copying a backup over `fitness.db` made the API stop with `database disk
  image is malformed`, because SQLite played the old `-wal` file onto the copy. Moving all three files aside first works.
- **Moving a tag keeps the digest.** `docker buildx imagetools create` with one source gives `latest` the same digest as the
  `sha-` tag, so what was started is what is deployed.
- **The start check was tried on broken images:** an API with a package missing, and a web image with a bad nginx
  file. Both built, and both were refused.
- **`queue: max`** on the `move-latest` group makes releases wait their turn. Without it GitHub cancels a waiting one when
  another arrives. The installed `actionlint` doesn't know the key yet.

## 4. What is deliberately not done

- GitHub doesn't require CI on `main`, so direct pushes stay (K471).
