import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DOMWrapper, flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import App from '@/App.vue'
import { usePlannerStore } from '@/stores/planner'
import { SESSION_KEY, useSessionStore } from '@/stores/session'
import { useSyncStore } from '@/stores/sync'
import type { PortableSettings } from '@/lib/accountSettings'
import { PASSWORD, type FakeApi } from '@/lib/__tests__/fakeApi'
import { USER, emptyState, signedIn } from '@/lib/__tests__/signedIn'
import { openSidebar, pickInSidebar, sidebarItem } from '@/lib/__tests__/sidebarKit'

/**
 * The whole document: Settings and Profile open in the PageDialog on a laptop (K339), which Reka
 * teleports to <body>, out of the wrapper.
 */
function doc(): DOMWrapper<Element> {
  return new DOMWrapper(document.body)
}

const NOW = new Date(2026, 10, 1, 9, 0)
const PICKS = { accent: '#30d158', dailyPick: 3, foodPick: 2 }
/** A settings write: the arrangement always goes, `{}` for the default (K66). */
const SENT = { accent: PICKS.accent, itemSections: {} }
const SAVED = { ...PICKS, goals: 'Ten pull-ups by March.', limits: 'Left knee: no jumping.' }

let wrapper: VueWrapper
let api: FakeApi

async function settle(): Promise<void> {
  await flushPromises()
  await vi.advanceTimersByTimeAsync(0)
  await flushPromises()
}

/**
 * The Profile page (K106), signed in as alice. `saved` is what the server holds (null: never
 * saved), and the cache holds it too unless `cache` says otherwise.
 */
async function openProfile({
  saved = SAVED as PortableSettings | null,
  cache = saved as unknown,
  offline = false,
} = {}): Promise<void> {
  history.replaceState(null, '', '/#/profile')
  api = signedIn({ ...emptyState(), settings: cache as PortableSettings | null })
  api.accounts.get(USER)!.settings = saved
  api.offline = offline
  const pinia = createPinia()
  setActivePinia(pinia)
  wrapper = mount(App, { global: { plugins: [pinia] }, attachTo: document.body })
  await settle()
}

function page() {
  return doc().get('[data-testid="profile-page"]')
}
function goalsBox() {
  return doc().get<HTMLTextAreaElement>('[data-testid="goals"]')
}
function limitsBox() {
  return doc().get<HTMLTextAreaElement>('[data-testid="limits"]')
}
function puts(): unknown[] {
  return api.calls.filter((c) => c.method === 'PUT' && c.path === '/settings').map((c) => c.body)
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  vi.setSystemTime(NOW)
  localStorage.clear()
})

afterEach(() => {
  wrapper?.unmount()
  vi.useRealTimers()
  vi.restoreAllMocks()
  history.replaceState(null, '', '/')
})

