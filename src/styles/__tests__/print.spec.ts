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
const light = new Map(tokens.color.tokens.map((t) => [t.name, t.value.light]))

function printRoles(): Map<string, string> {
  const from = css.indexOf('@media print {')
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
    const block = css.slice(css.indexOf('@media print {'))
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

  it('paints the band on screen only: its rules sit in a screen block, never a pseudo-element', () => {
    const rules = [...css.matchAll(/^\s*([^{}\n]*\[data-rest\][^{}\n]*)\{/gm)]
    expect(rules.length).toBeGreaterThan(0)
    for (const rule of rules) {
      const before = css.slice(0, rule.index)
      const media = before.slice(before.lastIndexOf('@media'))
      expect([rule[1]!.trim(), media.split('{')[0]!.trim()]).toEqual([
        rule[1]!.trim(),
        '@media screen',
      ])
      expect(rule[1]).not.toMatch(/::?(before|after)/)
    }
  })
})
