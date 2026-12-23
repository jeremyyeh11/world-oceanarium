// How a fish's skin takes the light. Shared by the GLB fish and the instanced sardine LODs, so a
// sardine does not change shading when it switches level.
//
// The light itself is real now: the sun with its shadows and caustics, the reflected world and
// ambient occlusion fall on fish as on everything else. So nothing is painted on any more: no
// drawn light pools, no front light, no shade under the big animals. What is left is the skin.
//   - wet backs: a fish's upper facets turn glossy, so the sun and the bright surface glint on them
//     while flanks and belly stay soft
//   - silver: pale scales of the silvery species act as small mirrors. They take the colour of the
//     water they face and flash when a flank tilts toward the light
// The models are flat shaded on purpose, so each facet glints as one piece.

import * as THREE from 'three'
import {
  diffuseColor, dot, float, materialColor, materialMetalness, materialRoughness, max, min, mix, normalWorldGeometry,
  positionView, smoothstep, texture, uniform, vec3, vec4,
} from 'three/tsl'
import { CEL, cel, gentle } from '../lighting/cel.js'
import { crisp, fewTones, levels } from '../lighting/celLight.js'
import { flatPicture } from './flatPicture.js'

const LUMA = vec3(0.2126, 0.7152, 0.0722)
// A wet back's share of the model's own roughness, and the glossiest it gets: below this a facet
// mirrors so sharply that a school sparkles pixel by pixel.
const WET_ROUGHNESS = 0.5
const WET_ROUGHNESS_FLOOR = 0.3
const SILVER_ROUGHNESS = 0.3

// How mirror-like each silvery species' pale scales are, by a piece of its model path.
const SILVER_BY_MODEL = {
  '/sardine/': 0.75,
  '/caranx-melampygus/': 0.5,
  '/gnathanodon-speciosus/': 0.4,
  '/thunnus-albacares/': 0.5,
  '/mahi-mahi/': 0.35,
  '/naucrates-ductor/': 0.35,
  '/isurus-oxyrinchus/': 0.25,
}

export function fishSilver(modelPath) {
  for (const part in SILVER_BY_MODEL) if (modelPath?.includes(part)) return SILVER_BY_MODEL[part]
  return 0
}

