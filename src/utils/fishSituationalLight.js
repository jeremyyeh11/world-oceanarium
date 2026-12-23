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

import { CEL } from '../lighting/cel.js'
import { diffuseColor, dot, float, materialMetalness, materialRoughness, max, min, mix, normalWorldGeometry, smoothstep, vec3 } from 'three/tsl'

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

// How far the cel look flattens a species' skin (utils/flatPicture.js), by a piece of its model path.
// Little keeps fine spots and lines; more where a photo's wrinkles and shine would hide the shape.
const FLATNESS_BY_MODEL = {
  '/mola-alexandrini/': { reach: 20, marks: 130 },
  '/rhincodon-typus/': { reach: 3, marks: 16 },
  '/isurus-oxyrinchus/': { reach: 16, marks: 60 },
  '/thunnus-albacares/': { reach: 9, marks: 40 },
  '/mobula-birostris/': { reach: 7, marks: 30 },
  '/mobula-munkiana/': { reach: 7, marks: 40 },
  '/chelonia-mydas/': { reach: 6, marks: 34 },
}

export function fishFlatness(modelPath) {
  for (const part in FLATNESS_BY_MODEL) if (modelPath?.includes(part)) return FLATNESS_BY_MODEL[part]
  return { reach: 2, marks: 14 }
}

// Silver is where the texture is pale and nearly grey: not the dark back, nor coloured bars.
function silverScales() {
  const albedo = diffuseColor.rgb
  const brightest = max(albedo.r, max(albedo.g, albedo.b))
  const colourless = float(1).sub(brightest.sub(min(albedo.r, min(albedo.g, albedo.b))).div(max(brightest, 0.001)))
  return smoothstep(0.05, 0.3, dot(albedo, LUMA)).mul(smoothstep(0.35, 0.8, colourless))
}

// The cel look (lighting/celLight.js) has one hard glint instead, and reads its strength from the
// metalness: faint on a wet back, strong on silver.
const WET_GLINT = 0.35
const SILVER_GLINT = 1.3

// Gives a node material the skin. `silver` 0 is an ordinary wet fish.
export function applyFishSkin(material, silver = 0) {
  if (CEL) {
    const back = smoothstep(0.3, 0.4, normalWorldGeometry.y).mul(WET_GLINT)
    material.roughnessNode = float(1)
    material.metalnessNode = silver > 0 ? max(back, silverScales().mul(silver * SILVER_GLINT)) : back
    return
  }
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
