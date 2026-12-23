import { HalfFloatType, NearestFilter, NodeMaterial, NodeUpdateType, QuadMesh, RendererUtils, RenderTarget, RGFormat, Node, Vector2 } from 'three/webgpu'
import {
  Fn, If, Loop, abs, acos, clamp, context, cos, cross, dot, float, fwidth, getViewPosition, int, ivec2, max, min, mix, normalize,
  passTexture, screenCoordinate, sign, sin, smoothstep, sqrt, texture, textureSize, uniform, uv, vec2, vec3, vec4,
} from 'three/tsl'
import { cel } from './cel.js'

// Ambient occlusion from the scene's depth: how much of the open water around a point its
// neighbours hide (ground-truth AO, Jimenez 2016: for each slice through the view direction, the
// two horizons and the light between them, weighted by the surface's facing).
//
// The normals come from the depth too. The models are faceted on purpose, and a facet's own plane
// is exactly what its depth gives, so no normal buffer is needed.
//
// Nothing here is kept from frame to frame: the noise is a fixed 4 x 4 pattern and the blur covers
// exactly one repeat of it, so moving animals leave no trail and still ones do not crawl.

const quad = /*@__PURE__*/ new QuadMesh()
const bufferSize = /*@__PURE__*/ new Vector2()
let rendererState

// Depth far beyond the water's reach: nothing there to shade.
const SKY = 1e4

class OcclusionNode extends Node {
  static get type() {
    return 'OcclusionNode'
  }

  // `depthNode`: the scene pass's depth. `radius`: a uniform, WU.
  constructor(depthNode, camera, { radius }) {
    super('vec4')
    this.updateBeforeType = NodeUpdateType.FRAME
    this.depthNode = depthNode
    this.active = true
    this.scale = 0.5
    this.slices = uniform(3, 'int')
    this.steps = uniform(6, 'int')
    this.camera = camera
    this.radius = radius
    this.projectionInverse = uniform(camera.projectionMatrixInverse)
    this.projection = uniform(camera.projectionMatrix)
    const target = name => {
      const made = new RenderTarget(1, 1, { depthBuffer: false, format: RGFormat, type: HalfFloatType, minFilter: NearestFilter, magFilter: NearestFilter })
      made.texture.name = name
      return made
    }
    this.raw = target('Occlusion / raw')
    this.smooth = target('Occlusion')
    this.rawNode = texture(this.raw.texture)
    this.textureNode = passTexture(this, this.smooth.texture)
    this.traceMaterial = new NodeMaterial()
    this.traceMaterial.name = 'Occlusion_trace'
    this.blurMaterial = new NodeMaterial()
    this.blurMaterial.name = 'Occlusion_blur'
  }

  // `scale`: size against the screen. `slices` x `steps` x 2 depth reads a pixel. None of them builds
  // a shader, so they can change while a reserve is on show.
  setDetail({ scale, slices, steps }) {
    this.scale = scale
    this.slices.value = slices
    this.steps.value = steps
  }

  setSize(width, height) {
    const w = Math.max(1, Math.round(width * this.scale))
    const h = Math.max(1, Math.round(height * this.scale))
    this.raw.setSize(w, h)
    this.smooth.setSize(w, h)
  }

  updateBefore({ renderer }) {
    if (!this.active) return
    renderer.getDrawingBufferSize(bufferSize)
    this.setSize(bufferSize.x, bufferSize.y)
    rendererState = RendererUtils.resetRendererState(renderer, rendererState)
    renderer.setClearColor(0xffffff, 1)
    quad.material = this.traceMaterial
    quad.name = 'Occlusion / trace'
    renderer.setRenderTarget(this.raw)
    quad.render(renderer)
    quad.material = this.blurMaterial
    quad.name = 'Occlusion / blur'
    renderer.setRenderTarget(this.smooth)
    quad.render(renderer)
    RendererUtils.restoreRendererState(renderer, rendererState)
  }

  setup(builder) {
    const shared = context(builder.getSharedContext())
    this.traceMaterial.contextNode = shared
    this.traceMaterial.fragmentNode = this.trace()
    this.traceMaterial.needsUpdate = true
    this.blurMaterial.contextNode = shared
    this.blurMaterial.fragmentNode = this.blur()
    this.blurMaterial.needsUpdate = true
    return this.textureNode
  }

