# Lockout per client, and one hasher place per client

> Purpose: why sign-in's lockout and the password hasher's queue now count clients, how the API
> learns who the client is, and what was decided along the way (K211).

## 1. Why

The production host is a public demo: anyone can sign up, and a visitor's account sees only its
own data. A lock per account meant whoever knew an address could keep its owner from signing in,
and the hasher's eight places could all be held by one visitor. Both now count clients, as part
of the public-demos work.

## 2. What changed

- **Lockout** (`auth.login`): failures are counted per database, account and client, in a dict in
  the API process guarded by a lock, at most 10,000 entries. A success clears that client's
  count; a reset clears the account's for every client. The lock is still read again after the
  hash, so parallel guesses cannot slip past it.
- **Who the client is** (`auth.client_of`): the address in `CLIENT_IP_HEADER` when set, valid and
  sent by a peer in `TRUSTED_PROXIES`, IPv6 by its /64, else the peer. app.py's middleware puts it in a context variable
  (`auth.CLIENT`) before the endpoint runs; sync endpoints run on a worker thread with a copy of
  that context, so the OAuth approval, which reaches `auth.login` from `oauth_api.py`, gets it
  with no change there.
- **Hasher queue**: a client known by the header holds at most one of the eight places. A client
  known only by the peer does not, since behind the proxy that peer is the web container.
- **Config**: `CLIENT_IP_HEADER` and `TRUSTED_PROXIES`, unset by default; `LOCKOUT_ACCOUNT_PER_HOUR`,
  50.

## 3. Decisions

- In memory, not a table: the API is one uvicorn process, a table would need a migration, and a
  restart only lifts locks early.
- The queue rule waits for the header. Without it the tracker can deploy before the home-server
  change that sets the header, with no change in behaviour: the lock is per the web container,
  as it was per account, and the queue is shared as before.
- The `users` columns `failed_logins`, `failed_since` and `locked_until` stay in the schema,
  unused.

## 4. Review changes

A review of the first version found three gaps, fixed in the same change:

- **A full table dropped live locks.** Making room took the oldest entries, locks included, so
  10,000 fresh addresses would have unlocked an attacker's own clients early. Now a live lock is
  never dropped; when every entry is one, a new client gets `busy` before its hash.
- **No ceiling per account.** With N addresses an attacker got about 20·N guesses an hour, where
  the per-account lock had allowed about 20. The account budget (50 failures an hour, a setting)
  caps it. Past it, only clients that signed in since the process started may try, so the
  owner's own devices keep working. A restart forgets those, so a browser holding a live session
  for the account counts too: that covers the consent screen of a signed-in owner reconnecting
  Claude after a redeploy.
- **The header was believed from anyone.** Any caller that reached the API without passing
  Cloudflare could name an address. Now only peers in `TRUSTED_PROXIES` are believed, and the
  first trusted request without the header logs a warning.

## 5. Order of deploys

The tracker image can go first: with neither setting, every request counts as the web container,
as before. The home-server change sets `CLIENT_IP_HEADER` and `TRUSTED_PROXIES` on `fitness-api`,
after the web container's host port admits only the reverse proxy; from then on, lockout and the
queue tell visitors apart.
