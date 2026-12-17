/**
 * jsdom lays nothing out: puts tracker `id`'s screen in the window, the others out of it, and
 * scrolls, as the page does when it moves to that screen, so the band's icons and Edit plan's bar
 * (screenInView) follow it.
 */
export function showScreen(id: string): void {
  const sections = [...document.querySelectorAll<HTMLElement>('section[data-planner-screen]')]
  const at = sections.findIndex((s) => s.dataset.tracker === id)
  sections.forEach((s, i) => {
    const top = (i - at) * 800
    s.getBoundingClientRect = () =>
      ({
        top,
        bottom: top + 800,
        height: 800,
        left: 0,
        right: 0,
        width: 0,
        x: 0,
        y: top,
      }) as DOMRect
  })
  window.dispatchEvent(new Event('scroll'))
}
