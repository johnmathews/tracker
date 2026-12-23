A small modal question before something that can't be undone, in the activity modal's frame: the question, what will happen, then two buttons. It replaces every `window.confirm` in the app.

## Use

- **The frame (K384, mockup `261222-margins-keys-dialogs`, 4 A):** the activity modal's, small: `panel`, 1px `line` border, `radius-lg`, `shadow-overlay`, on the `scrim` at 40%, at most max(400px, 600u) wide (K55). The question and × over a 1px `line`, the facts, then the buttons at the right end under another `line`. ShortcutsDialog has the same frame.
- **Title** in `title-2` at max(22px, 27u): the question, naming the thing ("Remove Push-ups?").
- **Body** in `body` at max(18px, 19u): the facts, briefly, then what stays. No "Are you sure", no warning icon, no capitals. A line break in the message is kept, so each sentence can sit on its own line (K129).
- **Buttons:** secondary "Cancel", then the verb from the title. Never "OK" or "Yes". ×, Escape, Q and X cancel too (K395).
- **Taking something away is red (K384):** with `removes`, the verb is the danger Button with its bin, the same button as the activity modal's Remove. It says "Remove" everywhere: an activity, a tracker, a conversation, a programme. Signing out, leaving, copying and publishing keep the `ink` primary. This replaces K8's and K332's ink verb here.
- Ask only when something is lost. Importing a file only adds plans and marks ("Existing plans and marks stay as they are"), so it confirms inline in Settings, not here.

The app's cases, rewritten in voice:

| Where | Today (`window.confirm`) | ConfirmDialog |
| --- | --- | --- |
| `ItemPage.vue`, the modal's Remove (K120, K127, K332, K384) | "Remove Push-ups?" | **Remove Push-ups?** It comes off this week and the weeks after. Earlier weeks keep it, with its marks and notes. · Cancel · Remove |
| `ProfilePage.vue`, Sign out | "2 changes haven't synced yet. Sign out anyway?" | **Sign out now?** Two changes on this device haven't reached the server yet. Signing out now loses them. · Cancel · Sign out |
| `ProfilePage.vue`, Sign out of a visitor demo (5A, `mockups/261205-visitor-demo`) | (new with the visitor demo) | **End the demo?** This deletes the demo account and its weeks. To keep them, choose “Keep this account” instead. · Cancel · End demo |

A demo always asks before signing out, changes waiting or not, because signing out deletes it; a member is asked only when changes haven't reached the server. Removing a food uses the first pattern ("Remove Fish?"). The removal touches only this week's plan and the weeks that follow it without a plan of their own; it never deletes the log.

## States

| State | Look |
| --- | --- |
| Open | focus on Cancel |
| Removes | the verb is the danger Button, `trash-2` before it |
| Busy (signing out) | the verb keeps its label, `aria-busy="true"` |
| Failed | an InlineMessage (error) above the buttons, saying what happened and what to do |

## Accessibility

- `role="alertdialog"`, `aria-modal="true"`, `aria-labelledby` on the title and `aria-describedby` on the body, so a screen reader reads both on open.
- Focus starts on Cancel, the safe choice; Escape cancels; focus returns to the control that asked, without scrolling the page (K174).
- Built on Reka UI's AlertDialog (K1), which handles the focus trap and the inert page.
- × is never focused first, so Enter can't close the question by accident or miss Cancel.
- `on-ink` on `ink`, `error-ink` on `danger-fill` and `control-border` on `panel` are measured by the gate.

## You provide

The title (a question with the thing's name), the body, the verb, `removes` when it takes something away, and the confirm and cancel handlers.
