# Ask names the asker to the LLM gateway

> Purpose: why every Ask request now carries `metadata.user_id`, and what goes in it.

## 1. Why

The home server is getting one LLM gateway that every app's Claude calls go through, with a
dashboard of usage per app and per person (home-server engineering run of 2026-12-06, unit W9).
The gateway reads the person from the Messages API's own `metadata.user_id` field. Without it,
Tracker's usage shows as one anonymous lump.

## 2. What changed

- `ask.answer` and `ask.converse` take a keyword-only `user_id` (the session account's id), and
  every round of the tool loop sends `metadata={"user_id": str(user_id)}`.
- `POST /api/ask` passes `user.id`.
- New test `test_every_round_names_the_asker_by_account_id`: the second account to sign up asks a
  question with one tool round, and both requests carry `{"user_id": "2"}`. It failed with
  `KeyError: 'metadata'` before the change.
- [api.md](../docs/api.md) §3.2, "Who asked".

## 3. Decisions

- **The database id, not the email.** Accounts are named by email, and Anthropic asks for no
  names or emails in `metadata.user_id`. The integer id is stable for the account's life and
  means nothing outside this app; the gateway maps it to a label in its own config.
- **No hashing.** The id carries nothing to hide, so a hash would only make the gateway's config
  harder to write.
- **No id-less or demo case.** Guests (the visitor demo) get 403 from Ask, and nothing else in
  the API calls Claude, so every request has a member behind it.
- **Required, keyword-only.** A caller cannot forget it: a missing `user_id` is a type error.
