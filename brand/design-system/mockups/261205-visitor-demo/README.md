# The visitor demo: its entry, notice, keep form, end line and sign-out

**Question:**
1. How a visitor starts the demo from the sign-in page.
2. The notice inside the demo.
3. The keep-account form.
4. What the sign-in page says once a demo has ended.
5. The words of the guest sign-out confirmation.

Every option is drawn from existing components (Panel, Button, TextLink, TextField, InlineMessage, Banner, Dialog, ConfirmDialog). The rest of each screen stays as it is.

**Status:** decided: 1A, 2B, 3A, 4A, 5A (K217 in docs/decisions.md; built 2026-12-05).

**Link:** https://claude.ai/artifact/YLSBRCzoUoH5LYTnQSaa2w

## Options

### 1. The way in

- **A.** An "or" rule under the form, then a full-width secondary "Try the demo" button with one caption line: "Sample weeks in an account of your own. No email needed. It’s deleted after a day." When the demo can't start, an InlineMessage takes the caption's place. (Recommended: visible without scrolling, and Sign in stays the primary action.)
- **B.** No button. The last line reads "New here? Create an account, or try the demo first."
- **C.** A tile panel under the sign-in card: "See it first. Try Tracker with three weeks of sample marks…" and the button.

### 2. The notice

- **A.** A neutral Banner with a clock icon: "**This is a demo.** It and its weeks are deleted tomorrow at 21:40.", with a secondary "Keep this account" button. (Recommended: the same pattern as "Confirm your email".)
- **B.** A slim caption line under the header with "Keep this account" as a text link.

### 3. Keeping the account

- **A.** A Dialog over the current page: email, password, repeat, then "Cancel" and "Keep account". (Recommended: the visitor stays in place.)
- **B.** Its own card at its own address, shaped like Create an account, with a "Back to the demo" link.

### 4. When a demo has ended

- **A.** The sign-in card's intro reads "Your demo has ended, and its account was deleted. Try it again, or create an account to keep your weeks." (Recommended: nothing new on the page.)
- **B.** A neutral Banner above the card: "**Your demo has ended.** Its account was deleted."

### 5. Signing out of a demo

- **A.** "End the demo?" / "This deletes the demo account and its weeks. To keep them, choose “Keep this account” instead." / "Cancel", "End demo". (Recommended: it names the act and the way out.)
- **B.** "Sign out of the demo?" / "Signing out deletes this demo account and everything in it." / "Stay", "Sign out and delete".

## Decision

John, 2026-12-05, picking from the options in chat: 1 "A. Second button", 2 "B. Slim line", 3 "A. Dialog over page", 4 and 5 "4A + 5A". 2B is not a Banner use: it is a new component, DemoNotice, which gets its own card before the app uses it.

## Rounds

- **1, 2026-12-05:** the first options.
- **2, 2026-12-05:** John's picks recorded; each question marked decided on the page.
