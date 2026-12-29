import { useSessionStore } from '@/stores/session'

/**
 * Whether the person this component was made for is still the one signed in. Another tab can sign
 * in as someone else while text is being typed here. The page is then replaced, and what it saves
 * as it closes, or a moment after, would go to the next person's account.
 */
export function useSamePerson(): () => boolean {
  const session = useSessionStore()
  const person = session.person
  return () => session.person === person
}
