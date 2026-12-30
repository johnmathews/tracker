import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { exerciseDetails, usePlannerStore } from '@/stores/planner'
import { useDetailsStore } from '@/stores/details'
import { SETTINGS_KEY } from '@/lib/storage'

// Friday 23 Oct 2026: the week is Mon 19 – Sun 25 and today is index 4.
const NOW = new Date(2026, 9, 23, 18, 0)
const WEEK = '2026-10-19'

function stored(key: string): unknown {
  const raw = localStorage.getItem(key)
  return raw === null ? null : JSON.parse(raw)
}

describe('planner store', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    localStorage.clear()
    setActivePinia(createPinia())
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('starts on the current week', () => {
    const s = usePlannerStore()
    expect(s.weekKey).toBe('2026-10-19')
    expect(s.label).toBe('19–25 October')
    expect(s.days.map((d) => d.date)).toEqual(['19', '20', '21', '22', '23', '24', '25'])
    expect(s.days[3]!.full).toBe('Thursday 22 October')
    expect(s.days.findIndex((d) => d.isToday)).toBe(4)
    expect(s.days.map((d) => d.isFuture)).toEqual([false, false, false, false, false, true, true])
  })

  it('knows the real current week whichever week is on screen', () => {
    const s = usePlannerStore()
    s.nextWeek()
    expect(s.weekKey).toBe('2026-10-26')
    expect(s.currentWeekKey).toBe('2026-10-19')
  })

  it('moves between weeks, and back to this one', () => {
    const s = usePlannerStore()
    s.prevWeek()
    expect(s.weekKey).toBe('2026-10-12')
    expect(s.days.some((d) => d.isToday)).toBe(false)
    s.nextWeek()
    s.nextWeek()
    expect(s.weekKey).toBe('2026-10-26')
    s.thisWeek()
    expect(s.weekKey).toBe('2026-10-19')
  })

  it('moves "today" when the clock passes midnight and refreshNow runs', () => {
    const s = usePlannerStore()
    vi.setSystemTime(new Date(2026, 9, 24, 0, 5))
    s.refreshNow()
    expect(s.days.findIndex((d) => d.isToday)).toBe(5)
  })

  it('keeps another week on screen when Sunday passes, and moves this week on', () => {
    const s = usePlannerStore()
    const monday = new Date(2026, 9, 26, 0, 5)
    s.prevWeek()
    expect(s.weekKey).toBe('2026-10-12')
    vi.setSystemTime(monday)
    s.refreshNow()
    expect(s.weekKey).toBe('2026-10-12')
    s.thisWeek()
    expect(s.weekKey).toBe('2026-10-26')
    // Next week becomes this week when it starts; this week follows today.
    s.nextWeek()
    vi.setSystemTime(new Date(2026, 10, 2, 0, 5))
    s.refreshNow()
    expect(s.weekKey).toBe('2026-11-02')
    expect(s.otherWeek).toBe(false)
    vi.setSystemTime(new Date(2026, 10, 9, 0, 5))
    s.refreshNow()
    expect(s.weekKey).toBe('2026-11-09')
  })

  it('keeps the week Edit plan is on when Sunday passes in a rolling view', () => {
    const s = usePlannerStore()
    s.setWeekView('last7')
    s.prevWeek()
    s.setConfigMode(true)
    vi.setSystemTime(new Date(2026, 9, 25, 23, 59))
    s.refreshNow()
    const week = s.weekKey
    vi.setSystemTime(new Date(2026, 9, 26, 0, 5))
    s.refreshNow()
    expect(s.weekKey).toBe(week)
  })

  it('leaves now untouched when refreshNow runs on the same date', () => {
    const s = usePlannerStore()
    const before = s.now
    vi.setSystemTime(new Date(2026, 9, 23, 23, 59))
    s.refreshNow()
    expect(s.now).toBe(before)
  })

  it('adopts settings wholesale, leaving the daily picks to the trackers (K123)', () => {
    const s = usePlannerStore()
    s.adopt({ accent: '#ff9f0a', dailyPick: 5, foodPick: 4 })
    expect(s.accent).toBe('#ff9f0a')
    expect(s.savedSettings()).toEqual({ accent: '#ff9f0a' })
    s.adopt(null)
    expect(s.accent).toBe('#30d158')
    expect(s.savedSettings()).toBeNull()
  })

  it('clears the user’s settings, details, the mode and the week on sign-out, keeping the theme', () => {
    const s = usePlannerStore()
    s.setGoals('Lose 3 kg.')
    s.setConfigMode(true)
    s.nextWeek()
    s.setTheme('dark')
    const details = useDetailsStore()
    details.setNotes('exercise', 'sq', WEEK, 'Knees out')
    s.clear()
    expect(details.notesOf('exercise', 'sq', WEEK)).toBe('')
    expect(s.savedSettings()).toBeNull()
    expect(s.configMode).toBe(false)
    expect(s.weekOffset).toBe(0)
    expect(s.theme).toBe('dark')
  })

  it('stores only the theme, merged into the device’s settings key', async () => {
    localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({ accent: '#ff9f0a', dailyPick: 5, theme: 'light' }),
    )
    setActivePinia(createPinia())
    const s = usePlannerStore()
    expect(s.theme).toBe('light')
    // The accent is the user's, from the server, not the device's.
    expect(s.accent).toBe('#30d158')
    s.setGoals('Run 5 km.')
    s.setTheme('dark')
    await nextTick()
    expect(stored(SETTINGS_KEY)).toEqual({ accent: '#ff9f0a', dailyPick: 5, theme: 'dark' })
  })

  it('keeps the mark set on the device, beside the theme, and reads it back', async () => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ theme: 'dark' }))
    setActivePinia(createPinia())
    const s = usePlannerStore()
    expect(s.markSet).toBe('squiggles')
    s.markSet = 'stamped-ticks'
    await nextTick()
    expect(stored(SETTINGS_KEY)).toEqual({ theme: 'dark', markSet: 'stamped-ticks' })
    setActivePinia(createPinia())
    expect(usePlannerStore().markSet).toBe('stamped-ticks')
  })

  it('plays Pop unpicked; a pick is the account’s, sent once known, and not the device’s (K206)', async () => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ theme: 'dark' }))
    setActivePinia(createPinia())
    const s = usePlannerStore()
    expect(s.pressAnimationPick).toBeNull()
    expect(s.pressAnimation).toBe('pop')
    expect('pressAnimation' in s.portableSettings()).toBe(false)
    s.setPressAnimation('fireworks')
    await nextTick()
    expect(s.pressAnimationKnown).toBe(true)
    expect(s.savedSettings()).toMatchObject({ pressAnimation: 'fireworks' })
    // The device key no longer holds it.
    expect(stored(SETTINGS_KEY)).toEqual({ theme: 'dark' })
  })

  it('takes the account’s pick on adopt, and keeps the device’s unsent until offered (K206)', () => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ pressAnimation: 'splat' }))
    setActivePinia(createPinia())
    const s = usePlannerStore()
    const saved = { accent: '#30d158', goals: '', limits: '' }
    // An account without a pick: the device's plays, but isn't sent yet.
    s.adopt(saved)
    expect(s.pressAnimation).toBe('splat')
    expect(s.pressAnimationKnown).toBe(false)
    expect('pressAnimation' in s.portableSettings()).toBe(false)
    // Offered after a read of the account: now it is sent, and only once.
    expect(s.offerDevicePressAnimation()).toBe(true)
    expect(s.portableSettings().pressAnimation).toBe('splat')
    expect(s.offerDevicePressAnimation()).toBe(false)
    // Sent once per device: the next account on this device gets nothing from it.
    expect(JSON.parse(localStorage.getItem(SETTINGS_KEY)!)).toEqual({})
    // The account's own pick wins over the device's, and is never offered over.
    s.clear()
    s.adopt({ ...saved, pressAnimation: 'stamp' })
    expect([s.pressAnimation, s.pressAnimationKnown]).toEqual(['stamp', true])
    expect(s.offerDevicePressAnimation()).toBe(false)
    expect(s.pressAnimation).toBe('stamp')
    // Signed out, nothing is known; the device's pick went with its one upload.
    s.clear()
    expect([s.pressAnimationPick, s.pressAnimationKnown]).toEqual([null, false])
  })

  it('offers nothing to an account with no settings, nor from a device with no pick (K206)', () => {
    const s = usePlannerStore()
    s.adopt({ accent: '#30d158', goals: '', limits: '' })
    expect(s.offerDevicePressAnimation()).toBe(false)
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ pressAnimation: 'splat' }))
    s.clear()
    s.adopt(null)
    expect(s.offerDevicePressAnimation()).toBe(false)
    expect(s.savedSettings()).toBeNull()
  })

  it('plays None for an account with no pick when the device asks for reduced motion (K206)', () => {
    const s = usePlannerStore()
    s.reducedMotion = true
    s.adopt({ accent: '#30d158', goals: '', limits: '' })
    expect(s.pressAnimation).toBe('none')
    s.adopt({ accent: '#30d158', goals: '', limits: '', pressAnimation: 'pop' })
    expect(s.pressAnimation).toBe('pop')
  })

  it('shows Band in Green until the account’s are known, and never sends the stand-ins (K218)', () => {
    const s = usePlannerStore()
    expect([s.restLook, s.restColour]).toEqual(['band', 'green'])
    expect([s.restLookKnown, s.restColourKnown]).toEqual([false, false])
    s.adopt({ accent: '#30d158', goals: '', limits: '' })
    const sent = s.portableSettings()
    expect(['restLook' in sent, 'restColour' in sent]).toEqual([false, false])
    // A pick from Settings is known at once, each on its own, and goes with the account.
    s.setRestColour('blue')
    expect(s.portableSettings()).toMatchObject({ restColour: 'blue' })
    expect('restLook' in s.portableSettings()).toBe(false)
    s.setRestLook('name')
    expect(s.savedSettings()).toMatchObject({ restLook: 'name', restColour: 'blue' })
    // Neither is the device's: the settings key is untouched.
    expect(stored(SETTINGS_KEY)).toBeNull()
  })

  it('keeps the saved Rest days and colour when settings come without them (K218)', () => {
    const s = usePlannerStore()
    const saved = { accent: '#30d158', goals: '', limits: '' }
    s.adopt({ ...saved, restLook: 'name', restColour: 'violet' })
    expect([s.restLook, s.restColour, s.restLookKnown, s.restColourKnown]).toEqual([
      'name',
      'violet',
      true,
      true,
    ])
    // A cache or another tab from before rest days: the choice stays, and is still sent.
    s.adopt(saved)
    expect([s.restLook, s.restColour]).toEqual(['name', 'violet'])
    expect(s.portableSettings()).toMatchObject({ restLook: 'name', restColour: 'violet' })
    // Settings with only one of them change only that one.
    s.adopt({ ...saved, restColour: 'sand' })
    expect([s.restLook, s.restColour]).toEqual(['name', 'sand'])
    // Signed out, they go back to the stand-ins, unknown.
    s.clear()
    expect([s.restLook, s.restColour, s.restLookKnown, s.restColourKnown]).toEqual([
      'band',
      'green',
      false,
      false,
    ])
  })

  it('counts the same pick again as no change once it is known (K218)', () => {
    const s = usePlannerStore()
    s.adopt({ accent: '#30d158', goals: '', limits: '', restLook: 'band', restColour: 'green' })
    // No settings saved now, but the picks stay known: the same pick again saves nothing.
    s.adopt(null)
    s.setRestLook('band')
    s.setRestColour('green')
    expect(s.savedSettings()).toBeNull()
    // Unknown, the same value as the stand-in is still a pick: it makes the value known.
    s.clear()
    s.setRestLook('band')
    s.setRestColour('green')
    expect(s.savedSettings()).toMatchObject({ restLook: 'band', restColour: 'green' })
  })

  it('shows no shade until the account’s Shade even weeks is known, and never sends the stand-in', () => {
    const s = usePlannerStore()
    expect([s.shadeWeeks, s.shadeWeeksKnown]).toEqual([false, false])
    s.adopt({ accent: '#30d158', goals: '', limits: '' })
    expect('shadeWeeks' in s.portableSettings()).toBe(false)
    // The same as the stand-in is still a pick once unknown: it becomes known and goes out.
    s.setShadeWeeks(false)
    expect(s.portableSettings()).toMatchObject({ shadeWeeks: false })
    s.setShadeWeeks(true)
    expect(s.savedSettings()).toMatchObject({ shadeWeeks: true })
    // Settings without it (an older cache or tab) keep the pick; signing out forgets it.
    s.adopt({ accent: '#30d158', goals: '', limits: '' })
    expect([s.shadeWeeks, s.portableSettings()]).toEqual([
      true,
      expect.objectContaining({ shadeWeeks: true }),
    ])
    s.adopt({ accent: '#30d158', goals: '', limits: '', shadeWeeks: false })
    expect(s.shadeWeeks).toBe(false)
    s.clear()
    expect([s.shadeWeeks, s.shadeWeeksKnown]).toEqual([false, false])
  })

  it('shows icons only until the account’s Names under the icons is known, and never sends the stand-in', () => {
    const s = usePlannerStore()
    expect([s.iconNames, s.iconNamesKnown]).toEqual([false, false])
    s.adopt({ accent: '#30d158', goals: '', limits: '' })
    expect('iconNames' in s.portableSettings()).toBe(false)
    // The same as the stand-in is still a pick once unknown: it becomes known and goes out.
    s.setIconNames(false)
    expect(s.portableSettings()).toMatchObject({ iconNames: false })
    s.setIconNames(true)
    expect(s.savedSettings()).toMatchObject({ iconNames: true })
    // Settings without it (an older cache or tab) keep the pick; signing out forgets it.
    s.adopt({ accent: '#30d158', goals: '', limits: '' })
    expect([s.iconNames, s.portableSettings()]).toEqual([
      true,
      expect.objectContaining({ iconNames: true }),
    ])
    s.adopt({ accent: '#30d158', goals: '', limits: '', iconNames: false })
    expect(s.iconNames).toBe(false)
    s.clear()
    expect([s.iconNames, s.iconNamesKnown]).toEqual([false, false])
  })

  it('reads Today’s highlight as None until it is known, never sends a stand-in, and has no Tracker name as the title (K373)', () => {
    const s = usePlannerStore()
    expect([s.todayBorder, s.todayBorderKnown]).toEqual(['none', false])
    s.adopt({ accent: '#30d158', goals: '', limits: '' })
    const sent = () => s.portableSettings() as Record<string, unknown>
    expect('todayBorder' in sent()).toBe(false)
    // The same as the stand-in is still a pick once unknown: it becomes known and goes out.
    s.setTodayBorder('none')
    expect(sent()).toMatchObject({ todayBorder: 'none' })
    s.setTodayBorder('orange')
    expect(s.savedSettings()).toMatchObject({ todayBorder: 'orange' })
    // The account's todayFill (K353) and nameTitle (K350) draw nothing since K363 and K373: an
    // account's own is never read back or sent.
    s.adopt({ accent: '#30d158', goals: '', limits: '', nameTitle: true } as never)
    for (const key of ['todayFill', 'nameTitle']) expect(key in sent()).toBe(false)
    expect('nameTitle' in s).toBe(false)
    // Settings without it (an older cache or tab) keep the pick; signing out forgets it.
    expect(s.todayBorder).toBe('orange')
    s.adopt({ accent: '#30d158', goals: '', limits: '', todayBorder: 'ink' })
    expect(s.todayBorder).toBe('ink')
    s.clear()
    expect([s.todayBorder, s.todayBorderKnown]).toEqual(['none', false])
  })

  it('reads Recommended days’ colour as Violet until it is known, and never sends a stand-in (K416)', () => {
    const s = usePlannerStore()
    expect([s.recommendedColour, s.recommendedColourKnown]).toEqual(['violet', false])
    s.adopt({ accent: '#30d158', goals: '', limits: '' })
    expect('recommendedColour' in s.portableSettings()).toBe(false)
    s.setRecommendedColour('violet')
    expect(s.portableSettings()).toMatchObject({ recommendedColour: 'violet' })
    s.setRecommendedColour('dark-green')
    expect(s.savedSettings()).toMatchObject({ recommendedColour: 'dark-green' })
    // Settings without it (an older cache or tab) keep the pick; signing out forgets it.
    s.adopt({ accent: '#30d158', goals: '', limits: '' })
    expect(s.recommendedColour).toBe('dark-green')
    s.adopt({ accent: '#30d158', goals: '', limits: '', recommendedColour: 'none' })
    expect(s.recommendedColour).toBe('none')
    s.clear()
    expect([s.recommendedColour, s.recommendedColourKnown]).toEqual(['violet', false])
  })

  it('shows the text sizes at 90% and 75% until each is known, sends only a known one, and takes no size out of range (K391)', () => {
    const s = usePlannerStore()
    expect([s.nameSize, s.nameSizeKnown, s.sidebarSize, s.sidebarSizeKnown]).toEqual([
      90,
      false,
      75,
      false,
    ])
    s.adopt({ accent: '#30d158', goals: '', limits: '' })
    const sent = () => s.portableSettings() as Record<string, unknown>
    // The default picked is still a pick: it becomes known and goes out, on its own.
    s.setNameSize(90)
    expect(sent()).toMatchObject({ nameSize: 90 })
    expect('sidebarSize' in sent()).toBe(false)
    s.setSidebarSize(80)
    expect(s.savedSettings()).toMatchObject({ nameSize: 90, sidebarSize: 80 })
    for (const other of [65, 115, 82.5, NaN]) {
      s.setNameSize(other)
      s.setSidebarSize(other)
    }
    expect([s.nameSize, s.sidebarSize]).toEqual([90, 80])
    // Settings without them (an older cache or tab) keep the picks; signing out forgets them.
    s.adopt({ accent: '#30d158', goals: '', limits: '' })
    expect([s.nameSize, s.sidebarSize]).toEqual([90, 80])
    s.adopt({ accent: '#30d158', goals: '', limits: '', nameSize: 100, sidebarSize: 110 })
    expect([s.nameSize, s.sidebarSize]).toEqual([100, 110])
    s.clear()
    expect([s.nameSize, s.nameSizeKnown, s.sidebarSize, s.sidebarSizeKnown]).toEqual([
      90,
      false,
      75,
      false,
    ])
  })

  it('has Today at 75% of the page until the account’s is known, and sends only a known one (K440)', () => {
    const s = usePlannerStore()
    expect([s.todayWidth, s.todayWidthKnown]).toEqual([75, false])
    expect('todayWidth' in s.portableSettings()).toBe(false)
    s.setTodayWidth(50)
    expect(s.savedSettings()).toMatchObject({ todayWidth: 50 })
    // Settings without it (an older cache or tab) keep the pick; signing out forgets it.
    s.adopt({ accent: '#30d158', goals: '', limits: '' })
    expect(s.todayWidth).toBe(50)
    s.adopt({ accent: '#30d158', goals: '', limits: '', todayWidth: 100 })
    expect(s.todayWidth).toBe(100)
    s.setTodayWidth(50)
    s.clear()
    expect([s.todayWidth, s.todayWidthKnown]).toEqual([75, false])
  })

  it('has one column on Today until the account’s pick is known, and sends only a known one (K509)', () => {
    const s = usePlannerStore()
    expect([s.todayColumns, s.todayColumnsKnown]).toEqual([1, false])
    expect('todayColumns' in s.portableSettings()).toBe(false)
    s.setTodayColumns(2)
    expect(s.savedSettings()).toMatchObject({ todayColumns: 2 })
    // Settings without it (an older cache or tab) keep the pick; signing out forgets it.
    s.adopt({ accent: '#30d158', goals: '', limits: '' })
    expect(s.todayColumns).toBe(2)
    s.clear()
    expect([s.todayColumns, s.todayColumnsKnown]).toEqual([1, false])
  })

  it('has two wheel clicks until the account’s are known, sends only known ones, and takes none out of range (K420, K436)', () => {
    const s = usePlannerStore()
    expect([s.wheelClicks, s.wheelClicksKnown]).toEqual([2, false])
    expect('wheelClicks' in s.portableSettings()).toBe(false)
    s.setWheelClicks(3)
    expect(s.savedSettings()).toMatchObject({ wheelClicks: 3 })
    for (const other of [0, 7, 2.5, NaN]) s.setWheelClicks(other)
    expect(s.wheelClicks).toBe(3)
    // Settings without it (an older cache or tab) keep the pick; signing out forgets it.
    s.adopt({ accent: '#30d158', goals: '', limits: '' })
    expect(s.wheelClicks).toBe(3)
    s.adopt({ accent: '#30d158', goals: '', limits: '', wheelClicks: 5 })
    expect(s.wheelClicks).toBe(5)
    s.clear()
    expect([s.wheelClicks, s.wheelClicksKnown]).toEqual([2, false])
  })

  it('has the interface at 100% until the account’s size is known, sends only a known one, and takes none out of range (K410)', () => {
    const s = usePlannerStore()
    expect([s.uiSize, s.uiSizeKnown]).toEqual([100, false])
    s.adopt({ accent: '#30d158', goals: '', limits: '' })
    expect('uiSize' in s.portableSettings()).toBe(false)
    s.setUiSize(75)
    expect(s.savedSettings()).toMatchObject({ uiSize: 75 })
    for (const other of [65, 115, 82.5, NaN]) s.setUiSize(other)
    expect(s.uiSize).toBe(75)
    // Settings without it (an older cache or tab) keep the pick; signing out forgets it.
    s.adopt({ accent: '#30d158', goals: '', limits: '' })
    expect(s.uiSize).toBe(75)
    s.adopt({ accent: '#30d158', goals: '', limits: '', uiSize: 110 })
    expect(s.uiSize).toBe(110)
    s.clear()
    expect([s.uiSize, s.uiSizeKnown]).toEqual([100, false])
  })

  it('shows tiles until the account’s section look is known, and never sends the stand-in', () => {
    const s = usePlannerStore()
    expect([s.sectionLook, s.sectionLookKnown]).toEqual(['tiles', false])
    s.adopt({ accent: '#30d158', goals: '', limits: '' })
    expect('sectionLook' in s.portableSettings()).toBe(false)
    // The same as the stand-in is still a pick once unknown: it becomes known and goes out.
    s.setSectionLook('tiles')
    expect(s.portableSettings()).toMatchObject({ sectionLook: 'tiles' })
    s.setSectionLook('dividers')
    expect(s.savedSettings()).toMatchObject({ sectionLook: 'dividers' })
    // Settings without it (an older cache or tab) keep the pick; signing out forgets it.
    s.adopt({ accent: '#30d158', goals: '', limits: '' })
    expect([s.sectionLook, s.portableSettings()]).toEqual([
      'dividers',
      expect.objectContaining({ sectionLook: 'dividers' }),
    ])
    s.adopt({ accent: '#30d158', goals: '', limits: '', sectionLook: 'bands' })
    expect(s.sectionLook).toBe('bands')
    s.clear()
    expect([s.sectionLook, s.sectionLookKnown]).toEqual(['tiles', false])
  })

  it('puts the group in the name line until the account’s layout is known, and never sends the stand-in (K407)', () => {
    const s = usePlannerStore()
    expect([s.groupLayout, s.groupLayoutKnown]).toEqual(['name', false])
    s.adopt({ accent: '#30d158', goals: '', limits: '' })
    expect('groupLayout' in s.portableSettings()).toBe(false)
    // The same as the stand-in is still a pick once unknown: it becomes known and goes out.
    s.setGroupLayout('name')
    expect(s.portableSettings()).toMatchObject({ groupLayout: 'name' })
    s.setGroupLayout('section')
    expect(s.savedSettings()).toMatchObject({ groupLayout: 'section' })
    // Settings without it (an older cache or tab) keep the pick; signing out forgets it.
    s.adopt({ accent: '#30d158', goals: '', limits: '' })
    expect([s.groupLayout, s.portableSettings()]).toEqual([
      'section',
      expect.objectContaining({ groupLayout: 'section' }),
    ])
    s.adopt({ accent: '#30d158', goals: '', limits: '', groupLayout: 'name' })
    expect(s.groupLayout).toBe('name')
    s.clear()
    expect([s.groupLayout, s.groupLayoutKnown]).toEqual(['name', false])
  })

  it('shows Mon–Sun until the account’s Week view is known, and never sends the stand-in', () => {
    const s = usePlannerStore()
    expect([s.weekView, s.weekViewKnown]).toEqual(['week', false])
    s.adopt({ accent: '#30d158', goals: '', limits: '' })
    expect('weekView' in s.portableSettings()).toBe(false)
    // A pick from Settings is known at once and goes with the account.
    s.setWeekView('last14')
    expect([s.weekView, s.weekViewKnown]).toEqual(['last14', true])
    expect(s.savedSettings()).toMatchObject({ weekView: 'last14' })
    // It isn't the device's: the settings key is untouched.
    expect(stored(SETTINGS_KEY)).toBeNull()
  })

  it('keeps the saved Week view when settings come without one, and forgets it on sign-out', () => {
    const s = usePlannerStore()
    const saved = { accent: '#30d158', goals: '', limits: '' }
    s.adopt({ ...saved, weekView: 'last7' })
    expect([s.weekView, s.weekViewKnown]).toEqual(['last7', true])
    // A cache or another tab from before Week view: the choice stays, and is still sent.
    s.adopt(saved)
    expect(s.weekView).toBe('last7')
    expect(s.portableSettings()).toMatchObject({ weekView: 'last7' })
    s.adopt({ ...saved, weekView: 'last14' })
    expect(s.weekView).toBe('last14')
    s.clear()
    expect([s.weekView, s.weekViewKnown]).toEqual(['week', false])
  })

  it('counts the same Week view again as no change once it is known', () => {
    const s = usePlannerStore()
    s.adopt({ accent: '#30d158', goals: '', limits: '', weekView: 'week' })
    s.adopt(null)
    s.setWeekView('week')
    expect(s.savedSettings()).toBeNull()
    // Unknown, the same value as the stand-in is still a pick: it makes the value known.
    s.clear()
    s.setWeekView('week')
    expect(s.savedSettings()).toMatchObject({ weekView: 'week' })
  })

  it('plays nothing unpicked when the device asks for reduced motion; a pick plays anyway', () => {
    const s = usePlannerStore()
    s.reducedMotion = true
    expect(s.pressAnimation).toBe('none')
    s.reducedMotion = false
    expect(s.pressAnimation).toBe('pop')
    s.reducedMotion = true
    s.setPressAnimation('wiggle')
    expect(s.pressAnimation).toBe('wiggle')
  })

  it('writes a settings key holding only the theme when there was none', async () => {
    const s = usePlannerStore()
    s.setTheme('light')
    await nextTick()
    expect(stored(SETTINGS_KEY)).toEqual({ theme: 'light' })
  })
})

