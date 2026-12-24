import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import {
  Fn, cameraPosition, clamp, dot, float, fwidth, length, max, min, mix, normalize, positionWorld, reflect, smoothstep,
  sqrt, uniform, vec2, vec3, vec4,
} from 'three/tsl'
import { SURFACE_PLANE_Y } from '../utils/waterSurfaceGeometry'
import { SUN_DIRECTION } from '../utils/sun'
import { toneColor, waterColor, waterTone, waterTransmittance } from '../utils/heightFog'
import { LITE_GPU } from '../utils/lightingMode'
import { waveSlope } from '../utils/waterWaves'

// The water surface from below (docs/lighting.md). Light behaves there as it really does: looking up
// within about 49° of straight overhead you see out, the whole sky squeezed into one bright round
// window, and beyond that the surface is a mirror of the water beneath (total internal reflection).
// Ripples bend both. It is painted, though: calm ripples, in a few soft-edged tones of the water's own
// colours, under a reserve that is otherwise lit naturally.
//
// Worked out per pixel from the ripples' slope alone, on one flat quad.

// How far it goes from a smooth surface, 0, to flat tones with hard edges, 1. Jeremy chose 0.7.
const PAINT = 0.7
const soft = width => width * (1 - PAINT)

// Ripples at five sizes, the longest first, turned so that no two line up. `slope` is how steep
// each is on average: less than in a light breeze, so the tones keep broad shapes.
const LAYERS = [
  { tile: 83, turn: 0.35, rate: 0.62, slope: 0.03, drift: [0.21, 0.08] },
  { tile: 31, turn: 1.52, rate: 1.05, slope: 0.045, drift: [-0.1, 0.17] },
  { tile: 11.7, turn: 2.71, rate: 1.7, slope: 0.03, drift: [0.09, -0.12] },
  { tile: 4.3, turn: 4.03, rate: 2.7, slope: 0.026, drift: [-0.07, -0.05] },
  { tile: 1.63, turn: 5.36, rate: 4.1, slope: 0.009, drift: [0.03, 0.05] },
]
// Phones leave out the finest, which shows least.
const DRAWN_LAYERS = LITE_GPU ? LAYERS.slice(0, 4) : LAYERS
// Against real waves.
const SPEED = 0.6

const OCEAN_WATER = { sky: '#d9f1ff', sun: '#ffffff', tones: 8, light: 0.105 }

const SUN = vec3(SUN_DIRECTION.x, SUN_DIRECTION.y, SUN_DIRECTION.z)
// The sun's side across the water, for the ripples facing it.
const SUN_SIDE = [SUN_DIRECTION.x, SUN_DIRECTION.z].map(v => v / Math.hypot(SUN_DIRECTION.x, SUN_DIRECTION.z))

// The sky through the window against the colour the look gives it.
const SKY_LIGHT = 0.8

// 0 below `at`, 1 above it, with a line `width` wide between and never less than a pixel.
const edge = (value, at, width) => value.sub(at).div(max(fwidth(value), width)).add(0.5).clamp()

