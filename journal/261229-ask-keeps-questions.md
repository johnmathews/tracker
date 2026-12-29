# 2026-12-29: Ask keeps its questions, and the tools say what is true

> Purpose: what a review found in Ask and in the Claude connections, and what changed. The decisions are
> K473 to K476.

## 1. What was wrong

- A question could disappear when Try again failed to start, and an answer could end with no message.
- An answer whose stream ended early, with no error, was saved as if it were whole.
- One week with long notes came to more than 20 KB. Ask then told Claude to ask for fewer weeks, which
  could not help.
- Near midnight, or in another time zone, some of an answer's dates came from the person's day and some
  from the server's.
- The docs and the tool descriptions made several statements the code did not keep.

## 2. What changed

- A failed question goes back to its place. A lost connection to Claude says it is busy. Every other failure
  sends an error and a log line.
- A long result has its notes cut to fit, and says so.
- One date, the person's, goes through the whole answer. A read tool over MCP takes the date once.
- A week past the calendar's end is a refusal with a reason, and a full account says what frees space.
- `docs/api.md`, `docs/mcp.md`, `docs/deployment.md` and the README say what the code does.

- John chose three things: `save_programme` warns that it can replace a programme, the note about an unsaved
  answer no longer claims the account is full, and the docs promise `before` and `after` only where they exist.

## 3. Tests for code that was already right

Each new test was seen to fail with its line broken by hand: one account's writes against another's rows with
the same ids, a hatched mark made plain, an import over a marked day, Undo's first day, a hand-edit dropped
once, a paused activity's week, and the Sunday that ends a week.

## 4. Worth knowing

- A test that crossed midnight passed for the wrong reason: the clocks went back that Sunday, so its midnight
  was 23:00. A test that moves a clock over the end of October needs the extra hour.