describe('exerciseDetails', () => {
  it('formats per set, per side and missing reps in the Chip card’s words', () => {
    expect(exerciseDetails({ id: 'a', name: 'A', reps: 10, target: 3 })).toEqual(['10 reps a set'])
    expect(exerciseDetails({ id: 'a', name: 'A', reps: 8, perSide: true, target: 3 })).toEqual([
      '8 each side',
    ])
    // Nothing to say gives no chip, not a dash.
    expect(exerciseDetails({ id: 'a', name: 'A', reps: 0, target: 3 })).toEqual([])
  })

  it('formats a timed set in seconds and minutes, with sets and each side', () => {
    const timed = (duration: number, more = {}) =>
      exerciseDetails({ id: 'a', name: 'A', reps: 0, duration, target: 3, ...more })
    expect(timed(45)).toEqual(['45 s'])
    expect(timed(120, { sets: 3 })).toEqual(['3 × 2 min'])
    expect(timed(90, { perSide: true })).toEqual(['1 min 30 s each side'])
    expect(timed(30, { sets: 2, perSide: true, weight: 10 })).toEqual([
      '2 × 30 s each side',
      '10 kg',
    ])
  })

  it('appends the weight, or shows it alone without reps', () => {
    expect(exerciseDetails({ id: 'a', name: 'A', reps: 15, weight: 12, target: 3 })).toEqual([
      '15 reps a set',
      '12 kg',
    ])
    expect(exerciseDetails({ id: 'a', name: 'A', reps: 0, weight: 2.5, target: 3 })).toEqual([
      '2.5 kg',
    ])
  })
})

