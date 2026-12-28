import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import SharedActivities from '@/components/SharedActivities.vue'
import type { ProgrammeDoc } from '@/lib/programmes'

describe('SharedActivities', () => {
  it('names each activity’s recommended days, and says nothing without any (K415)', () => {
    const doc: ProgrammeDoc = {
      name: 'Bodyweight',
      kind: 'strength',
      weeks: 8,
      activities: [
        { key: 'press-ups', name: 'Press-ups', recommendedDays: ['wed', 'sat'] },
        { key: 'plank', name: 'Plank' },
      ],
    }
    const rows = mount(SharedActivities, { props: { doc } }).findAll(
      '[data-testid="shared-activity"]',
    )
    expect(rows[0]!.get('[data-testid="shared-days"]').text()).toBe('Recommended: Wed and Sat')
    expect(rows[1]!.find('[data-testid="shared-days"]').exists()).toBe(false)
  })
})
