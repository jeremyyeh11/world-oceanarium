import { uniform } from 'three/tsl'

// The cel-shaded look: light in a few flat bands instead of gradients (docs/lighting.md).
// `?look=real` brings back the smooth light to compare. `?cel=name:value,name:value` tries other
// settings without a rebuild.
const search = new URLSearchParams(globalThis.window?.location?.search ?? '')

export const CEL = search.get('look') !== 'real'

const asked = Object.fromEntries((search.get('cel') ?? '').split(',').map(pair => pair.split(':'))
  .filter(([name, value]) => name && Number.isFinite(Number(value))).map(([name, value]) => [name, Number(value)]))

// Settings are uniforms, so trying another value builds no shaders. Every one is a plain number.
export const setting = (name, value) => uniform(asked[name] ?? value)

export const cel = {
  // Surfaces.
  // Water.
  // The frame.
}
