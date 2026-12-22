export const RENDERER_FAILED_TEXT = 'This browser could not start 3D graphics. Try an up-to-date browser with hardware acceleration turned on.'

// Takes a Canvas's place when neither WebGPU nor WebGL 2 will start (utils/createRenderer.js).
export default function RendererNotice() {
  return <p className="renderer-notice" role="status">{RENDERER_FAILED_TEXT}</p>
}
