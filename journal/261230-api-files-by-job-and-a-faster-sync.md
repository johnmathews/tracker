# 2026-12-30: API files by job, one settings table, a faster sync

> Purpose: what changed in how the account is read, sent and stored, the numbers before and after,
> and where the API's code now lives.

## 1. One table of settings on each side

- An account setting used to be written by hand in eight or nine places. Each side now has one table:
  `src/lib/accountSettings.ts` and `api/src/tracker_api/settings.py`.
- `fixtures/settings.json` lists every setting with values both sides must read the same way. A
  setting added to one side only fails a test.
- **A fault this fixed:** picking the Daily goal or Week title already on show wasn't sent to the
  account. A tab that hadn't read the setting yet couldn't tell its stand-in from the person's pick.

## 2. A faster sync

Measured on an account of 52 weeks with 7 programme runs, production build, on an M2 Max:

| What | Before | After |
| ---- | ------ | ----- |
| A press on a mark | 22 ms | 4.8 ms |
| A refresh that finds nothing new | 50 ms | 3.7 ms |
| The server reading the account | 18.8 ms | 5.6 ms |

With 104 weeks, a press takes 10.1 ms, a refresh 6.8 ms and the server 9.4 ms.

1. **An answer equal to the last one changes nothing.** The app compares the text first. Before, each
   refresh redrew the page. A programme's run or a Work chart that couldn't be read is still asked for
   again after each good refresh.
2. **A finished run's summary is stored** in `programme_runs.summary_json` (migration step 40), with
   the run's `rev`. Before, every read replayed the run.
3. **A press writes out and copies only the tracker it changed.** It still compares every tracker,
   without copying them first.

A fourth step was planned: answering 304 when nothing changed. It isn't needed at these numbers.

## 3. The API's files

Five files held several jobs each. The code moved as it was, one file per commit. `values.py` and
`settings.py` had already moved out of `validate.py`:

| File | Lines before | Its parts now |
| ---- | ------------ | ------------- |
| `data.py` | 4,700 | trackers, weeks, the programme library, runs, changes to runs, Ask's history, export and import |
| `validate.py` | 2,600 | types and limits, items, marks, day values, details, the export format, request checks |
| `auth.py` | 1,100 | accounts, sign-in, passwords, sessions, guests, links, tokens |
| `mcp_server.py` | 2,200 | the endpoint, the log's tools, the programmes' tools |
| `app.py` | 1,500 | the server itself, and the routes for accounts, the log, programmes and Ask |

[docs/api.md](../docs/api.md) §1 lists them all.

- **How it was checked:** every definition was compared with the one before, allowing for the names
  that changed. So were the list of routes with their inputs, and the list of tools an agent sees.
- **Names:** a name used by two files lost its underscore. No file imports a private name.
- **A test's patch has to name the file that looks the name up**, so many tests changed a line.

## 4. After the release: agents' calls that timed out

The release went live at 10:12 CET. The wrap-up then looked at why Claude's connection to Tracker had
been refused as busy, and found a fault that was there before this release.

- **Confirmed, in the live logs:** Claude's connector keeps a request open for about 240 seconds, and
  has since at least 27 December. From 00:35 CET on 30 December, the calls sent beside one ended in
  a 504 after 60 seconds.
- **Confirmed, on a local server:** the request is `subscriptions/listen`. The MCP library answers it
  with a stream even when the server asks for JSON. Since agents' calls joined the queue, the stream
  held the account's one place. The account's other calls and its page loads got no answer.
- **The fix:** the stream is switched off. The tools never change, so it had nothing to say.

A review of the file split found no change in behaviour. It did find that nothing would notice a
route file that forgot to give its turn back early, so a test now checks every route.

## 5. What is deliberately not done

- **304 for an unchanged answer:** fast enough without it (§2).
- **Letting agents connect without queueing:** many sessions connecting at once can still be refused.
  The queue's limits were set by load tests, so changing them needs another one (JOH-70).
