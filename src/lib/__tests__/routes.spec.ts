import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  backToWeek,
  cameFromProgrammes,
  cameFromWeek,
  entrySeen,
  isItemHash,
  isPanelHash,
  itemHref,
  leaveForWeek,
  markFromProgrammes,
  markFromWeek,
  markPanelOver,
  markSeen,
  newItemHref,
  panelOver,
  resetEntry,
  NEW_TRACKER_HREF,
  CUSTOMISE_TRACKERS_HREF,
  isCustomiseTrackersHash,
  isNewTrackerHash,
  isProfileHash,
  PROFILE_HREF,
  parseItemHash,
  parseNewHash,
  parseSettingsHash,
  isProgrammesHash,
  isNewProgrammeHash,
  parseEditProgrammeHash,
  editProgrammeHref,
  NEW_PROGRAMME_HREF,
  parseProgrammeHash,
  programmeHref,
  PROGRAMMES_HREF,
  SETTINGS_TABS,
  settingsHref,
  settingsTabsFor,
  webHost,
  workHref,
  parseWorkHash,
} from '@/lib/routes'

afterEach(() => {
  vi.restoreAllMocks()
  history.replaceState(null, '', '/')
})

describe('an item’s address (#/item/<section>/<id>)', () => {
  it('names the section and the id, the id encoded', () => {
    expect(itemHref('exercise', 'pu')).toBe('#/item/exercise/pu')
    expect(itemHref('diet', 'a/b c')).toBe('#/item/diet/a%2Fb%20c')
  })

  it('reads back what it wrote', () => {
    expect(parseItemHash('#/item/exercise/pu')).toEqual({ section: 'exercise', id: 'pu' })
    // Any tracker id reads: whether the account has it is the app's to check (K123).
    expect(parseItemHash(itemHref('xk3j9a2b1c', 'pu'))).toEqual({ section: 'xk3j9a2b1c', id: 'pu' })
    expect(parseItemHash(itemHref('diet', 'a/b c'))).toEqual({ section: 'diet', id: 'a/b c' })
  })

  it('reads nothing from an address that names no section or no good id', () => {
    for (const hash of [
      '',
      '#/',
      '#/settings',
      '#/item/exercise',
      '#/item/exercise/',
      '#/item/a.b/pu',
      '#/item/a%20b/pu',
      `#/item/${'t'.repeat(65)}/pu`,
      '#/item/__proto__/pu',
      '#/item/exercise/__proto__',
      '#/item/exercise/%E0%A4%A',
      `#/item/exercise/${'x'.repeat(129)}`,
      '#/item/exercise/pu/more',
    ])
      expect(parseItemHash(hash)).toBeNull()
  })

  it('knows an item address by its start, good or not', () => {
    expect(isItemHash('#/item/food/pu')).toBe(true)
    expect(isItemHash('#/settings')).toBe(false)
  })
})

describe('the new item page’s address (#/new/<section>, K104)', () => {
  it('names the section, and reads it back', () => {
    expect(newItemHref('cardio')).toBe('#/new/cardio')
    expect(parseNewHash('#/new/cardio')).toBe('cardio')
    expect(parseNewHash(newItemHref('diet'))).toBe('diet')
    expect(parseNewHash(newItemHref('x-new_1'))).toBe('x-new_1')
  })

  it('reads nothing from any other address', () => {
    for (const hash of [
      '',
      '#/',
      '#/new',
      '#/new/',
      '#/new/a.b',
      '#/new/__proto__',
      '#/new-tracker',
      '#/new/exercise/x',
      '#/item/exercise/pu',
    ])
      expect(parseNewHash(hash)).toBeNull()
  })
})

describe('the new tracker page’s address (#/new-tracker, K124)', () => {
  it('knows its own address and no other', () => {
    expect(isNewTrackerHash(NEW_TRACKER_HREF)).toBe(true)
    expect(NEW_TRACKER_HREF).toBe('#/new-tracker')
    for (const hash of ['', '#/', '#/new-tracker/x', '#/new/tracker', '#/new-trackers'])
      expect(isNewTrackerHash(hash)).toBe(false)
  })
})

describe('Customise trackers’ address (#/customise-trackers, K431)', () => {
  it('knows its own address and no other', () => {
    expect(isCustomiseTrackersHash(CUSTOMISE_TRACKERS_HREF)).toBe(true)
    expect(CUSTOMISE_TRACKERS_HREF).toBe('#/customise-trackers')
    // The address it had as Arrange trackers (K442).
    expect(isCustomiseTrackersHash('#/arrange-trackers')).toBe(true)
    for (const hash of ['', '#/', '#/customise-trackers/x', '#/new-tracker'])
      expect(isCustomiseTrackersHash(hash)).toBe(false)
  })
})

