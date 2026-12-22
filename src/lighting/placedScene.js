// A reserve is drawn up to three times a frame (the surface's reflection, the sun's shadow map, the
// picture). By itself the renderer walks all of its two to three thousand objects every time, once to
// place them and once to look for what to draw, though most are empty groups or fish already drawn by
// their school (components/fishBatches.js). Here both walks are done once a frame, after every animal
// has moved and before the first drawing, and all the drawings share the result.

let placed = null
// What stands in the scene to be drawn: everything that is more than a group, with its own children.
const drawable = []

const special = object => object.isMesh || object.isLine || object.isPoints || object.isSprite || object.isLight
  || object.isLOD || object.isBundleGroup || object.isClippingGroup || (object.isGroup && object.renderOrder !== 0)

// Same order and same rules as the renderer's own walk. Anything special keeps its subtree, for the
// renderer to walk as usual: a level of detail is chosen anew for each camera.
function collect(object) {
  if (object.visible === false) return
  const { children } = object
  if (special(object)) {
    if (object.layers.mask !== 0 || children.length > 0) drawable.push(object)
    return
  }
  for (let i = 0; i < children.length; i += 1) collect(children[i])
}

// The renderer looks for things to draw through `drawingPipeline.project`, which this answers from
// the list for a placed scene. Not while it builds shaders (compileEnvironmentScene.js): that also
// asks for hidden objects.
const adopted = new WeakSet()
function adopt(renderer) {
  const pipeline = renderer.drawingPipeline
  if (!pipeline?.project || adopted.has(pipeline)) return
  adopted.add(pipeline)
  const { project } = pipeline
  pipeline.project = function projectPlaced(object, camera, groupOrder, renderList, clippingContext) {
    if (object !== placed || renderer._compilationPromises) {
      project.call(this, object, camera, groupOrder, renderList, clippingContext)
      return
    }
    for (let i = 0; i < drawable.length; i += 1) project.call(this, drawable[i], camera, groupOrder, renderList, clippingContext)
  }
}

// Places everything in the scene, unless this frame already has. From here to `releaseScene` nothing
// in it may move, come or go.
export function placeScene(renderer, scene) {
  if (placed === scene) return
  adopt(renderer)
  scene.updateMatrixWorld()
  scene.matrixWorldAutoUpdate = false
  drawable.length = 0
  collect(scene)
  placed = scene
}

// After the frame's last drawing. The scene is any renderer's to place and draw as usual again.
export function releaseScene() {
  if (placed) placed.matrixWorldAutoUpdate = true
  placed = null
  drawable.length = 0
}
