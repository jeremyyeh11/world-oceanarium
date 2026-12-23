import assert from 'node:assert/strict'
import * as THREE from 'three'
import { StandardDrawingPipeline } from 'three/webgpu'
import { placeScene, releaseScene } from '../src/lighting/placedScene.js'
import { QUALITY, chooseQuality, createGovernor } from '../src/lighting/quality.js'

assert.equal(chooseQuality('', false).tier, 'high')
assert.equal(chooseQuality('', true).tier, 'lite')
assert.deepEqual([chooseQuality('?quality=lite', false).tier, chooseQuality('?quality=lite', false).forced], ['lite', true])
assert.equal(chooseQuality('?quality=high', true).tier, 'high')
assert.deepEqual([chooseQuality('?quality=toString', false).tier, chooseQuality('?quality=toString', false).forced], ['high', false])

// The cel look leaves out the steps that only drop what it does without; the smooth one has them all.
assert.deepEqual(chooseQuality('', false, true).steps, [0, 1, 3, 4].map(i => QUALITY.high[i]))
assert.deepEqual(chooseQuality('', true, true).steps, [0, 2, 3].map(i => QUALITY.lite[i]))
assert.equal(chooseQuality('', false, false).steps, QUALITY.high)
assert.equal(chooseQuality('', false, true).luxury, true)

// A step may only change what follows the scene: samples or buffers would rebuild every shader.
for (const steps of Object.values(QUALITY)) {
  for (const step of steps) assert.deepEqual([step.samples, step.split], [steps[0].samples, steps[0].split])
}

// Runs `seconds` of frames, each as long as `frameMs(step, now)`; returns the steps visited.
function play(governor, clock, seconds, frameMs) {
  const seen = []
  let step = governor.frame(clock.now)
  for (const end = clock.now + seconds * 1000; clock.now < end;) {
    clock.now += frameMs(step, clock.now)
    step = governor.frame(clock.now)
    if (seen.at(-1) !== step) seen.push(step)
  }
  return seen
}
const run = (seconds, frameMs) => play(createGovernor(4), { now: 0 }, seconds, frameMs)

// Screens that keep up stay at the top.
assert.deepEqual(run(300, () => 16.7), [0], '60 Hz')
assert.deepEqual(run(300, () => 8.33), [0], '120 Hz')
assert.deepEqual(run(300, () => 6.94), [0], '144 Hz')

// `every` ms, one frame takes `hitch` ms instead of `usual`.
const hitches = (usual, hitch, every) => {
  let next = every
  return (_, now) => {
    if (now < next) return usual
    next += every
    return hitch
  }
}
// A few long frames from decoding files are not a slow graphics card.
assert.deepEqual(run(300, hitches(16.7, 120, 500)), [0], 'two 120 ms hitches a second')
assert.deepEqual(run(300, hitches(16.7, 300, 1500)), [0], 'long hitches')
assert.deepEqual(run(300, hitches(8.33, 80, 300)), [0], 'hitches at 120 Hz')

// Nor is a reserve still building as it opens: stalls of up to a second or two, one after another.
const opening = [5000, ...Array(60).fill(16.7), 1195, ...Array(9).fill(18), 392, 1466, 1101, 1415, ...Array(34).fill(26), 531, 21, 17, 996, 169]
let at = 0
assert.deepEqual(run(120, () => opening[at++] ?? 17.5), [0], 'stalls while opening')

// A graphics card that is slow in most frames is, whatever else happens.
assert.deepEqual(run(20, step => [30, 24, 16.7, 14][step]), [0, 1, 2], 'steps down until it is smooth')
assert.deepEqual(run(300, step => [60, 50, 40, 30][step]), [0, 1, 2, 3], 'when it helps but is not enough, it stays low')
for (const every of [2000, 4000, 6000]) {
  assert.equal(run(60, hitches(25, 300, every))[1], 1, `slow, with a 300 ms hitch every ${every} ms`)
}
// So is one under 4 frames a second, or under one, or one that gets there later.
assert.deepEqual(run(120, step => [333, 300, 260, 220][step]), [0, 1, 2, 3], '3 fps')
assert.deepEqual(run(120, step => [270, 260, 250, 240][step]).slice(0, 4), [0, 1, 2, 3], 'about 4 fps')
assert.equal(run(120, () => 1300)[1], 1, 'under 1 fps')
assert.equal(run(120, (_, now) => (now < 20000 ? 16.7 : 333))[1], 1, '3 fps after a quick start')
assert.deepEqual(run(120, () => 33.3), [0, 1, 2, 3, 0], 'when nothing helps, the picture comes back for good')

