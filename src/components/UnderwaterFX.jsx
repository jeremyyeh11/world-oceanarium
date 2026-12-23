import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import {
  Fn, attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, cameraWorldMatrix, clamp, dot, exp, float, fract,
  length, max, mix, mod, normalize, positionGeometry, pow, sin, cos, smoothstep, uniform, varying, vec2, vec3, vec4,
} from 'three/tsl'
import { LITE_GPU } from '../utils/lightingMode'
import { createSpriteGeometry, spriteCorner, spriteVertex } from '../utils/spriteQuads'
import { SURFACE_PLANE_Y } from '../utils/waterSurfaceGeometry'
import { SUN_IN_WATER, waveSlope } from '../utils/waterWaves'
import { CEL, cel, gentle } from '../lighting/cel.js'
import { crisp } from '../lighting/celLight.js'

const TIME = uniform(0)
const TOWARD_SUN = vec3(SUN_IN_WATER.x, SUN_IN_WATER.y, SUN_IN_WATER.z)

// Marine snow fills a box around the camera: what drifts out of one side comes back in at the
// other, faded, so there is always some about, wherever a followed animal leads.
const SNOW_BOX = [48, 24, 52]
const SNOW_COUNT = CEL ? 110 : LITE_GPU ? 300 : 480
// A few specks close to the lens, out of focus: large, soft and barely there.
const NEAR_BOX = [7, 5, 7]
const NEAR_COUNT = LITE_GPU || CEL ? 0 : 26

function fraction(value) {
  return value - Math.floor(value)
}

function createSnowGeometry(count, box) {
  const homes = new Float32Array(count * 3)
  const seeds = new Float32Array(count)
  const sizes = new Float32Array(count)
  for (let index = 0; index < count; index += 1) {
    const rx = fraction(Math.sin(index * 91.73) * 43758.5453123)
    const ry = fraction(Math.sin((index + 11.0) * 47.19) * 24634.6345)
    const rz = fraction(Math.sin((index + 29.0) * 18.87) * 13617.3437)
    homes[index * 3] = rx * box[0]
    homes[index * 3 + 1] = ry * box[1]
    homes[index * 3 + 2] = rz * box[2]
    seeds[index] = rx
    sizes[index] = 1.5 + ((rx + ry * 0.7 + rz * 0.3) % 1) * 2.0
  }
  return createSpriteGeometry({ aHome: [homes, 3], aSeed: [seeds, 1], aSize: [sizes, 1] })
}

