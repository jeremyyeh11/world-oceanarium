import { renderGroup, uniform } from 'three/tsl'

// The cel-shaded look: light in a few flat bands instead of gradients (docs/lighting.md).
// `?look=real` brings back the smooth light to compare. `?cel=name:value,name:value` tries other
// settings without a rebuild; a colour is written `0x0b5a6c`.
const search = new URLSearchParams(globalThis.window?.location?.search ?? '')

export const CEL = search.get('look') !== 'real'

export const asked = Object.fromEntries((search.get('cel') ?? '').split(',').map(pair => pair.split(':'))
  .filter(([name, value]) => name && Number.isFinite(Number(value))).map(([name, value]) => [name, Number(value)]))

// Settings are uniforms, so trying another value builds no shaders. Every one is a plain number.
const defaults = {}
export const setting = (name, value) => {
  defaults[name] = value
  return uniform(asked[name] ?? value).setGroup(renderGroup)
}

export const cel = {
  // The rock's facets, the shape of the grass and the size of the painted pictures are set by the first as the page loads.
  strength: setting('strength', 0.5), // how far everything goes from the smooth look, 0, to flat bands with hard edges, 1
  // Surfaces (lighting/celLight.js). The sun, by how squarely a face meets it (0 edge-on, 1 square):
  sunEdge: setting('sunEdge', 0.06), // where shade ends and the middle band begins, -0.2 to 0.4
  sunFullEdge: setting('sunFullEdge', 0.42), // where full sun begins, sunEdge to 0.9
  sunMid: setting('sunMid', 0.36), // light in the middle band, 0 to 1; same as sunFull = one band fewer
  sunFull: setting('sunFull', 0.72), // light in the full band, 0.4 to 1
  facetSoft: setting('facetSoft', 0.12), // how gently an animal's facet changes band as it turns, 0 (snaps) to 0.2
  shadowEdge: setting('shadowEdge', 0.6), // where across its blurred edge a thrown shadow is cut, 0.3 to 0.8; more closes small gaps
  shadowHigh: setting('shadowHigh', 1000), // WU above the thing it falls on from which a thrower's shadow is pale, 2 to 1000 (never)
  shadowPale: setting('shadowPale', 0.85), // the sunlight left in such a shadow, 0 to 1 (no shadow)
  // The light from all round: one tone each for what faces up, level and down.
  softLight: setting('softLight', 1), // its strength, 0 (black shadows) to 2
  shade: setting('shade', 0.2), // the least shade may have of full sun's light, 0 to 0.5; read as a reserve opens
  softSpread: setting('softSpread', 0.55), // how far the three tones differ, 0 (one tone) to 1
  softUpEdge: setting('softUpEdge', 0.45), // up-facing from this height of the normal, 0.1 to 0.9
  softDownEdge: setting('softDownEdge', 0.45), // the same for down-facing
  wash: setting('wash', 0.35), // how much the water's colour replaces a thing's own in the shade at full strength, 0 to 0.8
  washFloor: setting('washFloor', 0.12), // how bright even a black thing's shade is, 0 to 0.4
  // Pictures on animals and corals.
  tones: setting('tones', 7), // steps of brightness from black to white, 3 to 16; some animals have their own (utils/fishSituationalLight.js)
  pictureColour: setting('pictureColour', 0.85), // how colourful the ones that keep their photo's colours are, 0 (grey) to 1.3
  animalTone: setting('animalTone', 1), // brightness of the animals' pictures, 0.3 to 1.2
  coralTone: setting('coralTone', 0.8), // brightness of the corals, 0.3 to 1.2
  coralColour: setting('coralColour', 1.25), // how colourful they are, 0 (grey) to 2.5
  // Scenery (components/sceneryMaterials.js).
  rockTone: setting('rockTone', 1.15), // brightness of the rock, 0.4 to 1.6
  rockWarm: setting('rockWarm', 1), // its colour, 0 (grey) to 2 (rust)
  rockBeds: setting('rockBeds', 0.82), // brightness of the rock's darker beds, 0.4 to 1 (no beds)
  rockWall: setting('rockWall', 0.88), // brightness of what does not face up, 0.5 to 1 (as the tops)
  sandTone: setting('sandTone', 0.72), // brightness of the sand, 0.4 to 1.1
  sandHollow: setting('sandHollow', 0.92), // brightness of the sand's hollows, 0.6 to 1 (one tone)
  // Caustics (utils/caustics.js), only in full sun.
  causticLight: setting('causticLight', 0.1), // the threads' extra light, 0 (none) to 0.8
  // Water.
  waterTones: setting('waterTones', 8), // tones from the sea bed's colour up to the surface's (4 to 12)
  waterDeep: setting('waterDeep', 0.1), // how far the darkest tone is lifted off the sea bed's colour (0 to 0.3)
  waterWave: setting('waterWave', 1), // how far those edges wander up and down, WU at the water's reach (0 to 4, 0 level)
  hazeSteps: setting('hazeSteps', 7), // layers from clear to lost in the haze (3 to 12)
  hazeWave: setting('hazeWave', 0.25), // how far those edges wander, in layers (0 to 0.5)
  ripples: setting('ripples', 0.8), // steepness of the surface's ripples (0 a still sea, 2 a rough one)
  rippleSpeed: setting('rippleSpeed', 0.6), // how fast they run (0 frozen, 1 as in the smooth look)
  surfaceLight: setting('surfaceLight', 0.2), // how much lighter the ripples turned to the sun are (0 to 1)
  surfaceBase: setting('surfaceBase', 0.15), // how much lighter the rest of it is than the deep water it mirrors (0 to 0.5)
  windowLight: setting('windowLight', 0.8), // brightness of the sky seen through the surface (0.3 to 1.2)
  shafts: setting('shafts', 0.5), // brightness of The Open Sea's light shafts (0 none, 2 strong)
  snow: setting('snow', 0.1), // how solid the drifting specks are (0 none, 1)
  bubbles: setting('bubbles', 0.3), // how solid the bubbles are (0 none, 1)
}

// How far from the strong look everything is. An edge between two tones is this share of its softest width.
export const gentle = cel.strength.oneMinus()

// A reserve's own values for these (`cel.settings` in data/lightingLooks.js), put on whenever it is the one
// being drawn. The address bar outranks them.
let worn = null
export function wearSettings(own = null) {
  if (own === worn) return
  worn = own
  for (const name in cel) cel[name].value = asked[name] ?? own?.[name] ?? defaults[name]
}
