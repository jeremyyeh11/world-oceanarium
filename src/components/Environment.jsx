import { Suspense, useEffect, useLayoutEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { CAUSTIC_TIME } from '../utils/caustics'
import Landscape from './Landscape'
import Seagrass from './Seagrass'
import { makeFloorGeometry, makeFloorMaterials } from './sceneryMaterials'
import { landscapePieces, sandGrain, sandHeight } from '../data/landscapes'
import { clearRockObstacles, clearSeabed, setRockObstacles, setSeabed } from './rockObstacles'

function noise(x, z) {
  const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453
  return (n - Math.floor(n)) * 2 - 1
}

export const FLOOR_Y = { ocean: -52, 'tropical-river': -12, lake: -20 }
const FLOOR_COLORS = { ocean: '#0e1f33', 'tropical-river': '#1a2e14', lake: '#1a2e1c' }

// A tank landscape brings its own seabed height; every other tank uses its biome's floor.
export function floorYFor(biome, landscape = null) {
  return landscape?.floorY ?? FLOOR_Y[biome] ?? -20
}

// Floor height under a point, for keeping a camera above it: a landscape's sand rises in
// dunes and hills well above its mean level.
export function floorHeightAt(biome, landscape, x, z) {
  return landscape ? sandHeight(landscape, x, z) : floorYFor(biome)
}

function NoiseFloor({ biome, landscape }) {
  const floorY = floorYFor(biome, landscape)
  const color = landscape?.floorColor ?? FLOOR_COLORS[biome] ?? '#0e1f33'
  const materials = useMemo(() => makeFloorMaterials(color, Boolean(landscape)), [color, landscape])
  // A landscape's sand uses the same smooth function its rocks are placed on, and its hummocks and
  // ripples need finer vertices (1.9 WU) than open water's.
  const geometry = useMemo(() => (landscape
    ? makeFloorGeometry(192, (x, z) => sandHeight(landscape, x, z) - landscape.floorY, sandGrain)
    : makeFloorGeometry(96, (x, z) => noise(x * 0.2, z * 0.2) * 1.2 + noise(x * 0.6, z * 0.6) * 0.4)), [landscape])

  // Both are made imperatively (not as JSX tags), so R3F won't dispose them.
  useEffect(() => () => materials.forEach(material => material.dispose()), [materials])
  useEffect(() => () => geometry.dispose(), [geometry])

  // Oversized: the extra span pushes the edges far out into the distance fog, so orbiting the
  // follow cam never reveals a hard rim and the floor reads as fading into the horizon.
  return <mesh userData={{ noSunShadow: true }} position={[0, floorY, 0]} geometry={geometry} material={materials} />
}

// Advances the caustics' shared clock (utils/caustics.js) while a landscape with them is up.
function CausticClock() {
  useFrame(({ clock }) => {
    CAUSTIC_TIME.value = clock.getElapsedTime()
  })
  return null
}

function RiverVegetation() {
  const plants = [
    [-7, -10.2, -2.4, 2.3], [-5.4, -10.4, 1.8, 3.1], [-3.2, -10.8, -1.1, 1.8],
    [-1.2, -10.5, 2.5, 2.6], [1.4, -10.7, -2.1, 2.2], [3.6, -10.3, 0.8, 3.5],
    [5.8, -10.6, -1.7, 2.0], [7.1, -10.4, 2.2, 2.8],
  ]
  return plants.map(([x, y, z, h], i) => (
    <mesh key={i} position={[x, y + h / 2, z]}>
      <cylinderGeometry args={[0.06, 0.16, h, 6]} />
      <meshStandardMaterial color={i % 2 ? '#2f7d3f' : '#1f5f32'} roughness={0.58} envMapIntensity={0.45} />
    </mesh>
  ))
}

// Rocks fish can meet: anything reaching above the Mola's lowest fin (y -21 leaves a margin)
// near the swim volume. maxPad covers the largest body pad rockObstacles.js applies.
const ROCK_OBSTACLE_OPTIONS = {
  region: { xMin: -85, xMax: 85, zMin: -75, zMax: 25 },
  floorTop: -21,
  maxPad: 8,
}

export default function Environment({ biome, landscape = null, environmentId = null, debugLodView = false }) {
  // Publish the tank's rocks to the fish before their first frame (layout effect), from the
  // same seeded layout the Landscape renders, so avoidance never waits for the rock kit.
  const pieces = useMemo(() => (landscape ? landscapePieces(landscape) : null), [landscape])
  useLayoutEffect(() => {
    if (!pieces) return undefined
    const owner = setRockObstacles(pieces, ROCK_OBSTACLE_OPTIONS)
    return () => clearRockObstacles(owner)
  }, [pieces])
  // The sand, for fish to stay above (rockObstacles.js liftAboveSeabed), with its highest point
  // over the obstacle region found once on a 1 WU grid.
  useLayoutEffect(() => {
    if (!landscape) return undefined
    const { region } = ROCK_OBSTACLE_OPTIONS
    let top = -Infinity
    for (let x = region.xMin; x <= region.xMax; x += 1) {
      for (let z = region.zMin; z <= region.zMax; z += 1) top = Math.max(top, sandHeight(landscape, x, z))
    }
    const owner = setSeabed((x, z) => sandHeight(landscape, x, z), top)
    return () => clearSeabed(owner)
  }, [landscape])

  return (
    <group>
      <NoiseFloor biome={biome} landscape={landscape} />
      {landscape?.seagrass && <Seagrass landscape={landscape} rocks={pieces} />}
      {landscape?.caustics && <CausticClock />}
      {/* The rock kit loads on its own so the seabed and fish never wait for it. */}
      {landscape && (
        <Suspense fallback={null}>
          <Landscape landscape={landscape} environmentId={environmentId} debugLodView={debugLodView} />
        </Suspense>
      )}
      {biome === 'tropical-river' && <RiverVegetation />}
    </group>
  )
}
