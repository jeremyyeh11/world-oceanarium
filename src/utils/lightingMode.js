// Phones and tablets get the cheaper settings (smaller shadow map drawn less often, no reflections of
// the reef, fewer particles and occlusion samples). `?quality=high` or `?quality=lite` in the
// address forces one or the other, along with the frame's own settings (lighting/quality.js).
function liteGpu() {
  if (typeof window === 'undefined') return false
  const forced = new URLSearchParams(window.location?.search ?? '').get('quality')
  if (forced === 'high' || forced === 'lite') return forced === 'lite'
  return Boolean(window.matchMedia?.('(pointer: coarse)').matches)
}

export const LITE_GPU = liteGpu()
