import * as THREE from 'three'

// Where the sun is, from anywhere in a tank: upper left, a little behind the camera. The key light,
// its shadows, the caustics' slant (landscapes.js) and the sky seen through the surface share it.
export const SUN_DIRECTION = new THREE.Vector3(-8, 12, 8).normalize()
