import assert from 'node:assert/strict'
import { QUALITY, chooseQuality, createGovernor } from '../src/lighting/quality.js'

assert.equal(chooseQuality('', false).tier, 'high')
assert.equal(chooseQuality('', true).tier, 'lite')
assert.deepEqual([chooseQuality('?quality=lite', false).tier, chooseQuality('?quality=lite', false).forced], ['lite', true])
assert.equal(chooseQuality('?quality=high', true).tier, 'high')
assert.deepEqual([chooseQuality('?quality=toString', false).tier, chooseQuality('?quality=toString', false).forced], ['high', false])

// A step may only change what follows the scene: samples or buffers would rebuild every shader.
for (const steps of Object.values(QUALITY)) {
  for (const step of steps) assert.deepEqual([step.samples, step.split], [steps[0].samples, steps[0].split])
}

// Runs `seconds` of frames, each as long as `frameMs(step)`; returns the steps visited.
function play(governor, clock, seconds, frameMs) {
  const seen = []
  let step = seen.at(-1) ?? 0
  for (const end = clock.now + seconds * 1000; clock.now < end;) {
    clock.now += frameMs(step)
    step = governor.frame(clock.now)
    if (seen.at(-1) !== step) seen.push(step)
  }
  return seen
}

const run = (seconds, frameMs) => play(createGovernor(4), { now: 0 }, seconds, frameMs)
assert.deepEqual(run(120, () => 16.7), [0], 'smooth frames change nothing')
assert.deepEqual(run(120, step => [30, 24, 16.7, 14][step]), [0, 1, 2], 'steps down until it is smooth, and stays')
assert.deepEqual(run(120, () => 33.3), [0, 1, 2, 3, 0], 'when nothing helps, the picture comes back for good')
assert.deepEqual(run(120, step => [60, 50, 40, 30][step]), [0, 1, 2, 3], 'when it helps but is not enough, it stays low')

// A single hitch, and a tab left in the background, are not slow frames.
const governor = createGovernor(4)
const clock = { now: 0 }
play(governor, clock, 10, () => 16.7)
for (let i = 0; i < 5; i += 1) {
  clock.now += 5000
  assert.equal(governor.frame(clock.now), 0)
  assert.deepEqual(play(governor, clock, 2, () => 40), [0])
}
assert.equal(createGovernor(1).frame(0), 0)

console.log('quality: ok')