// Seconds of load after a reserve opens cost the picture nothing in the end.
const loading = (from, to, busy, usual) => (_, now) => (now > from && now < to ? busy : usual)
assert.deepEqual(run(120, loading(3000, 8000, 24, 8.33)), [0, 1, 0], 'five busy seconds')
assert.deepEqual(run(300, loading(3000, 16000, 24, 16.7)), [0, 1, 2, 1, 0], 'thirteen busy seconds')
// But a step that was really needed is questioned only once, so the picture does not keep changing.
assert.deepEqual(run(1800, step => [30, 24, 16.7, 14][step]), [0, 1, 2, 1, 2], 'one try back up')
assert.deepEqual(run(1800, step => [24, 18.5, 16.7, 14][step]), [0, 1], 'no try without room to spare')

// The desktop's list is one longer. Its first step asks for the most, so a card that only just cannot
// keep up stops after it; one that needs more still gets there in under half a minute.
const high = (seconds, frameMs) => play(createGovernor(QUALITY.high.length, chooseQuality('', false).luxury), { now: 0 }, seconds, frameMs)
assert.deepEqual(high(300, () => 16.7), [0], 'high: 60 Hz')
assert.deepEqual(high(300, step => [21, 18, 16.7, 14, 12][step]), [0, 1], 'high: gives up only the extra redraws')
assert.deepEqual(high(30, step => [40, 34, 28, 17, 14][step]), [0, 1, 2, 3], 'high: steps down until it is smooth')
assert.deepEqual(high(120, () => 33.3), [0, 1, 2, 3, 4, 1], 'high: when nothing helps, the picture comes back, without the extra redraws')
// Another program on the graphics card: 60 frames a second on average, but one in twenty is missed.
assert.deepEqual([chooseQuality('', false).luxury, chooseQuality('', true).luxury], [true, false])
assert.deepEqual(high(25, hitches(16.7, 33.3, 340)), [0, 1], 'high: a few missed frames end the extra redraws')
assert.deepEqual(high(600, hitches(16.7, 33.3, 340)), [0, 1], 'high: and nothing else')
assert.deepEqual(high(600, (step, now) => (step === 0 && now % 340 < 17 ? 33.3 : 16.7)), [0, 1, 0, 1], 'high: tried once more when it is quiet')
assert.deepEqual(high(300, hitches(16.7, 33.3, 3000)), [0], 'high: a frame missed now and then is nothing')
assert.deepEqual(high(300, hitches(6.94, 13.9, 3000)), [0], 'high: nor at 144 Hz')

// A tab left in the background is not a slow frame, nor is what follows it at once.
const governor = createGovernor(4)
const clock = { now: 0 }
play(governor, clock, 10, () => 16.7)
for (let i = 0; i < 5; i += 1) {
  clock.now += 5000
  assert.equal(governor.frame(clock.now), 0)
  assert.deepEqual(play(governor, clock, 2, () => 40), [0])
}
assert.equal(createGovernor(1).frame(0), 0)

const often = every => (every ? 1 / every : 0)
// Going down a list never costs more, and its lowest steps give up the reflection and most of the
// shadow map's redraws, which neither shade nor resolution touches.
for (const [tier, steps] of Object.entries(QUALITY)) {
  for (let i = 1; i < steps.length; i += 1) {
    const [above, step] = [steps[i - 1], steps[i]]
    assert.ok(step.shadowEvery >= above.shadowEvery && often(step.mirrorEvery) <= often(above.mirrorEvery) && step.resolution <= above.resolution, `${tier} ${i}`)
  }
  for (const step of steps.slice(-2)) assert.ok(!step.mirrorEvery && step.shadowEvery > steps[0].shadowEvery, `${tier}: lowest steps`)
  assert.ok(steps.at(-1).shadowEvery >= 2 * steps[0].shadowEvery, `${tier}: lowest step`)
}
// Only what the first step asks for gets built (framePipeline.js), so no other may ask for more.
for (const [tier, [first, ...others]] of Object.entries(QUALITY)) {
  for (const step of others) assert.ok((first.occlusion || !step.occlusion) && (first.bloom || !step.bloom), tier)
}
// On a card that can, shadows and reflections keep up with the animals. The step below looks the same
// in a still picture.
{
  const [{ mirrorEvery, shadowEvery, ...picture }, { mirrorEvery: mirrorNext, shadowEvery: shadowNext, ...pictureNext }] = QUALITY.high
  assert.deepEqual([mirrorEvery, shadowEvery, mirrorNext, shadowNext], [1, 1, 2, 2])
  assert.deepEqual(picture, pictureNext)
}

