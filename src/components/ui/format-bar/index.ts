import type { Component } from 'vue'
import { Bold, Code, Italic, Link, List, ListOrdered } from '@lucide/vue'

export { default as FormatBar } from './FormatBar.vue'

/** A format the bar offers. */
export type FormatKey = 'bold' | 'italic' | 'bullet' | 'ordered' | 'link' | 'code'

/**
 * The bar's six formats, in order (FormatBar card, K255): the formats notes store, so nobody has to
 * type markdown. Each is named for screen readers by its label.
 */
export const FORMATS: readonly { key: FormatKey; label: string; icon: Component }[] = [
  { key: 'bold', label: 'Bold', icon: Bold },
  { key: 'italic', label: 'Italic', icon: Italic },
  { key: 'bullet', label: 'Bulleted list', icon: List },
  { key: 'ordered', label: 'Numbered list', icon: ListOrdered },
  { key: 'link', label: 'Link', icon: Link },
  { key: 'code', label: 'Code', icon: Code },
]