function createCeilingMaterial({ seed, water }) {
  const time = uniform(0)
  const offset = vec2((seed * 7.31) % 97, (seed * 3.17) % 89)
  const sky = uniform(new THREE.Color(water.sky))
  const sun = uniform(new THREE.Color(water.sun))
  const tones = uniform(water.tones)
  const light = uniform(water.light)

  const surface = Fn(() => {
    const toSurface = positionWorld.sub(cameraPosition).toVar()
    const range = length(toSurface).toVar()
    const view = toSurface.div(range).toVar()

    const p = positionWorld.xz.add(offset).toVar()
    const slope = vec2(0).toVar()
    for (const layer of DRAWN_LAYERS) {
      // Longer waves carry the shorter ones along, which also hides that the pattern repeats.
      slope.addAssign(waveSlope(p.add(slope.mul(layer.tile * 0.35)), time, layer).mul(layer.slope))
    }
    // Far off, broad ripples would crowd into thin lines, so the sea calms down toward the horizon.
    slope.mulAssign(smoothstep(35, 110, range).mul(PAINT * PAINT).oneMinus())
    // Facing down, toward the viewer.
    const n = normalize(vec3(slope.x, -1, slope.y)).toVar()

    // The mirror. Light from a rippled face near the horizon can seem to come from above the
    // surface; it has really bounced twice, so it is held just below. Not a perfect mirror: the top of
    // the water is full of light, which its ripples catch on the side turned to the sun. All of that, and
    // the water in front of it, is worked out as how light the water is, and turned into tones only once.
    const bounced = reflect(view, n).toVar()
    bounced.y.assign(min(bounced.y, -0.02))
    const caught = smoothstep(-0.12, 0.22, slope.x.mul(SUN_SIDE[0]).add(slope.y.mul(SUN_SIDE[1])))
    const lit = waterTone(vec3(view.x, max(view.y, 0.6), view.z).normalize())
    const mirrored = mix(waterTone(bounced.normalize()), lit, caught.mul(0.24).add(light))
    const left = waterTransmittance(range).toVar()
    const open = waterTone(view).toVar()
    const colour = toneColor(mix(open, mirrored, left.g), float(PAINT), tones).toVar()

    // The window: open sky where light can still get out (`sinAir2` below 1), with a rim one shade
    // down, bluer overhead, and the sun with a pale ring round it.
    const cosWater = clamp(dot(view.negate(), n), 0, 1).toVar()
    const sinAir2 = cosWater.mul(cosWater).oneMinus().mul(1.333 * 1.333).toVar()
    const cosAir = sqrt(max(sinAir2.oneMinus(), 0.004)).toVar()
    const out = normalize(view.mul(1.333).add(n.mul(cosWater.mul(1.333).sub(cosAir)))).toVar()
    const towardSun = dot(out, SUN).toVar()
    const window = mix(sky.mul(vec3(0.5, 0.72, 0.9)), sky, edge(sinAir2.negate(), -0.8, soft(0.8))).toVar()
    window.assign(mix(window, sky.mul(vec3(0.32, 0.58, 0.9)), edge(out.y, 0.6, soft(1.6))))
    window.assign(mix(window, sun.mul(1.3), edge(towardSun, 0.94, soft(0.1))))
    window.assign(mix(window, sun.mul(4), edge(towardSun, 0.985, soft(0.02))))

    // Toward the horizon it gives way to exactly the colour of the open water behind, so the surface
    // has no edge. The window has one haze, as thick as at its rim, so it stays even.
    const rim = positionWorld.y.sub(cameraPosition.y).abs().mul(1.51)
    colour.assign(mix(waterColor(view, range), colour, smoothstep(0, 0.25, left.g)))
    const seen = mix(toneColor(open, float(PAINT), tones), window.mul(SKY_LIGHT), waterTransmittance(max(range, rim)))
    return vec4(mix(colour, seen, edge(sinAir2.negate(), -0.94, soft(0.5))), 1)
  })

  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false })
  material.name = 'water ceiling'
  material.colorNode = surface()
  return { material, time }
}

// `water` is that of the reserve's look (data/lightingLooks.js); the water's own colour and
// thickness come from the scene. Without one it is open ocean.
export default function WaterCeiling({ seed = 0, water = OCEAN_WATER }) {
  const mesh = useRef(null)
  const ceiling = useMemo(() => createCeilingMaterial({ seed, water }), [seed, water])
  useEffect(() => () => ceiling.material.dispose(), [ceiling])

  useFrame(({ clock, camera }) => {
    ceiling.time.value = clock.getElapsedTime() * SPEED
    // Always centred on the camera, so its edge is never in reach; the ripples are placed by
    // world position and don't move with it.
    mesh.current?.position.set(camera.position.x, SURFACE_PLANE_Y, camera.position.z)
  })

  return (
    <mesh ref={mesh} rotation={[-Math.PI / 2, 0, 0]} material={ceiling.material} raycast={() => null} frustumCulled={false} renderOrder={-1}>
      <planeGeometry args={[360, 360]} />
    </mesh>
  )
}
