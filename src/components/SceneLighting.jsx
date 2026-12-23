import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { Fn, If, float, floor, mix, property, reference, renderGroup, texture, uniform, vec2, vec3 } from 'three/tsl'
import { CEL, cel, wearSettings } from '../lighting/cel'
import { crisp, softTones, useCelLights } from '../lighting/celLight'
import { redraws } from '../lighting/quality'
import { celCaustics, sunCaustics } from '../utils/caustics'
import { sunThroughWater, waterBackgroundNode, waterFogNode, waterFor } from '../utils/heightFog'
import { LITE_GPU } from '../utils/lightingMode'
import { SUN_DIRECTION } from '../utils/sun'

// Baseline lighting (docs/lighting.md): a painted environment, ACES tone mapping, a key light and
// the water as a medium. A reserve adds its look (data/lightingLooks.js), which trades the fill
// lights below for a sun with real shadows and caustics. New tanks should add a look and tune from
// there rather than replacing the lighting model.
const PALETTES = {
  ocean: {
    envTop: '#6cb4f5',
    envHorizon: '#0e55b0',
    hemiSky: '#6fb4ff',
    hemiGround: '#020a1c',
    key: '#8cc4ff',
    fill: '#1257b0',
    density: 0.032,
    exposure: 1.04,
    // The water behind everything (utils/heightFog.js): cobalt, nearly pure blue, deep below and
    // luminous toward the surface.
    heightFog: { low: '#031a48', mid: '#0a3f94', high: '#2f86dd', yLow: -22, yHigh: 22, reach: 30 },
  },
  'tropical-river': {
    envTop: '#d3ffd0',
    envHorizon: '#2d8a5c',
    fog: '#0a2818',
    hemiSky: '#d5ffc1',
    hemiGround: '#031207',
    key: '#d8ffb0',
    fill: '#287e4f',
    density: 0.052,
    exposure: 1.03,
  },
  lake: {
    envTop: '#b8e6ff',
    envHorizon: '#2d6f72',
    fog: '#071d21',
    hemiSky: '#c3edff',
    hemiGround: '#051013',
    key: '#c7f1ff',
    fill: '#2a7276',
    density: 0.034,
    exposure: 1.04,
  },
}

// The world as wet skin and rock reflect it, and the soft light it gives from all round: overhead
// the bright round window of sky (everything above the surface, squeezed into 49° about straight
// up), and below that the water's own colour. Kept as real light values, not a picture, so the
// window can be many times brighter than the water. `scene.environment` filters it by roughness.
const ENV_WIDTH = 256
const ENV_HEIGHT = 128
const WINDOW_EDGE = Math.cos(Math.asin(1 / 1.333))

function createEnvironment() {
  const data = new Uint16Array(ENV_WIDTH * ENV_HEIGHT * 4)
  const map = new THREE.DataTexture(data, ENV_WIDTH, ENV_HEIGHT, THREE.RGBAFormat, THREE.HalfFloatType)
  map.name = 'water-environment'
  map.mapping = THREE.EquirectangularReflectionMapping
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearFilter
  return map
}

// The painted environment's colour toward a height: `skyAt(up, color)`, `up` the sine of its angle.
function environmentPainter(water, { sky, skyLight, floor: bed }) {
  const window_ = new THREE.Color(sky).multiplyScalar(skyLight)
  const bounce = new THREE.Color(bed ?? '#000000')
  const upper = new THREE.Color()
  const { smoothstep } = THREE.MathUtils
  return (up, color) => {
    const t = smoothstep(up, -0.75, 0.55)
    color.lerpColors(water.low, water.mid, t)
    upper.lerpColors(water.mid, water.high, t)
    color.lerp(upper, t).lerp(bounce, bed ? smoothstep(-up, 0.05, 0.6) : 0)
    color.lerp(window_, smoothstep(up, WINDOW_EDGE - 0.08, WINDOW_EDGE + 0.08))
  }
}

function paintEnvironment(map, skyAt) {
  const { data } = map.image
  const color = new THREE.Color()
  const half = THREE.DataUtils.toHalfFloat
  // The first row looks straight down, the last straight up.
  for (let row = 0; row < ENV_HEIGHT; row += 1) {
    const up = Math.sin(((row + 0.5) / ENV_HEIGHT - 0.5) * Math.PI)
    skyAt(up, color)
    const pixel = [half(color.r), half(color.g), half(color.b), half(1)]
    for (let column = 0; column < ENV_WIDTH; column += 1) data.set(pixel, (row * ENV_WIDTH + column) * 4)
  }
  map.needsUpdate = true
  map.needsPMREMUpdate = true
}