function createSnowMaterial(box, blurred) {
  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false })
  material.name = blurred ? 'specks at the lens' : 'marine snow'
  const seed = attribute('aSeed', 'float')
  const extent = vec3(...box)

  // A very slow net sink with gentle lateral sway.
  const sway = vec3(
    sin(TIME.mul(0.135).add(seed.mul(4.17))).mul(0.11),
    sin(TIME.mul(0.095).add(seed.mul(6.31))).mul(0.045).sub(TIME.mul(0.0162)),
    cos(TIME.mul(0.12).add(seed.mul(5.43))).mul(0.095),
  )
  const centre = cameraPosition.sub(extent.mul(0.5))
  const local = mod(attribute('aHome', 'vec3').add(sway).sub(centre), extent).sub(extent.mul(0.5)).toVar()
  const world = local.add(cameraPosition).toVar()
  const away = cameraViewMatrix.mul(vec4(world, 1)).z.negate().toVar()

  const rim = local.abs().div(extent.mul(0.5))
  const inside = smoothstep(0.8, 1, max(rim.x, max(rim.y, rim.z))).oneMinus()
  // Specks high in the column catch more downwelling light than deep ones, and far more with the
  // sun behind them; none hang above the surface.
  const height = mix(0.5, 1, smoothstep(-9, 11, world.y)).mul(smoothstep(SURFACE_PLANE_Y - 0.6, SURFACE_PLANE_Y, world.y).oneMinus())
  const sunBehind = pow(max(dot(normalize(local), TOWARD_SUN), 0), 4).mul(2.2).add(1)
  const light = height.mul(sunBehind).mul(inside).mul(fract(seed.mul(17.13)).mul(0.65).add(0.35))
  const size = attribute('aSize', 'float')

  if (blurred) {
    // Out of focus: the nearer, the wider and the fainter.
    const near = clamp(away, 0.7, 3.5)
    material.vertexNode = spriteVertex(world, size.mul(float(38).div(near)))
    const faint = varying(light.mul(smoothstep(0.7, 1.3, away)).mul(smoothstep(2.4, 3.4, away).oneMinus()))
    material.colorNode = Fn(() => {
      const r = length(varying(spriteCorner)).mul(2)
      // A lens blurs a point into an even disc, a touch brighter at its edge.
      const disc = smoothstep(0.78, 1, r).oneMinus().mul(smoothstep(0.3, 0.9, r).mul(0.5).add(0.6))
      return vec4(vec3(0.45, 0.85, 1), disc.mul(faint).mul(0.02))
    })()
    return material
  }

  if (CEL) {
    // Small discs, all alike but for their size, which is also how they come and go.
    const shown = inside.mul(smoothstep(8, 40, away).oneMinus()).mul(smoothstep(SURFACE_PLANE_Y - 0.6, SURFACE_PLANE_Y, world.y).oneMinus())
    material.vertexNode = spriteVertex(world, size.mul(float(38).div(max(8, away))).mul(shown.sqrt()))
    material.colorNode = Fn(() => {
      const p = varying(spriteCorner)
      return vec4(vec3(0.48, 0.91, 1), crisp(length(p).negate(), -0.36, gentle.mul(0.28)).mul(cel.snow))
    })()
    return material
  }

  material.vertexNode = spriteVertex(world, size.mul(float(36).div(max(8, away))))
  const shown = varying(light.mul(smoothstep(6, 46, away).oneMinus()))
  material.colorNode = Fn(() => {
    const p = varying(spriteCorner)
    const r = dot(p, p).mul(4).toVar()
    const softDot = smoothstep(0, 1, r).oneMinus()
    const core = smoothstep(0, 0.2, r).oneMinus()
    return vec4(vec3(0.48, 0.91, 1), softDot.mul(0.12).add(core.mul(0.05)).mul(shown).mul(0.8))
  })()
  return material
}

function MarineSnow({ count, box, blurred = false }) {
  const geometry = useMemo(() => createSnowGeometry(count, box), [count, box])
  const material = useMemo(() => createSnowMaterial(box, blurred), [box, blurred])
  useEffect(() => () => { geometry.dispose(); material.dispose() }, [geometry, material])
  return <mesh geometry={geometry} material={material} raycast={() => null} frustumCulled={false} renderOrder={blurred ? 2 : 0} />
}

// Light shafts, only in a reserve that asks for them. The water in view is cut into a few slices
// facing the camera, each lit where the ripples above focus the sun down onto it, and added up.
// The pattern belongs to the water, not to the slices, so there is no plane to see edge-on, and
// animals stand in front of the slices behind them.
const SLICES = CEL ? [12, 30] : LITE_GPU ? [7, 13, 22, 35] : [5, 8, 12, 17, 24, 33, 45]
// Shafts are this many times longer than wide along the view's depth, which joins the slices up.
const SHAFT_STRETCH = 3.2

function createShaftGeometry() {
  const distances = new Float32Array(SLICES)
  const thickness = new Float32Array(SLICES.map((distance, i) => (distance - (SLICES[i - 1] ?? 2.5)) / 10))
  return createSpriteGeometry({ aDistance: [distances, 1], aThickness: [thickness, 1] })
}

