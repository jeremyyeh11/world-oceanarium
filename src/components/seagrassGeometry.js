import * as THREE from 'three'
import { MeshStandardNodeMaterial } from 'three/webgpu'
import { attribute, color, mix, normalLocal, positionGeometry, positionLocal, sin, texture, transformNormalToView, vec2, vec3 } from 'three/tsl'
import { sandHeight, seededRandom } from '../data/landscapes.js'
import { CEL, cel, gentle } from '../lighting/cel.js'
import { DrawnNodeMaterial, crisp } from '../lighting/celLight.js'

// Scenery only: thin ribbon leaves, not a stocked species or a solid fish obstacle.
// Every chunk shares one segmented plane and one material. Only the sway clock changes per frame.
const SEGMENTS = 6
const NOISE_SIZE = 64
const PALETTE = ['#657b2d', '#778b35', '#526b28', '#879342', '#6b8238']
// The cel look draws the meadow in clumps of one tone, near those of the sand and the water, with fewer and
// broader leaves that fan out from their root. The weaker the look, the more each leaf has its own green,
// darker at the root and lighter toward the tip, and the slimmer and straighter it is.
const CLUMPS = ['#4d7446', '#688a4c']
const { value: strength } = cel.strength
const DRAWN = { more: 4 * (1 - strength), width: 1 + 1.6 * strength ** 3, fan: 0.38 * strength ** 2 }

function noiseTexture(seed) {
  const random = seededRandom(seed)
  const cells = 8
  const grid = Float32Array.from({ length: cells * cells * 2 }, () => random())
  const data = new Uint8Array(NOISE_SIZE * NOISE_SIZE * 4)
  const sample = (x, y, channel) => grid[(((y + cells) % cells) * cells + (x + cells) % cells) * 2 + channel]
  for (let y = 0; y < NOISE_SIZE; y++) {
    for (let x = 0; x < NOISE_SIZE; x++) {
      const gx = x / NOISE_SIZE * cells
      const gy = y / NOISE_SIZE * cells
      const ix = Math.floor(gx)
      const iy = Math.floor(gy)
      const tx = THREE.MathUtils.smoothstep(gx - ix, 0, 1)
      const ty = THREE.MathUtils.smoothstep(gy - iy, 0, 1)
      const offset = (y * NOISE_SIZE + x) * 4
      for (let channel = 0; channel < 2; channel++) {
        const a = THREE.MathUtils.lerp(sample(ix, iy, channel), sample(ix + 1, iy, channel), tx)
        const b = THREE.MathUtils.lerp(sample(ix, iy + 1, channel), sample(ix + 1, iy + 1, channel), tx)
        data[offset + channel] = Math.round(255 * THREE.MathUtils.lerp(a, b, ty))
      }
      data[offset + 2] = 128
      data[offset + 3] = 255
    }
  }
  const texture = new THREE.DataTexture(data, NOISE_SIZE, NOISE_SIZE, THREE.RGBAFormat)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.minFilter = texture.magFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}

