import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import {
  Fn, cameraPosition, clamp, dFdx, dFdy, dot, float, length, max, min, mix, normalize, pow,
  positionWorld, reflect, smoothstep, sqrt, texture, uniform, vec2, vec3, vec4,
} from 'three/tsl'
import { SURFACE_PLANE_Y } from '../utils/waterSurfaceGeometry'
import { SUN_DIRECTION } from '../utils/sun'
import { smoothTransmittance, toneColor, waterColor, waterTone, waterTransmittance } from '../utils/heightFog'
import { CEL, cel, gentle } from '../lighting/cel.js'
import { crisp } from '../lighting/celLight.js'
import { LITE_GPU } from '../utils/lightingMode'
import { WAVE_ANISOTROPY, waveLength, waveSlope } from '../utils/waterWaves'
import { createWaterMirror } from '../utils/waterMirror'

// The water surface from below (docs/lighting.md), as light really behaves there. Looking up within
// about 49° of straight overhead you see out: the whole sky squeezed into one bright round window.
// Beyond that the surface is a mirror of the water beneath (total internal reflection). Ripples
// bend both, so the window's rim breaks into moving flashes and the sun into glitter.
//
// Worked out per pixel from the ripples' slope alone, on one flat quad. The mirror shows the water's
// own colour (utils/heightFog.js) and, on strong graphics cards, the reef and the larger animals
// (utils/waterMirror.js).

// Ripples at five sizes, the longest first, turned so that no two line up. `slope` is how steep
// each is on average; together they come to a light breeze.
const LAYERS = [
  { tile: 83, turn: 0.35, rate: 0.62, slope: 0.036, drift: [0.21, 0.08] },
  { tile: 31, turn: 1.52, rate: 1.05, slope: 0.056, drift: [-0.1, 0.17] },
  { tile: 11.7, turn: 2.71, rate: 1.7, slope: 0.058, drift: [0.09, -0.12] },
  { tile: 4.3, turn: 4.03, rate: 2.7, slope: 0.05, drift: [-0.07, -0.05] },
  { tile: 1.63, turn: 5.36, rate: 4.1, slope: 0.018, drift: [0.03, 0.05] },
]
// Phones leave out the longest and the finest, which show least.
const DRAWN_LAYERS = LITE_GPU ? LAYERS.slice(1, 4) : LAYERS

const OCEAN_WATER = { sky: '#d9f1ff', sun: '#ffffff' }

// Light through the window against the colour the look gives it: open sky is far brighter than
// lit water, and the sun brighter still, which is what bloom picks up.
const SKY_LIGHT = 1.05
const SUN_DISC = 60

// The sun's side across the water, for the ripples facing it.
const SUN_SIDE = [SUN_DIRECTION.x, SUN_DIRECTION.z].map(v => v / Math.hypot(SUN_DIRECTION.x, SUN_DIRECTION.z))

// How far beyond the surface a mirrored thing is taken to be when ripples shift its image, WU.
const MIRROR_DEPTH = 9

// The reflection is a drawing of the scene, so it waits until every animal has moved, however late it
// was added, and comes just before LightingPipeline.jsx draws the frame. (A turn above 0 stops r3f from
// drawing by itself, which the Atlas relies on, so only a ceiling with a reflection takes one.)
const MIRROR_TURN = 0.5

// The sky as the window shows it: pale toward the horizon, bluer overhead, a few soft clouds, and
// the sun. `roughness` is the spread of the ripples too fine to draw: they smear the sun's image
// wider and dimmer by the same measure.
const skyLight = Fn(([direction, sky, sun, roughness, time]) => {
  const height = max(direction.y, 0.02).toVar()
  const clear = mix(sky, sky.mul(vec3(0.24, 0.5, 0.86)), smoothstep(0, 0.7, height))
  const over = direction.xz.div(height.add(0.25))
  const cloud = waveSlope(over, time, { tile: 5, turn: 0.8, rate: 0, drift: [0.004, 0.002] })
  const cover = smoothstep(-0.4, 2.4, cloud.x.add(cloud.y.mul(0.5)))
  const towardSun = max(dot(direction, vec3(SUN_DIRECTION.x, SUN_DIRECTION.y, SUN_DIRECTION.z)), 0).toVar()
  const spread = roughness.mul(1400).add(1).toVar()
  const disc = pow(towardSun, float(2600).div(spread)).mul(SUN_DISC).div(spread)
  const glare = pow(towardSun, 90).mul(0.9).add(pow(towardSun, 9).mul(0.22))
  return mix(clear, sky, cover.mul(0.7)).mul(SKY_LIGHT).add(sun.mul(disc.add(glare)))
})

// The cel look's surface (lighting/cel.js): the same water in fewer tones. At full strength only the two broad
// ripples are left, with these slopes times cel.ripples; below it the fine ones soon come back.
const BROAD = cel.strength.mul(cel.strength)
const BROAD_SLOPES = [0.05, 0.075]
const CEL_LAYERS = LITE_GPU ? LAYERS.slice(0, 4) : LAYERS

