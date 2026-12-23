import { luminance, materialColor, mix, vec3, vec4 } from 'three/tsl'
import { CEL, cel } from '../lighting/cel.js'
import { flatPicture } from './flatPicture.js'

// A coral's bumps go and its colours stay; a fan's lattice becomes one tone.
const CORAL = { reach: 9, marks: 70 }
const LATTICE = { reach: 12, marks: 1000, lace: true }

// Readies a coral's node material for the cel look: marks it for the light (lighting/celLight.js) and
// makes up for flat light on a pale photo. Does nothing in the smooth look. Returns the material.
export function paintCoral(material) {
  if (!CEL) return material
  material.userData.isCoral = true
  material.map = flatPicture(material.map, material.alphaTest > 0 ? LATTICE : CORAL)
  material.normalMap = null
  const grey = vec3(luminance(materialColor.rgb))
  material.colorNode = vec4(mix(grey, materialColor.rgb, cel.coralColour).max(0).mul(cel.coralTone), materialColor.a)
  return material
}
