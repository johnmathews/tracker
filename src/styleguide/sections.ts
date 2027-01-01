import type { Component } from 'vue'
import ColourSection from './sections/ColourSection.vue'
import TypeSection from './sections/TypeSection.vue'
import ButtonSection from './sections/ButtonSection.vue'
import IconButtonSection from './sections/IconButtonSection.vue'
import BarActionSection from './sections/BarActionSection.vue'
import BrandMarkSection from './sections/BrandMarkSection.vue'
import TextLinkSection from './sections/TextLinkSection.vue'
import TabsSection from './sections/TabsSection.vue'
import TextFieldSection from './sections/TextFieldSection.vue'
import TextAreaSection from './sections/TextAreaSection.vue'
import TitleFieldSection from './sections/TitleFieldSection.vue'
import NotesEditorSection from './sections/NotesEditorSection.vue'
import FormatBarSection from './sections/FormatBarSection.vue'
import SegmentedControlSection from './sections/SegmentedControlSection.vue'
import DaysFieldSection from './sections/DaysFieldSection.vue'
import RadioCardSection from './sections/RadioCardSection.vue'
import ColourSwatchesSection from './sections/ColourSwatchesSection.vue'
import PositionDotsSection from './sections/PositionDotsSection.vue'
import SwitchSection from './sections/SwitchSection.vue'
import CheckboxSection from './sections/CheckboxSection.vue'
import StepperSection from './sections/StepperSection.vue'
import PopoverSection from './sections/PopoverSection.vue'
import TooltipSection from './sections/TooltipSection.vue'
import FromDaySection from './sections/FromDaySection.vue'
import MenuSection from './sections/MenuSection.vue'
import DialogSection from './sections/DialogSection.vue'
import ConfirmDialogSection from './sections/ConfirmDialogSection.vue'
import ChangeSheetSection from './sections/ChangeSheetSection.vue'
import InlineMessageSection from './sections/InlineMessageSection.vue'
import BannerSection from './sections/BannerSection.vue'
import DemoNoticeSection from './sections/DemoNoticeSection.vue'
import DayMarkSection from './sections/DayMarkSection.vue'
import ChipSection from './sections/ChipSection.vue'
import SectionHeaderSection from './sections/SectionHeaderSection.vue'
import WeekGridSection from './sections/WeekGridSection.vue'
import RowGripSection from './sections/RowGripSection.vue'
import OrderListSection from './sections/OrderListSection.vue'
import GroupRowSection from './sections/GroupRowSection.vue'
import GroupFieldSection from './sections/GroupFieldSection.vue'
import RecentWeeksSection from './sections/RecentWeeksSection.vue'
import ProgrammeGridSection from './sections/ProgrammeGridSection.vue'
import ProgrammeChartSection from './sections/ProgrammeChartSection.vue'
import WorkChartSection from './sections/WorkChartSection.vue'
import ItemPageSection from './sections/ItemPageSection.vue'
import NewTrackerPageSection from './sections/NewTrackerPageSection.vue'
import CustomiseTrackersPageSection from './sections/CustomiseTrackersPageSection.vue'
import ProgrammeBuilderSection from './sections/ProgrammeBuilderSection.vue'
import ActivityCardSection from './sections/ActivityCardSection.vue'
import ValueFieldSection from './sections/ValueFieldSection.vue'
import ExceptionWeekEditorSection from './sections/ExceptionWeekEditorSection.vue'
import StartValueEditorSection from './sections/StartValueEditorSection.vue'
import TranscriptSection from './sections/TranscriptSection.vue'
import AnswerProgressSection from './sections/AnswerProgressSection.vue'
import QuotaChipSection from './sections/QuotaChipSection.vue'
import SidePanelSection from './sections/SidePanelSection.vue'
import SidebarSection from './sections/SidebarSection.vue'
import PageHeadSection from './sections/PageHeadSection.vue'
import HistoryListSection from './sections/HistoryListSection.vue'
import ShortcutsDialogSection from './sections/ShortcutsDialogSection.vue'

