import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DOMWrapper, flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import App from '@/App.vue'
import { SESSION_KEY } from '@/stores/session'
import { CACHE_PREFIX } from '@/stores/sync'
import { type FakeApi } from '@/lib/__tests__/fakeApi'
import { signedIn, signedInGuest } from '@/lib/__tests__/signedIn'

/**
 * The whole document: Settings and Profile open in the PageDialog on a laptop (K339), which Reka
 * teleports to <body>, out of the wrapper.
 */
function doc(): DOMWrapper<Element> {
  return new DOMWrapper(document.body)
}

// The visitor demo's screens (mockups/261205-visitor-demo, picked 2B, 3A, 5A): the notice under
// the header, the keep dialog, and the guest's sign-out question.

const NOW = new Date(2026, 9, 23, 18, 0)
const EMAIL = 'sam@example.com'
const NEW_PASSWORD = 'a long new password'

let wrapper: VueWrapper
let api: FakeApi
let guest: string

function mountApp(): VueWrapper {
  const pinia = createPinia()
  setActivePinia(pinia)
  wrapper = mount(App, { global: { plugins: [pinia] }, attachTo: document.body })
  return wrapper
}

async function openGuest(): Promise<void> {
  ;({ api, guest } = signedInGuest())
  mountApp()
  await flushPromises()
}

/** Lets Reka's queued work (focus moves, presence, nextTick chains) settle. */
async function settle(): Promise<void> {
  for (let i = 0; i < 4; i++) await new Promise((resolve) => setTimeout(resolve, 0))
}

function notice() {
  return doc().find('[data-testid="demo-notice"]')
}

function keepLink() {
  return doc().get('#demo-notice-keep')
}

/** An open modal, by role; Reka renders it in a portal on document.body. */
function modal(role: 'dialog' | 'alertdialog'): DOMWrapper<HTMLElement> | null {
  const el = document.querySelector<HTMLElement>(`[role="${role}"]`)
  return el ? new DOMWrapper(el) : null
}

function modalButton(role: 'dialog' | 'alertdialog', name: string) {
  return modal(role)!
    .findAll('button')
    .find((b) => b.text() === name)!
}

async function openKeep(): Promise<void> {
  ;(keepLink().element as HTMLElement).focus()
  await keepLink().trigger('click')
  await settle()
}

async function fillKeep(email: string, password: string, repeat = password): Promise<void> {
  const dialog = modal('dialog')!
  await dialog.get('#keep-email').setValue(email)
  await dialog.get('#keep-password').setValue(password)
  await dialog.get('#keep-confirm').setValue(repeat)
  await dialog.get('form').trigger('submit')
  await settle()
  await flushPromises()
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  localStorage.clear()
  history.replaceState(null, '', '/')
})