describe('Profile’s address (#/profile, K106)', () => {
  it('knows its own address and no other, and opens no panel itself (K339 is App’s)', () => {
    expect(PROFILE_HREF).toBe('#/profile')
    expect(isProfileHash(PROFILE_HREF)).toBe(true)
    for (const hash of ['', '#/', '#/profile/', '#/profiles', '#/settings'])
      expect(isProfileHash(hash)).toBe(false)
    expect(isPanelHash(PROFILE_HREF)).toBe(false)
  })
})

describe('the Programmes page’s address (#/programmes, spec §9.1)', () => {
  it('knows its own address and no other', () => {
    expect(PROGRAMMES_HREF).toBe('#/programmes')
    expect(isProgrammesHash('#/programmes')).toBe(true)
    for (const hash of ['', '#/', '#/programmes/x', '#/programme', '#/programme/x'])
      expect(isProgrammesHash(hash)).toBe(false)
  })
})

describe('a programme’s overview address (#/programme/<tracker>, spec §9.2)', () => {
  it('names the tracker, and reads back what it wrote', () => {
    expect(programmeHref('xk3j9a2b1c')).toBe('#/programme/xk3j9a2b1c')
    expect(parseProgrammeHash(programmeHref('xk3j9a2b1c'))).toBe('xk3j9a2b1c')
  })

  it('reads nothing from an address that names no tracker id', () => {
    for (const hash of ['', '#/programme/', '#/programme/a/b', '#/programmes', '#/programme/A B'])
      expect(parseProgrammeHash(hash)).toBeNull()
  })
})

describe('a plain tracker’s Work page address (#/work/<tracker>, K289)', () => {
  it('names the tracker, and reads back what it wrote', () => {
    expect(workHref('exercise')).toBe('#/work/exercise')
    expect(parseWorkHash(workHref('xk3j9a2b1c'))).toBe('xk3j9a2b1c')
  })

  it('reads nothing from an address that names no tracker id', () => {
    for (const hash of ['', '#/work/', '#/work/a/b', '#/works/exercise', '#/work/A B'])
      expect(parseWorkHash(hash)).toBeNull()
  })
})

describe('the Settings tabs’ addresses (#/settings/<tab>, K119)', () => {
  it('has a tab per section, in the page’s order', () => {
    expect(SETTINGS_TABS).toEqual(['appearance', 'daily-goal', 'data', 'connections', 'labs'])
  })

  it('names each tab, and reads it back', () => {
    expect(settingsHref()).toBe('#/settings')
    expect(settingsHref('connections')).toBe('#/settings/connections')
    for (const tab of SETTINGS_TABS) expect(parseSettingsHash(settingsHref(tab))).toBe(tab)
  })

  it('leaves Connections out for a guest, who gets no tokens (visitor demo)', () => {
    expect(settingsTabsFor(false)).toEqual(SETTINGS_TABS)
    expect(settingsTabsFor(true)).toEqual(['appearance', 'daily-goal', 'data', 'labs'])
  })

  it('opens the first tab at the page’s own address', () => {
    expect(parseSettingsHash('#/settings')).toBe('appearance')
  })

  it('reads nothing from any other address, or a tab Settings doesn’t have', () => {
    for (const hash of [
      '',
      '#/',
      '#/settings/',
      '#/settings/goals',
      '#/settings/connections/more',
      '#/settings/__proto__',
      '#/settingsx',
      '#/profile',
    ])
      expect(parseSettingsHash(hash)).toBeNull()
  })
})

describe('leaving a page for the week (K104)', () => {
  it('goes back through history when the week opened it, else replaces this entry', () => {
    const back = vi.spyOn(history, 'back').mockImplementation(() => {})
    history.replaceState(null, '', '/#/new/exercise')
    leaveForWeek()
    expect(location.hash).toBe('#/')
    expect(back).not.toHaveBeenCalled()
    history.replaceState(null, '', '/#/new/exercise')
    markFromWeek()
    leaveForWeek()
    expect(back).toHaveBeenCalledOnce()
  })
})

describe('whether the item page was opened from the week in this tab', () => {
  it('is marked on the page’s own history entry, keeping what was there', () => {
    expect(cameFromWeek()).toBe(false)
    history.replaceState({ other: 1 }, '')
    markFromWeek()
    expect(cameFromWeek()).toBe(true)
    expect(history.state).toMatchObject({ other: 1 })
    history.replaceState('not a record', '')
    expect(cameFromWeek()).toBe(false)
    markFromWeek()
    expect(cameFromWeek()).toBe(true)
  })
})

describe('backToWeek', () => {
  function click(init: MouseEventInit = {}): MouseEvent {
    return new MouseEvent('click', { cancelable: true, button: 0, ...init })
  }

  it('goes back through history when the week is the entry before', () => {
    const back = vi.spyOn(history, 'back').mockImplementation(() => {})
    markFromWeek()
    const ev = click()
    backToWeek(ev)
    expect(ev.defaultPrevented).toBe(true)
    expect(back).toHaveBeenCalledOnce()
  })

  it('replaces the page with the week when it was opened some other way', () => {
    const back = vi.spyOn(history, 'back')
    history.replaceState(null, '', '/#/item/exercise/pu')
    const ev = click()
    backToWeek(ev)
    expect(ev.defaultPrevented).toBe(true)
    expect(back).not.toHaveBeenCalled()
    expect(location.hash).toBe('#/')
  })

  it('leaves a press with a modifier key to the browser (a new tab or window)', () => {
    const back = vi.spyOn(history, 'back')
    for (const init of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }]) {
      const ev = click(init)
      backToWeek(ev)
      expect(ev.defaultPrevented).toBe(false)
    }
    expect(back).not.toHaveBeenCalled()
  })
})

