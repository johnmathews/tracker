import { beforeEach, describe, expect, it } from 'vitest'
import { useOpenGroups } from '@/composables/openGroups'
import { OPEN_GROUPS_KEY } from '@/lib/storage'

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

  it('keeps a renamed group open under its new key, and leaves a folded one folded (K282)', () => {
    const strength = useOpenGroups(() => 'exercise')
    strength.toggle('g:hangs')
    strength.move('g:hangs', 'g:pulls')
    expect(strength.isOpen('g:hangs')).toBe(false)
    expect(strength.isOpen('g:pulls')).toBe(true)
    expect(JSON.parse(localStorage.getItem(OPEN_GROUPS_KEY)!)).toEqual(['exercise|g:pulls'])
    strength.move('g:legs', 'g:squats')
    expect(strength.isOpen('g:squats')).toBe(false)
    strength.move('g:pulls', 'g:pulls')
    expect(strength.isOpen('g:pulls')).toBe(true)
  })
})
