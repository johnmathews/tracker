# 2026-12-29: the server keeps what was typed

> Purpose: what the review of 2026-12-29 changed in the API's data layer. The decisions are K458 and K459.

## 1. What changed

- **Two devices:** the app's read of the account, and the export, see the database at one moment. Before, a save from
  another device could land between a note and its revision, and the next edit here replaced that device's note
  with no conflict.
- **Daily targets:** a settings change that leaves out a daily target no longer resets it to 3, and
  the web app no longer sends them with one. Its copy could be older than a target set on another device or by
  Claude, and changing any setting would put the old target back. The server's half went live first, because
  the app relies on it.
- **Programmes:** Undo after End activity brings back the notes, link and recommended days, also when the activity had no
  day yet. An activity added again after an undone add shows its new notes.
- **Import:** a programme run in a file is checked the way the app checks its own, and its stored days count towards
  the account's storage limit before anything is saved. The check runs before the import holds the database, so other
  people's saves don't wait for it. A file's runs are read one at a time, and only the rows they store are kept.

## 2. Worth knowing

- **SQLite gives each statement its own view** when no transaction is open. Two reads that belong together need
  `db.reading`. It takes no write lock, so it costs other people nothing.
- **How the race is tested:** another connection saves before every statement the read runs
  (`saves_between_reads` in `test_details.py`). It holds whatever order the reads come in.
- **A row that replaces another keeps counting its revision.** Starting again at 1 would let a device that still
  holds the old text at revision 1 write over the new.