  // x: light let through, y: distance along the view axis (WU).
  trace() {
    return Fn(() => {
      const size = vec2(textureSize(this.depthNode, 0)).toConst()
      const last = ivec2(size).sub(1).toConst()
      const load = texel => this.depthNode.load(clamp(texel, ivec2(0), last)).r
      const viewAt = (texel, depth) => getViewPosition(vec2(texel).add(0.5).div(size), depth, this.projectionInverse)

      // The nearest of the four texels under this pixel, so thin things keep their own shade.
      const base = ivec2(uv().mul(size).sub(0.5)).toConst()
      const texel = base.toVar()
      const depth = load(base).toVar()
      const slices = float(this.slices).toConst()
      const steps = float(this.steps).toConst()
      for (const offset of [ivec2(1, 0), ivec2(0, 1), ivec2(1, 1)]) {
        const near = load(base.add(offset)).toConst()
        If(near.lessThan(depth), () => {
          depth.assign(near)
          texel.assign(base.add(offset))
        })
      }
      const result = vec4(1, SKY, 0, 1).toVar()
      If(depth.lessThan(0.99999), () => {
        const p = viewAt(texel, depth).toVar()
        // The facet's plane, from the neighbour on each side that lies on the same surface.
        const side = offset => viewAt(texel.add(offset), load(texel.add(offset))).toConst()
        const right = side(ivec2(1, 0)).sub(p).toConst()
        const left = p.sub(side(ivec2(-1, 0))).toConst()
        const below = side(ivec2(0, 1)).sub(p).toConst()
        const above = p.sub(side(ivec2(0, -1))).toConst()
        const across = abs(right.z).lessThan(abs(left.z)).select(right, left)
        const down = abs(below.z).lessThan(abs(above.z)).select(below, above)
        const n = normalize(cross(down, across)).toConst()

        const distance = p.z.negate().toConst()
        const v = normalize(p.negate()).toConst()
        // Lift the point a hair toward the lens, so a surface seen edge-on does not shade itself.
        p.addAssign(v.mul(distance.mul(0.0015).add(0.004)))

        // The radius on the screen, capped: near the lens it would cover most of the picture.
        const reach = vec2(this.projection.element(0).x, this.projection.element(1).y).mul(0.5).mul(this.radius).div(distance).toVar()
        reach.mulAssign(min(1, float(0.16).div(reach.y)))

        const cell = ivec2(screenCoordinate).toConst()
        const turn = float(cell.x.add(cell.y).bitAnd(3).shiftLeft(2).add(cell.x.bitAnd(3))).add(0.5).div(16).toConst()
        const jitter = float(cell.y.sub(cell.x).bitAnd(3)).add(0.5).div(4).toConst()

        const open = float(0).toVar()
        Loop({ start: int(0), end: this.slices, type: 'int', condition: '<', name: 'slice' }, ({ slice }) => {
          const angle = float(slice).add(turn).mul(float(Math.PI).div(slices)).toConst()
          const direction = vec3(cos(angle), sin(angle), 0).toConst()
          const along = direction.sub(v.mul(dot(direction, v))).toConst()
          const axis = normalize(cross(along, v)).toConst()
          const facing = n.sub(axis.mul(dot(n, axis))).toConst()
          const share = max(facing.length(), 1e-4).toConst()
          const cosN = clamp(dot(facing, v).div(share), 0, 1).toConst()
          const tilt = sign(dot(along, facing)).mul(acos(cosN)).toConst()
          const lowest = vec2(cos(tilt.add(Math.PI / 2)), cos(tilt.sub(Math.PI / 2))).toConst()
          const horizon = lowest.toVar()
          const stride = vec2(direction.x, direction.y.negate()).mul(reach).toConst()

          Loop({ start: int(0), end: this.steps, type: 'int', condition: '<', name: 'stepIndex' }, ({ stepIndex }) => {
            const t = float(stepIndex).add(jitter).div(steps).toVar()
            t.mulAssign(t)
            // Never the point's own texel.
            const offset = stride.mul(t.add(0.012)).toConst()
            const look = (at, floor, previous) => {
              const q = ivec2(at.mul(size)).toConst()
              const delta = viewAt(q, load(q)).sub(p).toConst()
              const length = sqrt(dot(delta, delta)).max(1e-4).toConst()
              // Fades out by the radius, so a fish well in front of a far rock puts no halo on it.
              const weight = clamp(float(1).sub(length.div(this.radius).pow(2)), 0, 1)
              return max(previous, mix(floor, dot(delta, v).div(length), weight))
            }
            const here = uv().toConst()
            horizon.assign(vec2(look(here.add(offset), lowest.x, horizon.x), look(here.sub(offset), lowest.y, horizon.y)))
          })

          const h0 = acos(clamp(horizon.y, -1, 1)).negate().toConst()
          const h1 = acos(clamp(horizon.x, -1, 1)).toConst()
          const sinN = sin(tilt).toConst()
          const arc = h => cosN.add(h.mul(2).mul(sinN)).sub(cos(h.mul(2).sub(tilt))).mul(0.25)
          open.addAssign(share.mul(arc(h0).add(arc(h1))))
        })
        result.assign(vec4(clamp(open.div(slices), 0, 1), distance, 0, 1))
      })
      return result
    })()
  }

