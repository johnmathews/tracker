import type { KnownSettings } from '@/lib/accountSettings'
import { usePlannerStore } from '@/stores/planner'

type Planner = ReturnType<typeof usePlannerStore>

/** The press animation to send and compare, once known and picked (K206). */
function pressAnimation(planner: Planner): Pick<KnownSettings, 'pressAnimation'> {
  return planner.pressAnimationKnown && planner.pressAnimationPick
    ? { pressAnimation: planner.pressAnimationPick }
    : {}
}

/**
 * Rest days and Rest day colour to send and compare (K218), each once known: a tab that hasn't
 * read them never sends the stand-ins, so the account keeps its own (F3).
 */
function restPicks(planner: Planner): Pick<KnownSettings, 'restLook' | 'restColour'> {
  return {
    ...(planner.restLookKnown ? { restLook: planner.restLook } : {}),
    ...(planner.restColourKnown ? { restColour: planner.restColour } : {}),
  }
}

/** The week view to send and compare, once known, as `restPicks`. */
function weekView(planner: Planner): Pick<KnownSettings, 'weekView'> {
  return planner.weekViewKnown ? { weekView: planner.weekView } : {}
}

/** The section look to send and compare, once known, as `restPicks`. */
function sectionLook(planner: Planner): Pick<KnownSettings, 'sectionLook'> {
  return planner.sectionLookKnown ? { sectionLook: planner.sectionLook } : {}
}
/** The group layout to send and compare (K407, K408), once known, as `restPicks`. */
function groupLayout(planner: Planner): Pick<KnownSettings, 'groupLayout'> {
  return planner.groupLayoutKnown ? { groupLayout: planner.groupLayout } : {}
}
/** The width of Today to send and compare (K440), once known. */
function todayWidth(planner: Planner): Pick<KnownSettings, 'todayWidth'> {
  return planner.todayWidthKnown ? { todayWidth: planner.todayWidth } : {}
}
/** Shade even weeks to send and compare, once known, as `restPicks`. */
function shadeWeeks(planner: Planner): Pick<KnownSettings, 'shadeWeeks'> {
  return planner.shadeWeeksKnown ? { shadeWeeks: planner.shadeWeeks } : {}
}
/** Names under the icons to send and compare, once known, as `restPicks`. */
function iconNames(planner: Planner): Pick<KnownSettings, 'iconNames'> {
  return planner.iconNamesKnown ? { iconNames: planner.iconNames } : {}
}
/**
 * The header experiment's Labs setting to send and compare, once known: Today's highlight. The
 * account's `todayFill` (K353) draws nothing since K363, and its `nameTitle` (K350) since K373,
 * when Tracker name as the title became the header for everyone: neither is sent nor compared,
 * and the server keeps what it holds.
 */
function headerLabs(planner: Planner): Pick<KnownSettings, 'todayBorder'> {
  return planner.todayBorderKnown ? { todayBorder: planner.todayBorder } : {}
}
/** Recommended days' colour to send and compare (K416), once known, as `restPicks`. */
function recommendedColour(planner: Planner): Pick<KnownSettings, 'recommendedColour'> {
  return planner.recommendedColourKnown ? { recommendedColour: planner.recommendedColour } : {}
}
/** The wheel clicks that change tracker to send and compare (K420), once known. */
function wheelClicks(planner: Planner): Pick<KnownSettings, 'wheelClicks'> {
  return planner.wheelClicksKnown ? { wheelClicks: planner.wheelClicks } : {}
}
/** The text sizes (K391) and the interface's (K410) to send and compare, each once known. */
function sizes(planner: Planner): Pick<KnownSettings, 'nameSize' | 'sidebarSize' | 'uiSize'> {
  return {
    ...(planner.nameSizeKnown ? { nameSize: planner.nameSize } : {}),
    ...(planner.sidebarSizeKnown ? { sidebarSize: planner.sidebarSize } : {}),
    ...(planner.uiSizeKnown ? { uiSize: planner.uiSize } : {}),
  }
}

/**
 * The settings to send and compare that go only once this tab knows them, each from the planner
 * store: one it hasn't read is left out, and the account keeps its own.
 */
export function knownPicks(planner: Planner) {
  return {
    ...(planner.dailyGoalKnown ? { dailyGoal: planner.dailyGoal } : {}),
    ...(planner.weekTitleKnown ? { weekTitle: planner.weekTitle } : {}),
    ...pressAnimation(planner),
    ...restPicks(planner),
    ...weekView(planner),
    ...shadeWeeks(planner),
    ...sectionLook(planner),
    ...groupLayout(planner),
    ...todayWidth(planner),
    ...iconNames(planner),
    ...headerLabs(planner),
    ...recommendedColour(planner),
    ...sizes(planner),
    ...wheelClicks(planner),
  }
}