// The cel look tells shadows apart by how far up their thrower is (cel.shadowHigh): scattered light fills in
// those of a school high over the sand, while an animal close to it keeps a dark one. softShadow then
// gives the near throwers' shadow alone, and leaves here the sun that the high ones let by.
const farLight = property('float', 'farLight')
// Where the shadow map begins and ends, WU from the sun.
const SHADOW_DEPTH = [10, 230]
const FEW_READS = LITE_GPU && !CEL

// How the shadow map is read: a smooth tent over neighbouring texels, so an edge is soft and holds
// still. (three's own filter scatters five reads by screen position, which leaves grain.)
// 9 hardware-filtered reads span 5 texels; phones take 4 over 3, but not in the cel look, whose clean cut
// would show the texels as teeth.
const softShadow = /*@__PURE__*/ Fn(({ depthTexture, shadowCoord, shadow }) => {
  const size = reference('mapSize', 'vec2', shadow).setGroup(renderGroup)
  const at = shadowCoord.xy.mul(size).toVar()
  const corner = floor(at.add(0.5)).toVar()
  const s = at.add(0.5).sub(corner).toVar()
  const origin = corner.sub(0.5).toVar()
  const [weights, offsets, total] = FEW_READS
    ? [[s.mul(-2).add(3), s.mul(2).add(1)], w => [s.oneMinus().add(1).div(w[0]).sub(1), s.div(w[1]).add(1)], 16]
    : [[s.mul(-3).add(4), vec2(7), s.mul(3).add(1)], w => [s.mul(-2).add(3).div(w[0]).sub(2), s.add(3).div(7), s.div(w[2]).add(2)], 144]
  const w = weights.map(weight => weight.toVar())
  const o = offsets(w).map(offset => offset.toVar())
  const lightAt = z => {
    let sum = float(0)
    for (let j = 0; j < w.length; j += 1) {
      for (let i = 0; i < w.length; i += 1) {
        const lit = texture(depthTexture, origin.add(vec2(o[i].x, o[j].y)).div(size)).compare(z)
        sum = sum.add(lit.mul(w[i].x).mul(w[j].y))
      }
    }
    return sum.div(total)
  }
  if (!CEL) return lightAt(shadowCoord.z)
  const light = lightAt(shadowCoord.z).toVar()
  If(cel.shadowHigh.lessThan(SHADOW_DEPTH[1]), () => {
    farLight.assign(lightAt(shadowCoord.z.sub(cel.shadowHigh.div(SHADOW_DEPTH[1] - SHADOW_DEPTH[0]))))
    light.addAssign(farLight.oneMinus())
  })
  return light
})

// The sun with real shadows, stood off far enough that its shadow camera covers the reserve's
// visible middle. The map belongs to the reserve and never follows the camera, so shadows hold
// still. It is redrawn as often as the quality step says (lighting/quality.js).
const SUN_DISTANCE = 110
const SHADOW_MAP_SIZE = LITE_GPU ? 1024 : 2048
// WU off a surface at which its shadow is read in the cel look, so that a rock lit from the side does
// not shade itself in teeth along a clean edge.
const CLEAN_BIAS = 0.3

// The cel look's lamp where there is no such sun.
const LAMP = 5

