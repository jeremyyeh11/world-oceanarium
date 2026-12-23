import { CEL, asked } from '../lighting/cel.js'

// Per-reserve settings of the lighting (docs/lighting.md), merged over the tank's own `lighting`
// (species.js).
//
//   key, sunIntensity   the sun: its colour, and its strength before the water takes its share
//   env          the soft light from all round, and what wet skin reflects: `sky` seen through the
//                round window overhead, `skyLight` times as bright as a white page; `floor` the
//                light the sea bed throws back up; `intensity` scales it all
//   exposure     as on a camera
//   density      how thick the water is
//   heightFog    the water's colours, as wanted on the screen, and how it takes light
//                (utils/heightFog.js waterFor)
//   water        the surface seen from below: `sky` through the window, `sun` its hot spot
//   shadow       the sun shadow's centre and half-width in WU, and how much light it takes
//   occlusion    contact shading: how far off (WU) things shade each other, and how strongly
//   post         the finish (lighting/framePipeline.js): `contrast` and `saturation`, 1 = untouched;
//                `bloom` the glow's strength, and how bright the water's surface and solid things
//                must be to have any
//   cel          what the cel-shaded look changes in any of these; `settings` holds this reserve's own
//                values for the settings in lighting/cel.js
const LOOKS = {
  'open-sea': {
    key: '#e4f2ff',
    sunIntensity: 5,
    exposure: 1.04,
    env: { sky: '#d9f0ff', skyLight: 1.5, floor: '#0a2f70', intensity: 1 },
    density: 0.023,
    heightFog: { low: '#030f34', mid: '#0b3f8c', high: '#46a2ea', yLow: -34, yHigh: 12, reach: 38, clear: 14, loss: [1.7, 1, 0.75], seabedLight: 0.7, sunLow: '#5c86b8', glow: 0.25 },
    water: { sky: '#d9f1ff', sun: '#ffffff' },
    shadow: { center: [0, -14, -30], halfSize: 70, intensity: 0.75 },
    occlusion: { radius: 3, strength: 1.1 },
    post: { contrast: 1.06, saturation: 0.74, bloom: { strength: 0.4, surface: 0.36, solid: 1.6 } },
    cel: {
      sunIntensity: 6,
      heightFog: { clear: 18 },
      settings: {
        shade: 0.3, softSpread: 0.3, softLight: 1.4, wash: 0.5, sunMid: 0.32, sunFull: 0.5, tones: 3.3, pictureColour: 0.7,
        ripples: 0.5, hazeSteps: 5, shafts: 0.25,
      },
    },
  },
  // Jeremy on the water here (2026-10): "closer to the sea bed = darker. closer to surface = more
  // cyan", "accentuate this darkness in the background and keep the foreground lighter", and "the
  // dark also = more deep blue rather than black".
  'the-reefs': {
    key: '#ffecc8',
    sunIntensity: 13,
    exposure: 1.02,
    env: { sky: '#dcf2ff', skyLight: 0.9, intensity: 1 },
    density: 0.027,
    heightFog: { low: '#051a40', mid: '#11509c', high: '#48a8ee', yLow: -22, yHigh: 9, reach: 36, clear: 24, loss: [2.3, 1.12, 0.75], seabedLight: 0.25, sunLow: '#a9bcc4', glow: 0.25 },
    water: { sky: '#dff6ff', sun: '#fffdf0' },
    shadow: { center: [4, -14, -18], halfSize: 62, intensity: 0.92 },
    occlusion: { radius: 5, strength: 1.5 },
    post: { contrast: 1.08, saturation: 0.78, bloom: { strength: 0.35, surface: 0.4, solid: 1.6 } },
    // The full band is flat, so the sun that suits slanting faces would burn everything pale. The
    // exposure lifts the rock and animals; the water stays the colour asked for.
    cel: {
      key: '#fff4c4',
      sunIntensity: 9.5,
      exposure: 1.3,
      heightFog: { clear: 40 },
      settings: {
        softSpread: 0.12, softLight: 1.1, wash: 0.62, sunEdge: 0.12, shadowEdge: 0.4, sunMid: 0.5, tones: 6,
        coralTone: 0.56, coralColour: 1.4, rockTone: 0.78, rockWarm: 1.4, rockTurf: 0,
        waterTones: 7, ripples: 0.4, hazeSteps: 4, hazeWave: 0.15,
      },
    },
  },
  'the-shallows': {
    key: '#fff6e4',
    sunIntensity: 7.5,
    exposure: 1,
    env: { sky: '#f2fffb', skyLight: 0.8, floor: '#5f6a4c', intensity: 1 },
    density: 0.022,
    heightFog: { low: '#0b5a6c', mid: '#1b98a4', high: '#84e6de', yLow: -32, yHigh: 18, reach: 38, clear: 22, loss: [1.8, 0.85, 1], seabedLight: 0.85, sunLow: '#d4e8dc', glow: 0.2 },
    water: { sky: '#f2fffa', sun: '#ffffff' },
    shadow: { center: [0, -24, -22], halfSize: 72, intensity: 0.8 },
    occlusion: { radius: 3, strength: 1.2 },
    post: { contrast: 1.06, saturation: 0.8, bloom: { strength: 0.35, surface: 0.48, solid: 1.2 } },
    cel: {
      heightFog: { clear: 30 },
      settings: {
        shade: 0.3, softSpread: 0.3, softLight: 1.15, wash: 0.28, washFloor: 0.07, sunMid: 0.42, sunFull: 0.63, tones: 5, pictureColour: 1,
        rockTone: 1.3, sandTone: 0.72, ripples: 0.4, hazeSteps: 5,
      },
    },
  },
}