describe('webHost', () => {
  it('names the site of a web address, without www', () => {
    expect(webHost('https://youtube.com/watch?v=swing-form')).toBe('youtube.com')
    expect(webHost('  http://www.example.org/a ')).toBe('example.org')
  })

  it('is null for anything that isn’t an http or https address', () => {
    for (const text of ['', 'kettlebell', 'javascript:alert(1)', 'mailto:a@b.c', 'ftp://x.org'])
      expect(webHost(text)).toBeNull()
  })
})

describe('whether an overview was opened from the Programmes page in this tab', () => {
  it('is marked on the overview’s own entry, apart from the week’s mark', () => {
    history.replaceState({ other: 1 }, '')
    expect(cameFromProgrammes()).toBe(false)
    markFromProgrammes()
    expect(cameFromProgrammes()).toBe(true)
    expect(cameFromWeek()).toBe(false)
    expect(history.state).toMatchObject({ other: 1 })
  })
})

describe('the programme builder’s addresses (#/programmes/new, #/programmes/<id>/edit)', () => {
  it('knows the new programme address and no other', () => {
    expect(NEW_PROGRAMME_HREF).toBe('#/programmes/new')
    expect(isNewProgrammeHash(NEW_PROGRAMME_HREF)).toBe(true)
    for (const hash of ['', '#/programmes', '#/programmes/new/', '#/programmes/newer'])
      expect(isNewProgrammeHash(hash)).toBe(false)
  })

  it('names the programme to edit, and reads back what it wrote', () => {
    expect(editProgrammeHref('xmwluommflktp')).toBe('#/programmes/xmwluommflktp/edit')
    expect(parseEditProgrammeHash(editProgrammeHref('xmwluommflktp'))).toBe('xmwluommflktp')
  })

  it('reads no id from an address that is not an edit address', () => {
    for (const hash of [
      '',
      '#/programmes',
      '#/programmes/new',
      '#/programmes//edit',
      '#/programmes/a/b/edit',
      '#/programmes/A B/edit',
      '#/programmes/__proto__/edit',
      '#/programmes/x',
      '#/programmes/x/edit/',
    ])
      expect(parseEditProgrammeHash(hash)).toBeNull()
  })

  it('leaves the Programmes page’s own address exact', () => {
    expect(isProgrammesHash('#/programmes/new')).toBe(false)
    expect(isProgrammesHash('#/programmes/x/edit')).toBe(false)
  })
})

describe('the page under the PageDialog (K319)', () => {
  afterEach(() => history.replaceState(null, '', '/'))

  it('knows the addresses the modal opens: an item’s page and the new item page', () => {
    expect(isPanelHash('#/item/exercise/sq')).toBe(true)
    expect(isPanelHash('#/item/exercise/a/b')).toBe(true)
    expect(isPanelHash('#/new/exercise')).toBe(true)
    expect(isPanelHash('#/new-tracker')).toBe(false)
    expect(isPanelHash('#/work/exercise')).toBe(false)
    expect(isPanelHash('#/')).toBe(false)
  })

  it('notes the page under it on the entry, beside what else the entry holds', () => {
    history.replaceState(null, '', '/#/item/exercise/sq')
    expect(panelOver()).toBeNull()
    markFromWeek()
    markPanelOver('#/programme/t1')
    expect(panelOver()).toBe('#/programme/t1')
    expect(cameFromWeek()).toBe(true)
    // Another entry has none.
    history.pushState(null, '', '/#/new/exercise')
    expect(panelOver()).toBeNull()
  })
})

describe('an entry the app has shown before', () => {
  it('is seen once marked, beside what else the entry holds; a new entry is not', () => {
    history.replaceState(null, '', '/#/programmes')
    expect(entrySeen()).toBe(false)
    markFromWeek()
    markSeen()
    expect(entrySeen()).toBe(true)
    expect(cameFromWeek()).toBe(true)
    history.pushState(null, '', '/#/ask')
    expect(entrySeen()).toBe(false)
  })

  it('stays seen under another address, and forgets how it was opened', () => {
    history.replaceState(null, '', '/#/item/exercise/sq')
    markFromWeek()
    markPanelOver('#/programmes')
    markSeen()
    resetEntry('/#/programmes')
    expect(location.hash).toBe('#/programmes')
    expect(entrySeen()).toBe(true)
    expect(cameFromWeek()).toBe(false)
    expect(panelOver()).toBeNull()
  })
})
