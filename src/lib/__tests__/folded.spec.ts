import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FOLDED, SHORT } from '@/lib/folded'

// The script picks a page or a dialog, and the stylesheet lays it out: both must change at the
// same size, or the app shows half of each.
const css = readFileSync(join(import.meta.dirname, '../../styles/main.css'), 'utf8')
const queries = [...css.matchAll(/@media ([^{]+)\{/g)].map((m) => m[1]!.replace(/\s+/g, ' ').trim())

/** The media query a `@custom-variant` of main.css stands for. */
function variant(name: string): string {
  const block = css.slice(css.indexOf(`@custom-variant ${name} {`))
  return /@media ([^{]+)\{/.exec(block)![1]!.replace(/\s+/g, ' ').trim()
}

describe('the screen sizes in script and stylesheet', () => {
  it('folds at the same size in both', () => {
    expect(variant('folded')).toBe(FOLDED)
  })

  it('is short at the same height in both', () => {
    // The stylesheet says it in the newer form, for a screen only.
    const said = `screen and ${SHORT.replace('max-height: 540px', 'height <= 540px')}`
    expect([variant('short'), variant('low')]).toEqual([said, said])
  })

  it('folds at one size in every rule of the stylesheet', () => {
    const upright = queries.filter((q) => /portrait\) and \(width </.test(q))
    expect(upright.length).toBeGreaterThan(10)
    expect(upright.filter((q) => !q.startsWith(FOLDED))).toEqual([])
  })
})
