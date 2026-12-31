# Add activity in the menu, and Edit tracker

John could not find how to add an activity to a programme, and read "Edit plan" on Eating & Drinking as a bug.

## 1. What changed

- A programme's group in the sidebar starts with **Add activity**, key A. It opens the programme's overview with the form
  open (K511). The server's preview and confirm are the ones the overview's button already used.
- The edit item says **Edit tracker** on a tracker and **Edit plan** on a programme (K512).
- Nothing in the API changed.

## 2. The choice

"Edit plan" worked as designed: one label for every tracker. I recommended "Edit tracker" everywhere, because the mode
can't change a programme's plan. John picked two labels (mockup `261231-programme-menu`, B), so that the app's two big
concepts can be told apart: a tracker is static, a programme ramps up or down.

## 3. After the release

The change went live at 18:35 CET, on the second try: the registry refused the first push of the API image with "blob
unknown to registry", and a plain re-run went through. A registry fault is suspected, not proven.

The wrap-up's code review then found two faults in the live version, both confirmed by a failing test:

- With a slow load, the form opened over a dialog or the sidebar opened meanwhile, and took its focus. Now it stays shut.
- Closing the form left focus on nothing. Now the overview's own Add activity has it.

The review also broke seven behaviours on purpose with no unit test failing. Each has a test now. A docs audit corrected
about 25 lines that still described the old menu.

## 4. What is deliberately not done

- **Edit plan on a programme still only changes the name**, and the daily target when it is on. John chose the label
  knowing this. The activities change on the Programme page.
- **The mode keeps the name Edit plan in code and documents.** A rename would touch hundreds of lines for no change on screen.
