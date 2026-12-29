import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const SYSTEM = 'brand/design-system'

describe('the design system’s gate (docs/brand.md §10)', () => {
  it('requires every component that has a card, so deleting one fails', () => {
    const cards = readdirSync(`${SYSTEM}/project/components`, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && entry.name !== 'lib')
      .map((entry) => entry.name)
    const checks = JSON.parse(readFileSync(`${SYSTEM}/checks.json`, 'utf8')) as {
      required_components: string[]
    }
    expect([...checks.required_components].sort()).toEqual(cards.sort())
  })
})
