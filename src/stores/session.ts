import { computed, nextTick, reactive, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import { request, type ApiError } from '@/lib/api'
import { isRecord, parseJson, readKey, removeKey, writeKey } from '@/lib/storage'
import { usePlannerStore } from '@/stores/planner'
import { useTrackersStore } from '@/stores/trackers'
import { useSyncStore } from '@/stores/sync'

/** The last signed-in user, so a reload shows their cached data before the server answers. */
export const SESSION_KEY = 'tracker-session-v1'

/** Why a sign-in, a link or a sign-out did not work; the forms turn these into sentences. */
export type AuthProblem = {
  code:
    | 'invalid'
    | 'locked'
    | 'busy'
    | 'offline'
    | 'gone'
    | 'password'
    | 'email'
    | 'exists'
    | 'closed'
    | 'too-many'
    | 'too-soon'
    | 'confirmed'
    | 'no-email'
    | 'mail-off'
    | 'demo-off'
    | 'demo-full'
    | 'not-guest'
    /** Something only a kept account may do (docs/api.md §4, What a guest can't do). */
    | 'guest'
    /** Keep this account: changes on this device haven't reached the server, so nothing was sent. */
    | 'unsent'
    | 'error'
  retryAfter?: number
}

/**
 * Who the server says is signed in; `confirmed` only for an email account while mail is on,
 * `admin: true` only for an admin (shared library spec §3), absent for everyone else, and `guest`
 * only for a visitor demo's account, with when the server deletes it (epoch seconds).
 */
type Account = {
  username: string
  confirmed?: boolean
  admin?: boolean
  guest?: { until: number }
}

export type LinkKind = 'invite' | 'reset'

function problem(error: ApiError): AuthProblem {
  if (error.kind === 'offline') return { code: 'offline' }
  if (error.kind !== 'refused') return { code: 'error' }
  const known = [
    'invalid',
    'locked',
    'busy',
    'gone',
    'password',
    'email',
    'exists',
    'closed',
    'too-many',
    'too-soon',
    'confirmed',
    'no-email',
    'mail-off',
    'demo-off',
    'demo-full',
    'not-guest',
    'guest',
  ] as const
  const code = known.find((c) => c === error.code) ?? 'error'
  return error.retryAfter === undefined ? { code } : { code, retryAfter: error.retryAfter }
}

function saved(): { user: string; guestUntil: number | null } | null {
  const v = parseJson(readKey(SESSION_KEY))
  if (!isRecord(v) || typeof v.user !== 'string') return null
  return { user: v.user, guestUntil: typeof v.guestUntil === 'number' ? v.guestUntil : null }
}

function savedUser(): string | null {
  return saved()?.user ?? null
}

export const useSessionStore = defineStore('session', () => {
  const sync = useSyncStore()
  const planner = usePlannerStore()
  const trackers = useTrackersStore()

  /** `checking` only until the first answer when no user is remembered on this device. */
  const status = ref<'checking' | 'signed-out' | 'signed-in'>('checking')
  const user = ref<string | null>(null)
  /**
   * Goes up when this tab passes from one person to another or to nobody, so what one of them saw
   * can be cleared. Keeping a demo renames the account, and leaves this as it is.
   */
  const person = ref(0)
  /** The session ended by itself (expired or revoked), rather than by signing out. */
  const expired = ref(false)
  /** Whether the signed-in account's email is confirmed; null when that doesn't apply. */
  const confirmed = ref<boolean | null>(null)
  /** Whether this planner sends email, so the sign-in screen can offer a reset by email. */
  const mail = ref(false)
  /**
   * Whether this planner answers this account's questions (Ask, docs/api.md §3.2): on only for
   * an account the server lets ask. Null until the server has said, so the bar's Ask button
   * neither flashes on nor off while it loads.
   */
  const ask = ref<boolean | null>(null)
  /**
   * Whether the server says this account is an admin, who publishes to the shared library. Off
   * until it says so: a remembered user signs in before `/auth/me` answers, and hiding Publish
   * from an admin for a moment is better than showing it to someone else. The server checks the
   * flag on every publish (S1); this only decides what the page offers.
   */
  const admin = ref(false)
  const isAdmin = computed(() => admin.value)
  /**
   * When the server deletes this visitor demo's account (epoch seconds), or null for a member.
   * Remembered with the user, so a reload knows a guest before `/auth/me` answers.
   */
  const guestUntil = ref<number | null>(null)
  const isGuest = computed(() => guestUntil.value !== null)
  /** A demo's session ended (deleted on expiry): the sign-in page says so. */
  const demoEnded = ref(false)
  /** Whether this API makes demo accounts (`demo` in `/auth/options`), for Try the demo. */
  const demo = ref(false)

  function begin(name: string, account?: Account, until?: number | null): void {
    unanswered = null
    // A different user's data must never show, even for a moment.
    if (user.value !== null && user.value !== name) {
      person.value++
      planner.clear()
      trackers.clear()
    }
    if (user.value !== name) {
      admin.value = false
      // Ask is per account: another account's answer must not show until the options reload.
      ask.value = null
    }
    user.value = name
    status.value = 'signed-in'
    expired.value = false
    demoEnded.value = false
    if (account) {
      confirmed.value = account.confirmed ?? null
      admin.value = account.admin === true
      guestUntil.value = account.guest?.until ?? null
    } else {
      guestUntil.value = until ?? null
    }
    remember(name)
    sync.start(name, lost)
    // A remembered user never sees the sign-in form, which used to be the only reader (F9).
    void loadOptions()
  }

  /** Remember who is signed in, and when a guest's account ends, for the next load. */
  function remember(name: string): void {
    writeKey(
      SESSION_KEY,
      guestUntil.value === null ? { user: name } : { user: name, guestUntil: guestUntil.value },
    )
  }

  /** Back to signed out with nobody's data or flags in the stores. */
  function clearUser(): void {
    planner.clear()
    trackers.clear()
    person.value++
    unanswered = null
    user.value = null
    confirmed.value = null
    admin.value = false
    guestUntil.value = null
    expired.value = false
    status.value = 'signed-out'
  }

  /**
   * The server stopped accepting the session: ask to sign in again, keeping unsent changes. A
   * guest's account is gone with its session, and nobody can sign in to it (F3): forget its data
   * here, and say the demo ended.
   */
  function lost(): void {
    const name = user.value
    if (name !== null && unanswered?.name === name) {
      // The demo may be gone because it was kept: ask before saying it ended.
      const { email } = unanswered
      unanswered = null
      sync.hold()
      void keptAccount(email).then((account) => {
        if (user.value !== name) return
        if (account) becomeKept(name, account)
        else lost()
      })
      return
    }
    if (guestUntil.value !== null && name !== null) {
      sync.stop()
      sync.forget(name)
      // Another tab may have signed in, or kept this demo, meanwhile: leave its session alone.
      if (savedUser() === name) removeKey(SESSION_KEY)
      clearUser()
      demoEnded.value = true
      return
    }
    // The page on screen saves the words still being typed as it closes. Sync sends nothing more,
    // but queues them for the next sign-in before it stops.
    sync.hold()
    status.value = 'signed-out'
    expired.value = true
    void nextTick(() => {
      if (status.value === 'signed-out') sync.stop()
    })
  }

  /** On load: trust a remembered user straight away, then let the server confirm or refuse. */
  async function init(): Promise<void> {
    const remembered = saved()
    if (remembered) begin(remembered.user, undefined, remembered.guestUntil)
    const res = await request<Account>('GET', '/auth/me')
    if (res.ok) {
      if (res.data.username !== user.value || status.value !== 'signed-in') {
        begin(res.data.username, res.data)
      } else {
        // The remembered user, already signed in: only the flags can have changed (F5).
        confirmed.value = res.data.confirmed ?? null
        admin.value = res.data.admin === true
        guestUntil.value = res.data.guest?.until ?? null
        remember(res.data.username)
      }
      return
    }
    if (res.error.kind === 'auth' && remembered) lost()
    else if (!remembered) status.value = 'signed-out'
    // Offline with a remembered user: keep working from the cache until the server is back.
  }

  async function signedIn(res: Awaited<ReturnType<typeof request<Account>>>) {
    if (!res.ok) return problem(res.error)
    begin(res.data.username, res.data)
    return null
  }

  async function login(username: string, password: string): Promise<AuthProblem | null> {
    return signedIn(await request<Account>('POST', '/auth/login', { username, password }))
  }

  /** Create an account named by its email (docs/api.md §4) and sign in as it. */
  async function signup(email: string, password: string): Promise<AuthProblem | null> {
    return signedIn(await request<Account>('POST', '/auth/signup', { email, password }))
  }

  async function lookup(
    token: string,
  ): Promise<{ kind: LinkKind; username: string } | AuthProblem> {
    const res = await request<{ kind: LinkKind; username: string }>('POST', '/invites/lookup', {
      token,
    })
    return res.ok ? res.data : problem(res.error)
  }

  async function redeem(token: string, password: string): Promise<AuthProblem | null> {
    return signedIn(await request<Account>('POST', '/invites/redeem', { token, password }))
  }

  /**
   * Try the demo: the server makes a guest account filled with sample weeks, and signs in as it
   * (docs/api.md §4). Its refusals are `demo-off`, `demo-full` and `too-many` with `retryAfter`.
   */
  async function startDemo(): Promise<AuthProblem | null> {
    return signedIn(await request<Account>('POST', '/auth/guest', {}))
  }

  /**
   * The guest whose last keep got no answer, and the email it sent, so nobody knows whether the
   * server did it.
   */
  let unanswered: { name: string; email: string } | null = null

  /**
   * The account the demo was kept as, if the server says this session is it now. Only the one with
   * the email that was sent: another tab may have signed in as someone else meanwhile, and the
   * demo's data must not go to them. The server stores an email trimmed and in lower case.
   */
  async function keptAccount(email: string): Promise<Account | null> {
    const res = await request<Account>('GET', '/auth/me')
    const kept = res.ok && !res.data.guest && res.data.username === email.trim().toLowerCase()
    return kept ? res.data : null
  }

  /** The demo `name` is `account` now: this device's data and the session go on under its name. */
  function becomeKept(name: string, account: Account): void {
    sync.rename(name, account.username)
    // Same data, new name: nothing to clear from the stores before the cache is read again.
    user.value = account.username
    begin(account.username, account)
  }

  /**
   * Keep this demo as a real account under an email and password (F4). Refused, sending nothing,
   * while changes on this device haven't reached the server (`unsent`), as signing out asks first:
   * they are queued under the guest's name. Sync holds for the call, so no read or write under the
   * old name can come back 401 and end the demo here, and the week stays on screen. Once kept, this device's data moves to the
   * new name and the session carries on as it; other tabs follow the session key.
   */
  async function keep(email: string, password: string): Promise<AuthProblem | null> {
    const name = user.value
    if (name === null || guestUntil.value === null) return { code: 'not-guest' }
    if (sync.pending) return { code: 'unsent' }
    sync.hold()
    const res = await request<Account>('POST', '/auth/keep', { email, password })
    if (!res.ok) {
      if (res.error.kind === 'offline' || res.error.kind === 'server') {
        // The server may have done it and only the answer was lost.
        const account = await keptAccount(email)
        if (user.value !== name) return null
        if (account) {
          becomeKept(name, account)
          return null
        }
        unanswered = { name, email }
      }
      // Unless another tab signed out or in meanwhile, carry on as the guest.
      if (user.value === name) sync.release()
      return problem(res.error)
    }
    // Another tab signed out or in meanwhile: it owns the session now, and the server kept the
    // account all the same, so there is nothing to move here.
    if (user.value !== name) return null
    becomeKept(name, res.data)
    return null
  }

  /**
   * Ask the server whether it sends email (docs/api.md §4.1), where unknown counts as no, and
   * whether it answers questions (§3.2), which stays as it was when the server can't be read.
   * Called after every sign-in and when the browser comes back online.
   */
  async function loadOptions(): Promise<void> {
    const res = await request<{ mail: boolean; ask?: boolean; demo?: boolean }>(
      'GET',
      '/auth/options',
    )
    mail.value = res.ok && res.data.mail === true
    demo.value = res.ok && res.data.demo === true
    if (res.ok) ask.value = res.data.ask === true
  }

  /**
   * The API refused a question since the options were read: Ask is off (503 `ask-off`), or this
   * account may no longer ask (403 `ask-not-allowed`).
   */
  function askOff(): void {
    ask.value = false
  }

  /** Ask for a reset link by email. The answer is the same whether or not the account exists. */
  async function forgot(email: string): Promise<AuthProblem | null> {
    const res = await request('POST', '/auth/forgot', { email })
    return res.ok ? null : problem(res.error)
  }

  /** Use a confirmation link; it works signed in or out, on any device. */
  async function confirmEmail(token: string): Promise<{ username: string } | AuthProblem> {
    const res = await request<Account>('POST', '/auth/confirm', { token })
    if (!res.ok) return problem(res.error)
    if (res.data.username === user.value) confirmed.value = true
    return { username: res.data.username }
  }

  /**
   * Where "Send it again" stands. Kept here, not in the banner, which changes screens with the
   * week (K432).
   */
  const resend = reactive({ busy: false, sent: false, problem: null as AuthProblem | null })
  // A different account starts afresh.
  watch(user, () => Object.assign(resend, { busy: false, sent: false, problem: null }))

  /** Send the signed-in account a new confirmation link. */
  async function resendConfirmation(): Promise<void> {
    if (resend.busy) return
    const name = user.value
    resend.busy = true
    const res = await request('POST', '/auth/confirm/resend', {})
    // Signed out, or in as someone else, meanwhile: this answer isn't theirs.
    if (user.value !== name) return
    const p = res.ok ? null : problem(res.error)
    // Confirmed meanwhile, in another tab or on another device: the banner can go.
    if (p?.code === 'confirmed') confirmed.value = true
    Object.assign(resend, { busy: false, sent: p === null, problem: p })
  }

  /**
   * Sign out and forget this user's data on the device. Refused while offline: the session
   * cookie is HttpOnly, so only the server can end it, and leaving it valid would sign the user
   * straight back in on the next visit. For a guest the server deletes the demo, so nothing is
   * kept for later, unsent changes included; that was asked before (the sign-out dialog).
   */
  async function logout(): Promise<AuthProblem | null> {
    const res = await request('POST', '/auth/logout', {})
    if (!res.ok && res.error.kind !== 'auth') return problem(res.error)
    const name = user.value
    sync.stop()
    if (name) sync.forget(name)
    removeKey(SESSION_KEY)
    clearUser()
    demoEnded.value = false
    return null
  }

  /**
   * Another tab signed in or out (a `storage` event on the session key). Follow it at once, so
   * this tab never keeps showing, or writing as, a user who is no longer the one signed in.
   */
  async function onStorage(key: string | null): Promise<void> {
    if (key !== SESSION_KEY && key !== null) return
    const remembered = savedUser()
    if (remembered === user.value && status.value === 'signed-in') return
    sync.stop()
    clearUser()
    if (remembered) await init()
  }

  return {
    status,
    user,
    person,
    expired,
    confirmed,
    mail,
    ask,
    isAdmin,
    isGuest,
    guestUntil,
    demoEnded,
    demo,
    init,
    login,
    signup,
    lookup,
    redeem,
    startDemo,
    keep,
    loadOptions,
    askOff,
    forgot,
    confirmEmail,
    resend,
    resendConfirmation,
    logout,
    onStorage,
  }
})
