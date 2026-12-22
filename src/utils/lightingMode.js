// The lighting redesign (docs/lighting.md) against the look before it: `?lighting=classic` in the
// address bar draws the old one, so the two can be compared on the same build and device. Read
// once per page load; remove the switch, and the classic paths it guards, when the new look ships.
const search = typeof window === 'undefined' ? '' : window.location.search

export const NEW_LIGHTING = new URLSearchParams(search).get('lighting') !== 'classic'

// Phones and tablets get the cheaper settings (smaller shadow map drawn less often, fewer
// occlusion samples).
export const LITE_GPU = typeof window !== 'undefined'
  && Boolean(window.matchMedia?.('(pointer: coarse)').matches)
