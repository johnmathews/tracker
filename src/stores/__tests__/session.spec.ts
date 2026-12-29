import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { SESSION_KEY, useSessionStore } from '@/stores/session'
import { CACHE_PREFIX, OUTBOX_PREFIX, RUNS_PREFIX, useSyncStore } from '@/stores/sync'
import { useTrackersStore } from '@/stores/trackers'
import { FakeApi, PASSWORD } from '@/lib/__tests__/fakeApi'
import { USER, emptyState, signedIn, signedInGuest } from '@/lib/__tests__/signedIn'

let api: FakeApi

function fresh(): FakeApi {
  const a = new FakeApi()
  a.addUser(USER)
  vi.stubGlobal('fetch', a.fetch)
  return a
}

describe('session', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  afterEach(() => {
    useSyncStore().stop()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('signs in at once from a remembered user, then confirms with the server', async () => {
    api = signedIn()
    const session = useSessionStore()
    const init = session.init()
    expect(session.status).toBe('signed-in')
    expect(session.user).toBe(USER)
    expect(useSyncStore().loaded).toBe(true)
    await init
    expect(api.paths('GET /auth/me')).toHaveLength(1)
    expect(session.status).toBe('signed-in')
  })

  it('stays signed in offline with a remembered user, working from the cache', async () => {
    api = signedIn()
    api.offline = true
    const session = useSessionStore()
    await session.init()
    expect(session.status).toBe('signed-in')
  })

  it('asks to sign in again when the remembered session has ended, keeping unsent changes', async () => {
    api = signedIn()
    api.signedIn = null
    localStorage.setItem(OUTBOX_PREFIX + USER, JSON.stringify([{ kind: 'settings', id: 'a' }]))
    const session = useSessionStore()
    await session.init()
    expect(session.status).toBe('signed-out')
    expect(session.expired).toBe(true)
    expect(session.user).toBe(USER)
    expect(localStorage.getItem(OUTBOX_PREFIX + USER)).not.toBeNull()
  })

  it('finds a still-valid cookie when nothing is remembered', async () => {
    api = fresh()
    api.signedIn = USER
    const session = useSessionStore()
    await session.init()
    expect(session.status).toBe('signed-in')
    expect(JSON.parse(localStorage.getItem(SESSION_KEY)!)).toEqual({ user: USER })
  })

  it.each([
    ['no session', false],
    ['the server unreachable', true],
  ])('shows sign-in with nothing remembered and %s', async (_, offline) => {
    api = fresh()
    api.offline = offline
    const session = useSessionStore()
    expect(session.status).toBe('checking')
    await session.init()
    expect(session.status).toBe('signed-out')
    expect(session.expired).toBe(false)
  })

  it('switches to the server’s user when the cookie belongs to someone else', async () => {
    api = signedIn()
    api.addUser('bob')
    api.signedIn = 'bob'
    const session = useSessionStore()
    const init = session.init()
    useTrackersStore().toggle('exercise', 'pu', 0) // alice's data, shown from her cache
    api.stall('GET', '/state') // bob's data has not arrived yet
    await init
    expect(session.user).toBe('bob')
    // Nothing of alice's may stay in the stores, where Export could still reach it.
    expect(useTrackersStore().grandTotal('exercise')).toBe(0)
  })

  it('logs in, remembers the user and starts syncing', async () => {
    api = fresh()
    const session = useSessionStore()
    expect(await session.login(USER, PASSWORD)).toBeNull()
    expect(session.status).toBe('signed-in')
    expect(JSON.parse(localStorage.getItem(SESSION_KEY)!)).toEqual({ user: USER })
    await flushPromises()
    expect(useSyncStore().loaded).toBe(true)
  })

  it('loads the Ask flag for a remembered user, who never sees the sign-in form (F9)', async () => {
    api = signedIn()
    api.ask = true
    const session = useSessionStore()
    // Unknown until the server says, so the bar's Ask button never flashes on or off.
    expect(session.ask).toBeNull()
    await session.init()
    await flushPromises()
    expect(session.ask).toBe(true)
    expect(api.paths('GET /auth/options')).toHaveLength(1)
  })

  it('loads the Ask flag after signing in, off when the API has no key', async () => {
    api = fresh()
    const session = useSessionStore()
    await session.login(USER, PASSWORD)
    await flushPromises()
    expect(session.ask).toBe(false)
  })

  it('keeps the Ask flag as it was when the options can’t be read', async () => {
    api = signedIn()
    api.ask = true
    api.offline = true
    const session = useSessionStore()
    await session.init()
    await flushPromises()
    expect(session.ask).toBeNull()
    api.offline = false
    await session.loadOptions()
    expect(session.ask).toBe(true)
    api.failNext('GET', '/auth/options', 502)
    await session.loadOptions()
    expect(session.ask).toBe(true)
    session.askOff()
    expect(session.ask).toBe(false)
  })

  it.each([
    ['wrong password', { status: 401, body: { error: 'invalid' } }, { code: 'invalid' }],
    [
      'a locked account',
      { status: 423, body: { error: 'locked', retryAfter: 600 } },
      { code: 'locked', retryAfter: 600 },
    ],
    [
      'a busy server',
      { status: 503, body: { error: 'busy', retryAfter: 1 } },
      { code: 'busy', retryAfter: 1 },
    ],
    ['a demo’s refusal', { status: 403, body: { error: 'guest' } }, { code: 'guest' }],
    ['an unknown refusal', { status: 418, body: { error: 'teapot' } }, { code: 'error' }],
  ])('reports %s', async (_, reply, expected) => {
    api = fresh()
    api.failNext('POST', '/auth/login', reply.status, reply.body)
    const session = useSessionStore()
    expect(await session.login(USER, PASSWORD)).toEqual(expected)
    expect(session.status).toBe('checking')
  })

  it('calls a reply it does not expect an error', async () => {
    api = fresh()
    api.failNext('POST', '/auth/login', 409, { error: 'conflict' })
    expect(await useSessionStore().login(USER, PASSWORD)).toEqual({ code: 'error' })
  })

  it('reports a wrong password from the server itself', async () => {
    api = fresh()
    expect(await useSessionStore().login(USER, 'nope nope nope')).toEqual({ code: 'invalid' })
  })

  it('reports being offline', async () => {
    api = fresh()
    api.offline = true
    expect(await useSessionStore().login(USER, PASSWORD)).toEqual({ code: 'offline' })
  })

  it('looks up and redeems an invite link, signing in', async () => {
    api = fresh()
    api.links.set('tok', { kind: 'invite', username: 'bob' })
    const session = useSessionStore()
    expect(await session.lookup('tok')).toEqual({ kind: 'invite', username: 'bob' })
    expect(await session.redeem('tok', 'short')).toEqual({ code: 'password' })
    expect(await session.redeem('tok', PASSWORD)).toBeNull()
    expect(session.user).toBe('bob')
    expect(await session.lookup('tok')).toEqual({ code: 'gone' })
    expect(await session.redeem('tok', PASSWORD)).toEqual({ code: 'gone' })
  })

  it('follows another tab signing out', async () => {
    api = signedIn()
    const session = useSessionStore()
    await session.init()
    await flushPromises()
    useTrackersStore().toggle('exercise', 'pu', 0)
    localStorage.removeItem(SESSION_KEY)
    api.signedIn = null
    await session.onStorage(SESSION_KEY)
    expect(session.status).toBe('signed-out')
    expect(session.expired).toBe(false)
    expect(useTrackersStore().grandTotal('exercise')).toBe(0)
    expect(useSyncStore().user).toBeNull()
  })

  it('ignores a session event that changes nothing', async () => {
    api = signedIn()
    const session = useSessionStore()
    await session.init()
    const reads = api.paths('GET /auth/me').length
    await session.onStorage(SESSION_KEY)
    expect(session.status).toBe('signed-in')
    expect(api.paths('GET /auth/me')).toHaveLength(reads)
  })

  it('follows another tab signing in as someone else', async () => {
    api = signedIn()
    api.addUser('bob')
    const session = useSessionStore()
    await session.init()
    await flushPromises()
    useTrackersStore().toggle('exercise', 'pu', 0)
    localStorage.setItem(SESSION_KEY, JSON.stringify({ user: 'bob' }))
    api.signedIn = 'bob'
    await session.onStorage(SESSION_KEY)
    expect(session.user).toBe('bob')
    expect(useSyncStore().user).toBe('bob')
    expect(useTrackersStore().grandTotal('exercise')).toBe(0)
    await session.onStorage('unrelated')
    expect(session.user).toBe('bob')
  })

  it('signs out, forgetting the user’s data on the device', async () => {
    api = signedIn()
    const session = useSessionStore()
    await session.init()
    await flushPromises()
    useTrackersStore().toggle('exercise', 'pu', 0)
    expect(await session.logout()).toBeNull()
    expect(session.status).toBe('signed-out')
    expect(session.user).toBeNull()
    expect(api.signedIn).toBeNull()
    expect(useTrackersStore().grandTotal('exercise')).toBe(0)
    expect(localStorage.getItem(SESSION_KEY)).toBeNull()
    expect(localStorage.getItem(CACHE_PREFIX + USER)).toBeNull()
    expect(localStorage.getItem(OUTBOX_PREFIX + USER)).toBeNull()
  })

  it('signs out cleanly when nobody was signed in', async () => {
    api = fresh()
    const session = useSessionStore()
    expect(await session.logout()).toBeNull()
    expect(session.status).toBe('signed-out')
  })

  it('refuses to sign out offline, since only the server can end the session', async () => {
    api = signedIn()
    const session = useSessionStore()
    await session.init()
    api.offline = true
    expect(await session.logout()).toEqual({ code: 'offline' })
    expect(session.status).toBe('signed-in')
    expect(localStorage.getItem(CACHE_PREFIX + USER)).not.toBeNull()
  })

  it('finishes signing out when the session had already ended', async () => {
    api = signedIn(emptyState())
    const session = useSessionStore()
    await session.init()
    api.signedIn = null
    expect(await session.logout()).toBeNull()
    expect(session.status).toBe('signed-out')
  })

  it('pin: a member’s ended session keeps the cache, outbox and name, as before the demo', async () => {
    api = signedIn()
    const session = useSessionStore()
    await session.init()
    await flushPromises()
    api.offline = true
    useTrackersStore().toggle('exercise', 'pu', 0)
    await flushPromises()
    api.offline = false
    api.signedIn = null
    await useSyncStore().refresh()
    await flushPromises()
    expect(session.status).toBe('signed-out')
    expect(session.expired).toBe(true)
    expect(session.user).toBe(USER)
    expect(localStorage.getItem(CACHE_PREFIX + USER)).not.toBeNull()
    expect(localStorage.getItem(OUTBOX_PREFIX + USER)).not.toBeNull()
    expect(JSON.parse(localStorage.getItem(SESSION_KEY)!)).toEqual({ user: USER })
  })

  describe('a guest (the visitor demo)', () => {
    /** Every key on this device that names `name`: a cache, an outbox, runs, any format. */
    function keysOf(name: string): string[] {
      return Object.keys(localStorage).filter((k) => k.endsWith(':' + name))
    }

    /** Queue a change the server hasn't had, as a mark made offline does. */
    async function queueChange(): Promise<void> {
      api.offline = true
      useTrackersStore().toggle('exercise', 'pu', 0)
      await flushPromises()
      api.offline = false
    }

    it('starts the demo signed in as a guest, until the server’s end', async () => {
      api = fresh()
      const session = useSessionStore()
      expect(await session.startDemo()).toBeNull()
      await flushPromises()
      const guest = session.user!
      expect(guest).toMatch(/^guest-/)
      expect(session.status).toBe('signed-in')
      expect(session.isGuest).toBe(true)
      expect(session.guestUntil).toBe(api.guests.get(guest))
      expect(session.demoEnded).toBe(false)
      expect(api.paths('POST /auth/guest')).toHaveLength(1)
      expect(useSyncStore().user).toBe(guest)
      // Remembered as a guest's, so a reload knows before the server answers.
      expect(JSON.parse(localStorage.getItem(SESSION_KEY)!)).toEqual({
        user: guest,
        guestUntil: api.guests.get(guest),
      })
    })

    it('knows a remembered guest at once, before the server answers', async () => {
      const remembered = signedInGuest()
      api = remembered.api
      const session = useSessionStore()
      const init = session.init()
      expect(session.isGuest).toBe(true)
      expect(session.guestUntil).toBe(api.guests.get(remembered.guest))
      await init
      expect(session.isGuest).toBe(true)
    })

    it('is not a guest for a member', async () => {
      api = signedIn()
      const session = useSessionStore()
      await session.init()
      expect(session.isGuest).toBe(false)
      expect(session.guestUntil).toBeNull()
    })

    it.each([
      ['the demo is off', 403, { error: 'demo-off' }, { code: 'demo-off' }],
      ['the demo is full', 403, { error: 'demo-full' }, { code: 'demo-full' }],
      [
        'too many demos from this client',
        429,
        { error: 'too-many', retryAfter: 2400 },
        { code: 'too-many', retryAfter: 2400 },
      ],
    ])('reports %s, staying signed out', async (_, status, body, expected) => {
      api = fresh()
      api.failNext('POST', '/auth/guest', status, body)
      const session = useSessionStore()
      expect(await session.startDemo()).toEqual(expected)
      expect(session.status).toBe('checking')
      expect(session.isGuest).toBe(false)
    })

    it('reports the demo off from the server itself', async () => {
      api = fresh()
      api.demo = false
      expect(await useSessionStore().startDemo()).toEqual({ code: 'demo-off' })
    })

    it('reads whether the demo is on from the options', async () => {
      api = fresh()
      const session = useSessionStore()
      expect(session.demo).toBe(false)
      await session.loadOptions()
      expect(session.demo).toBe(true)
      api.demo = false
      await session.loadOptions()
      expect(session.demo).toBe(false)
    })

    it('forgets an ended demo on the device and says so (F3)', async () => {
      api = fresh()
      const session = useSessionStore()
      await session.startDemo()
      await flushPromises()
      const guest = session.user!
      await queueChange()
      expect(localStorage.getItem(OUTBOX_PREFIX + guest)).not.toBeNull()
      localStorage.setItem(RUNS_PREFIX + guest, '{"today":"2026-10-23","runs":{}}')
      // The server deleted the guest: its session gets 401 like any ended one.
      api.accounts.delete(guest)
      api.guests.delete(guest)
      await useSyncStore().refresh()
      await flushPromises()
      expect(session.status).toBe('signed-out')
      expect(session.demoEnded).toBe(true)
      expect(session.expired).toBe(false)
      expect(session.user).toBeNull()
      expect(session.isGuest).toBe(false)
      expect(keysOf(guest)).toEqual([])
      expect(localStorage.getItem(SESSION_KEY)).toBeNull()
      expect(useTrackersStore().grandTotal('exercise')).toBe(0)
    })

    it('forgets an ended demo found on a reload', async () => {
      const remembered = signedInGuest()
      api = remembered.api
      localStorage.setItem(OUTBOX_PREFIX + remembered.guest, JSON.stringify([{ kind: 'settings' }]))
      api.signedIn = null
      const session = useSessionStore()
      await session.init()
      expect(session.status).toBe('signed-out')
      expect(session.demoEnded).toBe(true)
      expect(session.expired).toBe(false)
      expect(keysOf(remembered.guest)).toEqual([])
      expect(localStorage.getItem(SESSION_KEY)).toBeNull()
    })

    it('leaves another tab’s newer session alone when its demo ends here', async () => {
      const remembered = signedInGuest()
      api = remembered.api
      const session = useSessionStore()
      await session.init()
      await flushPromises()
      // Another tab kept the demo, or signed in, a moment before this tab's 401 came back.
      localStorage.setItem(SESSION_KEY, JSON.stringify({ user: 'sam@example.com' }))
      api.signedIn = null
      await useSyncStore().refresh()
      await flushPromises()
      expect(session.demoEnded).toBe(true)
      expect(JSON.parse(localStorage.getItem(SESSION_KEY)!)).toEqual({ user: 'sam@example.com' })
    })

    it('clears the ended line on the next sign-in', async () => {
      api = fresh()
      const session = useSessionStore()
      await session.startDemo()
      await flushPromises()
      api.signedIn = null
      await useSyncStore().refresh()
      await flushPromises()
      expect(session.demoEnded).toBe(true)
      expect(await session.login(USER, PASSWORD)).toBeNull()
      expect(session.demoEnded).toBe(false)
    })

    it('signs a guest out, deleting the demo and forgetting it here, unsent changes too', async () => {
      api = fresh()
      const session = useSessionStore()
      await session.startDemo()
      await flushPromises()
      const guest = session.user!
      await queueChange()
      expect(await session.logout()).toBeNull()
      expect(api.paths('POST /auth/logout')).toHaveLength(1)
      expect(api.accounts.has(guest)).toBe(false)
      expect(session.status).toBe('signed-out')
      expect(session.isGuest).toBe(false)
      expect(session.expired).toBe(false)
      expect(session.demoEnded).toBe(false)
      expect(keysOf(guest)).toEqual([])
      expect(localStorage.getItem(SESSION_KEY)).toBeNull()
    })

    it('refuses to keep the account while changes are unsent, sending nothing (F4)', async () => {
      api = fresh()
      const session = useSessionStore()
      await session.startDemo()
      await flushPromises()
      const guest = session.user!
      await queueChange()
      api.offline = true
      expect(await session.keep('sam@example.com', PASSWORD)).toEqual({ code: 'unsent' })
      expect(api.paths('POST /auth/keep')).toEqual([])
      expect(session.user).toBe(guest)
      expect(session.isGuest).toBe(true)
      expect(localStorage.getItem(OUTBOX_PREFIX + guest)).not.toBeNull()
    })

    it('keeps the account under the email, moving this device’s data to it (F4)', async () => {
      api = fresh()
      const session = useSessionStore()
      await session.startDemo()
      await flushPromises()
      const guest = session.user!
      useTrackersStore().toggle('exercise', 'pu', 0)
      await flushPromises()
      expect(useSyncStore().pending).toBe(0)
      const cache = localStorage.getItem(CACHE_PREFIX + guest)
      expect(cache).not.toBeNull()
      localStorage.setItem(RUNS_PREFIX + guest, '{"today":"2026-10-23","runs":{}}')

      expect(await session.keep('sam@example.com', PASSWORD)).toBeNull()
      const keep = api.calls.find((c) => c.method === 'POST' && c.path === '/auth/keep')
      expect(keep?.body).toEqual({ email: 'sam@example.com', password: PASSWORD })
      expect(session.user).toBe('sam@example.com')
      expect(session.status).toBe('signed-in')
      expect(session.isGuest).toBe(false)
      expect(session.guestUntil).toBeNull()
      expect(keysOf(guest)).toEqual([])
      expect(localStorage.getItem(CACHE_PREFIX + 'sam@example.com')).toBe(cache)
      expect(localStorage.getItem(RUNS_PREFIX + 'sam@example.com')).not.toBeNull()
      // Other tabs follow through the session key, which now names the kept account.
      expect(JSON.parse(localStorage.getItem(SESSION_KEY)!)).toEqual({ user: 'sam@example.com' })
      // Carries on without a reload: the mark is still there, and sync runs as the new name.
      expect(useTrackersStore().grandTotal('exercise')).toBe(1)
      expect(useSyncStore().user).toBe('sam@example.com')
      await flushPromises()
      expect(session.status).toBe('signed-in')
      const after = api.calls.slice(api.calls.indexOf(keep!) + 1).filter((c) => c.expectedUser)
      expect(after.length).toBeGreaterThan(0)
      expect(after.every((c) => c.expectedUser === 'sam@example.com')).toBe(true)
    })

    it('keeps the week on screen while keeping, sending nothing else meanwhile', async () => {
      api = fresh()
      const session = useSessionStore()
      await session.startDemo()
      await flushPromises()
      const sync = useSyncStore()
      expect(sync.loaded).toBe(true)
      const go = api.holdNext('POST', '/auth/keep')
      const keeping = session.keep('sam@example.com', PASSWORD)
      await flushPromises()
      const before = api.calls.length
      // A refresh while the reply is held goes nowhere, and the week stays loaded.
      await sync.refresh()
      expect(sync.loaded).toBe(true)
      expect(api.calls.length).toBe(before)
      go()
      expect(await keeping).toBeNull()
      expect(sync.loaded).toBe(true)
      expect(sync.user).toBe('sam@example.com')
    })

    it('leaves the session alone when another tab signed out while keeping', async () => {
      api = fresh()
      const session = useSessionStore()
      await session.startDemo()
      await flushPromises()
      const go = api.holdNext('POST', '/auth/keep')
      const keeping = session.keep('sam@example.com', PASSWORD)
      await flushPromises()
      // Another tab signs out meanwhile: this tab hears the session key go.
      localStorage.removeItem(SESSION_KEY)
      await session.onStorage(SESSION_KEY)
      expect(session.user).toBeNull()
      go()
      expect(await keeping).toBeNull()
      expect(session.user).toBeNull()
      expect(localStorage.getItem(SESSION_KEY)).toBeNull()
      expect(localStorage.getItem(CACHE_PREFIX + 'sam@example.com')).toBeNull()
    })

    it('carries on as the kept account when only the reply was lost', async () => {
      api = fresh()
      const session = useSessionStore()
      await session.startDemo()
      await flushPromises()
      const guest = session.user!
      api.loseNext('POST', '/auth/keep')
      expect(await session.keep('sam@example.com', PASSWORD)).toBeNull()
      expect(session.user).toBe('sam@example.com')
      expect(session.isGuest).toBe(false)
      await flushPromises()
      expect(session.status).toBe('signed-in')
      expect(session.demoEnded).toBe(false)
      expect(keysOf(guest)).toEqual([])
    })

    it('finds out later when the server can’t be asked at once', async () => {
      api = fresh()
      const session = useSessionStore()
      await session.startDemo()
      await flushPromises()
      const guest = session.user!
      api.loseNext('POST', '/auth/keep')
      api.loseNext('GET', '/auth/me')
      api.loseNext('GET', '/state')
      expect(await session.keep('sam@example.com', PASSWORD)).toMatchObject({ code: 'offline' })
      expect(session.user).toBe(guest)
      // Marked meanwhile, still under the guest's name.
      useTrackersStore().toggle('exercise', 'pu', 0)
      await flushPromises()
      await useSyncStore().refresh()
      await flushPromises()
      expect(session.status).toBe('signed-in')
      expect(session.user).toBe('sam@example.com')
      expect(session.demoEnded).toBe(false)
      expect(useTrackersStore().grandTotal('exercise')).toBe(1)
      expect(useSyncStore().pending).toBe(0)
    })

    it('moves nothing to another account signed in after a keep went unanswered', async () => {
      api = fresh()
      api.addUser('bob@example.com')
      const session = useSessionStore()
      await session.startDemo()
      await flushPromises()
      const guest = session.user!
      const cached = localStorage.getItem(CACHE_PREFIX + guest)
      expect(cached).not.toBeNull()
      api.offline = true
      await session.keep('sam@example.com', PASSWORD)
      // Another tab signs in as Bob, and this tab's next read comes back 401 before it hears.
      api.offline = false
      api.signedIn = 'bob@example.com'
      await useSyncStore().refresh()
      await flushPromises()
      expect(session.user).toBeNull()
      expect(session.demoEnded).toBe(true)
      expect(localStorage.getItem(CACHE_PREFIX + 'bob@example.com')).toBeNull()
    })

    it('says a demo ended when it did, though a keep went unanswered before', async () => {
      api = fresh()
      const session = useSessionStore()
      await session.startDemo()
      await flushPromises()
      api.offline = true
      await session.keep('sam@example.com', PASSWORD)
      api.offline = false
      api.signedIn = null
      await useSyncStore().refresh()
      await flushPromises()
      expect(session.status).toBe('signed-out')
      expect(session.demoEnded).toBe(true)
    })

    it('carries on as the guest when keeping is refused', async () => {
      api = fresh()
      const session = useSessionStore()
      await session.startDemo()
      await flushPromises()
      const guest = session.user!
      api.accounts.set('sam@example.com', api.accounts.get(guest)!)
      expect(await session.keep('sam@example.com', PASSWORD)).toMatchObject({ code: 'exists' })
      expect(useSyncStore().loaded).toBe(true)
      expect(useSyncStore().user).toBe(guest)
      const refused = api.calls.length
      await useSyncStore().refresh()
      await flushPromises()
      const reads = api.calls.slice(refused).filter((c) => c.expectedUser === guest)
      expect(reads.length).toBeGreaterThan(0)
    })

    it('lets another tab follow a kept account', async () => {
      const remembered = signedInGuest()
      api = remembered.api
      const other = useSessionStore()
      await other.init()
      await flushPromises()
      // This tab keeps the account; the other tab hears the session key change.
      api.accounts.set('sam@example.com', api.accounts.get(remembered.guest)!)
      api.accounts.delete(remembered.guest)
      api.guests.delete(remembered.guest)
      api.signedIn = 'sam@example.com'
      localStorage.setItem(SESSION_KEY, JSON.stringify({ user: 'sam@example.com' }))
      await other.onStorage(SESSION_KEY)
      expect(other.user).toBe('sam@example.com')
      expect(other.isGuest).toBe(false)
      expect(other.demoEnded).toBe(false)
    })

    it.each([
      ['a taken email', 'exists', 'alice@example.com', PASSWORD],
      ['a short password', 'password', 'sam@example.com', 'short'],
      ['a bad email', 'email', 'sam', PASSWORD],
    ])('refuses to keep with %s, staying the guest', async (_, code, email, password) => {
      api = fresh()
      api.addUser('alice@example.com')
      const session = useSessionStore()
      await session.startDemo()
      await flushPromises()
      const guest = session.user!
      expect(await session.keep(email, password)).toEqual({ code })
      expect(session.user).toBe(guest)
      expect(session.isGuest).toBe(true)
      expect(useSyncStore().user).toBe(guest)
      expect(localStorage.getItem(CACHE_PREFIX + guest)).not.toBeNull()
    })

    it('refuses a member’s keep as not a guest, sending nothing', async () => {
      api = fresh()
      const session = useSessionStore()
      expect(await session.keep('sam@example.com', PASSWORD)).toEqual({ code: 'not-guest' })
      await session.login(USER, PASSWORD)
      await flushPromises()
      expect(await session.keep('sam@example.com', PASSWORD)).toEqual({ code: 'not-guest' })
      expect(api.paths('POST /auth/keep')).toEqual([])
    })

    it('reports the server’s not-guest, as when another tab kept the demo first', async () => {
      api = fresh()
      const session = useSessionStore()
      await session.startDemo()
      await flushPromises()
      api.failNext('POST', '/auth/keep', 403, { error: 'not-guest' })
      expect(await session.keep('sam@example.com', PASSWORD)).toEqual({ code: 'not-guest' })
    })

    it('stays signed out when another tab signs out while keeping', async () => {
      api = fresh()
      api.addUser('alice@example.com')
      const session = useSessionStore()
      await session.startDemo()
      await flushPromises()
      const reply = api.holdNext('POST', '/auth/keep')
      const keeping = session.keep('alice@example.com', PASSWORD)
      localStorage.removeItem(SESSION_KEY)
      await session.onStorage(SESSION_KEY)
      reply()
      expect(await keeping).toEqual({ code: 'exists' })
      expect(session.status).toBe('signed-out')
      expect(useSyncStore().user).toBeNull()
    })
  })

  describe('the admin flag (shared library spec §3)', () => {
    it('is off until the server says otherwise, and for an account without it', async () => {
      api = fresh()
      const session = useSessionStore()
      expect(session.isAdmin).toBe(false)
      await session.login(USER, PASSWORD)
      expect(session.isAdmin).toBe(false)
    })

    it('comes from login', async () => {
      api = fresh()
      api.admins.add(USER)
      const session = useSessionStore()
      await session.login(USER, PASSWORD)
      expect(session.isAdmin).toBe(true)
    })

    it('comes from signup', async () => {
      api = fresh()
      api.admins.add('sam@example.com')
      const session = useSessionStore()
      expect(await session.signup('sam@example.com', PASSWORD)).toBeNull()
      expect(session.isAdmin).toBe(true)
    })

    it('comes from /auth/me for a remembered session of the same user (F5)', async () => {
      api = signedIn()
      api.admins.add(USER)
      const session = useSessionStore()
      const init = session.init()
      // Remembered: signed in at once, before the server has said who is an admin.
      expect(session.isAdmin).toBe(false)
      await init
      expect(session.user).toBe(USER)
      expect(session.isAdmin).toBe(true)
    })

    it('follows /auth/me when the flag was taken away', async () => {
      api = fresh()
      api.admins.add(USER)
      const session = useSessionStore()
      await session.login(USER, PASSWORD)
      api.admins.delete(USER)
      await session.init()
      expect(session.isAdmin).toBe(false)
    })

    it('is dropped on signing out, and for another tab’s different user', async () => {
      api = signedIn()
      api.admins.add(USER)
      api.addUser('bob')
      const session = useSessionStore()
      await session.init()
      expect(session.isAdmin).toBe(true)
      localStorage.setItem(SESSION_KEY, JSON.stringify({ user: 'bob' }))
      api.signedIn = 'bob'
      await session.onStorage(SESSION_KEY)
      expect(session.user).toBe('bob')
      expect(session.isAdmin).toBe(false)
      api.admins.add('bob')
      await session.init()
      expect(session.isAdmin).toBe(true)
      expect(await session.logout()).toBeNull()
      expect(session.isAdmin).toBe(false)
    })
  })
})
