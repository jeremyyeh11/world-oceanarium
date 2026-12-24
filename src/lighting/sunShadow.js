import { NearestFilter } from 'three'
import { Fn, If, Loop, float, ivec2, max, min, mix, reference, renderGroup, sqrt, step, texture, vec2 } from 'three/tsl'
import { LITE_GPU } from '../utils/lightingMode.js'

// The shadow of a sun that has a size (docs/lighting.md): an edge is crisp where a thing touches what
// it shades, and blurs the further the shadow falls. For a DirectionalLight's `shadow.filterNode`.
//
// First look round the lit point for what stands in the way, and how far off it is on average. The
// blur is as wide as the sun's disc looks from there past that thing, so the second look takes that
// much of the shadow map and gives the lit share of it. Both walk the same fixed spiral at every pixel:
// a spiral turned at random would need fewer reads but leaves grain, and nothing later smooths it.
const SEARCH = LITE_GPU ? 14 : 28
const READS = LITE_GPU ? 14 : 36
// The widest blur, as a share of the shadow map's width, and the narrowest, in texels: it hides them.
const WIDEST = 0.035
const NARROWEST = LITE_GPU ? 1.6 : 2.4
// How many places have to find something for the whole shadow. Fewer is the very edge of one, which
// would otherwise start with a line.
const SURE = 3

const TURN = Math.PI * (3 - Math.sqrt(5))
const nextOnSpiral = at => vec2(
  at.x.mul(Math.cos(TURN)).sub(at.y.mul(Math.sin(TURN))),
  at.x.mul(Math.sin(TURN)).add(at.y.mul(Math.cos(TURN))),
)

// What `shadow.radius` has to be for a sun of this `softness`, its radius against its distance: an edge
// blurs by that much to either side for every WU it falls. In the map's own terms, how much of its width
// the blur gains over its whole depth. Never quite 0, which the filter divides by.
export const shadowRadius = (softness = 0.1, { left, right, near, far }) =>
  Math.max(softness, 0.005) * (far - near) / (right - left)

export const sunShadow = /*@__PURE__*/ Fn(({ depthTexture, shadowCoord, shadow }, builder) => {
  const size = reference('mapSize', 'vec2', shadow).setGroup(renderGroup)
  const spread = reference('radius', 'float', shadow).setGroup(renderGroup)
  const here = shadowCoord.xy.toVar()
  const depth = shadowCoord.z.toVar()
  const narrowest = float(NARROWEST).div(size.x).toVar()

  // WebGPU can both read a depth and compare with it, blended over four texels. WebGL 2 has to choose
  // one for good, and the search needs to read. This runs before the map is first drawn.
  const compares = builder.renderer.backend.isWebGPUBackend === true
  if (!compares) {
    depthTexture.compareFunction = null
    depthTexture.minFilter = depthTexture.magFilter = NearestFilter
  }
  const depthAt = at => compares
    ? texture(depthTexture).load(ivec2(at.clamp(0, 0.9999).mul(size)))
    : texture(depthTexture, at).r
  const litAt = (at, from) => compares ? texture(depthTexture, at).compare(from) : step(from, texture(depthTexture, at).r)

  // How far off a thing has to be to cover any of the sun from `reach` to the side. Anything nearer is
  // the lit surface itself, sloping up beside the point.
  const clear = reach => max(reach.sub(narrowest), 0).div(spread)

  const found = float(0).toVar()
  const distance = float(0).toVar()
  const turn = vec2(1, 0).toVar()
  // Closest together in the middle, where the narrow shadows of near things are.
  Loop(SEARCH, ({ i }) => {
    const share = float(i).div(SEARCH).toVar()
    const reach = share.mul(share).mul(WIDEST).toVar()
    const gap = depth.sub(depthAt(here.add(turn.mul(reach)))).toVar()
    If(gap.greaterThan(clear(reach)), () => {
      found.addAssign(1)
      distance.addAssign(gap)
    })
    turn.assign(nextOnSpiral(turn))
  })

  const lit = float(1).toVar()
  If(found.greaterThan(0), () => {
    const blur = distance.div(found).mul(spread).clamp(narrowest, WIDEST).toVar()
    const sum = float(0).toVar()
    Loop(READS, ({ i }) => {
      const reach = sqrt(float(i).add(0.5).div(READS)).mul(blur).toVar()
      sum.addAssign(litAt(here.add(turn.mul(reach)), depth.sub(clear(reach).mul(0.75))))
      turn.assign(nextOnSpiral(turn))
    })
    lit.assign(mix(1, sum.div(READS), min(found.div(SURE), 1)))
  })
  return lit
})