afterEach(() => {
  wrapper?.unmount()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('the demo notice', () => {
  it('says when the demo account is deleted, in local time, and offers to keep it', async () => {
    await openGuest()
    expect(notice().text().replace(/\s+/g, ' ')).toBe(
      'Demo account, deleted tomorrow at 18:00. Keep this account',
    )
    expect(keepLink().text()).toBe('Keep this account')
    // A fact, not a warning: no Banner box, no icon, and no Dismiss.
    expect(notice().find('svg').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Dismiss')
  })

  it.each([
    ['the week', ''],
    ['Settings', '#/settings'],
    ['Profile', '#/profile'],
    ['Programmes', '#/programmes'],
  ])('shows on %s, where the sync status shows', async (_, hash) => {
    await openGuest()
    location.hash = hash
    await settle()
    expect(notice().exists()).toBe(true)
    expect(doc().findAll('[data-testid="demo-notice"]')).toHaveLength(1)
  })

  it('never shows for a member', async () => {
    api = signedIn()
    mountApp()
    await flushPromises()
    expect(doc().get('h1').text()).toBe('19–25 October')
    expect(notice().exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Demo account')
  })
})

describe('keeping the demo account', () => {
  it('opens the keep dialog from the notice, on its Email field', async () => {
    await openGuest()
    await openKeep()
    const dialog = modal('dialog')!
    expect(dialog.get('h2').text()).toBe('Keep this account')
    expect(dialog.text()).toContain(
      'Add your email and a password. Your weeks stay as they are, and the account is no longer deleted.',
    )
    expect(dialog.findAll('label').map((l) => l.text())).toEqual([
      'Email',
      'Password',
      'Repeat password',
    ])
    expect(
      dialog
        .get('[data-slot="dialog-actions"]')
        .findAll('button')
        .map((b) => b.text()),
    ).toEqual(['Cancel', 'Keep account'])
    expect(document.activeElement).toBe(dialog.get('#keep-email').element)
  })

  it('keeps the account: the dialog closes, the notice goes, and the weeks stay', async () => {
    await openGuest()
    await openKeep()
    await fillKeep(EMAIL, NEW_PASSWORD)
    expect(api.paths('POST /auth/keep')).toHaveLength(1)
    expect(modal('dialog')).toBeNull()
    expect(notice().exists()).toBe(false)
    expect(JSON.parse(localStorage.getItem(SESSION_KEY)!)).toEqual({ user: EMAIL })
    expect(localStorage.getItem(CACHE_PREFIX + guest)).toBeNull()
    expect(localStorage.getItem(CACHE_PREFIX + EMAIL)).not.toBeNull()
    expect(doc().get('h1').text()).toBe('19–25 October')
  })

  it('puts focus on the page’s title once kept, since the link has gone', async () => {
    await openGuest()
    await openKeep()
    await fillKeep(EMAIL, NEW_PASSWORD)
    await settle()
    expect(document.activeElement).toBe(doc().get('h1').element)
  })

  it('says it is keeping, once, however often Keep account is pressed', async () => {
    await openGuest()
    await openKeep()
    const dialog = modal('dialog')!
    await dialog.get('#keep-email').setValue(EMAIL)
    await dialog.get('#keep-password').setValue(NEW_PASSWORD)
    await dialog.get('#keep-confirm').setValue(NEW_PASSWORD)
    const release = api.hold()
    await dialog.get('form').trigger('submit')
    await dialog.get('form').trigger('submit')
    expect(modalButton('dialog', 'Keeping…').attributes('aria-busy')).toBe('true')
    release()
    await settle()
    await flushPromises()
    expect(api.paths('POST /auth/keep')).toHaveLength(1)
  })

  it('says a taken email belongs to another account, under Email, and returns there', async () => {
    await openGuest()
    api.addUser(EMAIL)
    await openKeep()
    await fillKeep(EMAIL, NEW_PASSWORD)
    const dialog = modal('dialog')!
    expect(dialog.get('#keep-email-error').text()).toBe(
      'There’s already an account for that email. Sign out of the demo to sign in to it.',
    )
    expect(dialog.get('#keep-email').attributes('aria-invalid')).toBe('true')
    expect(document.activeElement).toBe(dialog.get('#keep-email').element)
    expect(notice().exists()).toBe(true)
    // The error goes once the email changes.
    await dialog.get('#keep-email').setValue('other@example.com')
    expect(dialog.find('#keep-email-error').exists()).toBe(false)
  })

  it('shows sign-up’s length rule under Password', async () => {
    await openGuest()
    await openKeep()
    await fillKeep(EMAIL, 'short')
    const dialog = modal('dialog')!
    expect(dialog.get('#keep-password-error').text()).toBe('Use 10 to 256 characters.')
    expect(document.activeElement).toBe(dialog.get('#keep-password').element)
  })

  it('checks the two passwords match before sending, under Repeat password', async () => {
    await openGuest()
    await openKeep()
    await fillKeep(EMAIL, NEW_PASSWORD, 'a different password')
    const dialog = modal('dialog')!
    expect(dialog.get('#keep-confirm-error').text()).toBe(
      'The passwords don’t match. Type the same password in both fields.',
    )
    expect(document.activeElement).toBe(dialog.get('#keep-confirm').element)
    expect(api.paths('POST /auth/keep')).toEqual([])
  })

  it.each([
    [
      'new accounts closed (MAX_USERS)',
      403,
      { error: 'closed' },
      'New accounts are closed for now. Ask whoever runs this planner for an invite.',
    ],
    ['a busy server', 503, { error: 'busy' }, 'The server is busy. Try again in a moment.'],
    [
      'an account kept meanwhile in another tab',
      403,
      { error: 'not-guest' },
      'This account is already kept. There’s nothing more to do.',
    ],
  ])(
    'says so above the buttons for %s, keeping what was typed',
    async (_, status, body, message) => {
      await openGuest()
      api.failNext('POST', '/auth/keep', status, body)
      await openKeep()
      await fillKeep(EMAIL, NEW_PASSWORD)
      const dialog = modal('dialog')!
      const problem = dialog.get('[data-testid="keep-problem"]')
      expect(problem.text()).toBe(message)
      expect(problem.attributes('role')).toBe('alert')
      expect((dialog.get('#keep-email').element as HTMLInputElement).value).toBe(EMAIL)
      expect(notice().exists()).toBe(true)
    },
  )

  it('says it can’t reach the server when offline', async () => {
    await openGuest()
    await openKeep()
    api.offline = true
    await fillKeep(EMAIL, NEW_PASSWORD)
    expect(modal('dialog')!.get('[data-testid="keep-problem"]').text()).toBe(
      'Can’t reach the server. Check the connection and try again.',
    )
  })

  it('sends nothing while changes on this device haven’t reached the server, and says why', async () => {
    await openGuest()
    api.offline = true
    await doc().findAll('button[aria-label^="Squats,"]')[0]!.trigger('click')
    await flushPromises()
    api.offline = false
    await openKeep()
    await fillKeep(EMAIL, NEW_PASSWORD)
    expect(modal('dialog')!.get('[data-testid="keep-problem"]').text()).toBe(
      'Some changes on this device haven’t reached the server yet. Try again once you’re online and they’ve been sent.',
    )
    expect(api.paths('POST /auth/keep')).toEqual([])
  })

  it('puts focus back on Keep this account when cancelled', async () => {
    await openGuest()
    await openKeep()
    await modalButton('dialog', 'Cancel').trigger('click')
    await settle()
    expect(modal('dialog')).toBeNull()
    expect(document.activeElement).toBe(keepLink().element)
    expect(api.paths('POST /auth/keep')).toEqual([])
  })

  it('closes from its Close button too, and keeps nothing', async () => {
    await openGuest()
    await openKeep()
    await modal('dialog')!.get('button[aria-label="Close"]').trigger('click')
    await settle()
    expect(modal('dialog')).toBeNull()
    expect(document.activeElement).toBe(keepLink().element)
    expect(notice().exists()).toBe(true)
  })

  it('puts focus back on Keep this account when cancelled after a refusal', async () => {
    await openGuest()
    api.failNext('POST', '/auth/keep', 503, { error: 'busy' })
    await openKeep()
    const release = api.hold()
    const dialog = modal('dialog')!
    await dialog.get('#keep-email').setValue(EMAIL)
    await dialog.get('#keep-password').setValue(NEW_PASSWORD)
    await dialog.get('#keep-confirm').setValue(NEW_PASSWORD)
    await dialog.get('form').trigger('submit')
    release()
    await settle()
    await flushPromises()
    await modalButton('dialog', 'Cancel').trigger('click')
    await settle()
    expect(document.activeElement).toBe(keepLink().element)
  })

  it('starts afresh each time it opens', async () => {
    await openGuest()
    await openKeep()
    await fillKeep(EMAIL, 'short')
    await modalButton('dialog', 'Cancel').trigger('click')
    await settle()
    await openKeep()
    const dialog = modal('dialog')!
    expect((dialog.get('#keep-email').element as HTMLInputElement).value).toBe('')
    expect(dialog.find('#keep-password-error').exists()).toBe(false)
  })
})

describe('signing out of the demo', () => {
  async function askSignOut(): Promise<void> {
    location.hash = '#/profile'
    await settle()
    const signOut = doc()
      .findAll('button')
      .find((b) => b.text() === 'Sign out')!
    signOut.element.focus()
    await signOut.trigger('click')
    await settle()
  }

  it('calls the account a demo account on Profile, never by its made-up name', async () => {
    await openGuest()
    location.hash = '#/profile'
    await settle()
    const line = doc().get('[data-testid="signed-in-as"]')
    expect(line.text()).toBe('Signed in to a demo account')
    expect(wrapper.text()).not.toContain(guest)
  })

  it('always asks first, in the demo’s words, and Cancel keeps it', async () => {
    await openGuest()
    await askSignOut()
    const question = modal('alertdialog')!
    expect(question.get('h2').text()).toBe('End the demo?')
    expect(question.get('[data-slot="confirm-message"]').text()).toBe(
      'This deletes the demo account and its weeks. To keep them, choose “Keep this account” instead.',
    )
    expect(question.findAll('[data-slot="confirm-foot"] button').map((b) => b.text())).toEqual([
      'Cancel',
      'End demo',
    ])
    await modalButton('alertdialog', 'Cancel').trigger('click')
    await settle()
    expect(modal('alertdialog')).toBeNull()
    expect(api.paths('/auth/logout')).toEqual([])
    expect(notice().exists()).toBe(true)
  })

  it('ends the demo on End demo: the account and this device’s copy go', async () => {
    await openGuest()
    await askSignOut()
    await modalButton('alertdialog', 'End demo').trigger('click')
    await settle()
    await flushPromises()
    expect(api.paths('/auth/logout')).toHaveLength(1)
    expect(api.guests.size).toBe(0)
    expect(doc().get('h1').text()).toBe('Sign in')
    expect(localStorage.getItem(CACHE_PREFIX + guest)).toBeNull()
    // Signed out on purpose, so the sign-in card doesn't say the demo ended by itself.
    expect(doc().get('[data-testid="login-intro"]').text()).not.toContain('Your demo has ended')
  })

  it('asks in the demo’s words even with changes waiting', async () => {
    await openGuest()
    api.offline = true
    await doc().findAll('button[aria-label^="Squats,"]')[0]!.trigger('click')
    await flushPromises()
    api.offline = false
    await askSignOut()
    expect(modal('alertdialog')!.get('h2').text()).toBe('End the demo?')
  })

  it('keeps the question open and says why when ending fails', async () => {
    await openGuest()
    await askSignOut()
    api.offline = true
    await modalButton('alertdialog', 'End demo').trigger('click')
    await settle()
    expect(modal('alertdialog')!.get('[role="alert"]').text()).toBe(
      'Can’t reach the server. Check the connection and try again.',
    )
    expect(doc().get('[data-slot="page-dialog-title"]').text()).toBe('Profile')
  })
})
