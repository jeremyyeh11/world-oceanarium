import * as THREE from 'three'
import { float, luminance, materialColor, mix, texture, uniform, vec3, vec4 } from 'three/tsl'
import { CEL, cel } from '../lighting/cel.js'
import { crisp, levels } from '../lighting/celLight.js'
import { flatPicture, pictureColour } from './flatPicture.js'

// A coral is one colour, the average of its photo, so a patch reads as one shape and the light alone draws
// its branches. A brain coral's ridges and a clam's mantle keep their pattern, in two tones of that colour.
const PATTERNED = /brain|mantle/
const PATTERN = { reach: 3, marks: 25, even: true, range: [105, 150], darkest: 0.55, steps: 1 }
// Colours the photo gives wrong, by a piece of its name: water or shade is in it, or it is too pale.
const COLOURS = {
  orange: '#a3503c', pink: '#94667a', Annella: '#7a4a4c',
  sand: '#8d8a76', 'staghorn-blue': '#6b7383', 'staghorn-cream': '#8a7550', 'staghorn-orange': '#a5663a',
}
// A fan's lattice becomes one sheet with clean lobes. Broad patches of its photo, light and dark, part it
// into three tones of its colour.
const LATTICE = { reach: 40, marks: 1000, lace: true, range: [80, 150], darkest: 0.62, steps: 2 }

// How light (0 to 1) a coral may be: a paler one would outshine the animals.
const LIGHTEST = 0.17

// Readies a coral's node material for the cel look: marks it for the light (lighting/celLight.js) and
// paints it. Does nothing in the smooth look. Returns the material.
export function paintCoral(material) {
  if (!CEL) return material
  material.userData.isCoral = true
  material.normalMap = null
  const photo = material.map
  if (!photo?.image) return material
  const name = photo.name || photo.image.src || ''
  // The longest name that fits, or `orange` would take the staghorn too.
  const known = Object.keys(COLOURS).filter(piece => name.includes(piece)).sort((a, b) => b.length - a.length)[0]
  const one = known ? new THREE.Color(COLOURS[known]) : pictureColour(photo).clone()
  one.multiplyScalar(Math.min(1, LIGHTEST / (one.r * 0.2126 + one.g * 0.7152 + one.b * 0.0722)))
  let colour = uniform(one)
  const cut = material.alphaTest > 0
  if (cut || PATTERNED.test(name)) {
    const { darkest, steps, ...how } = cut ? LATTICE : PATTERN
    material.map = flatPicture(photo, how)
    colour = colour.mul(mix(darkest, 1, levels(texture(material.map).r, float(steps))))
  } else if (!material.transparent) material.map = null
  // The patch of sand under one ends in a clean edge.
  const alpha = material.transparent ? crisp(materialColor.a, 0.5) : materialColor.a
  material.colorNode = vec4(mix(vec3(luminance(colour)), colour, cel.coralColour).max(0).mul(cel.coralTone), alpha)
  return material
}
