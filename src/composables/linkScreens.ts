import { computed, ref, watch } from 'vue'
import { useSessionStore } from '@/stores/session'

/** An invite or reset link (`#/invite/<token>`, `#/reset/<token>`): its token, else null. */
function linkToken(): string | null {
  return /^#\/(?:invite|reset)\/([A-Za-z0-9_-]+)$/.exec(location.hash)?.[1] ?? null
}

/** `#/signup`, the create-an-account form: shown only while nobody is signed in. */
function isSignup(): boolean {
  return location.hash === '#/signup'
}

/** `#/forgot`, the ask-for-a-reset-link form: shown only while nobody is signed in. */
function isForgot(): boolean {
  return location.hash === '#/forgot'
}

/** A confirm-your-email link (`#/confirm/<token>`): its token, else null. Works signed in or out. */
function confirmToken(): string | null {
  return /^#\/confirm\/([A-Za-z0-9_-]+)$/.exec(location.hash)?.[1] ?? null
}

/**
 * The connect screen's address (`#/connect/<id>`, from the API's `/api/oauth/authorize`): the
 * pending request's id, else null. A link route like the confirm link: it shows signed in or out,
 * and a sign-out doesn't drop it, so a person arriving from Claude never loses the request (F10).
 */
function connectRequest(): string | null {
  return /^#\/connect\/([A-Za-z0-9_-]+)$/.exec(location.hash)?.[1] ?? null
}

/**
 * The screens a link opens in front of everything else: an invite or a password reset, a
 * confirmed email and a connecting client, signed in or out; and signing up or asking for a reset
 * link, while nobody is signed in. Each is its address's, which goes from the bar with it.
 */
export function useLinkScreens() {
  const session = useSessionStore()
  const link = ref(linkToken())
  const signup = ref(isSignup())
  const forgot = ref(isForgot())
  const confirmLink = ref(confirmToken())
  const connectId = ref(connectRequest())
  /** A link's screen is in front, signed in or out. */
  const inFront = computed(() => !!link.value || !!confirmLink.value || !!connectId.value)

  /** The address changed. */
  function read(): void {
    link.value = linkToken()
    confirmLink.value = confirmToken()
    connectId.value = connectRequest()
    signup.value = isSignup()
    forgot.value = isForgot()
  }

  /** Drop the token from the address bar and history, where a used or dead one has no place. */
  function forgetToken(): void {
    history.replaceState(null, '', location.pathname + location.search)
  }
  function closeLink(): void {
    forgetToken()
    link.value = null
  }
  function closeConfirm(): void {
    forgetToken()
    confirmLink.value = null
  }
  function closeConnect(): void {
    forgetToken()
    connectId.value = null
  }
  function closeSignup(): void {
    history.replaceState(null, '', location.pathname + location.search)
    signup.value = false
  }
  function closeForgot(): void {
    history.replaceState(null, '', location.pathname + location.search)
    forgot.value = false
  }
  /** Signed in, by this form or otherwise, the address no longer names a screen that applies. */
  function leaveOnceSignedIn(): void {
    watch(
      () => session.status === 'signed-in' && (signup.value || forgot.value),
      (stale) => {
        if (!stale) return
        if (signup.value) closeSignup()
        if (forgot.value) closeForgot()
      },
      { immediate: true },
    )
  }

  return {
    link,
    signup,
    forgot,
    confirmLink,
    connectId,
    inFront,
    read,
    leaveOnceSignedIn,
    forgetToken,
    closeLink,
    closeConfirm,
    closeConnect,
    closeSignup,
    closeForgot,
  }
}
