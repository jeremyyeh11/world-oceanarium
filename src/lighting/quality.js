import { LITE_GPU } from '../utils/lightingMode.js'
import { CEL } from './cel.js'

// How much the frame pipeline does (docs/lighting.md): a list of steps for each kind of graphics
// card, dearest first. A visit starts on the first, and a governor moves down while frames run long.
// `?quality=high` or `?quality=lite` picks the list by hand and holds its first step.
//
// All the steps of a list draw the scene in the same way (`samples`, `split`), because changing
// that would rebuild every shader in the reserve. What they drop is the work after the scene, then
// the scene's other drawings and resolution. Nothing may be in a step that the first one leaves out:
// framePipeline.js builds what the first asks for, once.
//
//   samples      multisampling. It is what keeps the coral fans and small fish clean: nothing is
//                carried over between frames, so nothing can trail
//   split        keep the soft light in a second buffer, so shade never dims direct sun
//   occlusion    size against the screen, and `slices` x `steps` x 2 depth reads a pixel
//   bloom        glow round the sun's glitter
//   mirrorEvery  frames for each redraw of the reef and larger animals mirrored in the water's surface,
//                which draws the scene again; 0 leaves them out
//   shadowEvery  frames for each redraw of the sun's shadow map. Animals move every frame, so a shadow
//                or reflection redrawn less often trails them in small jerks
//   resolution   the scene's size against the canvas
export const QUALITY = {
  high: [
    { samples: 4, split: true, occlusion: { scale: 0.5, slices: 3, steps: 6 }, bloom: true, mirrorEvery: 1, shadowEvery: 1, resolution: 1 },
    { samples: 4, split: true, occlusion: { scale: 0.5, slices: 3, steps: 6 }, bloom: true, mirrorEvery: 2, shadowEvery: 2, resolution: 1 },
    { samples: 4, split: true, occlusion: { scale: 0.5, slices: 2, steps: 4 }, bloom: false, mirrorEvery: 2, shadowEvery: 2, resolution: 1 },
    { samples: 4, split: true, occlusion: null, bloom: false, mirrorEvery: 0, shadowEvery: 4, resolution: 0.8 },
    { samples: 4, split: true, occlusion: null, bloom: false, mirrorEvery: 0, shadowEvery: 6, resolution: 0.65 },
  ],
  lite: [
    { samples: 4, split: false, occlusion: { scale: 0.25, slices: 2, steps: 3 }, bloom: false, mirrorEvery: 0, shadowEvery: 3, resolution: 1 },
    { samples: 4, split: false, occlusion: null, bloom: false, mirrorEvery: 0, shadowEvery: 3, resolution: 1 },
    { samples: 4, split: false, occlusion: null, bloom: false, mirrorEvery: 0, shadowEvery: 4, resolution: 0.8 },
    { samples: 4, split: false, occlusion: null, bloom: false, mirrorEvery: 0, shadowEvery: 6, resolution: 0.65 },
  ],
}

// The cel look draws the scene and its shadows, and nothing else.
const plain = (shadowEvery, resolution = 1) => ({
  samples: 4, split: false, occlusion: null, bloom: false, mirrorEvery: 0, shadowEvery, resolution,
})
export const CEL_QUALITY = {
  high: [plain(1), plain(2, 0.8), plain(3, 0.65)],
  lite: [plain(1), plain(2), plain(2, 0.8), plain(3, 0.65)],
}

// `search`: the page's query string.
export function chooseQuality(search = '', lite = LITE_GPU, lists = CEL ? CEL_QUALITY : QUALITY) {
  const asked = new URLSearchParams(search).get('quality')
  const forced = Object.hasOwn(lists, asked ?? '')
  const tier = forced ? asked : lite ? 'lite' : 'high'
  const steps = lists[tier]
  const [first, next] = steps
  // The first step is a luxury if it only redraws more often than the next.
  return { tier, forced, steps, luxury: first.shadowEvery < next.shadowEvery && first.resolution === next.resolution }
}

// What the step in use allows the scene's other drawings, for whoever makes them (ShadowSun in
// SceneLighting.jsx, utils/waterMirror.js). LightingPipeline.jsx sets it and counts the frames: one
// count for both, so that the two take turns.
export const redraws = { frame: 0, mirrorEvery: 1, shadowEvery: 1 }

