import { afterEach, describe, expect, it, vi } from 'vitest'
import { addIn } from '@/lib/screens'

afterEach(() => {
  document.body.innerHTML = ''
  vi.restoreAllMocks()
})

/** A tracker's screen with the worded Add and, on a short screen's Edit plan, the icon (K284). */
function screen(): HTMLElement {
  document.body.innerHTML = `
    <section>
      <button data-add data-slot="section-add" id="icon"></button>
      <button data-add id="worded"></button>
    </section>`
  return document.querySelector('section')!
}

describe('a tracker’s Add button (K104, K109, K284)', () => {
  it('is the one on show', () => {
    const root = screen()
    vi.spyOn(HTMLElement.prototype, 'getClientRects').mockImplementation(function (
      this: HTMLElement,
    ) {
      return (this.id === 'icon' ? [{}] : []) as unknown as DOMRectList
    })
    expect(addIn(root)?.id).toBe('icon')
  })

  it('is the worded one where none is drawn yet', () => {
    expect(addIn(screen())?.id).toBe('worded')
  })

  it('is none without a screen or an Add', () => {
    expect(addIn(null)).toBeNull()
    document.body.innerHTML = '<section></section>'
    expect(addIn(document.querySelector('section'))).toBeNull()
  })
})
