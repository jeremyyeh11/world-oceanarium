import {
  Fn, acesFilmicToneMapping, dot, fract, mix, sRGBTransferOETF, screenCoordinate, smoothstep, toneMappingExposure, vec2,
  vec3, vec4,
} from 'three/tsl'

// The last step of the frame: scene light to the screen's colours, a light grade, and noise too
// fine to see that keeps the long water gradients from breaking into 8-bit bands.
//
// ACES, and only ACES: utils/heightFog.js runs it backwards to make the water the colour a look asks
// for. Beside it AgX turned the water milky and Khronos neutral turned The Shallows green.

const LUMA = [0.2126, 0.7152, 0.0722]

// Interleaved gradient noise, 0 to 1 (Jimenez 2014). One for each colour, or the noise would be grey.
const grain = (x, y) => fract(fract(dot(screenCoordinate.add(vec2(x, y)), vec2(0.06711056, 0.00583715))).mul(52.9829189))

// `contrast` and `saturation`: 1 leaves the picture as it is.
export const finish = (light, { contrast, saturation }) => Fn(() => {
  const color = vec3(sRGBTransferOETF(acesFilmicToneMapping(light.max(0), toneMappingExposure))).toVar()
  color.assign(mix(vec3(dot(color, vec3(...LUMA))), color, saturation).clamp(0, 1))
  // An S-curve blended in, so black and white stay where they are.
  color.assign(mix(color, smoothstep(0, 1, color), contrast.sub(1)))
  const noise = vec3(grain(0, 0), grain(47, 17), grain(11, 83)).sub(vec3(grain(5, 61), grain(71, 29), grain(37, 97)))
  return vec4(color.add(noise.div(255)), 1)
})()