// Placed once a frame, the scene gives every drawing the same things to draw, in the same order, as
// the renderer's own walk does.
{
  const scene = new THREE.Scene()
  const add = (parent, object, set = {}) => { Object.assign(object, set); parent.add(object); return object }
  const mesh = name => Object.assign(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()), { name })
  const fish = add(scene, new THREE.Group())
  fish.position.set(1, 2, -5)
  add(add(fish, new THREE.Group()), mesh('body'))
  add(fish, mesh('in a school')).layers.mask = 0
  add(add(fish, mesh('proxy'), { visible: false }), mesh('under the proxy'))
  add(add(scene, new THREE.Group(), { visible: false }), mesh('hidden'))
  add(add(scene, mesh('outside')), mesh('its part')).position.set(0, 0, -5)
  scene.children.at(-1).position.set(0, 0, 500)
  scene.children.at(-1).children[0].position.set(0, 0, -505)
  add(add(scene, new THREE.Group(), { renderOrder: 3 }), mesh('late')).position.z = -4
  const lod = add(scene, new THREE.LOD())
  lod.addLevel(mesh('near'), 0)
  lod.addLevel(mesh('far'), 50)
  lod.position.z = -80
  add(scene, new THREE.DirectionalLight())
  const mirrored = add(scene, mesh('mirrored too'))
  mirrored.layers.enable(5)
  mirrored.position.z = -3

  const renderer = { sortObjects: true, drawingPipeline: new StandardDrawingPipeline(), _compilationPromises: null }
  renderer.drawingPipeline.renderer = renderer
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 200)
  const mirrorCamera = new THREE.PerspectiveCamera(60, 1, 0.1, 200)
  mirrorCamera.layers.set(5)
  let placings = 0
  const place = scene.updateMatrixWorld
  scene.updateMatrixWorld = function (...args) { placings += 1; place.apply(this, args) }
  // What Renderer.render does up to its list of things to draw.
  const draw = view => {
    if (scene.matrixWorldAutoUpdate) scene.updateMatrixWorld()
    view.updateMatrixWorld()
    const seen = []
    const list = { push: (object, geometry, material, order, z) => seen.push([object.name, order, z]), pushLight: light => seen.push([light.type]) }
    renderer.drawingPipeline.begin(view, {})
    renderer.drawingPipeline.project(scene, view, 0, list, {})
    return seen
  }
  const alone = [draw(camera), draw(mirrorCamera)]
  assert.deepEqual(alone[0].map(([name]) => name), ['body', 'its part', 'late', 'far', 'DirectionalLight', 'mirrored too'])
  assert.deepEqual(alone[1].map(([name]) => name), ['mirrored too'])

  placings = 0
  placeScene(renderer, scene)
  placeScene(renderer, scene)
  assert.deepEqual([draw(camera), draw(mirrorCamera)], alone, 'the same drawings')
  assert.equal(placings, 1, 'placed once a frame')
  // Shaders are built for hidden things too, which are shown for the asking.
  renderer._compilationPromises = []
  scene.children[1].visible = true
  assert.ok(draw(camera).length >= alone[0].length)
  scene.children[1].children[0].frustumCulled = false
  assert.ok(draw(camera).some(([name]) => name === 'hidden'), 'compiling looks for itself')
  scene.children[1].visible = false
  renderer._compilationPromises = null

  releaseScene()
  fish.position.x = 0
  fish.visible = false
  assert.ok(!draw(camera).some(([name]) => name === 'body'), 'released, the renderer looks for itself again')
  assert.equal(placings, 2)
  fish.visible = true
  placeScene(renderer, scene)
  assert.ok(draw(camera).some(([name]) => name === 'body'), 'and the next frame starts afresh')
  releaseScene()
}

console.log('quality: ok')
