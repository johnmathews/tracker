/** One shortcut in the `?` list: what it does, and its keys as they are printed on a keyboard. */
export interface ShortcutRow {
  name: string
  /** Either key does it: ["M", "Q"]. */
  keys: readonly string[]
}
/** A heading and its shortcuts. */
export interface ShortcutGroup {
  title: string
  /** Why none of its keys work on this page (K400), after its heading: "on a tracker only". */
  off?: string
  rows: readonly ShortcutRow[]
}

/**
 * Every keyboard shortcut of the app, for the `?` list (K383, mockup 261222-margins-keys-dialogs,
 * Q3 A), read down the first column and then the second. The keys themselves are AppNavbar's
 * (the week's), AppSidebar's (D), App's (every page's, and Q and X in a dialog), useEscapeBack's and
 * the DayMark's: a key added there goes in here too. `ask` and `fullscreen` leave out what this
 * server or browser hasn't got. `week` says the week is on screen: on any other page the keys that
 * act on a tracker are marked off (K400).
 */
export function shortcutList(has: {
  ask: boolean
  fullscreen: boolean
  week: boolean
}): ShortcutGroup[] {
  const off = has.week ? {} : { off: 'on a tracker only' }
  return [
    {
      title: 'This tracker',
      ...off,
      rows: [
        { name: 'Add an activity', keys: ['A'] },
        { name: 'Edit plan, or finish editing', keys: ['E'] },
        { name: 'Delete tracker', keys: ['D'] },
      ],
    },
    {
      title: 'The week',
      ...off,
      rows: [
        { name: 'Previous week', keys: ['←'] },
        { name: 'Next week', keys: ['→'] },
        { name: 'Mark the day in focus', keys: ['Enter', 'Space'] },
        { name: 'Take a mark back', keys: ['Backspace'] },
        ...(has.fullscreen ? [{ name: 'Full screen', keys: ['F'] }] : []),
      ],
    },
    {
      title: 'Go to',
      rows: [
        { name: 'Home, your first tracker', keys: ['H'] },
        { name: 'Menu', keys: ['M', 'Q'] },
        ...(has.ask ? [{ name: 'Ask', keys: ['C'] }] : []),
        { name: 'New tracker', keys: ['T'] },
        { name: 'Arrange trackers', keys: ['R'] },
        { name: 'Programmes library', keys: ['P'] },
        { name: 'Settings', keys: ['S'] },
        { name: 'Labs, in Settings', keys: ['L'] },
      ],
    },
    {
      title: 'Anywhere',
      rows: [
        { name: 'Back', keys: ['B'] },
        { name: 'Close, or go back', keys: ['Esc'] },
        { name: 'Close what’s open', keys: ['Q', 'X'] },
        { name: 'Keyboard shortcuts', keys: ['?'] },
      ],
    },
  ]
}