// How far (cosine) the sun's disc and the glare round it reach in the sky.
const CEL_SUN = [0.985, 0.94]

const celSurface = ({ time, offset, sky, sun }) => Fn(() => {
  const toSurface = positionWorld.sub(cameraPosition).toVar()
  const range = length(toSurface).toVar()
  const view = toSurface.div(range).toVar()
  const p = positionWorld.xz.add(offset).toVar()
  const slope = vec2(0).toVar()
  CEL_LAYERS.forEach((layer, i) => {
    const steep = mix(layer.slope, cel.ripples.mul(BROAD_SLOPES[i] ?? 0), BROAD)
    slope.addAssign(waveSlope(p.add(slope.mul(layer.tile * 0.35)), time.mul(cel.rippleSpeed), layer).mul(steep))
  })
  // Far off, broad ripples would crowd into thin lines, so the sea calms down toward the horizon.
  slope.mulAssign(smoothstep(35, 110, range).mul(BROAD).oneMinus())
  const n = normalize(vec3(slope.x, -1, slope.y)).toVar()

  // The mirror, the light its ripples catch, and the haze in front of it are all worked out as how
  // light the water is, and turned into tones only once: the open water's own tones, which it meets at
  // the horizon without an edge.
  const bounced = reflect(view, n).toVar()
  bounced.y.assign(min(bounced.y, -0.02))
  const caught = smoothstep(-0.12, 0.22, slope.x.mul(SUN_SIDE[0]).add(slope.y.mul(SUN_SIDE[1])))
  const lit = waterTone(vec3(view.x, max(view.y, 0.6), view.z).normalize(), 1)
  const tone = mix(waterTone(bounced.normalize(), 1), lit, caught.mul(mix(0.32, cel.surfaceLight, cel.strength)).add(cel.surfaceBase.mul(cel.strength)))
  const behind = waterTone(view, 1).toVar()
  const colour = toneColor(mix(behind, tone, smoothTransmittance(range).g), 0).toVar()

  // The window: open sky where light can still get out, with a rim one shade down.
  const cosWater = clamp(dot(view.negate(), n), 0, 1).toVar()
  const sinAir2 = cosWater.mul(cosWater).oneMinus().mul(1.333 * 1.333).toVar()
  const cosAir = sqrt(max(sinAir2.oneMinus(), 0.004)).toVar()
  const out = normalize(view.mul(1.333).add(n.mul(cosWater.mul(1.333).sub(cosAir)))).toVar()
  const towardSun = dot(out, vec3(SUN_DIRECTION.x, SUN_DIRECTION.y, SUN_DIRECTION.z)).toVar()
  const window = mix(sky.mul(vec3(0.5, 0.72, 0.9)), sky, crisp(sinAir2.negate(), -0.8, gentle.mul(0.8))).toVar()
  window.assign(mix(window, sky.mul(vec3(0.32, 0.58, 0.9)), crisp(out.y, 0.6, gentle.mul(1.6))))
  window.assign(mix(window, sun.mul(1.3), crisp(towardSun, CEL_SUN[1], gentle.mul(0.1))))
  window.assign(mix(window, sun.mul(4), crisp(towardSun, CEL_SUN[0], gentle.mul(0.02))))
  // One haze for the whole window, as thick as at its rim, so it stays even.
  const rim = positionWorld.y.sub(cameraPosition.y).abs().mul(1.51)
  const seen = mix(toneColor(behind, 0), window.mul(cel.windowLight), smoothTransmittance(max(range, rim)))
  colour.assign(mix(colour, seen, crisp(sinAir2.negate(), -0.94, gentle.mul(0.5))))
  return vec4(colour, 1)
})