function createShaftMaterial() {
  const strength = uniform(0)
  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false })
  material.name = 'light shafts'
  const distance = attribute('aDistance', 'float')
  // A quad that exactly fills the view at this distance.
  const ndc = positionGeometry.xy.mul(2)
  const viewX = ndc.x.add(cameraProjectionMatrix.element(2).x).div(cameraProjectionMatrix.element(0).x)
  const viewY = ndc.y.add(cameraProjectionMatrix.element(2).y).div(cameraProjectionMatrix.element(1).y)
  const view = vec4(vec3(viewX, viewY, -1).mul(distance), 1).toVar()
  material.vertexNode = cameraProjectionMatrix.mul(view)
  const world = varying(cameraWorldMatrix.mul(view).xyz)
  const fade = varying(exp(distance.mul(-0.035)).mul(attribute('aThickness', 'float')))
  // Looking up or down, the slices cut across the blades and would show them as blobs.
  const level = varying(smoothstep(0.25, 0.55, cameraWorldMatrix.element(2).y.abs()).oneMinus())

  material.colorNode = Fn(() => {
    const below = float(SURFACE_PLANE_Y).sub(world.y).toVar()
    // Back up along the sun to where this light came through the surface.
    const entry = world.xz.add(vec2(SUN_IN_WATER.x, SUN_IN_WATER.z).mul(below.div(SUN_IN_WATER.y))).toVar()
    const p = vec2(entry.x, entry.y.div(SHAFT_STRETCH))
    const broad = waveSlope(p, TIME, { tile: 47, turn: 0.4, rate: 0.17, drift: [0.12, 0.03] })
    const fine = waveSlope(p, TIME, { tile: 15, turn: 1.9, rate: 0.31, drift: [-0.06, 0.04] })
    const focus = broad.x.mul(0.72).add(fine.x.mul(CEL ? 0.25 : 0.5))
    if (CEL) {
      // Blades of light, tapering to a point as they go down.
      const from = smoothstep(0, 4, below).oneMinus().mul(0.8).add(max(below, 0).mul(0.014)).add(0.62)
      return vec4(vec3(0.05, 0.3, 0.62), crisp(focus, from, gentle.mul(2)).mul(smoothstep(12, 34, below).oneMinus()).mul(level).mul(fade).mul(strength).mul(cel.shafts))
    }
    const shaft = pow(smoothstep(0.1, 2.1, focus), 1.6)
    // They gather a little under the surface and thin out into the deep.
    const reach = smoothstep(0, 5, below).mul(exp(max(below, 0).mul(-0.075)))
    return vec4(vec3(0.06, 0.45, 0.92), shaft.mul(reach).mul(fade).mul(strength))
  })()
  return { material, strength }
}

const SHAFT_STRENGTH = 0.22

function LightShafts({ shown }) {
  const mesh = useRef(null)
  const geometry = useMemo(createShaftGeometry, [])
  const { material, strength } = useMemo(createShaftMaterial, [])
  useEffect(() => () => { geometry.dispose(); material.dispose() }, [geometry, material])
  useFrame((_, delta) => {
    // Around the loading screen the clock can jump, even backward, which must not reach the light.
    const step = THREE.MathUtils.clamp(delta, 0, 0.1)
    // They fade in, but a reserve without them must not open on the last one's.
    strength.value = shown ? THREE.MathUtils.damp(strength.value, SHAFT_STRENGTH, 1.6, step) : 0
    if (mesh.current) mesh.current.visible = strength.value > 0.002
  })
  return <mesh ref={mesh} geometry={geometry} material={material} raycast={() => null} frustumCulled={false} renderOrder={1} />
}

// The Atlas asks for no shafts by name: its camera is so near the surface that drawn ones fill the view.
export default function UnderwaterFX({ biome = 'ocean', showGodRays = !CEL }) {
  useFrame(({ clock }) => { TIME.value = clock.getElapsedTime() })
  if (biome !== 'ocean') return null

  return (
    <group>
      <LightShafts shown={showGodRays} />
      <MarineSnow count={SNOW_COUNT} box={SNOW_BOX} />
      {NEAR_COUNT > 0 && <MarineSnow count={NEAR_COUNT} box={NEAR_BOX} blurred />}
    </group>
  )
}