/**
 * One section of the style guide. StyleGuide.vue renders each as
 * `<section id="{id}"><h2 id="{id}-title">{title}</h2><p>{summary}</p><component /></section>`
 * and lists it in the contents, so adding a component is one entry in SECTIONS below.
 */
export interface StyleGuideSection {
  /** The section's anchor, `sg-` and the component's name in kebab case (`sg-text-field`). */
  id: `sg-${string}`
  /** The component's name, shown as the section's heading. */
  title: string
  /** One sentence: what it is for (the first sentence of its card's README). */
  summary: string
  /**
   * Renders the real component in every state its card shows (brand/design-system/project/
   * components/<Name>/preview.html), in the card's copy, each state captioned. One canonical
   * instance per state carries an id `{section id}-{variant}-{state}` (`sg-button-primary-busy`)
   * for the browser checks; every interactive example has an accessible name; nothing in it may
   * be wider than a 375px viewport. Hover cannot be forced, so it is left to the pointer.
   */
  component: Component
}

/** The sections in page order: foundations, then the components as the system groups them. */
export const SECTIONS: readonly StyleGuideSection[] = [
  {
    id: 'sg-colour',
    title: 'Colour',
    summary: 'The roles every component draws with, in the current theme.',
    component: ColourSection,
  },
  {
    id: 'sg-type',
    title: 'Type',
    summary: 'Source Serif 4 for headings and notes, Source Sans 3 for everything else.',
    component: TypeSection,
  },
  {
    id: 'sg-button',
    title: 'Button',
    summary:
      'The text button in three weights: primary for the one action a step exists for, secondary for the other choices beside it, and quiet for the least of them. Two more have a colour: danger, the red Delete (K333), and save, the green Save that ends an edit (K377).',
    component: ButtonSection,
  },
  {
    id: 'sg-icon-button',
    title: 'IconButton',
    summary:
      'A 44px square button that shows one Lucide icon and carries its meaning in an accessible label.',
    component: IconButtonSection,
  },
  {
    id: 'sg-bar-action',
    title: 'BarAction',
    summary:
      'A tile for one of the Header’s actions: a Lucide icon with its name under it, as big as the week below it. Unused in the app since K373: the Sidebar holds the actions.',
    component: BarActionSection,
  },
  {
    id: 'sg-brand-mark',
    title: 'BrandMark',
    summary: 'The product’s name as a mark: the “Tracker” wordmark in Source Serif 4 600.',
    component: BrandMarkSection,
  },
  {
    id: 'sg-text-link',
    title: 'TextLink',
    summary:
      'A link in ink with a visible underline, for going somewhere rather than doing something.',
    component: TextLinkSection,
  },
  {
    id: 'sg-tabs',
    title: 'Tabs',
    summary:
      'A row of tabs under a page’s title, one per part of the page, that shows one part at a time; the Settings page has one (K119).',
    component: TabsSection,
  },
  {
    id: 'sg-text-field',
    title: 'TextField',
    summary:
      'A single-line input with its label always visible above it, an optional hint below, and an error that says what happened and what to do.',
    component: TextFieldSection,
  },
  {
    id: 'sg-text-area',
    title: 'TextArea',
    summary:
      "A multi-line input that follows TextField's label, hint and error rules, for text longer than a line.",
    component: TextAreaSection,
  },
  {
    id: 'sg-title-field',
    title: 'TitleField',
    summary:
      "A page's title that is also its field: a click puts the cursor in the name where it landed (K257).",
    component: TitleFieldSection,
  },
  {
    id: 'sg-group-field',
    title: 'GroupField',
    summary:
      'The activity page’s Group field: plain words that offer the tracker’s groups as you type, or a new one, and save on a pick, Enter or leaving. With no label, in brackets after the name (K407) or in its own section (K408).',
    component: GroupFieldSection,
  },
  {
    id: 'sg-notes-editor',
    title: 'NotesEditor',
    summary:
      'An activity’s notes that stay formatted while you type: a click puts the cursor in the formatted words (K254).',
    component: NotesEditorSection,
  },
  {
    id: 'sg-format-bar',
    title: 'FormatBar',
    summary:
      'Six formats for the words selected in the notes, over the selection or above a phone’s keyboard (K255, K256).',
    component: FormatBarSection,
  },
  {
    id: 'sg-segmented-control',
    title: 'SegmentedControl',
    summary:
      'A row of two to five toggle buttons, exactly one chosen, for a setting whose options all fit on screen at once.',
    component: SegmentedControlSection,
  },
  {
    id: 'sg-days-field',
    title: 'DaysField',
    summary:
      'The seven days of the week as toggles in one row, any number chosen, for an activity’s recommended days.',
    component: DaysFieldSection,
  },
  {
    id: 'sg-radio-card',
    title: 'RadioCard',
    summary:
      'A list of choices, exactly one chosen, each a bordered row with a radio dot, its name and a picture of what it chooses, for a setting best decided by seeing the options.',
    component: RadioCardSection,
  },
  {
    id: 'sg-colour-swatches',
    title: 'ColourSwatches',
    summary:
      'A row of the system’s measured colours, None first and exactly one chosen, picked at once: each tracker’s on Customise trackers.',
    component: ColourSwatchesSection,
  },
  {
    id: 'sg-position-dots',
    title: 'PositionDots',
    summary:
      'Where you are in a list of screens: a ring for each, the one on show filled. Under the tracker’s name on a laptop, down the margin on a phone.',
    component: PositionDotsSection,
  },
  {
    id: 'sg-switch',
    title: 'Switch',
    summary:
      'An on/off control that takes effect at once, with its label inside the same 44px button.',
    component: SwitchSection,
  },
  {
    id: 'sg-checkbox',
    title: 'Checkbox',
    summary:
      'A box to tick, with its label in the same row, for a choice inside a form that has a Save.',
    component: CheckboxSection,
  },
  {
    id: 'sg-stepper',
    title: 'Stepper',
    summary:
      'A small whole number changed one step at a time: a minus button, the value, and a plus button.',
    component: StepperSection,
  },
  {
    id: 'sg-popover',
    title: 'Popover',
    summary:
      'A small panel attached to the control that opened it: a week row’s note, and the days a plan change can count from; Settings, the first, is kept as the pattern.',
    component: PopoverSection,
  },
  {
    id: 'sg-tooltip',
    title: 'Tooltip',
    summary:
      'The name of an icon in words, in an ink bubble under it, on hover and on keyboard focus; Escape hides it. It never replaces the control’s own accessible name.',
    component: TooltipSection,
  },
  {
    id: 'sg-from-day',
    title: 'FromDay',
    summary:
      'One line under an activity’s plan that says which day a change to the plan counts from, ending in Change day, which opens a Popover of the days it can count from.',
    component: FromDaySection,
  },
  {
    id: 'sg-menu',
    title: 'Menu',
    summary:
      'A short list of actions that opens under the control that pressed it, with an optional line at the top saying whose they are.',
    component: MenuSection,
  },
  {
    id: 'sg-dialog',
    title: 'Dialog',
    summary:
      'A modal panel for one focused task over a dimmed page: Keep this account. Its Page size holds a page in a modal, 960u wide and the window’s height: an activity’s page, a new activity and New tracker on a laptop (K319).',
    component: DialogSection,
  },
  {
    id: 'sg-confirm-dialog',
    title: 'ConfirmDialog',
    summary:
      "A small modal question before something that can't be undone: what will happen, then two buttons.",
    component: ConfirmDialogSection,
  },
  {
    id: 'sg-shortcuts-dialog',
    title: 'ShortcutsDialog',
    summary: 'Every keyboard shortcut in one small dialog, which ? opens and closes.',
    component: ShortcutsDialogSection,
  },
  {
    id: 'sg-change-sheet',
    title: 'ChangeSheet',
    summary:
      'A change to a running programme in two steps on the Dialog: the change first, then what it does to each week, and nothing happens until Confirm change.',
    component: ChangeSheetSection,
  },
  {
    id: 'sg-inline-message',
    title: 'InlineMessage',
    summary:
      'A one- or two-line message next to the thing it is about, in one of four tones, always an icon and words together.',
    component: InlineMessageSection,
  },
  {
    id: 'sg-banner',
    title: 'Banner',
    summary:
      'A full-width bar above the week that says how the data stands with the server, in words, with the one action that helps.',
    component: BannerSection,
  },
  {
    id: 'sg-demo-notice',
    title: 'DemoNotice',
    summary:
      'One quiet line under the header that says this is a visitor demo, when it is deleted, and how to keep it.',
    component: DemoNoticeSection,
  },
  {
    id: 'sg-day-mark',
    title: 'DayMark',
    summary:
      'One day of one exercise or food: a box drawn as if on a whiteboard, filled with a marker in green, yellow or red when it’s marked and empty when it isn’t, and the button that steps between them.',
    component: DayMarkSection,
  },
  {
    id: 'sg-chip',
    title: 'Chip',
    summary:
      'A small quiet tag under an exercise name that says how much: sets × reps, each side, or the weight; after a programme’s name, one state: Shared.',
    component: ChipSection,
  },
  {
    id: 'sg-section-header',
    title: 'SectionHeader',
    summary:
      'The heading over a WeekGrid: the tracker’s name in serif, in Edit plan its own field with the daily target after it; on a phone on its side, Menu, the name and the week (K374).',
    component: SectionHeaderSection,
  },
  {
    id: 'sg-week-grid',
    title: 'WeekGrid',
    summary:
      'One week, Monday to Sunday, as a grid: a row per item, its name a link to its page, and a DayMark per day.',
    component: WeekGridSection,
  },
  {
    id: 'sg-row-grip',
    title: 'RowGrip',
    summary:
      'A row’s grip in Edit plan: a 44px button that moves its row up and down the week’s plan, by pointer or by keyboard.',
    component: RowGripSection,
  },
  {
    id: 'sg-order-list',
    title: 'OrderList',
    summary:
      'The order of the programmes: seven places that repeat, today’s first, each moved by its grip and each holding a running programme or a rest day.',
    component: OrderListSection,
  },
  {
    id: 'sg-group-row',
    title: 'GroupRow',
    summary:
      'A group of activities in the week: folded, its name, its activities’ names and one box a day with the sets added up; open, its activities in from it with a rule.',
    component: GroupRowSection,
  },
  {
    id: 'sg-recent-weeks',
    title: 'RecentWeeks',
    summary:
      'An item’s last eight weeks, newest first, one line a week: when, its seven marks, and the count against that week’s goal.',
    component: RecentWeeksSection,
  },
  {
    id: 'sg-programme-grid',
    title: 'ProgrammeGrid',
    summary:
      "A programme's plan as a table, one row per activity and one column per programme week, at every screen width: how each past week went, this week's numbers and what is still to come.",
    component: ProgrammeGridSection,
  },
  {
    id: 'sg-programme-chart',
    title: 'ProgrammeChart',
    summary:
      "An activity's Programme row on its item page: a step chart of the planned value week by week, with what was done on top, and the activity's own controls.",
    component: ProgrammeChartSection,
  },
  {
    id: 'sg-work-chart',
    title: 'WorkChart',
    summary:
      'A programme’s work, week by week: a column per week outlined at the work planned and filled to the work done, on the overview’s Work tab and an activity’s item page.',
    component: WorkChartSection,
  },
  {
    id: 'sg-item-page',
    title: 'ItemPage',
    summary:
      'An item’s own page, in rows like Settings: the name with its pen, this week’s plan first, then its notes, details and recent weeks, and Remove. Edit plan’s Add opens the new item page.',
    component: ItemPageSection,
  },
  {
    id: 'sg-new-tracker-page',
    title: 'NewTrackerPage',
    summary:
      'The page Edit plan’s Add tracker opens: a name, and a kind with its settings and marks.',
    component: NewTrackerPageSection,
  },
  {
    id: 'sg-customise-trackers-page',
    title: 'CustomiseTrackersPage',
    summary:
      'The trackers in order, each moved by its grip and each with a colour of its own. A narrow dialog on a laptop, a page on a phone.',
    component: CustomiseTrackersPageSection,
  },
  {
    id: 'sg-programme-builder',
    title: 'ProgrammeBuilder',
    summary:
      'The programme builder: a page of its own where a person builds a programme, or changes one in their Library, in a form with the weeks beside it, then saves it to the Library.',
    component: ProgrammeBuilderSection,
  },
  {
    id: 'sg-activity-card',
    title: 'ActivityCard',
    summary:
      'One activity in the programme builder: closed, a card with its name and its rule in a line; open in place, the activity’s fields.',
    component: ActivityCardSection,
  },
  {
    id: 'sg-value-field',
    title: 'ValueField',
    summary:
      'One of an activity’s numbers in the programme builder: a line that says its shape in words, which opens into the fields that set it, as None, Stays the same or Grows.',
    component: ValueFieldSection,
  },
  {
    id: 'sg-exception-week-editor',
    title: 'ExceptionWeekEditor',
    summary:
      'An exception week in the programme builder, such as a deload: closed, a row that says what it changes; open in place, its weeks, its label and its values.',
    component: ExceptionWeekEditorSection,
  },
  {
    id: 'sg-start-value-editor',
    title: 'StartValueEditor',
    summary:
      'A value chosen at start in the programme builder, such as a squat’s starting weight: closed, a row with its default and the fields that use it; open in place, its label, unit, default and range.',
    component: StartValueEditorSection,
  },
  {
    id: 'sg-transcript',
    title: 'Transcript',
    summary:
      'The conversation on the Ask page, in rows like Settings: each question in the left column and its answer to the right, at a reading measure, with hairlines between the rows.',
    component: TranscriptSection,
  },
  {
    id: 'sg-answer-progress',
    title: 'AnswerProgress',
    summary:
      'The line that shows an answer is on its way: a pen of three short strokes, then the words “Reading your weeks…”.',
    component: AnswerProgressSection,
  },
  {
    id: 'sg-quota-chip',
    title: 'QuotaChip',
    summary:
      'A Chip under the question box that says how many questions are left today, in words from three down.',
    component: QuotaChipSection,
  },
  {
    id: 'sg-side-panel',
    title: 'SidePanel',
    summary:
      'A full-height panel beside the page that hides to a strip of icons, and becomes a drawer over the page on a phone; the Ask page keeps its history in it.',
    component: SidePanelSection,
  },
  {
    id: 'sg-sidebar',
    title: 'Sidebar',
    summary:
      'The app’s actions in a drawer from the left over the week, opened by Menu for everyone: the tracker on show’s under its name, then every tracker’s, then the person’s at the foot (K369, K373); on a phone on its side, a column per group (K374).',
    component: SidebarSection,
  },
  {
    id: 'sg-page-head',
    title: 'PageHead',
    summary:
      'The top of every page but the week: Menu, the way back by name, and the page’s title centred on the line (K397).',
    component: PageHeadSection,
  },
  {
    id: 'sg-history-list',
    title: 'HistoryList',
    summary:
      'The past conversations inside the SidePanel on the Ask page: “New conversation”, then every conversation grouped by Today, Last week and Earlier, and “Delete all conversations” at the foot.',
    component: HistoryListSection,
  },
]
