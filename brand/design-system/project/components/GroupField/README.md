The activity page's Group field (K280): plain words that put a strength or mobility activity in a group, offering the tracker's groups as you type, or a new one.

## Use

- **Where:** on the activity page, for a strength or mobility activity in the week, or a new one: on a laptop in the modal's head beside the name (K330), folded under the name. A programme's activity has none, since its plan is its programme's. A new activity's field waits, disabled, until its name goes in.
- **Look:** the label "Group" at the left in the page's label column (K321; above, outside a page that provides `LABEL_COLUMN`; **in the head**, `inline`, at its own width with the words 12u after it, K330), at the page's text size, the plain words to its right with no box, fill or border, as every field on the page (K262), "Add to a group" in `ink-secondary` while empty. It has no hint line (K318). A group's name is at most 40 characters.
- **The list:** on focus, and as you type, a panel under the field (Menu card's look: `panel`, 1px `line` edge, `radius-lg`, the overlay shadow; at most 360px wide, its left under the words) lists the groups whose names hold the words, in plan order, each with its size on the right in `ink-secondary` ("4 activities"). When no group is called what was typed, the last option is "New group “Archer”". The option the arrows are on takes a `tile` fill, as one under the pointer does; each is at least 44px tall.
- **Saving:** a pick, Enter or leaving the field saves it, as the page's other fields do (K259). The activity joins the group at its top, or starts a new group where it stands (K280). An empty field takes it out of its group, to just after it. Typing the group it is in already, in any case, changes nothing.
- **Escape:** shuts the list; a second Escape puts the saved group back in the field.

## States

Empty; holding a group; in the head (inline); the list open with an option picked out; a new group offered; disabled (a new activity with no name yet); focus by keyboard (the 2px focus ring), none from a pointer.

## Accessibility

- The ARIA combobox pattern: the input has `role="combobox"`, `aria-autocomplete="list"`, `aria-expanded` and `aria-controls` naming the listbox, and `aria-activedescendant` naming the option the arrows are on, so focus stays in the field. The listbox is named "Groups".
- The label is a real `<label>`; the field has no `aria-describedby` (K318).
- `ink-secondary` on `canvas` and on `panel` meets 4.5:1 in both themes.

## You provide

The activity's group ("" for none), whether it sits in the modal's head (`inline`), the tracker's groups with their sizes, and what to do with the group settled on.
