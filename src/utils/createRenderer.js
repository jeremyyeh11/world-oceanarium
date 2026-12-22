import { WebGPURenderer } from 'three/webgpu'

// The renderer behind every 3D view (docs/lighting.md): WebGPU where the browser has it, and the
// same renderer's WebGL 2 backend where it does not, both running the one set of TSL shaders.
// `?renderer=webgl` forces the fallback, to check it on a machine that has WebGPU.
const FORCE_WEBGL = typeof window !== 'undefined'
  && new URLSearchParams(window.location.search).get('renderer') === 'webgl'

// For r3f's `gl` prop, which passes the canvas and its defaults and waits for the promise.
export async function createRenderer(props) {
  const renderer = new WebGPURenderer({ ...props, antialias: false, forceWebGL: FORCE_WEBGL })
  await renderer.init()
  return renderer
}
