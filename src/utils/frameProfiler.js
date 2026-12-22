import { GPUTimer } from 'three/webgpu'

// GPU duration, not GPU utilisation: from the first pass of a frame to its last. One frame is timed
// at a time and its result read whenever it arrives, never waited for. Null (a dash in the panel)
// where the browser gives no GPU times, which is most phones.
export function createGpuTimer(renderer, Timer = GPUTimer) {
  const timer = new Timer(renderer)
  let timing = false
  let waiting = false
  let disposed = false
  let latest = null
  const finish = () => {
    timing = false
    waiting = true
    timer.end().then(result => { if (!disposed) latest = result?.delta > 0 ? result.delta : null }, () => { latest = null })
      .finally(() => { waiting = false })
  }
  return {
    begin() {
      if (timing || waiting || disposed) return
      timer.begin()
      timing = true
    },
    end() { if (timing) finish() },
    poll: () => latest,
    dispose() {
      disposed = true
      latest = null
      if (timing) finish()
    },
  }
}

// Only frames actually submitted by this Canvas count (not a second browser RAF loop).
// CPU duration includes synchronous R3F callbacks and render submission, not async work or %.
export function createFrameMeter(now = () => performance.now()) {
  let since = now()
  let start = since
  let frames = 0
  let cpu = 0
  let rendered = false
  return {
    begin() { start = now(); rendered = false },
    markRendered() { rendered = true },
    end() {
      if (!rendered) return null
      frames++
      cpu += now() - start
      const elapsed = now() - since
      if (elapsed < 1000) return null
      const result = { fps: frames * 1000 / elapsed, frameMs: elapsed / frames, cpuMs: cpu / frames }
      frames = 0
      cpu = 0
      since = now()
      return result
    },
  }
}
