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

// Going down a list never costs more, and its lowest steps give up the reflection and most of the
// shadow map's redraws, which neither shade nor resolution touches.
for (const [tier, steps] of Object.entries(QUALITY)) {
  for (let i = 1; i < steps.length; i += 1) {
    const [above, step] = [steps[i - 1], steps[i]]
    assert.ok(step.shadowEvery >= above.shadowEvery && step.mirror <= above.mirror && step.resolution <= above.resolution, `${tier} ${i}`)
  }
  for (const step of steps.slice(-2)) assert.ok(!step.mirror && step.shadowEvery > steps[0].shadowEvery, `${tier}: lowest steps`)
  assert.ok(steps.at(-1).shadowEvery >= 2 * steps[0].shadowEvery, `${tier}: lowest step`)
}
assert.equal(QUALITY.high[0].mirror, true)

console.log('quality: ok')