function createCeilingMaterial({ seed, water, mirror }) {
  const time = uniform(0)
  const offset = vec2((seed * 7.31) % 97, (seed * 3.17) % 89)
  const sky = uniform(new THREE.Color(water.sky))
  const sun = uniform(new THREE.Color(water.sun))

  const surface = Fn(() => {
    const toSurface = positionWorld.sub(cameraPosition).toVar()
    const range = length(toSurface).toVar()
    const view = toSurface.div(range).toVar()

    const p = positionWorld.xz.add(offset).toVar()
    // How much water one pixel covers, across and along the view. The texture's own filtering
    // drops the waves too fine for that; what it drops still roughens the water, so it is added
    // up here and blurs the window's rim and the sun instead.
    const across = length(dFdx(p)).toVar()
    const along = length(dFdy(p)).toVar()
    const footprint = max(min(across, along), max(across, along).div(WAVE_ANISOTROPY)).toVar()
    const slope = vec2(0).toVar()
    const roughness = float(0).toVar()
    for (const layer of DRAWN_LAYERS) {
      // Longer waves carry the shorter ones along, which also hides that the pattern repeats.
      slope.addAssign(waveSlope(p.add(slope.mul(layer.tile * 0.35)), time, layer).mul(layer.slope))
      const lost = smoothstep(0.12, 0.55, footprint.div(waveLength(layer.tile)))
      roughness.addAssign(lost.mul(layer.slope * layer.slope))
    }
    // Facing down, toward the viewer.
    const n = normalize(vec3(slope.x, -1, slope.y)).toVar()

    // The mirror. Light from a rippled face near the horizon can seem to come from above the
    // surface; it has really bounced twice, so it is held just below.
    const bounced = reflect(view, n).toVar()
    bounced.y.assign(min(bounced.y, -0.02))
    const colour = waterColor(bounced, float(1e4)).toVar()
    const left = waterTransmittance(range).toVar()
    if (mirror) {
      const seen = mirror.viewProjection.mul(vec4(positionWorld.add(normalize(bounced).mul(MIRROR_DEPTH)), 1)).toVar()
      // Past the picture's edge it is repeated the other way round, which the ripples hide.
      const uv = clamp(seen.xy.div(max(seen.w, 0.001)).mul(vec2(0.5, -0.5)).add(0.5), -1, 2)
      const image = texture(mirror.texture, uv).mul(mirror.amount).toVar()
      // The picture already holds the haze of the whole way there. The haze as far as the surface
      // is laid on again below, so it is taken off first.
      const animals = image.rgb.sub(colour.mul(image.a)).div(max(left, 0.3))
      colour.assign(max(colour.add(animals), 0))
    }

    // Not a perfect mirror: the top of the water is full of light, which its ripples catch on the
    // side turned to the sun.
    const caught = smoothstep(-0.1, 0.26, slope.x.mul(SUN_SIDE[0]).add(slope.y.mul(SUN_SIDE[1])))
    colour.assign(mix(colour, waterColor(vec3(view.x, max(view.y, 0.6), view.z).normalize(), float(1e4)), caught.mul(0.42).add(0.06)))

    // The window: refraction out through the surface, and how much of the light gets through.
    const cosWater = clamp(dot(view.negate(), n), 0, 1).toVar()
    const sinAir2 = cosWater.mul(cosWater).oneMinus().mul(1.333 * 1.333).toVar()
    const cosAir = sqrt(max(sinAir2.oneMinus(), 0.004)).toVar()
    const rs = cosWater.mul(1.333).sub(cosAir).div(cosWater.mul(1.333).add(cosAir))
    const rp = cosAir.mul(1.333).sub(cosWater).div(cosAir.mul(1.333).add(cosWater))
    const passed = clamp(rs.mul(rs).add(rp.mul(rp)).mul(0.5), 0, 1).oneMinus()
    // Past the critical angle all the light turns back; the finest ripples blur that edge.
    const blur = sqrt(roughness).mul(1.9).add(0.11).toVar()
    const open = smoothstep(float(1).sub(blur.mul(1.6)), blur.mul(0.6).add(1), sinAir2).oneMinus()

    const out = normalize(view.mul(1.333).add(n.mul(cosWater.mul(1.333).sub(cosAir))))
    colour.assign(mix(colour, skyLight(out, sky, sun, roughness, time), open.mul(passed)))

    // The water between here and the surface. Toward the horizon that is all there is, in exactly
    // the colour of the open water behind, so the surface has no edge.
    return vec4(colour.mul(left).add(waterColor(view, range).mul(left.oneMinus())), 1)
  })

  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false })
  material.name = 'water ceiling'
  material.colorNode = CEL ? celSurface({ time, offset, sky, sun })() : surface()
  return { material, time }
}

// `water` is the sky and sun of the reserve's look (data/lightingLooks.js); the water's own colour and
// thickness come from the scene. Without one it is open ocean, and the mirror stays empty (the
// Atlas, whose single model never nears the surface), as it does on phones.
export default function WaterCeiling({ seed = 0, water = OCEAN_WATER, reflections = water !== OCEAN_WATER }) {
  const scene = useThree(state => state.scene)
  const gl = useThree(state => state.gl)
  const mesh = useRef(null)
  const mirror = useMemo(() => (reflections && !LITE_GPU && !CEL ? createWaterMirror(SURFACE_PLANE_Y) : null), [reflections])
  useEffect(() => () => mirror?.dispose(), [mirror])
  const ceiling = useMemo(() => createCeilingMaterial({ seed, water, mirror }), [seed, water, mirror])
  useEffect(() => () => ceiling.material.dispose(), [ceiling])

  useFrame(({ clock, camera }) => {
    ceiling.time.value = clock.getElapsedTime()
    // Always centred on the camera, so its edge is never in reach; the ripples are placed by
    // world position and don't move with it.
    mesh.current?.position.set(camera.position.x, SURFACE_PLANE_Y, camera.position.z)
    mirror?.update(gl, scene, camera)
  }, mirror ? MIRROR_TURN : 0)

  return (
    <mesh ref={mesh} rotation={[-Math.PI / 2, 0, 0]} material={ceiling.material} raycast={() => null} frustumCulled={false} renderOrder={-1}>
      <planeGeometry args={[360, 360]} />
    </mesh>
  )
}