function leafGeometry() {
  const geometry = new THREE.PlaneGeometry(1, 1, 1, SEGMENTS)
  geometry.translate(0, 0.5, 0)
  const position = geometry.attributes.position
  const colors = new Float32Array(position.count * 3)
  for (let i = 0; i < position.count; i++) {
    const height = position.getY(i)
    // Broad ribbon with a rounded taper, instead of a triangular lawn-grass blade.
    position.setX(i, position.getX(i) * (1 - height ** 3 * 0.97))
    // Dark where the shoots crowd each other's light, brightest toward the tip.
    const shade = 0.34 + Math.sin(height * Math.PI * 0.65) * 0.8
    colors.set([shade, shade, shade], i * 3)
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return geometry
}

function drawnGrass() {
  const material = new DrawnNodeMaterial({ side: THREE.DoubleSide })
  material.userData.isGrass = true
  const root = attribute('aLeaf', 'vec4')
  const clump = sin(root.x.mul(0.55).add(sin(root.z.mul(0.4)).mul(1.5))).add(sin(root.z.mul(0.7).add(root.x.mul(0.25))))
  material.colorNode = mix(attribute('aGreen', 'vec3'), mix(...CLUMPS.map(hex => color(hex)), crisp(clump.toVarying(), 0, gentle)), cel.strength.pow(2))
    .mul(mix(attribute('color', 'vec3').x, 1, cel.strength.pow(3)))
  // Lit mostly as the bed it stands on. A shadow creeps along the leaf as it passes, from a little above it,
  // so its neighbours throw none on it.
  material.normalNode = transformNormalToView(mix(normalLocal, vec3(0, 1, 0), mix(0.68, 1, cel.strength.pow(3)))).toVarying().normalize()
  material.receivedShadowPositionNode = root.xyz.add(vec3(0, root.w.mul(positionGeometry.y).add(1), 0)).toVarying()
  return material
}

// `aLeaf` (per leaf): its root in the world (xyz) and its height (w). By the time positionNode runs,
// positionLocal already has the leaf's instance matrix in it, so the current is added to it as is.
function grassMaterial(config, noise, time) {
  const material = CEL ? drawnGrass() : new MeshStandardNodeMaterial({
    vertexColors: true, side: THREE.DoubleSide, roughness: 0.8, metalness: 0, envMapIntensity: 0.3,
  })
  const current = new THREE.Vector2(...config.current).normalize()
  const along = vec2(current.x, current.y)
  const across = vec2(-current.y, current.x)
  const leaf = attribute('aLeaf', 'vec4')
  const height = positionGeometry.y
  const flex = height.mul(height)
  const gust = texture(noise, leaf.xz.div(22).sub(along.mul(time).mul(config.speed))).level(0).rg.mul(2).sub(1).toVar()
  const ripple = time.mul(1.65).add(leaf.xz.dot(vec2(0.47, 0.31))).sub(height.mul(3)).sin()
  const flow = along.mul(gust.r.add(0.28).add(ripple.mul(height).mul(0.12))).add(across.mul(gust.g.mul(0.35))).toVar()
  const bend = flow.mul(leaf.w).mul(flex).mul(config.bend)
  const dip = flow.length().mul(leaf.w).mul(flex).mul(height).mul(config.bend * 0.12)
  material.positionNode = positionLocal.add(vec3(bend.x, dip.negate(), bend.y))
  // Light through the thin leaf, none down among the roots.
  material.emissiveNode = color('#34451b').mul(CEL ? height.mul(0.2).mul(gentle) : height.mul(0.2))
  if (CEL) return material
  // A meadow is lit as a whole, not blade by blade: leaves shade mostly like the bed they stand on,
  // the same on both faces, with enough of their own turn left to tell them apart.
  material.normalNode = transformNormalToView(mix(normalLocal, vec3(0, 1, 0), 0.68)).toVarying().normalize()
  return material
}

function clearOfRocks(x, z, pieces) {
  for (const rock of pieces) {
    const dx = x - rock.x
    const dz = z - rock.z
    const cos = Math.cos(rock.yaw)
    const sin = Math.sin(rock.yaw)
    const localX = dx * cos - dz * sin
    const localZ = dx * sin + dz * cos
    if (Math.abs(localX) < rock.width * 0.5 + 0.5 && Math.abs(localZ) < rock.depth * 0.5 + 0.5) return false
  }
  return true
}

export function createSeagrass(landscape, rocks, time) {
  const config = landscape.seagrass
  const random = seededRandom(config.seed)
  const chunks = new Map()
  const geometry = leafGeometry()
  const texture = noiseTexture(config.seed + 1)
  const material = grassMaterial(config, texture, time)
  const dummy = new THREE.Object3D()
  const color = new THREE.Color()
  const occupied = new Set()
  for (const [cx, cz, radiusX, radiusZ] of config.patches) {
    for (let gz = cz - radiusZ; gz < cz + radiusZ; gz += config.spacing) {
      for (let gx = cx - radiusX; gx < cx + radiusX; gx += config.spacing) {
        const x = gx + (random() - 0.5) * config.spacing
        const z = gz + (random() - 0.5) * config.spacing
        const radius = Math.hypot((x - cx) / radiusX, (z - cz) / radiusZ)
        const mottling = 0.62 + Math.sin(x * 0.53 + z * 0.21) * Math.sin(z * 0.47 - x * 0.13) * 0.3
        if (random() > (1 - THREE.MathUtils.smoothstep(radius, 0.45, 1)) * mottling) continue
        const cell = `${Math.round(x / config.spacing)}:${Math.round(z / config.spacing)}`
        if (occupied.has(cell) || !clearOfRocks(x, z, rocks)) continue
        occupied.add(cell)
        const key = `${Math.floor(x / config.chunkSize)}:${Math.floor(z / config.chunkSize)}`
        if (!chunks.has(key)) chunks.set(key, [])
        const leaves = chunks.get(key)
        const shootHeight = THREE.MathUtils.lerp(...config.height, random())
        const count = 4 + Math.floor(random() * (CEL ? DRAWN.more : 4))
        for (let leaf = 0; leaf < count; leaf++) {
          const lx = x + (random() - 0.5) * 0.28
          const lz = z + (random() - 0.5) * 0.28
          leaves.push({
            x: lx, y: sandHeight(landscape, lx, lz) - 0.18, z: lz,
            height: shootHeight * (0.6 + random() * 0.4),
            width: THREE.MathUtils.lerp(...config.width, random()),
            yaw: random() * Math.PI * 2,
            lean: CEL ? (random() * 2 - 1) * DRAWN.fan : 0,
            color: PALETTE[Math.floor(random() * PALETTE.length)],
          })
        }
      }
    }
  }
  const meshes = []
  for (const [key, leaves] of chunks) {
    // The leaf's own shape is shared by every chunk; only the roots differ.
    const chunk = new THREE.BufferGeometry()
    for (const name in geometry.attributes) chunk.setAttribute(name, geometry.attributes[name])
    chunk.setIndex(geometry.index)
    const roots = new Float32Array(leaves.length * 4)
    leaves.forEach((leaf, i) => roots.set([leaf.x, leaf.y, leaf.z, leaf.height], i * 4))
    chunk.setAttribute('aLeaf', new THREE.InstancedBufferAttribute(roots, 4))
    if (CEL) chunk.setAttribute('aGreen', new THREE.InstancedBufferAttribute(new Float32Array(leaves.flatMap(leaf => color.set(leaf.color).toArray())), 3))
    const mesh = new THREE.InstancedMesh(chunk, material, leaves.length)
    mesh.name = `seagrass:${key}`
    for (let i = 0; i < leaves.length; i++) {
      const leaf = leaves[i]
      dummy.position.set(leaf.x, leaf.y, leaf.z)
      dummy.rotation.set(0, leaf.yaw, leaf.lean, 'YXZ')
      dummy.scale.set(CEL ? leaf.width * DRAWN.width : leaf.width, leaf.height, 1)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
      if (!CEL) mesh.setColorAt(i, color.set(leaf.color))
    }
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingSphere()
    // Vertex displacement is invisible to Three's culling: include the furthest tip swing.
    mesh.boundingSphere.radius += config.height[1] * config.bend * 1.8
    // Leaves are soft decoration; keep picking/follow selection on the animals behind them.
    mesh.raycast = () => {}
    // Each drawn leaf would throw a crumb of shade on the sand.
    if (CEL) mesh.userData.noSunShadow = true
    meshes.push(mesh)
  }
  return {
    meshes,
    dispose() {
      for (const mesh of meshes) {
        mesh.geometry.dispose()
        mesh.dispose()
      }
      geometry.dispose()
      material.dispose()
      texture.dispose()
    },
  }
}
