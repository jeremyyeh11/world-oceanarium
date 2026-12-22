import { useCallback, useEffect, useRef, useState } from 'react'
import { WebGPURenderer } from 'three/webgpu'

// The renderer behind every 3D view (docs/lighting.md): WebGPU where the browser has it, and the
// same renderer's WebGL 2 backend where it does not, both running the one set of TSL shaders.
// `?renderer=webgl` forces the fallback, to check it on a machine that has WebGPU.
const FORCE_WEBGL = typeof window !== 'undefined'
  && new URLSearchParams(window.location.search).get('renderer') === 'webgl'

// A GPU can be taken away at any time: a driver reset, a phone reclaiming a background tab. One
// loss is rebuilt as it was. A second soon after is blamed on WebGPU, so the rest of the visit
// uses WebGL 2, and past that the page stops trying.
//
// With the Atlas open over a reserve, one reset takes both their devices, so losses this close
// together are one. The time kept is the first one's: a GPU lost again and again still adds up.
const SAME_LOSS_MS = 2000
const LOSS_WINDOW_MS = 60000
const MAX_LOSSES = 4
let losses = []
let avoidWebGPU = FORCE_WEBGL

function recordLoss() {
  const now = performance.now()
  if (!(now - losses.at(-1) < SAME_LOSS_MS)) losses = [...losses.filter(at => now - at < LOSS_WINDOW_MS), now]
  if (losses.length > 1) avoidWebGPU = true
  return losses.length < MAX_LOSSES
}

// Full WebGPU only. three also accepts "compatibility" adapters (older Android phones), which cannot
// multisample the half-float target the scene is drawn to; those phones run the WebGL 2 backend
// instead, which can. A full adapter guarantees every limit the app stays within (8192 px textures,
// 16 textures a stage, 8 vertex buffers, 4 bind groups), so none are asked for: a shader that
// outgrew them would fail on the desk too, not only on a phone.
async function hasWebGPU(powerPreference) {
  if (avoidWebGPU || typeof navigator === 'undefined' || !navigator.gpu) return false
  try {
    return Boolean(await navigator.gpu.requestAdapter({ powerPreference }))
  } catch {
    return false
  }
}

// three's WebGL 2 backend asks each frame whether a shader has finished building. If its mesh is gone
// by then (a reserve left while still being prepared) the program is deleted, and it asks for ever.
// So a shader is only deleted once it is built.
function deleteOnlyBuiltShaders(backend) {
  const building = new Map()
  const { createRenderPipeline, destroyPipeline } = backend
  backend.createRenderPipeline = (renderObject, promises) => {
    const queued = promises?.length
    createRenderPipeline.call(backend, renderObject, promises)
    if (!(promises?.length > queued)) return
    const { pipeline } = renderObject
    building.set(pipeline, promises.at(-1).finally(() => building.delete(pipeline)))
  }
  backend.destroyPipeline = pipeline => {
    const built = building.get(pipeline)
    if (built) built.then(() => destroyPipeline.call(backend, pipeline), () => {})
    else destroyPipeline.call(backend, pipeline)
  }
}

// For r3f's `gl` prop, which passes the canvas and its defaults and waits for the promise. r3f
// disposes the renderer on unmount, which also destroys the GPU device it opened.
//
// Opaque: nothing on the page shows through the water. `antialias` is for a scene drawn straight to
// the canvas; LightingPipeline smooths edges in its own target and hands over a finished picture.
//
// To save a picture of the canvas, call canvas.toDataURL() in the same task as a render; WebGPU has
// no preserveDrawingBuffer, and a later read can come back blank.
export async function createRenderer({ canvas, powerPreference, antialias = false }) {
  const webgpu = await hasWebGPU(powerPreference)
  const renderer = new WebGPURenderer({ canvas, powerPreference, alpha: false, antialias, forceWebGL: !webgpu })
  await renderer.init()
  if (renderer.backend.isWebGPUBackend) {
    // Browsers that predate the feature three looks for only ever hand out full adapters. Without
    // it three also turned edge smoothing off, so put back what it sets for `antialias`.
    if (renderer.backend.compatibilityMode) {
      renderer.backend.compatibilityMode = false
      renderer._samples = antialias ? 4 : 0
    }
  } else {
    deleteOnlyBuiltShaders(renderer.backend)
    // r3f calls this once the renderer is disposed. Browsers keep about 16 WebGL contexts and then
    // drop the oldest, which would be the tank's, so a closed Atlas has to give its own back at once.
    renderer.forceContextLoss = () => renderer.getContext()?.getExtension('WEBGL_lose_context')?.loseContext()
  }
  return renderer
}

// A Canvas that survives its GPU: pass `canvasKey` as the Canvas's key and `gl` as its `gl`. A lost
// device remounts the Canvas with a new one. `failed` is true when nothing on this machine can draw;
// show RendererNotice in the Canvas's place.
export function useRenderer({ antialias = false } = {}) {
  const [canvasKey, setCanvasKey] = useState(0)
  const [failed, setFailed] = useState(false)
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  const gl = useCallback(async props => {
    let renderer
    try {
      renderer = await createRenderer({ ...props, antialias })
    } catch (error) {
      console.error('No usable WebGPU or WebGL 2 renderer', error)
      if (mounted.current) setFailed(true)
      // Rejecting would take the whole page down with the Canvas, which is about to be replaced.
      return new Promise(() => {})
    }
    const reportLoss = renderer.onDeviceLost
    renderer.onDeviceLost = info => {
      reportLoss.call(renderer, info)
      const retry = recordLoss()
      const rebuild = () => {
        if (document.hidden) return
        document.removeEventListener('visibilitychange', rebuild)
        if (!mounted.current) return
        if (retry) setCanvasKey(key => key + 1)
        else setFailed(true)
      }
      // A page in the background may be refused a new device, so wait for the visitor to come back.
      document.addEventListener('visibilitychange', rebuild)
      rebuild()
    }
    return renderer
  }, [antialias])

  return { canvasKey, gl, failed }
}
