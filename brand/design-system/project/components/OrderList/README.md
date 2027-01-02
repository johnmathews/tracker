The order of the programmes: seven places that repeat, today's first, each moved by its grip and each holding a running programme or a rest day. It is the Programmes page's Order tab (spec `docs/specs/2027-01-01-programme-order.md` §4, mockup `270101-programme-order`, 1 A).

## Use

- **Where:** the ProgrammesPage card's Order tab, after Started, in the page's column.
- **The rows:** seven, at least 76u tall (80px on a phone), a `line` rule under each. Left to right: a RowGrip, the programme, its session's activities, and its day.
- **The programme** is its tracker's name at the page's name size and 600, with a 3px line in the tracker's colour under it, as wide as the name. A Lucide `chevron-down` in `ink-secondary` follows it. A rest day is "Rest" at weight 400, with no line.
- **Pressing a name** opens the device's own list of choices: each programme that hasn't ended, then Rest. It is a `<select>` over the drawn name, so a phone shows its own picker. A pick is saved at once.
- **The activities** are in the page's text, `ink-secondary`. Up to three are named: "Swings, Clean and press, Get-up". With more, two are named and the rest counted: "Push-ups, Hangs and 4 more". A programme with nothing to do on its day says "Rest day".
- **The day** is "Today" in `ink` at 600, "Tomorrow", or "Sun 3 Jan". A place whose session was done out of turn says "Done Thu 31 Dec", and is passed over once.
- **On a phone** the activities go under the name, and the day stands level with the name at the row's end.
- **A drag** is the RowGrip card's: after 4px the row lifts onto `panel` with a 1px `line` edge, `radius-sm` and the overlay shadow. It keeps to the list, and the others make room (160ms). Let go, it is saved. Near the window's top or foot the page scrolls under it.
- **A press held on a row** selects none of its words: a phone would otherwise start picking text (K523).
- **Saving:** every finished move or pick is saved once, and the list shows it at once. The days are dealt out again in the new order. Moves made while one is being saved are sent after it, in turn.
- **Under the list,** in `ink` at the page's text size, one line for each programme it is true of:
  - "Heavy Clubs has one session here. Its goal is two a week." when its places don't match its goal.
  - "Heavy Clubs isn’t in the order." when it has no place.
- **Before there is an order,** the rows show the one offered, with the same grips and pickers. The first move or pick saves the offer and the change to it. An InlineMessage over the list says when only the offer was saved ("The order has started, but your change wasn’t saved. Make it again."), or when the order had moved on by then ("The order has moved on. Make your change again."). **Use this order** (Button, primary) under them starts it as it is (K523).
- **With no programme running** there is one line and no control: "No programme is running. Start one from the Library."

## States

| State | Look |
| --- | --- |
| An order | seven rows, each with its grip and picker |
| Carried | the row lifted on `panel`, its grip pressed |
| Offered | the same rows, then Use this order |
| Being started | Use this order with `aria-busy="true"` |
| A save that failed | the order as the server has it, and why in an InlineMessage (error) over the list |
| Changed on another device | the newer order, and over it an InlineMessage (info): "The order changed on another device. This is the newest one." |
| Offline | grips and pickers disabled, and the page's InlineMessage (info): "Can’t reach the server, so the order can’t be changed now. Try again when you’re online." |
| No programme | the one line |
| An order that couldn't be read | an InlineMessage (error): "The order couldn’t be read. Try again in a while." |

## Accessibility

- The rows are an `<ol>` named "Order", so each place is said.
- The keyboard is the RowGrip's: Space picks a row up, ↑ and ↓ move it (240ms), Space puts it down and saves, Escape puts it back and stays on the page. Each grip is described by those keys.
- A polite live region says each step: "Kettlebells picked up, 1 of 7. Up and Down move it.", "Kettlebells, 2 of 7.", "Kettlebells put down.", "Kettlebells put back."
- Each picker is named by its place, "Place 2", and its value is the programme. Its focus ring goes round the drawn name.
- Focus stays on the grip or the picker that was used once the order is saved. Use this order goes as the order starts, so focus moves to the first grip.
- Reduced motion: nothing slides.
- The tracker's colour is never alone: the name says which programme it is.

## For the app

`src/components/programmes/OrderTab.vue`, with the moving and saving in `src/composables/orderArrange.ts` and the words in `src/lib/orderRows.ts`. Test ids: `programmes-order`, each row `order-row`, with `order-pick`, `order-activities` and `order-when` in it, `order-note` for each line under the list, `order-use`, `order-message`, `order-none` and `order-said`.

## You provide

The seven places as the server works them out, each with its programme, the session's activities and its day or the day it was done; each programme's name, colour and goal; and what saving the seven places does.
