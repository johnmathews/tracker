# 2026-12-23: the top of every page, and Ask's width

> Purpose: why the pages beside the week got its top line, and what the build turned up. The
> decisions are K397 to K402.

## 1. What changed

- Ask, Programmes, a programme, Work and the builder start with the tracker's own top line: Menu, the
  way back by the tracker's name, and the title in the middle. A phone's Settings, Profile and New
  tracker have it too.
- The sidebar opens on every page. H goes to the first tracker, and B and Esc go back.
- The list of shortcuts greys what doesn't work on the page.
- Ask's answers are 40% wider, in one centred column with the question box. The View switch is hidden.
- Programmes, a programme and Work use the week's sizes.

## 2. What the build turned up

- **The way back now keeps its word.** The week used to come back on its first tracker after some
  pages. With a name on the link, it has to rest on that tracker, so App reads the tracker before
  the week is drawn again.
- **Two buttons on Programmes had the wrong size.** Edit and Build a programme are links dressed as
  buttons. The page's sizes look for `data-slot="button"`, which they lacked.
- **Ask left an extra step in the history.** Its arrow was a plain link, so Back after it returned to
  Ask. Every page now goes back through history when the week opened it.
- **Ask is off on a local stack.** It needs an Anthropic key. For the preview, `ANTHROPIC_BASE_URL`
  pointed the API at a small local server with one canned answer, and a dummy key turned Ask on.
