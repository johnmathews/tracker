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

## 3. What is deliberately not done

- **Edit plan on a programme still only changes the name**, and the daily target when it is on. John chose the label
  knowing this. The activities change on the Programme page.
- **The mode keeps the name Edit plan in code and documents.** A rename would touch hundreds of lines for no change on screen.
