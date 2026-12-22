import { LITE_GPU } from '../utils/lightingMode.js'

// How much the frame pipeline does (docs/lighting.md): a list of steps for each kind of graphics
// card, dearest first. A visit starts on the first, and a governor moves down while frames run long.
// `?quality=high` or `?quality=lite` picks the list by hand and holds its first step.
//
// All the steps of a list draw the scene in the same way (`samples`, `split`), because changing
// that would rebuild every shader in the reserve. What they drop is the work after the scene, then
// resolution.
//
//   samples      multisampling. It is what keeps the coral fans and small fish clean: nothing is
//                carried over between frames, so nothing can trail
//   split        keep the soft light in a second buffer, so shade never dims direct sun
//   occlusion    size against the screen, and `slices` x `steps` x 2 depth reads a pixel
//   bloom        glow round the sun's glitter
//   resolution   the scene's size against the canvas
export const QUALITY = {
  high: [
    { samples: 4, split: true, occlusion: { scale: 0.5, slices: 3, steps: 6 }, bloom: true, resolution: 1 },
    { samples: 4, split: true, occlusion: { scale: 0.5, slices: 2, steps: 4 }, bloom: false, resolution: 1 },
    { samples: 4, split: true, occlusion: null, bloom: false, resolution: 0.8 },
    { samples: 4, split: true, occlusion: null, bloom: false, resolution: 0.65 },
  ],
  lite: [
    { samples: 4, split: false, occlusion: { scale: 0.25, slices: 2, steps: 3 }, bloom: false, resolution: 1 },
    { samples: 4, split: false, occlusion: null, bloom: false, resolution: 1 },
    { samples: 4, split: false, occlusion: null, bloom: false, resolution: 0.8 },
    { samples: 4, split: false, occlusion: null, bloom: false, resolution: 0.65 },
  ],
}

// `search`: the page's query string.
export function chooseQuality(search = '', lite = LITE_GPU) {
  const asked = new URLSearchParams(search).get('quality')
  const forced = Object.hasOwn(QUALITY, asked ?? '')
  const tier = forced ? asked : lite ? 'lite' : 'high'
  return { tier, forced, steps: QUALITY[tier] }
}

// Slower than this on average (ms) and the visit moves down a step: 60 Hz with one frame in seven missed.
const SLOW = 19
// A gap this long is a hidden tab or a load, not a slow frame.
const PAUSE = 250
// Frames are ignored for this long (ms) after a start, a pause or a change, then averaged for WINDOW.
const SETTLE = 3000
const WINDOW = 2000
// Slow windows in a row before anything changes.
const PATIENCE = 2
// The lowest step has to have cut the frame time at least this much, or the wait was never the
// graphics card's (a busy processor, a phone saving power at 30 Hz) and the picture gets it all back.
const WORTH = 0.9

// Watches the frames go by. `frame(now)` once a frame, in ms; it returns the step to draw with.
// It never climbs back by itself: a phone that slowed down as it warmed up would only do it again.
export function createGovernor(steps) {
  let step = 0
  let last = null
  let quietUntil = 0
  let from = 0
  let frames = 0
  let slow = 0
  let before = 0
  let done = steps < 2

  const restart = now => { quietUntil = now + SETTLE; frames = 0 }

  return {
    frame(now) {
      if (done) return step
      const gap = last === null ? Infinity : now - last
      last = now
      if (gap > PAUSE) { restart(now); slow = 0; return step }
      if (now < quietUntil) return step
      if (frames === 0) from = now - gap
      frames += 1
      if (now - from < WINDOW) return step

      const mean = (now - from) / frames
      frames = 0
      if (mean <= SLOW) { slow = 0; return step }
      slow += 1
      if (slow < PATIENCE) return step
      slow = 0
      if (step === 0) before = mean
      if (step < steps - 1) step += 1
      else {
        done = true
        if (mean > before * WORTH) step = 0
      }
      restart(now)
      return step
    },
  }
}