describe('Edit plan', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
  })

  it('starts in normal mode and toggles config mode without saving it', async () => {
    const s = usePlannerStore()
    expect(s.configMode).toBe(false)
    s.setConfigMode(true)
    expect(s.configMode).toBe(true)
    await nextTick()
    expect(localStorage.length).toBe(0)
  })
})

describe('exercise sets', () => {
  it('formats sets with reps, per side, or alone', () => {
    const e = { id: 'a', name: 'A', target: 3 }
    expect(exerciseDetails({ ...e, sets: 3, reps: 10 })).toEqual(['3 × 10'])
    expect(exerciseDetails({ ...e, sets: 3, reps: 8, perSide: true })).toEqual(['3 × 8 each side'])
    expect(exerciseDetails({ ...e, sets: 4, reps: 0 })).toEqual(['4 sets'])
  })
})

describe('savedSettings', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    localStorage.clear()
    setActivePinia(createPinia())
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('is tracked in memory, so blocked storage cannot hide a change', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    const s = usePlannerStore()
    expect(s.savedSettings()).toBeNull()
    s.setGoals('Run 5 km.')
    expect(s.savedSettings()).toEqual({ accent: '#30d158', goals: 'Run 5 km.' })
  })

  it('holds each type’s item-page arrangement, saved with the other settings (K66)', () => {
    const s = usePlannerStore()
    expect(s.itemSections).toEqual({})
    expect(s.arrangementFor('strength')).toEqual({
      order: ['plan', 'group', 'notes', 'details', 'history'],
      hidden: [],
    })
    const arranged = {
      order: ['history', 'group', 'notes', 'details', 'plan'],
      hidden: ['details'],
    }
    s.setArrangement('strength', {
      order: ['history', 'group', 'notes', 'details', 'plan'],
      hidden: ['details'],
    })
    expect(s.itemSections).toEqual({ strength: arranged })
    expect(s.arrangementFor('strength')).toEqual(arranged)
    expect(s.arrangementFor('food').hidden).toEqual([])
    expect(s.savedSettings()).toEqual({ accent: '#30d158', itemSections: { strength: arranged } })
    // Back to the default: left out, as for an account that never arranged a page.
    s.setArrangement('strength', {
      order: ['plan', 'group', 'notes', 'details', 'history'],
      hidden: [],
    })
    expect(s.itemSections).toEqual({})
    expect(s.savedSettings()).toEqual({ accent: '#30d158' })
  })

  it('adopts the arrangement with the settings, and the default with none', () => {
    const s = usePlannerStore()
    const food = { order: ['group', 'notes', 'details', 'plan', 'history'], hidden: [] } as const
    s.adopt({
      accent: '#ff9f0a',
      dailyPick: 2,
      foodPick: 5,
      itemSections: { food: { ...food, order: [...food.order], hidden: [] } },
    })
    expect(s.arrangementFor('food').order).toEqual(food.order)
    expect(s.savedSettings()!.itemSections).toEqual({ food })
    s.adopt({ accent: '#ff9f0a', dailyPick: 2, foodPick: 5 })
    expect(s.itemSections).toEqual({})
    s.setArrangement('food', { ...food, order: [...food.order], hidden: [] })
    s.adopt(null)
    expect(s.itemSections).toEqual({})
  })

  it('treats adopted settings as saved, and none adopted as unsaved', () => {
    const s = usePlannerStore()
    s.adopt({ accent: '#ff9f0a', dailyPick: 2, foodPick: 5 })
    expect(s.savedSettings()).toEqual({ accent: '#ff9f0a' })
    s.adopt(null)
    expect(s.savedSettings()).toBeNull()
  })

  describe('My goals', () => {
    const PICKS = { accent: '#30d158' }

    it('start unknown, so they are neither sent nor cached', () => {
      const s = usePlannerStore()
      expect(s.goals).toBe('')
      expect(s.goalsKnown).toBe(false)
      expect(s.portableSettings()).toEqual(PICKS)
      s.setLimits('Vegetarian.')
      expect(s.savedSettings()).toEqual({ ...PICKS, limits: 'Vegetarian.' })
    })

    it('are set normalised, and count as the person’s settings', () => {
      const s = usePlannerStore()
      s.setGoals('  Run 5 km by March.\n\n')
      expect(s.goals).toBe('Run 5 km by March.')
      expect(s.goalsKnown).toBe(true)
      expect(s.savedSettings()).toEqual({ ...PICKS, goals: 'Run 5 km by March.' })
      s.setGoals('')
      expect(s.portableSettings()).toEqual({ ...PICKS, goals: '' })
    })

    it('ignore the same text again, and stay unknown when nothing changed', () => {
      const s = usePlannerStore()
      s.setGoals('   ')
      expect(s.goalsKnown).toBe(false)
      expect(s.savedSettings()).toBeNull()
    })

    it('are adopted when the settings carry them, and kept when they don’t', () => {
      const s = usePlannerStore()
      s.adopt({ ...PICKS, goals: 'Lose 3 kg.' })
      expect([s.goals, s.goalsKnown]).toEqual(['Lose 3 kg.', true])
      // A tab from before My goals wrote these, or there are no settings at all.
      s.adopt({ ...PICKS, accent: '#ff9f0a' })
      expect([s.goals, s.accent]).toEqual(['Lose 3 kg.', '#ff9f0a'])
      s.adopt(null)
      expect([s.goals, s.goalsKnown]).toEqual(['Lose 3 kg.', true])
      s.adopt({ ...PICKS, goals: '' })
      expect([s.goals, s.goalsKnown]).toEqual(['', true])
    })

    it('are forgotten on sign-out', () => {
      const s = usePlannerStore()
      s.setGoals('Lose 3 kg.')
      s.clear()
      expect([s.goals, s.goalsKnown]).toEqual(['', false])
      expect(s.portableSettings()).toEqual(PICKS)
    })
  })

  describe('Your limits (K107)', () => {
    const PICKS = { accent: '#30d158' }

    it('start unknown, so they are neither sent nor cached', () => {
      const s = usePlannerStore()
      expect([s.limits, s.limitsKnown]).toEqual(['', false])
      expect(s.portableSettings()).toEqual(PICKS)
    })

    it('are set normalised, apart from the goals, and count as the person’s settings', () => {
      const s = usePlannerStore()
      s.setLimits('  Left knee: no jumping.\n\n')
      expect([s.limits, s.limitsKnown]).toEqual(['Left knee: no jumping.', true])
      expect(s.goalsKnown).toBe(false)
      expect(s.savedSettings()).toEqual({ ...PICKS, limits: 'Left knee: no jumping.' })
      s.setLimits('')
      expect(s.portableSettings()).toEqual({ ...PICKS, limits: '' })
    })

    it('ignore the same text again, and stay unknown when nothing changed', () => {
      const s = usePlannerStore()
      s.setLimits('   ')
      expect(s.limitsKnown).toBe(false)
      expect(s.savedSettings()).toBeNull()
    })

    it('are adopted when the settings carry them, and kept when they don’t', () => {
      const s = usePlannerStore()
      s.adopt({ ...PICKS, limits: 'Vegetarian.' })
      expect([s.limits, s.limitsKnown]).toEqual(['Vegetarian.', true])
      // A tab from before Your limits: goals, but no limits.
      s.adopt({ ...PICKS, goals: 'Run 5 km.' })
      expect([s.limits, s.goals]).toEqual(['Vegetarian.', 'Run 5 km.'])
      s.adopt({ ...PICKS, limits: '' })
      expect([s.limits, s.limitsKnown]).toEqual(['', true])
    })

    it('are forgotten on sign-out', () => {
      const s = usePlannerStore()
      s.setLimits('Vegetarian.')
      s.clear()
      expect([s.limits, s.limitsKnown]).toEqual(['', false])
      expect(s.portableSettings()).toEqual(PICKS)
    })
  })

  it('does not count a theme change: the theme is the device’s', async () => {
    const s = usePlannerStore()
    s.setTheme('dark')
    await nextTick()
    expect(s.savedSettings()).toBeNull()
  })
})
