import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import { Fn, attribute, cameraPosition, dot, float, fwidth, length, max, modelViewMatrix, modelWorldMatrix, normalize, pow, smoothstep, varying, vec2, vec3, vec4 } from 'three/tsl'
import { createSpriteGeometry, spriteCorner, spriteVertex } from '../utils/spriteQuads'
import { SUN_IN_WATER } from '../utils/waterWaves'
import { CEL, cel, gentle } from '../lighting/cel.js'
import { crisp } from '../lighting/celLight.js'

const BUBBLE_COUNT = 24
const SPREAD_X = 18
const MIN_Y = -7.5
const MAX_Y = 5
const SPREAD_Z = 7
const MIN_LIFETIME = 2.1
const MAX_LIFETIME = 3.8

function createBubbleMaterial({ depthTest, opacityScale, sizeScale }) {
  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, depthTest, blending: THREE.AdditiveBlending, fog: false })
  material.name = 'bubbles'
  const centre = attribute('aCentre', 'vec3')
  const life = attribute('aLifeScale', 'float')
  const away = modelViewMatrix.mul(vec4(centre, 1)).z.negate()
  material.vertexNode = spriteVertex(centre, attribute('aBaseSize', 'float').mul(sizeScale).mul(life).mul(float(42).div(max(1, away))))

  const world = modelWorldMatrix.mul(vec4(centre, 1)).xyz
  // Brightest with the sun behind it; a bubble right at the lens fades instead of filling the view.
  const sunBehind = pow(max(dot(normalize(world.sub(cameraPosition)), vec3(SUN_IN_WATER.x, SUN_IN_WATER.y, SUN_IN_WATER.z)), 0), 3)
  const light = varying(smoothstep(0, 0.18, life).mul(sunBehind.mul(1.8).add(1)).mul(smoothstep(0.3, 1.4, away)))

  material.colorNode = Fn(() => {
    const uv = varying(spriteCorner).toVar()
    const dist = length(uv).toVar()
    if (CEL) {
      // A drawn bubble: a thin ring and one round highlight.
      // One too small to show its ring is a plain disc.
      const tiny = smoothstep(0.05, 0.1, fwidth(dist))
      const soft = gentle.mul(0.12)
      const ring = crisp(dist.negate(), -0.44, soft).mul(max(crisp(dist, 0.33, soft), tiny))
      const dot = crisp(length(uv.sub(vec2(-0.13, 0.13))).negate(), -0.09, soft)
      return vec4(vec3(0.5, 0.86, 1), max(ring.mul(0.6), dot.mul(tiny.oneMinus())).mul(light.min(1)).mul(cel.bubbles).mul(opacityScale))
    }
    dist.greaterThan(0.5).discard()
    const shell = smoothstep(0.34, 0.5, dist).oneMinus()
    const rim = smoothstep(0.34, 0.48, dist).mul(0.45).mul(smoothstep(0.47, 0.5, dist).oneMinus())
    const highlight = smoothstep(0, 0.13, length(uv.sub(vec2(-0.16, 0.15)))).oneMinus().mul(0.55)
    const alpha = shell.mul(0.18).add(rim).add(highlight).mul(light).mul(0.27 * opacityScale)
    return vec4(vec3(0.5, 0.86, 1), alpha)
  })()
  return material
}

function randomRange(min, max) {
  return min + Math.random() * (max - min)
}

function lifeCurve(age01) {
  // Requested curve: 5y = ln(-x + 1) + 4, with x as normalized lifetime.
  // Clamp x before 1.0 so the logarithmic tail fades out cleanly instead of going -Infinity.
  const x = Math.min(age01, 0.982)
  return Math.max(0, (Math.log(1 - x) + 4) / 5)
}

function respawn(index, positions, baseSizes, lifeScales, ages, lifetimes, velocities, bounds, initial = false) {
  const { maxY, minY, spreadX, spreadZ } = bounds
  const j = index * 3
  positions[j] = randomRange(-spreadX / 2, spreadX / 2)
  positions[j + 1] = initial ? randomRange(minY, maxY) : minY + randomRange(-0.25, 0.18)
  positions[j + 2] = randomRange(-spreadZ / 2, spreadZ / 2)
  baseSizes[index] = randomRange(1.2, 2.6)
  lifetimes[index] = randomRange(MIN_LIFETIME, MAX_LIFETIME)
  ages[index] = initial ? randomRange(0, lifetimes[index] * 0.82) : 0
  lifeScales[index] = initial ? lifeCurve(ages[index] / lifetimes[index]) : 0
  velocities[index] = randomRange(0.85, 1.85)
}

export default function OceanBubbles({ count = BUBBLE_COUNT, depthTest = true, maxY = MAX_Y, minY = MIN_Y, opacityScale = 1, renderOrder = 0, sizeScale = 1, spreadX = SPREAD_X, spreadZ = SPREAD_Z }) {
  const state = useRef(null)

  const geometry = useMemo(() => {
    const bounds = { maxY, minY, spreadX, spreadZ }
    const positions = new Float32Array(count * 3)
    const baseSizes = new Float32Array(count)
    const lifeScales = new Float32Array(count)
    const ages = new Float32Array(count)
    const lifetimes = new Float32Array(count)
    const velocities = new Float32Array(count)

    for (let i = 0; i < count; i += 1) {
      respawn(i, positions, baseSizes, lifeScales, ages, lifetimes, velocities, bounds, true)
    }

    state.current = { ages, bounds, lifetimes, velocities }
    return createSpriteGeometry({ aCentre: [positions, 3], aBaseSize: [baseSizes, 1], aLifeScale: [lifeScales, 1] }, THREE.DynamicDrawUsage)
  }, [count, maxY, minY, spreadX, spreadZ])
  useEffect(() => () => geometry.dispose(), [geometry])
  const material = useMemo(() => createBubbleMaterial({ depthTest, opacityScale, sizeScale }), [depthTest, opacityScale, sizeScale])
  useEffect(() => () => material.dispose(), [material])

  useFrame(({ clock }, elapsed) => {
    if (!state.current) return
    // Around the loading screen the clock can jump, even backward.
    const delta = THREE.MathUtils.clamp(elapsed, 0, 0.1)

    const { aCentre, aBaseSize, aLifeScale } = geometry.attributes
    const pos = aCentre.array
    const lifeScales = aLifeScale.array
    const { ages, bounds, lifetimes, velocities } = state.current
    const t = clock.getElapsedTime()

    for (let i = 0; i < count; i += 1) {
      ages[i] += delta

      if (ages[i] < 0) {
        lifeScales[i] = 0
        continue
      }

      const normalizedAge = ages[i] / lifetimes[i]
      if (normalizedAge >= 1 || pos[i * 3 + 1] > bounds.maxY) {
        respawn(i, pos, aBaseSize.array, lifeScales, ages, lifetimes, velocities, bounds)
        aBaseSize.needsUpdate = true
        continue
      }

      const j = i * 3
      pos[j + 1] += velocities[i] * delta
      pos[j] += Math.sin(t * 0.7 + i * 1.71) * delta * 0.045
      pos[j + 2] += Math.cos(t * 0.5 + i * 2.13) * delta * 0.035
      lifeScales[i] = lifeCurve(normalizedAge)
    }

    aCentre.needsUpdate = true
    aLifeScale.needsUpdate = true
  })

  return <mesh geometry={geometry} material={material} raycast={() => null} frustumCulled={false} renderOrder={renderOrder} />
}
