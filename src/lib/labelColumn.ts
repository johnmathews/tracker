import { inject, type InjectionKey } from 'vue'

/**
 * The label column (K321, mockup 261217-modals-and-fields, Q2 A): inside a part of a page that
 * provides it (the activity's page), each field's label sits in a column of its own, 176u wide on a
 * laptop and 124px folded (main.css's `--label-col`), with its value or control to the right. A
 * control too wide for the room beside its label drops under it. TextField, SegmentedControl and
 * GroupField read it.
 */
export const LABEL_COLUMN: InjectionKey<boolean> = Symbol('label-column')

/** Whether the field is in a label column: its label beside its value. */
export function useLabelColumn(): boolean {
  return inject(LABEL_COLUMN, false)
}
