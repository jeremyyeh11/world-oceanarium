import * as THREE from 'three'
import { cameraProjectionMatrix, modelViewMatrix, positionGeometry, vec2, vec4 } from 'three/tsl'

// Sprites sized in pixels, for bubbles and drifting specks: WebGPU draws a point one pixel wide,
// whatever size it is asked for. Each is a small quad, one instance per sprite.
//
// Sizes are pixels of a picture this many pixels high, and grow with a larger one, so a sprite
// covers the same share of the view on every screen.
const REFERENCE_HEIGHT = 810

const CORNERS = new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0])

// `attributes` maps names to [array, values per sprite]; read them in TSL with attribute(name, type).
export function createSpriteGeometry(attributes, usage = THREE.StaticDrawUsage) {
  const geometry = new THREE.InstancedBufferGeometry()
  geometry.setIndex([0, 1, 2, 0, 2, 3])
  geometry.setAttribute('position', new THREE.BufferAttribute(CORNERS, 3))
  for (const [name, [array, size]] of Object.entries(attributes)) {
    geometry.setAttribute(name, new THREE.InstancedBufferAttribute(array, size).setUsage(usage))
    geometry.instanceCount = array.length / size
  }
  return geometry
}

// Where on its sprite a pixel is: -0.5 to 0.5 each way, up and right positive. Use through
// varying() in a fragment.
export const spriteCorner = positionGeometry.xy

// For material.vertexNode. `position` is the sprite's middle in the object's space.
export function spriteVertex(position, pixels) {
  const clip = cameraProjectionMatrix.mul(modelViewMatrix.mul(vec4(position, 1))).toVar()
  const across = cameraProjectionMatrix.element(0).x.div(cameraProjectionMatrix.element(1).y)
  const offset = positionGeometry.xy.mul(pixels).mul(2 / REFERENCE_HEIGHT).mul(vec2(across, 1)).mul(clip.w)
  return vec4(clip.xy.add(offset), clip.zw)
}