  // The mean of the 4 x 4 texels around, which is one whole repeat of the noise, leaving out those
  // that belong to something else.
  blur() {
    return Fn(() => {
      const size = ivec2(textureSize(this.rawNode, 0)).toConst()
      const here = ivec2(uv().mul(vec2(size))).toConst()
      const centre = this.rawNode.load(here).toConst()
      const sum = vec2(0).toVar()
      const tolerance = centre.y.mul(0.03).add(0.15).toConst()
      Loop({ start: int(-2), end: int(2), type: 'int', condition: '<', name: 'row' }, ({ row }) => {
        Loop({ start: int(-2), end: int(2), type: 'int', condition: '<', name: 'column' }, ({ column }) => {
          const tap = this.rawNode.load(clamp(here.add(ivec2(column, row)), ivec2(0), size.sub(1))).toConst()
          const weight = max(0, float(1).sub(abs(tap.y.sub(centre.y)).div(tolerance))).add(1e-4)
          sum.addAssign(vec2(tap.x, 1).mul(weight))
        })
      })
      return vec4(sum.x.div(sum.y), centre.y, 0, 1)
    })()
  }

  // Occlusion at full size, at a pixel `distance` WU deep: the small picture's nearest four texels,
  // weighted by how well their depth matches, so shade stops at an edge.
  sample(distance) {
    return Fn(() => {
      const size = vec2(textureSize(this.textureNode, 0)).toConst()
      const at = uv().mul(size).sub(0.5).toConst()
      const corner = at.floor().toConst()
      const f = at.sub(corner).toConst()
      const last = ivec2(size).sub(1).toConst()
      const tolerance = distance.mul(0.03).add(0.15).toConst()
      const sum = vec2(0).toVar()
      for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const tap = this.textureNode.load(clamp(ivec2(corner).add(ivec2(x, y)), ivec2(0), last)).toConst()
        const near = (x ? f.x : f.x.oneMinus()).mul(y ? f.y : f.y.oneMinus()).add(0.02)
        const weight = near.mul(max(0, float(1).sub(abs(tap.y.sub(distance)).div(tolerance))).add(1e-3))
        sum.addAssign(vec2(tap.x, 1).mul(weight))
      }
      return sum.x.div(sum.y)
    })()
  }

  dispose() {
    super.dispose()
    this.raw.dispose()
    this.smooth.dispose()
    this.traceMaterial.dispose()
    this.blurMaterial.dispose()
  }
}

export const occlusion = (depthNode, camera, options) => new OcclusionNode(depthNode, camera, options)

// The cel look's contact shade: one flat tone with a clean edge, in the colour of deep water. `left`:
// what the water on the way there leaves of it.
const CONTACT_TINT = [0.42, 0.55, 0.72]
export const contactBand = (open, left) => {
  const edge = fwidth(open).max(0.01)
  const inside = smoothstep(cel.contactAt.sub(edge), cel.contactAt.add(edge), open).oneMinus()
  return mix(vec3(1), vec3(...CONTACT_TINT), inside.mul(left).mul(cel.contact))
}