// `over` laid on `base`, group by group; a list replaces the other whole.
const merge = (base, over) => Object.fromEntries(Object.keys({ ...base, ...over }).map(key => {
  const value = over[key]
  if (value === undefined) return [key, base[key]]
  return [key, value?.constructor === Object && base[key] ? merge(base[key], value) : value]
}))

// What of a look `?cel=` can set as well, for every reserve at once, under these names. Read as the page
// loads. Colours are written `0x0b5a6c`.
const hex = value => `#${Math.round(value).toString(16).padStart(6, '0')}`
const water = (key, as = value => value) => value => ({ heightFog: { [key]: as(value) } })
export const LOOK_SETTINGS = {
  exposure: value => ({ exposure: value }), // 0.7 to 1.6; the water keeps its colours
  sun: value => ({ sunIntensity: value }), // the sun's strength, 3 to 15
  sunColour: value => ({ key: hex(value) }),
  sunLow: water('sunLow', hex), // the sun's colour once it is down at the sea bed
  floorLight: value => ({ env: { floor: hex(value) } }), // the light the sea bed throws up into the shade
  density: value => ({ density: value }), // thickness of the water, 0.012 to 0.045
  waterClear: water('clear'), // WU in front of the lens with hardly any haze, 5 to 45
  waterLow: water('low', hex), // the water at the sea bed
  waterMid: water('mid', hex), // half way up
  waterHigh: water('high', hex), // by the surface
  waterFrom: water('yLow'), // the height (WU) of the darkest tone, -50 to -10; the surface is at 4.6
  waterTo: water('yHigh'), // the height of the lightest, 0 to 40
  waterReach: water('reach'), // WU: less spreads the tones out over the view, more crowds them round the horizon, 15 to 80
  waterGlow: water('glow'), // how much lighter it is toward the sun, 0 to 0.8
  seabedLight: water('seabedLight'), // light left on things that are far off or deep down, 0 to 1
  skyColour: value => ({ water: { sky: hex(value) } }), // the sky through the surface
}
const wanted = Object.keys(LOOK_SETTINGS).filter(name => name in asked).map(name => LOOK_SETTINGS[name](asked[name]))

export const LIGHTING_LOOKS = Object.fromEntries(Object.entries(LOOKS)
  .map(([id, { cel = {}, ...look }]) => [id, CEL ? [cel, ...wanted].reduce(merge, look) : look]))