// How the cel look paints a species' picture, by a piece of its model path (`reach`, `marks`, `range`,
// `weights`, `paint`, `even`, `detail`: utils/flatPicture.js). Unlisted, fine spots and lines stay, in the
// photo's own colours: a small reef fish is known by them. Animals of a few plain colours have them given
// here, so no light or shine of the photo is left in.
//   colours     its flat tones from dark to light, which share out `range` evenly. A single one is all
//               there is of it.
//   yellow      one more, for what is yellow in the photo
//   parts       what differs in one of the model's materials, by its name
const SKIN_BY_MODEL = {
  '/sardine/': { reach: 10, marks: 1000, range: [80, 130], colours: ['#2a3f50', '#a9b9c0'] },
  '/caranx-melampygus/': {
    range: [0, 1], colours: ['#24559a', '#5c7898', '#97a8ad'],
    paint: [
      [0.5, '0,57 11.7,58.9 29.3,58.9 50.8,54.1 78.1,52.2 78.1,0 0,0'],
      [0, '43.9,13.5 53.7,6.8 66.4,-2.4 68.4,4.8 64.1,15.5 69.3,23.2 78.5,40.6 85.9,37.7 100,9.7 100,100 85.9,100 83,62.8 78.5,57 68.4,72.5 59,79.7 64.5,102.4 52.7,102.4 48.2,78.7 58.6,73.4 67.4,63.8 76.2,50.2 67.4,34.8 58.6,19.3 51.8,14.5'],
    ],
  },
  '/plectropomus-areolatus/': {
    reach: 4, marks: 40, range: [40, 90], colours: ['#262c39', '#5d626c', '#9da3a4'],
    paint: [
      [0.5, '0,58.2 7.8,55 17.6,47.6 31.2,40.2 46.9,36 62.5,32.8 76.6,29.1 78.1,23.8 75.2,21.2 68.4,25.4 58.6,15.9 54.7,5.3 0,0'],
      [0, '55.5,7.4 62.5,2.6 68.4,4.2 77.3,24.3 75.2,26.5 66.4,21.2 59.6,14.8'],
      [1, '14,19,0.7 18,19,0.7 22,19,0.7 26,19,0.7 31,20,0.7 36,18,0.7 39,18,0.7 16,26,0.7 20,26,0.7 24,26,0.7 28,24,0.7 33,26,0.7 37,26,0.7 42,26,0.7 46,25,0.7 50,26,0.7 59,26,0.7 63,26,0.7 67,25,0.7 14,32,0.7 18,32,0.7 22,32,0.7 27,33,0.7 30,31,0.7 36,32,0.7 39,32,0.7 15,40,0.7 20,39,0.7'],
      [0.5, '51,39,0.7 54,39,0.7 58,39,0.7 63,40,0.7 67,40,0.7 72,40,0.7 76,40,0.7 26,47,0.7 48,47,0.7 52,46,0.7 57,47,0.7 61,47,0.7 66,46,0.7 70,47,0.7 74,46,0.7 15,54,0.7 21,53,0.7 25,53,0.7 50,52,0.7 54,53,0.7 58,53,0.7 63,52,0.7 67,52,0.7 71,52,0.7 13,59,0.7 18,60,0.7 22,60,0.7 26,61,0.7 48,59,0.7 52,59,0.7 57,61,0.7 61,60,0.7 16,68,0.7 20,66,0.7 25,66,0.7 28,67,0.7 51,66,0.7 13,74,0.7 18,73,0.7 23,74,0.7 26,74,0.7 31,74,0.7'],
    ],
  },
  '/naso-unicornis/': { reach: 5, marks: 40, range: [70, 170], colours: ['#3a5262', '#55707a', '#7a9191'] },
  '/gnathanodon-speciosus/': {
    reach: 10, marks: 1000, range: [0, 1], colours: ['#2a3431', '#bfc9b4'], yellow: '#c49d1c',
    paint: [
      [0,
        '51.7,33.4 54.2,33.4 45.8,58.7 43.3,58.7',
        '58,36.3 59.2,36.3 52.1,61.6 51,61.6',
        '66.9,37.8 69.8,37.8 60.8,62.8 57.9,62.8',
        '74.8,40.7 76,40.7 68.2,64 67,64',
        '83,50 85.7,50 72.9,74.4 70.1,74.4',
        '39.6,36.3 40.8,36.3 36.5,49.4 35.4,49.4',
      ],
    ],
  },
  'undulatus-female': { reach: 2, marks: 14, range: [90, 190], colours: ['#4b5c55', '#74836f', '#98a288'], yellow: '#c9a02a' },
  '/crassilabrus-undulatus/': { reach: 2, marks: 14, range: [30, 150], colours: ['#173a52', '#2f7180', '#6fa79f'] },
  '/mahi-mahi/': { reach: 8, marks: 40, range: [30, 130], colours: ['#1b3c58', '#2f7f7c', '#8fbf9f'], yellow: '#c8aa28' },
  '/balistoides-conspicillum/': { reach: 2, marks: 14, range: [70, 150], colours: ['#1c222b', '#d3dcdf'], yellow: '#d09c1a' },
  '/heniochus-acuminatus/': { reach: 2, marks: 14, range: [70, 150], colours: ['#1c222b', '#d3dcdf'], yellow: '#d6a51c' },
  '/chaetodon-lunula/': { reach: 2, marks: 14, range: [70, 120], colours: ['#2b2326', '#dfe2de'], yellow: '#d39814' },
  '/pomacanthus-imperator/': {
    reach: 2, marks: 14, range: [40, 210], colours: ['#17233c', '#2f6796', '#c3cac4'], yellow: '#d0b23c',
    parts: {
      body: {
        paint: [
          [0.5, '18,14.4 25.4,10.6 39.1,9.8 54.7,17.4 67.6,32.6 68.8,41.7 64.5,90.9 46.9,94.7 33.2,90.9 23.4,72 19.1,60.6 16.4,44.7'],
          ['yellow',
            '16.4,20.2 22.5,19 41.8,24 59.6,31.4 67.2,36.9 59.6,34.8 41.8,28.1 22.5,23.2',
            '16.4,28.7 22.5,27.5 41.8,32.1 59.6,38.9 67.2,44 59.6,42.3 41.8,36.3 22.5,31.7',
            '16.4,37.2 22.5,36 41.8,40.2 59.6,46.4 67.2,51.1 59.6,49.7 41.8,44.4 22.5,40.2',
            '16.4,45.7 22.5,44.5 41.8,48.4 59.6,53.9 67.2,58.2 59.6,57.2 41.8,52.6 22.5,48.7',
            '18.8,54.3 24.6,53 43,56.5 59.9,61.4 67.2,65.3 59.9,64.7 43,60.7 24.6,57.2',
            '21.5,62.8 27,61.5 44.3,64.7 60.3,68.9 67.2,72.4 60.3,72.2 44.3,68.8 27,65.7',
            '24.2,71.3 29.4,70 45.7,72.8 60.7,76.3 67.2,79.5 60.7,79.7 45.7,77 29.4,74.2',
            '26.9,79.8 31.7,78.5 47,81 61.1,83.8 67.2,86.6 61.1,87.2 47,85.1 31.7,82.7',
          ],
        ],
      },
    },
  },
  '/naucrates-ductor/': { reach: 3, marks: 40, range: [60, 130], colours: ['#1f262d', '#b6c5cb'] },
  '/echeneis-naucrates/': {
    reach: 3, marks: 30, range: [60, 160], colours: ['#292c31', '#b9c4c9'],
    parts: { 'mexican-fish': { colours: ['#383c42'] } },
  },
  '/echeneis-neucratoides/': {
    reach: 3, marks: 30, range: [60, 160], colours: ['#292c31', '#b9c4c9'],
    parts: { 'e neucratoides (1)': { colours: ['#383c42', '#6b7177'] } },
  },
  '/isurus-oxyrinchus/': {
    range: [255, 256], colours: ['#2a4166', '#bcc9d1'],
    parts: { images: { colours: ['#bcc9d1'] } }, // the teeth
    paint: [[1, '93.8,42.8 88.9,41.9 80.9,40.9 67.2,41.4 53.5,43.7 37.9,46.5 19.5,49.8 19.5,54 37.1,62.8 58.6,62.8 62,54.8 66.6,54.1 75.4,52.2 82,56.7 93.8,50.2']],
  },
  '/thunnus-albacares/': {
    reach: 16, marks: 1000, range: [55, 80], colours: ['#1f3654', '#8c9d9b'], yellow: '#c99b1f',
    paint: [
      [0, '39,0 46.1,5.5 54.3,10.7 59.5,18.6 63.2,26.4 67.3,35.2 69.9,45.9 69.9,56.6 66.2,67.4 62.5,78.1 60.6,87.9 85.5,87.9 100,58.6 100,19.5 63.2,0'],
      ['yellow',
        '73.6,51.2 89.2,50.4 100,64.5 100,83 92.9,83 86.2,67.4 78.8,59.6 74.3,57.6',
        '74.3,57 79.9,60.5 70.6,85.9 63.9,87.1 68,74.2 71.7,65.4',
        '34.2,57 32.7,63.5 0,78.1 0,74.2',
        '36.4,63.5 40.1,64.1 48.3,76.2 56.5,85.9 55.8,88.3 44.6,78.1',
      ],
    ],
  },
  '/mola-alexandrini/': {
    reach: 24, marks: 1000, range: [30, 110], colours: ['#566b7e', '#8f9fa9'],
    parts: { eyes: { colours: ['#141b22'] } },
  },
  '/rhincodon-typus/': { detail: 2, reach: 2, marks: 10, range: [40, 130], colours: ['#1c304a', '#cfdce2'] },
  '/mobula-birostris/': {
    reach: 7, marks: 40, range: [120, 190], colours: ['#262c33', '#dfe5e6'],
    parts: { bottom: { range: [60, 90], colours: ['#262c33', '#96a5a6'] } },
  },
  '/mobula-munkiana/': {
    reach: 14, marks: 1000, range: [90, 190], colours: ['#3d3833', '#8a8078', '#bdb7af'],
    parts: { top: { colours: ['#363b44'] }, side: { colours: ['#2f3238', '#4d4d4f'] } },
  },
  // The three pictures are the shell from above, its lower half and the skin. The lines between scutes and
  // scales are pale in the first and the last, dark in the other; in the first they are the bluest thing.
  '/chelonia-mydas/': {
    reach: 6, marks: 1000, even: true, range: [120, 148], weights: [-0.6, 0, 1.6], colours: ['#5f5630', '#978d5e'],
    parts: {
      'chelonia_mydas-1': { weights: undefined, reach: 4, marks: 12, range: [90, 130], colours: ['#3f3a1e', '#746a3c'] },
      'chelonia_mydas-2': { weights: undefined, reach: 4, marks: 20, range: [100, 150], colours: ['#4a4326', '#a39763'] },
    },
  },
  '/remora-albescens/': {
    reach: 6, marks: 60, range: [90, 170], colours: ['#7f9295', '#c3ccca'],
    parts: { art_3A10: { colours: ['#9c8586'] } },
  },
}
const PLAIN = { reach: 2, marks: 14 }

