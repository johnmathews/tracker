# 2026-12-30: text typed as a session ends

> Purpose: three faults that reviews of the web code found, and how they were fixed.

None of them came from splitting the files. All were there before it.

## 1. Words lost when the session ended by itself

- **Fault (confirmed by a test):** sync stopped before the page on screen closed. The page then saved
  the words still being typed, but nothing queued them, and signing in again put the old text back.
- **Fix:** the session store holds sync, lets the page close, and then stops it. A held sync sends
  nothing and still queues changes. The words go out after the same person signs in again.
- **Tests:** a goal on Profile, and an activity's notes. Someone else signing in gets none of them.

## 2. An old request ended the new session's send

- **Fault (confirmed by a test):** a request from before signing out cleared the flag that says a send
  is under way. The next change then started a second send beside the first.
- **Suspected effect:** two sends of one mark could arrive in the wrong order. Nobody has reported it.
- **Fix:** a request from an earlier session no longer touches the flags.

## 3. A programme's run that couldn't be read

- **Fault (confirmed by a test):** the week reads a programme's run once for each version of it. When
  that read failed, nothing asked again, so a paused activity looked as if it weren't paused.
- **Fix:** the run is asked for again after the next good read of the account, within about a minute.
  A run that is gone isn't asked for again.

## 4. Docs

The README still gave Today's rule from before K478. It now says what the app does.

## What is deliberately not done

A visitor's demo that ends still loses what was being typed. Its account is deleted, so there is
nowhere to keep it.
