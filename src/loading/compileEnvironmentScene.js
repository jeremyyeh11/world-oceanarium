// Shader preparation for a reserve on the live renderer, ahead of its first visible frame.
//
// Everything in view would otherwise build its shaders inside that frame, which freezes the page
// for seconds. The real frame says what to prepare: holdScene() keeps the renderer from drawing the
// scene, and in `capture()` every pass that asks to draw it (the scene pass with its own target,
// samples and outputs, the shadow map...) is queued for three's compileAsync instead, in the renderer
// state it asked in. So the pipelines built here are the very ones the frame uses.
//
// This prepares pipelines, geometry and textures, NOT a physically presented frame.

// three works 8 ms, then waits for a frame. Several queues side by side fill more of each frame.
const QUEUES = 3

// Queues one pass and returns `{ promise, cancel }`. Hidden and out-of-view objects are included:
// culled fish and far levels of detail are exactly the ones that would stutter on first appearance.
export function compileEnvironmentScene(renderer, scene, camera) {
  const hidden = []
  const lods = []
  scene.traverse(object => {
    // A hidden light stays out: it would change the shader of everything it could reach.
    if (object.visible === false && !object.isLight) { hidden.push(object); object.visible = true }
    if (object.isLOD && object.autoUpdate) { lods.push(object); object.autoUpdate = false }
  })
  const { drawingPipeline } = renderer
  const beforeRender = scene.onBeforeRender
  const queues = []
  const promises = []
  if (drawingPipeline) drawingPipeline.isCulled = () => false
  // three (r188) offers no way to stop a compile or share it out, but its work list is reachable while
  // a pass is being queued: each queue keeps its share of the pass, and emptying one ends it early.
  // Without the list everything still compiles, in one queue that cannot be cancelled.
  let share = 0
  scene.onBeforeRender = (...args) => {
    const queue = renderer._compilationPromises
    if (queue) {
      const mine = share
      let seen = 0
      queue.push = item => (seen++ % QUEUES === mine ? Array.prototype.push.call(queue, item) : queue.length)
      queues.push(queue)
    }
    beforeRender?.apply(scene, args)
  }
  try {
    do {
      promises.push(renderer.compileAsync(scene, camera))
      share += 1
    } while (share < QUEUES && queues.length)
  } finally {
    for (const object of hidden) object.visible = false
    for (const lod of lods) lod.autoUpdate = true
    if (drawingPipeline) delete drawingPipeline.isCulled
    scene.onBeforeRender = beforeRender
  }
  return {
    promise: Promise.all(promises),
    cancel() { for (const queue of queues) queue.length = 0 },
  }
}

// Keeps `renderer` from drawing until release(). `capture(drawFrame)` runs one frame with `scene`'s
// own passes queued rather than drawn, and resolves when their pipelines exist. cancel() drops that
// work, for a reserve left while it was still being prepared, and keeps holding.
export function holdScene(renderer, scene) {
  let passes = null
  const hold = (target, camera) => {
    if (!passes) return
    // Helper draws go through: the full-screen passes round the scene, the reflected-light map.
    if (target !== scene) { draw.call(renderer, target, camera); return }
    const key = [renderer.getRenderTarget(), camera, renderer.getMRT(), scene.overrideMaterial]
    if (passes.some(pass => pass.key.every((part, i) => part === key[i]))) return
    const pass = { key, ...compileEnvironmentScene(renderer, scene, camera) }
    // Awaited below, in turn; a failure is reported there, not as an unhandled rejection.
    pass.promise.catch(() => {})
    passes.push(pass)
  }
  // The renderer's own method, shadowed on this one renderer while held.
  const draw = renderer.render
  renderer.render = hold
  const cancel = () => {
    for (const pass of passes ?? []) pass.cancel()
    passes = null
  }
  return {
    async capture(drawFrame) {
      cancel()
      const queued = passes = []
      drawFrame()
      // Compiling one pass can ask for another (the scene its shadow map), so the list may grow.
      for (let i = 0; i < queued.length && passes === queued; i += 1) await queued[i].promise
      return queued.length
    },
    cancel,
    release() {
      cancel()
      if (renderer.render === hold) delete renderer.render
    },
  }
}
