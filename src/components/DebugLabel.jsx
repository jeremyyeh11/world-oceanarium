import { useEffect, useMemo } from 'react'
import * as THREE from 'three'

// A line or two of text standing in the world, drawn on a canvas. drei's Text patches shaders in a
// way the WebGPU renderer does not take. The ref is the mesh: move, scale and turn it, and set its
// `text`.
const FONT_FAMILY = 'WO Label Mono'
const FONT_PIXELS = 48
const LINE_HEIGHT = 1.17
// Texture sizes go up in steps, so a changing number does not need a new texture for each width.
const WIDTH_STEP = 64

let fontLoading = null
function loadFont() {
  fontLoading ??= new FontFace(FONT_FAMILY, 'url(/fonts/DejaVuSansMono.ttf)').load()
    .then(face => { document.fonts.add(face) })
    .catch(() => {})
  return fontLoading
}

class LabelMesh extends THREE.Mesh {
  constructor(fontSize, color) {
    super(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, fog: false }),
    )
    this.raycast = () => {}
    this.renderOrder = 10
    this.fontSize = fontSize
    this.color = color
    this.canvas = document.createElement('canvas')
    this.shown = null
  }

  get text() { return this.shown }

  set text(value) {
    if (value === this.shown) return
    this.shown = value
    this.draw()
  }

  draw() {
    const { canvas } = this
    const context = canvas.getContext('2d')
    const lines = String(this.shown ?? '').split('\n')
    const font = `${FONT_PIXELS}px "${FONT_FAMILY}", monospace`
    context.font = font
    const textWidth = Math.max(...lines.map(line => context.measureText(line).width))
    const width = Math.max(WIDTH_STEP, Math.ceil(textWidth / WIDTH_STEP) * WIDTH_STEP)
    const height = Math.ceil(lines.length * FONT_PIXELS * LINE_HEIGHT)
    if (!this.material.map || canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
      this.material.map?.dispose()
      this.material.map = new THREE.CanvasTexture(canvas)
      this.material.map.colorSpace = THREE.SRGBColorSpace
      this.material.needsUpdate = true
      const position = this.geometry.attributes.position
      const w = width / FONT_PIXELS * this.fontSize / 2
      const h = height / FONT_PIXELS * this.fontSize / 2
      position.setXY(0, -w, h).setXY(1, w, h).setXY(2, -w, -h).setXY(3, w, -h)
      position.needsUpdate = true
      this.geometry.computeBoundingSphere()
    } else {
      context.clearRect(0, 0, width, height)
      this.material.map.needsUpdate = true
    }
    // Resizing a canvas resets its context.
    context.font = font
    context.fillStyle = this.color
    context.textBaseline = 'middle'
    const left = (width - textWidth) / 2
    lines.forEach((line, i) => context.fillText(line, left, (i + 0.5) * FONT_PIXELS * LINE_HEIGHT))
  }

  dispose() {
    this.material.map?.dispose()
    this.material.dispose()
    this.geometry.dispose()
  }
}

export default function DebugLabel({ ref, text, fontSize, color }) {
  const label = useMemo(() => new LabelMesh(fontSize, color), [fontSize, color])
  useEffect(() => {
    label.text = text
    let live = true
    loadFont().then(() => { if (live) label.draw() })
    return () => { live = false }
  }, [label, text])
  useEffect(() => () => label.dispose(), [label])
  return <primitive ref={ref} object={label} />
}