// Slower than this (ms) and the visit moves down a step: 60 Hz with more than one frame in five missed.
const SLOW = 19
// A gap this long (ms), and this many times the usual one, is a hidden tab or a load, not a slow frame.
const STALL = 250
const SUDDEN = 4
// Frames are ignored for this long (ms) after a start or a change, and for up to as long after a
// stall, then averaged for WINDOW.
const SETTLE = 3000
const WINDOW = 2000
// The longest frames of a window (this share of them) are left out of its average. Decoding a file
// holds up a few frames; a graphics card that is too slow is slow in nearly all of them.
const HITCHES = 0.1
// Slow windows in a row before anything changes.
const PATIENCE = 2
// The lowest step has to have cut the frame time at least this much, or the wait was never the
// graphics card's (a busy processor, a phone saving power at 30 Hz) and the picture gets it all back.
const WORTH = 0.9
// A luxury first step (chooseQuality) goes at the first sign of trouble: this share of a window's frames
// each this many times the usual length. Another program keeping the processor or the graphics card busy
// makes a few frames in a hundred miss their turn, which reads as choppy long before the average is slow.
const MISSED = 1.3
const MISSED_SHARE = 0.03
// Windows in a row this quick (ms) before a step back up is tried: half a minute.
const EASY = 17.5
const EASY_WINDOWS = 15

// Watches the frames go by. `frame(now)` once a frame, in ms; it returns the step to draw with.
// Seconds of load as a reserve opens can look like a slow graphics card, so once frames come easily
// it climbs back a step at a time. The first climb that does not last is the last one tried: a phone
// that slowed down as it warmed up would only do it again.
export function createGovernor(steps, luxury = false) {
  // Where the picture is whole, and what it comes back to for good.
  const top = luxury ? 1 : 0
  let step = 0
  let last = null
  // About the median gap: each frame moves it a tenth toward its own, however long that was.
  let usual = null
  let quietUntil = 0
  let total = 0
  let missed = 0
  let slow = 0
  let easy = 0
  let climbed = false
  let mayClimb = true
  let before = 0
  let done = steps < 2
  const gaps = []

  const clear = () => { gaps.length = 0; total = 0; missed = 0 }
  const restart = now => { quietUntil = now + SETTLE; slow = 0; easy = 0; clear() }

  // The window's average without its hitches.
  function average() {
    gaps.sort((a, b) => a - b)
    const kept = gaps.length - Math.max(1, Math.round(gaps.length * HITCHES))
    let sum = 0
    for (let i = 0; i < kept; i += 1) sum += gaps[i]
    return sum / kept
  }

  return {
    frame(now) {
      if (done) return step
      if (last === null) { last = now; return step }
      const gap = now - last
      last = now
      if (usual === null) { usual = Math.max(gap, 1); restart(now); return step }
      const stalled = gap > STALL && gap > usual * SUDDEN
      const late = gap > usual * MISSED
      usual *= gap > usual ? 1.1 : 1 / 1.1
      if (stalled) quietUntil = Math.max(quietUntil, now + Math.min(SETTLE, gap * 3))
      if (now < quietUntil) return step
      gaps.push(gap)
      total += gap
      if (late) missed += 1
      if (total < WINDOW || gaps.length < 3) return step

      const uneven = missed >= Math.max(3, gaps.length * MISSED_SHARE)
      if (step < top && uneven) {
        if (climbed) mayClimb = false
        step = top
        restart(now)
        return step
      }
      const mean = average()
      clear()
      if (mean <= SLOW) {
        slow = 0
        easy = mean <= EASY && !(uneven && step === top) ? easy + 1 : 0
        if (step > 0 && mayClimb && easy >= EASY_WINDOWS) {
          step -= 1
          climbed = true
          restart(now)
        }
        return step
      }
      easy = 0
      slow += 1
      if (slow < PATIENCE) return step
      if (climbed) mayClimb = false
      if (step <= top) before = mean
      if (step < steps - 1) step += 1
      else {
        done = true
        if (mean > before * WORTH) step = top
      }
      restart(now)
      return step
    },
  }
}
