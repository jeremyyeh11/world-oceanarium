import * as THREE from 'three'
import { float, luminance, materialColor, mix, texture, uniform, vec3, vec4 } from 'three/tsl'
import { CEL, cel, gentle } from '../lighting/cel.js'
import { crisp, levels } from '../lighting/celLight.js'
import { flatPicture, pictureColour } from './flatPicture.js'

// A coral's painted tones: one colour, the average of its photo, so a patch reads as one shape and the light
// alone draws its branches. A brain coral's ridges and a clam's mantle keep their pattern, in two tones of
// that colour.
const PATTERNED = /brain|mantle/
const PATTERN = { reach: 3, marks: 25, even: true, range: [105, 150], darkest: 0.55, steps: 1 }
// Colours the photo gives wrong, by a piece of its name: water or shade is in it, or it is too pale.
const COLOURS = {
  orange: '#a3503c', pink: '#94667a', Annella: '#7a4a4c',
  sand: '#8d8a76', 'staghorn-blue': '#6b7383', 'staghorn-cream': '#8a7550', 'staghorn-orange': '#a5663a',
}
// At full strength a fan's lattice becomes one sheet with clean lobes. Broad patches of its photo, light and
// dark, part it into three tones of its colour.
const LATTICE = { reach: 40, marks: 1000, lace: true, range: [80, 150], darkest: 0.62, steps: 2 }

// How light (0 to 1) a coral may be: a paler one would outshine the animals.
const LIGHTEST = 0.17

// Readies a coral's node material for the cel look: marks it for the light (lighting/celLight.js) and
// mixes its photo with the painted tones by `cel.strength`. Does nothing in the smooth look. Returns the
// material.
export function paintCoral(material) {
  if (!CEL) return material
  material.userData.isCoral = true
  const photo = material.map
  if (!photo?.image) return material
  const name = photo.name || photo.image.src || ''
  // The longest name that fits, or `orange` would take the staghorn too.
  const known = Object.keys(COLOURS).filter(piece => name.includes(piece)).sort((a, b) => b.length - a.length)[0]
  const one = known ? new THREE.Color(COLOURS[known]) : pictureColour(photo).clone()
  const calm = ({ r, g, b }) => Math.min(1, LIGHTEST / (r * 0.2126 + g * 0.7152 + b * 0.0722))
  one.multiplyScalar(calm(one))
  let colour = uniform(one)
  const cut = material.alphaTest > 0
  let alpha = materialColor.a
  if (cut || PATTERNED.test(name)) {
    const { darkest, steps, ...how } = cut ? LATTICE : PATTERN
    const picture = texture(flatPicture(photo, how))
    colour = colour.mul(mix(darkest, 1, levels(picture.r, float(steps))))
    if (cut) alpha = mix(alpha, picture.a, cel.strength.pow(2))
  }
  // The patch of sand under one ends in a cleaner edge.
  if (material.transparent) alpha = crisp(alpha, 0.5, gentle)
  const painted = mix(vec3(luminance(colour)), colour, cel.coralColour).max(0).mul(cel.coralTone)
  // The photo is dimmed as well, or a pale fan would outshine the animals.
  const own = materialColor.rgb.mul(mix(1, uniform(calm(pictureColour(photo))), cel.strength))
  material.colorNode = vec4(mix(own, painted, cel.strength), alpha)
  return material
}
