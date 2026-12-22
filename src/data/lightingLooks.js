// Per-reserve settings of the lighting redesign (docs/lighting.md), merged over the tank's own
// `lighting` (species.js) unless the page asks for the classic look (utils/lightingMode.js).
//
//   sunIntensity, skyIntensity   the shadow-casting key light and the soft light from all round
//   envStops     the reflected world: a bright round window of sky overhead, dark water below, so
//                backs and wet edges catch light from above and bellies stay in shade
//   water        the surface seen from below: `sky` through the window, `sun` its hot spot,
//                `mirror`/`deep` the water reflected outside it (near the horizon / straight down)
//   shadow       the sun shadow's centre and half-width in WU, and how much light it takes
//   occlusion    contact shading: radius in WU, strength, and the colour it sinks to
export const LIGHTING_LOOKS = {
  'open-sea': {
    sunIntensity: 2.3,
    skyIntensity: 1.1,
    envStops: [[0, '#d8f0ff'], [0.2, '#a6d6fb'], [0.29, '#2f7cc9'], [0.5, '#0e4a9c'], [0.75, '#05204f'], [1, '#021033']],
    backgroundStops: [
      [0, '#6db9f2'],
      [0.18, '#3b8fdd'],
      [0.32, '#1c66ba'],
      [0.45, '#124a96'],
      [0.56, '#0c3777'],
      [0.75, '#072354'],
      [1, '#04163a'],
    ],
    fog: '#0f4388',
    density: 0.022,
    heightFog: { low: '#0a2f6b', high: '#2f80cf', yLow: -34, yHigh: 4.6, strength: 1, seabedLight: 0.7 },
    water: { sky: '#d9f1ff', sun: '#ffffff', mirror: '#1a5fb0', deep: '#0b3a7c' },
    shadow: { center: [0, -14, -30], halfSize: 70, intensity: 0.6 },
    occlusion: { radius: 1.6, strength: 0.7, color: '#04163a' },
  },
  'the-reefs': {
    sunIntensity: 3.4,
    skyIntensity: 1.05,
    envStops: [[0, '#eefaff'], [0.2, '#b9e4f7'], [0.29, '#3f97cf'], [0.5, '#1c5f98'], [0.75, '#0c3563'], [1, '#07213f']],
    water: { sky: '#dff6ff', sun: '#fffdf0', mirror: '#2a86bd', deep: '#11508f' },
    shadow: { center: [4, -14, -18], halfSize: 62, intensity: 0.85 },
    occlusion: { radius: 2.2, strength: 1.15, color: '#061a34' },
  },
  'the-shallows': {
    sunIntensity: 2.6,
    skyIntensity: 0.85,
    exposure: 0.98,
    envStops: [[0, '#f7fffb'], [0.2, '#d3f3ea'], [0.29, '#6fc4ba'], [0.5, '#3c9c98'], [0.75, '#2f7672'], [1, '#6f9384']],
    water: { sky: '#f2fffa', sun: '#ffffff', mirror: '#58b3ab', deep: '#3c9c98' },
    shadow: { center: [0, -24, -22], halfSize: 72, intensity: 0.75 },
    occlusion: { radius: 1.8, strength: 0.9, color: '#123c42' },
  },
}
