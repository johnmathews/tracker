import { beforeEach, describe, expect, it } from 'vitest'
import { OPEN_GROUPS_KEY, useOpenGroups } from '@/composables/openGroups'

beforeEach(() => localStorage.clear())

describe('which groups are open, on this device (K277, K279)', () => {
  it('folds every group until it is opened, and keeps each tracker’s apart', () => {
    const strength = useOpenGroups(() => 'exercise')
    expect(strength.isOpen('g:push ups')).toBe(false)
    strength.toggle('g:push ups')
    expect(strength.isOpen('g:push ups')).toBe(true)
    expect(useOpenGroups(() => 'mobility').isOpen('g:push ups')).toBe(false)
    expect(JSON.parse(localStorage.getItem(OPEN_GROUPS_KEY)!)).toEqual(['exercise|g:push ups'])
    strength.toggle('g:push ups')
    expect(strength.isOpen('g:push ups')).toBe(false)
  })

  it('reads what this device kept when a grid mounts, and anything else as none', () => {
    localStorage.setItem(OPEN_GROUPS_KEY, JSON.stringify(['exercise|g:hangs', 7]))
    expect(useOpenGroups(() => 'exercise').isOpen('g:hangs')).toBe(true)
    localStorage.setItem(OPEN_GROUPS_KEY, '{not json')
    expect(useOpenGroups(() => 'exercise').isOpen('g:hangs')).toBe(false)
    localStorage.setItem(OPEN_GROUPS_KEY, '{"a":1}')
    expect(useOpenGroups(() => 'exercise').isOpen('g:hangs')).toBe(false)
  })
})
