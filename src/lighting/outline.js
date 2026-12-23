import { Fn, If, abs, clamp, float, max, min, mix, positionView, positionWorld, smoothstep, uniform, uv, vec2, vec3, vec4 } from 'three/tsl'
import { Color, Vector2 } from 'three/webgpu'
import { SURFACE_PLANE_Y } from '../utils/waterSurfaceGeometry.js'
import { cel } from './cel.js'

// The cel look's contour lines (docs/lighting.md): where one thing stands well clear of what lies
// behind it, a thin line along its edge, most of it outside.
//
// The scene pass writes how near each surface is into a small second buffer. That is averaged over
// the multisamples like the colour, so an edge half way across a pixel reads as half, and the line
// comes out as smooth as the picture. (The depth buffer holds one sample a pixel: stairs.) One over
// the distance is even across a flat plane however steeply it is seen, so the sea bed draws no lines.

// Distances are stored as this over themselves.
const NEAR = 10
// Directions looked in: four pairs, each straight across the pixel.
const DIRECTIONS = [0, 1, 2, 3].map(i => (i + 0.5) * Math.PI / 4).map(angle => [Math.cos(angle), Math.sin(angle)])

// A lattice of branches or a meadow would turn to scribble, and dunes (the one mesh of two materials)
// are ground, not things.
const isPlain = ({ alphaTest, alphaToCoverage }, object) => alphaTest > 0.1 || alphaToCoverage
  || Array.isArray(object.material) || object.name.startsWith('seagrass')

// What the scene pass writes beside its colour. x: nearness, y: the same where lines are wanted.
// See-through things leave it as it is.
export const outlineSource = /*@__PURE__*/ Fn(({ material, object }) => {
  if (material.transparent) return vec4(0)
  if (!material.depthWrite) return vec4(0, 0, 0, 1)
  const nearness = float(NEAR).div(positionView.z.negate().max(0.1))
  // The water's surface hides what rises through it, but is see-through itself, so lines must stop there.
  const under = positionWorld.y.lessThan(SURFACE_PLANE_Y).select(nearness, 0)
  return vec4(nearness, isPlain(material, object) ? 0 : under, 0, 1)
})

// `source`: outlineSource's buffer; `light`: the scene's colour, the same size.
export function createOutline(source, light) {
  // A CSS pixel, as a share of the picture.
  const pixel = uniform(new Vector2(1, 1))
  const ink = uniform(new Color(0, 0, 0))
  const size = new Vector2()

  // The scene's light with its lines drawn in.
  const draw = lit => Fn(() => {
    const color = vec3(lit).toVar()
    If(cel.outline.greaterThan(0), () => {
      const here = source.sample(uv()).level(0).x.toVar()
      const look = (radius, visit) => {
        for (const [x, y] of DIRECTIONS) {
          const step = vec2(x, y).mul(radius).mul(pixel).toVar()
          visit(source.sample(uv().add(step)).level(0).toVar(), source.sample(uv().sub(step)).level(0).toVar(), vec2(x, y))
        }
      }
      // A little beyond the widest line, to see what it would run along.
      const near = vec2(0).toVar()
      const far = here.toVar()
      const toward = vec2(0).toVar()
      const outer = []
      const beyond = cel.outlineWidth.add(1)
      look(beyond, (a, b, direction) => {
        outer.push([a.x, b.x])
        If(a.x.greaterThan(near.x), () => { near.assign(a.xy) })
        If(b.x.greaterThan(near.x), () => { near.assign(b.xy) })
        toward.addAssign(direction.mul(a.x.sub(b.x)))
        far.assign(min(far, min(a.x, b.x)))
      })
      const top = max(near.x, here).toVar()
      const span = top.sub(far).toVar()
      const distance = float(NEAR).div(max(top, 1e-3)).toVar()
      // How far the thing behind must lie, as a share of the distance to this one.
      const least = cel.outlineDepth.div(distance).add(0.015).mul(top).toVar()
      const strength = smoothstep(cel.outlineReach.mul(0.35), cel.outlineReach, distance).oneMinus()
        .mul(near.y.div(max(near.x, 1e-3))).toVar()
      If(span.greaterThan(least).and(strength.greaterThan(0.01)), () => {
        const width = cel.outlineWidth.mul(mix(1, 0.55, clamp(distance.div(cel.outlineReach), 0, 1))).toVar()
        const inward = width.div(beyond).toVar()
        const cover = float(0).toVar()
        // How far the surface is from flat across the pixel: a step in depth is, a slope is not. Read
        // both across it and along each side, since a step right through its middle looks flat across.
        const bend = float(0).toVar()
        look(width, (a, b) => {
          const [c, d] = outer.shift()
          cover.assign(max(cover, max(a.x, b.x)))
          bend.assign(max(bend, max(abs(c.add(d).sub(here.mul(2))),
            max(abs(a.x.sub(mix(here, c, inward))), abs(b.x.sub(mix(here, d, inward)))).mul(3))))
        })
        // How far behind it lies, wherever that is a step.
        const step = smoothstep(least, least.mul(2), span).mul(smoothstep(0.15, 0.4, bend.div(span)))
        // How much of this pixel the nearer thing covers. The line has the rest of it.
        const covered = clamp(here.sub(far).div(span), 0, 1).toVar()
        const outside = smoothstep(0.2, 0.8, cover.sub(far).div(span)).mul(covered.oneMinus())
        // A sliver of a bright belly or a sunlit rim along the edge would sparkle, so the line also
        // reaches in over it.
        const lowest = here.toVar()
        look(cel.outlineInside, (a, b) => { lowest.assign(min(lowest, min(a.x, b.x))) })
        const inside = smoothstep(0.2, 0.8, here.sub(lowest).div(span)).mul(covered).mul(clamp(cel.outlineInside.mul(4), 0, 1))
        const across = toward.div(max(toward.length(), 1e-4)).mul(beyond).mul(pixel).toVar()
        // A tail or fin tip hardly wider than the line is a line already: seen past it is the far side.
        const past = share => clamp(source.sample(uv().add(across.mul(share))).level(0).x.sub(far).div(span), 0, 1)
        const solid = past(1.4).add(past(1.8)).add(past(2.2)).div(3)
        const amount = step.mul(solid).mul(strength).mul(cel.outline).toVar()
        const beside = light.sample(uv().add(across)).level(0).rgb.toVar()
        // An edge pixel already has some of what lies behind mixed in, which would show as a pale seam
        // along the inside of the line.
        color.assign(mix(color, beside, covered.mul(covered.oneMinus()).mul(4).mul(amount)))
        color.assign(mix(color, beside.mul(cel.outlineDark).add(ink.mul(cel.outlineInk)), max(outside, inside).mul(amount)))
      })
    })
    return color
  })()

  return {
    draw,
    // Once a frame. `water`: the reserve's, from the scene (utils/heightFog.js).
    update(renderer, water) {
      renderer.getSize(size)
      pixel.value.set(1 / size.x, 1 / size.y)
      if (water) ink.value.copy(water.low)
    },
  }
}