function skinOf(modelPath, name) {
  for (const model in SKIN_BY_MODEL) {
    if (!modelPath?.includes(model)) continue
    const { parts, ...skin } = SKIN_BY_MODEL[model]
    return { ...skin, ...parts?.[name] }
  }
  return PLAIN
}

// From this distance (WU) on, a picture is drawn from its smaller copies, down to a few broad patches:
// a far fish is a dark back and a pale belly, not specks.
const FAR = [30, 70]
const FAR_BLUR = 2.5
// Nearer, a stripe finer than two pixels gives way too, or it would sparkle as the fish moves.
const NEAR_BLUR = 1

// The picture of an animal, mixed with the same in flat tones by `cel.strength`, for a material's `colorNode`;
// its own colour in the smooth look. `worn`: the geometries that wear it.
export function skinColour(material, modelPath, worn) {
  if (!CEL || !material.map) return materialColor
  const { colours, yellow, ...skin } = skinOf(modelPath, material.name)
  const tones = colours?.map(colour => uniform(new THREE.Color(colour)))
  const mixed = colour => vec4(mix(materialColor.rgb, colour.mul(cel.animalTone), cel.strength), materialColor.a)
  if (tones?.length === 1) return mixed(tones[0])
  const picture = texture(flatPicture(material.map, { ...skin, yellow }, worn))
    .bias(mix(NEAR_BLUR, FAR_BLUR, smoothstep(...FAR, positionView.length()))).toVar()
  let colour
  if (tones) {
    const last = tones.length - 1
    const level = levels(picture.r, float(last)).mul(last).toVar()
    colour = tones.reduce((below, tone, i) => mix(below, tone, level.sub(i - 1).clamp()))
    if (yellow) colour = mix(colour, uniform(new THREE.Color(yellow)), crisp(picture.g, 0.5, gentle))
  } else colour = fewTones(picture.rgb, cel.tones)
  return mixed(colour)
}

// Silver is where the texture is pale and nearly grey: not the dark back, nor coloured bars.
function silverScales() {
  const albedo = diffuseColor.rgb
  const brightest = max(albedo.r, max(albedo.g, albedo.b))
  const colourless = float(1).sub(brightest.sub(min(albedo.r, min(albedo.g, albedo.b))).div(max(brightest, 0.001)))
  return smoothstep(0.05, 0.3, dot(albedo, LUMA)).mul(smoothstep(0.35, 0.8, colourless))
}

// Gives a node material the skin. `silver` 0 is an ordinary wet fish.
export function applyFishSkin(material, silver = 0) {
  if (CEL) material.userData.isAnimal = true
  const back = smoothstep(0.1, 0.8, normalWorldGeometry.y)
  const wet = min(materialRoughness, max(materialRoughness.mul(WET_ROUGHNESS), WET_ROUGHNESS_FLOOR))
  const skin = mix(materialRoughness, wet, back)
  if (silver <= 0) {
    material.roughnessNode = skin
    return
  }
  const scales = silverScales().mul(silver).toVar()
  material.metalnessNode = max(materialMetalness, scales)
  material.roughnessNode = mix(skin, min(skin, SILVER_ROUGHNESS), scales)
}
