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
//   water        the surface seen from below (components/WaterCeiling.jsx): `sky` through the window, `sun`
//                its hot spot, `tones` from the sea bed's colour to the surface's, and how much `light`
//                (0 to 1) the water keeps where no ripple catches the sun
//   shadow       the sun shadow's centre and half-width in WU, how much light it takes, and its `softness`:
//                the sun's radius against its distance, so how many WU an edge blurs to
//                either side for every WU the shadow falls (lighting/sunShadow.js). Keep it small where
//                animals swim high over pale sand, or their shadows are gone
//   occlusion    contact shading: how far off (WU) things shade each other, and how strongly
//   post         the finish (lighting/framePipeline.js): `contrast` and `saturation`, 1 = untouched;
//                `bloom` the glow's strength, and how bright `solid` things must be to have any
export const LIGHTING_LOOKS = {
  'open-sea': {
    key: '#e4f2ff',
    sunIntensity: 4,
    exposure: 1.04,
    env: { sky: '#d9f0ff', skyLight: 1.5, floor: '#2a66b4', intensity: 1.5 },
    density: 0.023,
    heightFog: { low: '#030f34', mid: '#0b3f8c', high: '#46a2ea', yLow: -34, yHigh: 12, reach: 38, clear: 14, loss: [1.7, 1, 0.75], seabedLight: 0.7, sunLow: '#5c86b8', glow: 0.25 },
    water: { sky: '#d9f1ff', sun: '#ffffff', tones: 8, light: 0.105 },
    shadow: { center: [0, -14, -30], halfSize: 70, intensity: 0.75, softness: 0.25 },
    occlusion: { radius: 3, strength: 1 },
    post: { contrast: 1, saturation: 0.74, bloom: { strength: 0.4, solid: 1.6 } },
  },
  // Jeremy on the water here (2026-10): "closer to the sea bed = darker. closer to surface = more
  // cyan", "accentuate this darkness in the background and keep the foreground lighter", and "the
  // dark also = more deep blue rather than black".
  'the-reefs': {
    key: '#ffecc8',
    sunIntensity: 11,
    exposure: 1.02,
    env: { sky: '#dcf2ff', skyLight: 0.9, intensity: 1.6 },
    density: 0.027,
    heightFog: { low: '#051a40', mid: '#11509c', high: '#48a8ee', yLow: -22, yHigh: 9, reach: 36, clear: 24, loss: [2.3, 1.12, 0.75], seabedLight: 0.25, sunLow: '#a9bcc4', glow: 0.25 },
    water: { sky: '#dff6ff', sun: '#fffdf0', tones: 7, light: 0.035 },
    shadow: { center: [4, -14, -18], halfSize: 62, intensity: 0.88, softness: 0.2 },
    occlusion: { radius: 5, strength: 1.2 },
    post: { contrast: 1.01, saturation: 0.78, bloom: { strength: 0.35, solid: 1.6 } },
  },
  'the-shallows': {
    key: '#fff6e4',
    sunIntensity: 6.3,
    exposure: 1,
    env: { sky: '#f2fffb', skyLight: 0.8, floor: '#5f6a4c', intensity: 1.05 },
    density: 0.022,
    heightFog: { low: '#0b5a6c', mid: '#1b98a4', high: '#84e6de', yLow: -32, yHigh: 18, reach: 38, clear: 22, loss: [1.8, 0.85, 1], seabedLight: 0.85, sunLow: '#d4e8dc', glow: 0.2 },
    water: { sky: '#f2fffa', sun: '#ffffff', tones: 8, light: 0.105 },
    shadow: { center: [0, -24, -22], halfSize: 72, intensity: 0.95, softness: 0.035 },
    occlusion: { radius: 3, strength: 1.1 },
    post: { contrast: 1.02, saturation: 0.8, bloom: { strength: 0.35, solid: 1.2 } },
  },
}
