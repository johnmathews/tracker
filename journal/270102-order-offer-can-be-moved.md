# 270102: The offered order can be moved at once

John opened the Order tab on an iPhone after the release and couldn't change anything. Decisions K522 and K523.

## 1. What went wrong

- **Confirmed:** production had no `PUT /api/order` from John's phone, and the account had no order. The list was the offered
  one, which had no grips and no pickers.
- **Confirmed:** at an iPhone 14's size in WebKit, Use this order was 110px below the screen. Nothing above it said the list
  was only to read, or that there was a button.
- **Strongly supported:** a press held on a row picked up its words, since only the grips blocked selection. Nothing on the
  Mac shows an iPhone's long press, so the test checks the style instead.
- The tests covered the offered list, and they expected it to have no grips. None asked what a person sees first.

## 2. What changed

- The offered list has its grips and pickers. The first change saves the offer, then the change. They are two saves because
  the offer counts from Monday and its rows from today. When the order then has other places than those drawn, the change is
  left out and the page says so.
- Rows select no text.
- The sidebar's Programmes library is Programmes, as the page's title is.

John suggested calling the button Edit. With the grips there from the start there is no step to name, and John picked that.
Three saves reached the local server while John tried the first copy on the iPhone. The second copy, with the offered list as
it is now, had no save from it: there, a finger drag is tested only in Chromium.

## 3. What is deliberately not done

- Use this order stays at the foot, for taking the offer as it is.
- Dragging a row by its name: a finger on the row still scrolls the page.

## 4. Found by the review after the release

The code review and docs audit ran after the push, not before it. Each of these has a test that failed first.

- **Confirmed by tracing:** when the offer was saved and the change to it wasn't, the page said nothing had changed. It says
  now that the order has started.
- Use this order could ask for a change to be made again when there was none.
- Focus jumped to the first row when Use this order finished, and put down a row picked up meanwhile.
- A save with no answer may have been saved, so the order is read again.
- A programme's mark makes the app read the offer again, as it does the order.