describe('the Profile page (K106)', () => {
  it('keeps words still being typed when the session ends by itself, and sends them after signing in again', async () => {
    await openProfile()
    await goalsBox().setValue('Run ten kilometres.') // still in the pause before a save
    api.signedIn = null
    await useSyncStore().refresh()
    await settle()
    const session = useSessionStore()
    expect(session.status).toBe('signed-out')
    expect(puts()).toEqual([])
    await session.login(USER, PASSWORD)
    await settle()
    expect(session.status).toBe('signed-in')
    expect(usePlannerStore().goals).toBe('Run ten kilometres.')
    expect(puts()).toEqual([expect.objectContaining({ goals: 'Run ten kilometres.' })])
  })

  it('opens at #/profile as a dialog over the week: the title and ×, then its three sections (K339)', async () => {
    await openProfile()
    const dialog = doc().get('[data-slot="page-dialog"]')
    expect(dialog.attributes('role')).toBe('dialog')
    expect(dialog.get('h2[data-slot="page-dialog-title"]').text()).toBe('Profile')
    expect(dialog.find('button[aria-label="Close"]').exists()).toBe(true)
    // The week is under it, dimmed; the page's arrow back and heading are the dialog's head now.
    expect(doc().find('[data-testid="exercise-grid"]').exists()).toBe(true)
    expect(page().find('a[aria-label="Back to the week"]').exists()).toBe(false)
    expect(page().find('h1').exists()).toBe(false)
    // Focus in Your goals' box, the first field: never on Sign out.
    expect(document.activeElement).toBe(goalsBox().element)
    expect(
      page()
        .findAll('h2')
        .map((h) => h.text()),
    ).toEqual(['Account', 'Your goals', 'Your limits'])
    expect(page().get('[data-testid="signed-in-as"]').text()).toBe(`Signed in as ${USER}`)
  })

  it('stays a page when folded: the way back by name, the heading and its focus (K339, K397)', async () => {
    const folded =
      'screen and (orientation: portrait) and (width < 1000px), screen and (width < 760px)'
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === folded,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }))
    await openProfile()
    expect(doc().find('[data-slot="page-dialog"]').exists()).toBe(false)
    expect(page().get('a').attributes('aria-label')).toBe('Back to Today')
    expect(page().get('a').attributes('href')).toBe('#/')
    expect(page().get('h1').text()).toBe('Profile')
    expect(document.activeElement).toBe(page().get('h1').element)
    // jsdom has no matchMedia of its own.
    vi.stubGlobal('matchMedia', undefined)
  })

  it('labels both boxes, says who reads them, and fills them from the account (F1)', async () => {
    await openProfile()
    const [goals, limits] = page().findAll('[data-slot="text-area"]')
    expect(goals!.get('label').text()).toBe('What you’re working towards')
    expect(goals!.text()).toContain('Ask and your connected apps read this.')
    expect(limits!.get('label').text()).toBe('What you have to work around')
    expect(limits!.text()).toContain(
      'Injuries, equipment, time and food. Ask and your connected apps read this too.',
    )
    expect(goalsBox().element.value).toBe('Ten pull-ups by March.')
    expect(limitsBox().element.value).toBe('Left knee: no jumping.')
    expect(goalsBox().attributes('maxlength')).toBe('1000')
    expect(limitsBox().attributes('maxlength')).toBe('1000')
  })

  it('goes back to the week, with focus on Edit plan’s Menu', async () => {
    await openProfile()
    usePlannerStore().setConfigMode(true)
    location.hash = '#/'
    await settle()
    expect(doc().find('[data-testid="profile-page"]').exists()).toBe(false)
    expect(document.activeElement).toBe(doc().get('[data-testid="bar-sidebar-toggle"]').element)
  })
})

describe('Your goals on the Profile page', () => {
  it('saves once per pause in typing, however many keys (F18)', async () => {
    await openProfile()
    for (const text of ['R', 'Ru', 'Run', 'Run 5', 'Run 5 km']) {
      await goalsBox().setValue(text)
      await vi.advanceTimersByTimeAsync(200)
    }
    expect(puts()).toEqual([])
    await vi.advanceTimersByTimeAsync(400)
    await settle()
    expect(puts()).toEqual([{ ...SENT, goals: 'Run 5 km', limits: SAVED.limits }])
    await goalsBox().setValue('Run 5 km by May')
    await vi.advanceTimersByTimeAsync(599)
    await settle()
    expect(puts()).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(1)
    await settle()
    expect(puts()).toHaveLength(2)
    expect(api.accounts.get(USER)!.settings!.goals).toBe('Run 5 km by May')
  })

  it('saves at once when the tab is hidden, reloaded or closed', async () => {
    await openProfile()
    await goalsBox().setValue('Run 5 km')
    window.dispatchEvent(new Event('pagehide'))
    await settle()
    expect(puts()).toEqual([{ ...SENT, goals: 'Run 5 km', limits: SAVED.limits }])
  })

  it('saves at once on leaving the box, and leaves the words as typed', async () => {
    await openProfile()
    await goalsBox().setValue('Vegetables every day.\n')
    await goalsBox().trigger('blur')
    await settle()
    expect(puts()).toEqual([{ ...SENT, goals: 'Vegetables every day.', limits: SAVED.limits }])
    expect(goalsBox().element.value).toBe('Vegetables every day.\n')
    await goalsBox().trigger('blur')
    await vi.advanceTimersByTimeAsync(600)
    await settle()
    expect(puts()).toHaveLength(1)
  })

  it('saves what was typed when the page closes mid-pause', async () => {
    await openProfile()
    await goalsBox().setValue('Feel less stiff.')
    location.hash = '#/'
    await settle()
    expect(api.accounts.get(USER)!.settings!.goals).toBe('Feel less stiff.')
  })

  it('keeps nothing of a half-typed draft when another tab signs out mid-pause', async () => {
    await openProfile()
    await goalsBox().setValue('Half typed')
    await limitsBox().setValue('Half typed too')
    api.signedIn = null
    localStorage.removeItem(SESSION_KEY)
    await useSessionStore().onStorage(SESSION_KEY)
    await vi.advanceTimersByTimeAsync(600)
    await settle()
    expect(doc().find('[data-testid="profile-page"]').exists()).toBe(false)
    expect(puts()).toEqual([])
    const planner = usePlannerStore()
    expect([planner.goals, planner.goalsKnown, planner.limits, planner.limitsKnown]).toEqual([
      '',
      false,
      '',
      false,
    ])
  })

  it('shows goals saved elsewhere, but never over words still being typed', async () => {
    await openProfile()
    usePlannerStore().adopt({ ...PICKS, goals: 'From the phone.' })
    await settle()
    expect(goalsBox().element.value).toBe('From the phone.')
    await goalsBox().setValue('Mine, half')
    usePlannerStore().adopt({ ...PICKS, goals: 'From the phone, again.' })
    await settle()
    expect(goalsBox().element.value).toBe('Mine, half')
  })

  it('can’t be typed in until the saved goals are known, so it never writes over them (F1)', async () => {
    await openProfile({ cache: { ...PICKS }, offline: true })
    expect(goalsBox().element.disabled).toBe(true)
    api.offline = false
    await useSyncStore().refresh()
    await settle()
    expect(goalsBox().element.disabled).toBe(false)
    expect(goalsBox().element.value).toBe('Ten pull-ups by March.')
  })

  it('takes goals on a new account, which has nothing saved yet', async () => {
    await openProfile({ saved: null })
    expect(goalsBox().element.disabled).toBe(false)
    await goalsBox().setValue('Run 5 km.')
    await goalsBox().trigger('blur')
    await settle()
    expect(api.accounts.get(USER)!.settings).toEqual({ ...PICKS, goals: 'Run 5 km.', limits: '' })
  })
})

