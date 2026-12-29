export { default as ColourSwatches } from './ColourSwatches.vue'

/** A colour to pick: `tint` is its CSS colour, a token of the design system; left out for none. */
export type ColourOption = { value: string; label: string; tint?: string }