function ShadowSun({ color, intensity, shadow, caustics }) {
  const scene = useThree(state => state.scene)
  // A light's `colorNode` stands in for its colour and intensity, so they come in as one uniform.
  // The net's settings are part of the light's shader: another net is another light.
  const sun = useMemo(() => {
    const light = new THREE.DirectionalLight()
    const strength = uniform(new THREE.Color()).setGroup(renderGroup)
      .onRenderUpdate((frame, self) => { self.value.copy(light.color).multiplyScalar(light.intensity) })
    if (CEL) {
      // Kept apart for the cel model (lighting/celLight.js), which gives the bare shadow a crisp edge.
      light.colorNode = Fn(() => {
        farLight.assign(1)
        return vec3(1)
      })()
      const pale = mix(cel.shadowPale, 1, crisp(farLight, cel.shadowEdge))
      light.userData.cel = { colour: strength.mul(sunThroughWater).mul(pale), caustics: celCaustics(caustics) }
    } else light.colorNode = strength.mul(sunCaustics(caustics)).mul(sunThroughWater)
    light.castShadow = true
    light.shadow.filterNode = softShadow
    light.shadow.autoUpdate = false
    light.shadow.mapSize.setScalar(SHADOW_MAP_SIZE)
    return light
  }, [caustics])

  useEffect(() => {
    sun.color.set(color)
    sun.intensity = intensity
  }, [sun, color, intensity])

  useEffect(() => {
    const { center, halfSize } = shadow
    sun.target.position.set(...center)
    sun.position.copy(SUN_DIRECTION).multiplyScalar(SUN_DISTANCE).add(sun.target.position)
    const { camera } = sun.shadow
    Object.assign(camera, { left: -halfSize, right: halfSize, top: halfSize, bottom: -halfSize, near: SHADOW_DEPTH[0], far: SHADOW_DEPTH[1] })
    camera.updateProjectionMatrix()
    Object.assign(sun.shadow, { intensity: CEL ? 1 : shadow.intensity, bias: -0.0006, normalBias: CEL ? CLEAN_BIAS : 0.09, needsUpdate: true })
  }, [sun, shadow])

  useEffect(() => {
    scene.add(sun, sun.target)
    return () => {
      scene.remove(sun, sun.target)
      sun.dispose()
    }
  }, [scene, sun])

  useFrame(() => {
    if (redraws.frame % redraws.shadowEvery === 0) sun.shadow.needsUpdate = true
  })
  return null
}

export default function SceneLighting({ biome = 'ocean', paletteOverrides = null, caustics = null }) {
  const { scene, gl } = useThree()
  useCelLights(gl)
  // Every frame, since another 3D view may have put on its own.
  useFrame(() => { wearSettings(paletteOverrides?.settings) })
  const palette = useMemo(
    () => ({ ...(PALETTES[biome] ?? PALETTES.ocean), ...(paletteOverrides ?? {}) }),
    [biome, paletteOverrides],
  )
  // One map, repainted for each reserve, so changing reserves rebuilds no materials.
  const environment = useMemo(createEnvironment, [])
  useEffect(() => () => environment.dispose(), [environment])

  useEffect(() => {
    const previous = {
      environment: scene.environment, environmentIntensity: scene.environmentIntensity,
      fogNode: scene.fogNode, backgroundNode: scene.backgroundNode, water: scene.userData.water, softLight: scene.userData.softLight,
      toneMapping: gl.toneMapping, exposure: gl.toneMappingExposure,
    }
    const water = waterFor(palette)
    const skyAt = environmentPainter(water, palette.env ?? { sky: palette.envTop, skyLight: 0.7 })
    paintEnvironment(environment, skyAt)
    if (CEL) {
      wearSettings(palette.settings)
      scene.userData.softLight = softTones(skyAt, new THREE.Color(palette.key).multiplyScalar(palette.shadow ? palette.sunIntensity : LAMP))
    }
    scene.environment = environment
    scene.environmentIntensity = palette.env?.intensity ?? 1
    scene.userData.water = water
    scene.fogNode = waterFogNode
    scene.backgroundNode = waterBackgroundNode
    gl.toneMapping = THREE.ACESFilmicToneMapping
    gl.toneMappingExposure = palette.exposure

    return () => {
      scene.environment = previous.environment
      scene.environmentIntensity = previous.environmentIntensity
      scene.fogNode = previous.fogNode
      scene.backgroundNode = previous.backgroundNode
      scene.userData.water = previous.water
      scene.userData.softLight = previous.softLight
      gl.toneMapping = previous.toneMapping
      gl.toneMappingExposure = previous.exposure
    }
  }, [environment, gl, palette, scene])

  // The sun and the painted environment light a reserve between them; without a look, the older
  // set of lights, which flatters a single animal.
  if (palette.shadow) return <ShadowSun color={palette.key} intensity={palette.sunIntensity} shadow={palette.shadow} caustics={caustics} />
  // One lamp makes clean bands; the environment's three tones do for the rest.
  if (CEL) return <directionalLight position={[-8, 12, 8]} intensity={LAMP} color={palette.key} />
  const river = biome === 'tropical-river'
  return (
    <>
      <hemisphereLight args={[palette.hemiSky, palette.hemiGround, river ? 1.55 : 1.1]} />
      <directionalLight position={[-8, 12, 8]} intensity={river ? 1.9 : 1.65} color={palette.key} />
      <directionalLight position={[7, -2, 5]} intensity={0.55} color={palette.fill} />
      <pointLight position={[0, 4, 6]} intensity={0.7} distance={26} decay={1.7} color={palette.envHorizon} />
    </>
  )
}