describe('Your limits on the Profile page (K107)', () => {
  it('saves once per pause in typing, apart from the goals', async () => {
    await openProfile()
    for (const text of ['V', 'Veg', 'Vegetarian.']) {
      await limitsBox().setValue(text)
      await vi.advanceTimersByTimeAsync(200)
    }
    expect(puts()).toEqual([])
    await vi.advanceTimersByTimeAsync(400)
    await settle()
    expect(puts()).toEqual([{ ...SENT, goals: SAVED.goals, limits: 'Vegetarian.' }])
    expect(api.accounts.get(USER)!.settings!.limits).toBe('Vegetarian.')
    expect(goalsBox().element.value).toBe(SAVED.goals)
  })

  it('saves at once on leaving the box, and when the page closes mid-pause', async () => {
    await openProfile()
    await limitsBox().setValue('Gym on Saturdays only.')
    await limitsBox().trigger('blur')
    await settle()
    expect(api.accounts.get(USER)!.settings!.limits).toBe('Gym on Saturdays only.')
    await limitsBox().setValue('Gym on Saturdays only. 40 minutes on weekdays.')
    location.hash = '#/'
    await settle()
    expect(api.accounts.get(USER)!.settings!.limits).toBe(
      'Gym on Saturdays only. 40 minutes on weekdays.',
    )
  })

  it('shows limits saved elsewhere, but never over words still being typed', async () => {
    await openProfile()
    usePlannerStore().adopt({ ...PICKS, limits: 'From the phone.' })
    await settle()
    expect(limitsBox().element.value).toBe('From the phone.')
    await limitsBox().setValue('Mine, half')
    usePlannerStore().adopt({ ...PICKS, limits: 'Again.' })
    await settle()
    expect(limitsBox().element.value).toBe('Mine, half')
  })

  it('can’t be typed in until the saved limits are known, as a cache from before them has none', async () => {
    await openProfile({ cache: { ...PICKS, goals: 'Ten pull-ups by March.' }, offline: true })
    expect(goalsBox().element.disabled).toBe(false)
    expect(limitsBox().element.disabled).toBe(true)
    api.offline = false
    await useSyncStore().refresh()
    await settle()
    expect(limitsBox().element.disabled).toBe(false)
    expect(limitsBox().element.value).toBe('Left knee: no jumping.')
  })

  it('takes limits on a new account, which has nothing saved yet', async () => {
    await openProfile({ saved: null })
    expect(limitsBox().element.disabled).toBe(false)
    await limitsBox().setValue('Vegetarian.')
    await limitsBox().trigger('blur')
    await settle()
    expect(api.accounts.get(USER)!.settings).toEqual({ ...PICKS, goals: '', limits: 'Vegetarian.' })
  })
})

