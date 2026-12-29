import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// The print block in main.css writes the light theme's colours out literally, because a dark
// screen must still print light; this keeps them from drifting from tokens.json.
const css = readFileSync(join(import.meta.dirname, '../main.css'), 'utf8')
const tokens = JSON.parse(
  readFileSync(
    join(import.meta.dirname, '../../../brand/design-system/project/tokens.json'),
    'utf8',
  ),
) as { color: { tokens: { name: string; value: { light: string } }[] } }
/** The print block itself, at the stylesheet's top level: a rule may have a small one of its own. */
const PRINT = '\n@media print {'
const light = new Map(tokens.color.tokens.map((t) => [t.name, t.value.light]))

function printRoles(): Map<string, string> {
  const from = css.indexOf(PRINT)
  expect(from).toBeGreaterThanOrEqual(0)
  const block = css.slice(from, css.indexOf('\n  }', css.indexOf(':root,', from)))
  return new Map([...block.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!.trim()]))
}

describe('print', () => {
  it('keeps the light theme’s words, boxes and marks in either theme', () => {
    const roles = printRoles()
    for (const role of [
      'line',
      'control-border',
      'ink',
      'on-ink',
      'ink-secondary',
      'error-ink',
      'caution-ink',
      'paused-ink',
      'pen',
      'pen-partial',
      'pen-missed',
    ]) {
      expect([role, roles.get(role)]).toEqual([role, light.get(role)])
    }
  })

  it('leaves the paper white: every surface is transparent', () => {
    const roles = printRoles()
    for (const role of ['canvas', 'panel', 'tile']) {
      expect([role, roles.get(role)]).toEqual([role, 'transparent'])
    }
  })

  it('prints paper on a pen in the light canvas: a stamped symbol and a count (K202)', () => {
    const block = css.slice(css.indexOf(PRINT))
    for (const selector of [
      "[data-slot='day-mark-symbol'][data-stamped='true']",
      "[data-slot='day-mark-count']",
    ]) {
      const rule = block.slice(block.indexOf(selector), block.indexOf('}', block.indexOf(selector)))
      expect([selector, rule.match(/color:\s*([^;]+);/)?.[1]]).toEqual([
        selector,
        light.get('canvas'),
      ])
    }
  })

  it('prints a rest day’s name and “rest” in the light rest ink, and no band (K224)', () => {
    const roles = printRoles()
    for (const colour of ['green', 'blue', 'violet', 'sand']) {
      const ink = `rest-${colour}`
      expect([ink, roles.get(ink)]).toEqual([ink, light.get(ink)])
      const band = `rest-band-${colour}`
      expect([band, roles.get(band)]).toEqual([band, 'transparent'])
    }
    expect(roles.get('rest-band')).toBe('transparent')
  })

  it('paints the band on screen only, and a pseudo-element only on a box cell, under no text (K224, K230)', () => {
    /** The headers of the blocks open at `at`: `@media screen`, then any nested ones. */
    const openAt = (at: number): string[] => {
      const open: string[] = []
      let head = 0
      for (let i = 0; i < at; i++) {
        if (css[i] === '{') {
          open.push(
            css
              .slice(head, i)
              .replace(/\/\*[\s\S]*?\*\//g, '')
              .trim(),
          )
          head = i + 1
        } else if (css[i] === '}') {
          open.pop()
          head = i + 1
        } else if (css[i] === ';') head = i + 1
      }
      return open
    }
    const rules = [...css.matchAll(/^\s*([^{}\n]*\[data-rest\][^{}\n]*)\{/gm)]
    expect(rules.length).toBeGreaterThan(0)
    for (const rule of rules) {
      const selector = rule[1]!.trim()
      expect([selector, openAt(rule.index!).some((h) => /^@media screen\b/.test(h))]).toEqual([
        selector,
        true,
      ])
      // The foot and the folded boxes are a day cell's ::after and ::before: a day cell has no
      // words. The heading's name and "rest" always sit on a real background axe can measure.
      const pseudos = selector.split(',').filter((part) => /::?(before|after)/.test(part))
      expect(pseudos.filter((part) => !/td\[data-rest\][^ ]*::(before|after)/.test(part))).toEqual(
        [],
      )
    }
  })
})