describe('both notes on a new account', () => {
  it('keeps the other box open once one note is saved, and again after leaving and coming back', async () => {
    await openProfile({ saved: null })
    await goalsBox().setValue('Run 5 km.')
    await goalsBox().trigger('blur')
    await settle()
    expect(limitsBox().element.disabled).toBe(false)
    await limitsBox().setValue('Vegetarian.')
    await limitsBox().trigger('blur')
    await settle()
    expect(api.accounts.get(USER)!.settings).toMatchObject({
      goals: 'Run 5 km.',
      limits: 'Vegetarian.',
    })
    // Leaving and opening the page again, with no read in between.
    location.hash = '#/'
    await settle()
    location.hash = '#/profile'
    await settle()
    expect(goalsBox().element.disabled).toBe(false)
    expect(limitsBox().element.disabled).toBe(false)
  })

  it('keeps the goals box open after another setting is changed first', async () => {
    await openProfile({ saved: null })
    usePlannerStore().setDailyGoal(false)
    await settle()
    expect(goalsBox().element.disabled).toBe(false)
    expect(limitsBox().element.disabled).toBe(false)
  })
})

describe('Profile in the sidebar, and Sign out on its page (K106, K369)', () => {
  /** The week, signed in as alice, with the bar in view (Edit plan, K80). */
  async function openWeek(): Promise<void> {
    history.replaceState(null, '', '/')
    api = signedIn({ ...emptyState(), settings: SAVED })
    api.accounts.get(USER)!.settings = SAVED
    const pinia = createPinia()
    setActivePinia(pinia)
    wrapper = mount(App, { global: { plugins: [pinia] }, attachTo: document.body })
    await settle()
    usePlannerStore().setConfigMode(true)
    await settle()
  }
  /** The week's Profile page, reached from the sidebar. */
  async function openProfileFromSidebar(): Promise<void> {
    await openWeek()
    await pickInSidebar('sidebar-profile')
    await settle()
  }
  function signOutButton(): HTMLElement {
    return [...page().element.querySelectorAll<HTMLElement>('button')].find(
      (b) => b.textContent?.trim() === 'Sign out',
    )!
  }
  function confirmation(): DOMWrapper<HTMLElement> | null {
    const el = document.querySelector<HTMLElement>('[role="alertdialog"]')
    return el ? new DOMWrapper(el) : null
  }
  function heading(): string {
    return document.querySelector('h1')?.textContent?.trim() ?? ''
  }

  it('ends the sidebar, named Profile with who is signed in, and opens the Profile page', async () => {
    await openWeek()
    await openSidebar()
    const items = [
      ...document.querySelectorAll<HTMLElement>('[data-slot="sidebar"] [data-testid^="sidebar-"]'),
    ]
    const profile = sidebarItem('sidebar-profile')!
    expect(items.at(-1)).toBe(profile)
    expect(profile.textContent).toContain('Profile')
    expect(profile.textContent).toContain(USER)
    // Sign out is on the page only, not in the sidebar.
    expect(document.querySelector('[data-slot="sidebar"]')!.textContent).not.toContain('Sign out')
    profile.click()
    await settle()
    expect(location.hash).toBe('#/profile')
    expect(doc().find('[data-testid="profile-page"]').exists()).toBe(true)
    expect(doc().get('[data-slot="page-dialog-title"]').text()).toBe('Profile')
  })

  it('signs out from the page, forgetting the data', async () => {
    await openProfileFromSidebar()
    signOutButton().click()
    await settle()
    expect(heading()).toBe('Sign in')
    expect(api.paths('/auth/logout')).toHaveLength(1)
  })

  it('asks first when changes have not synced, and goes back to Sign out on Cancel', async () => {
    await openProfileFromSidebar()
    api.offline = true
    usePlannerStore().setGoals('Unsent.')
    await settle()
    api.offline = false
    signOutButton().click()
    await settle()
    expect(confirmation()!.get('h2').text()).toBe('Sign out now?')
    expect(confirmation()!.text()).toContain(
      'One change on this device hasn’t reached the server yet. Signing out now loses them.',
    )
    const cancel = [...confirmation()!.element.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Cancel',
    )!
    cancel.click()
    await settle()
    expect(confirmation()).toBeNull()
    expect(api.paths('/auth/logout')).toEqual([])
    expect(document.activeElement).toBe(signOutButton())
  })

  it('says why under the button, which can try again, when signing out fails offline', async () => {
    await openProfileFromSidebar()
    api.offline = true
    signOutButton().click()
    await settle()
    expect(confirmation()).toBeNull()
    expect(doc().get('[data-testid="sign-out-problem"]').text()).toBe(
      'Can’t reach the server. Check the connection and try again.',
    )
    api.offline = false
    signOutButton().click()
    await settle()
    expect(heading()).toBe('Sign in')
  })
})
