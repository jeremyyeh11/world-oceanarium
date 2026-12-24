import assert from 'node:assert/strict'
import * as THREE from 'three'
import { TANKS } from '../src/data/species.js'
import {
  SWIM_BOX,
  SWIM_BOUNDARY_CONTACT_FRONT,
  SWIM_BOUNDARY_CONTACT_LEFT,
  SWIM_BOUNDARY_CONTACT_RIGHT,
  advanceSchoolAlarms,
  boundaryAvoidanceTurnStep,
  clampToSwimBounds,
  clampToSwimBoundsWithContacts,
  computeBoidSteering,
  creatureBodyLength,
  forEachFish,
  getFishEntry,
  getSchoolState,
  releaseSchoolState,
  glideAlongCeiling,
  glideAlongWalls,
  horizontalBoundRepulsion,
  maxTurnRadiansForSpeed,
  mulberry32,
  pitchToward,
  raiseSchoolAlarm,
  randomRange,
  randomRangeFromPair,
  resolveSwimProfile,
  rotateDirectionToward,
  schoolAlarmAt,
  schoolFormationOffset,
  schoolFormationHorizontalHalfExtent,
  schoolFormationVerticalHalfExtent,
  schoolPositionCorrection,
  formationLayerScale,
  soloAgentReachedDistance,
  shapeDirectionForBoundaryContacts,
  shapeSoloAgentSteeringDesired,
  swimBounds,
  insetSwimBox,
  pickGoalAcross,
  pickSoloAgentTarget,
  swimXRangeAtZ,
  threatLevelAt,
  turnDirectionTowardWithBoundaryRecovery,
  unregisterFish,
  updateFishRegistry,
  verticalBoundRepulsion,
  yawToward,
} from '../src/components/fishSwim.js'

// Movement had no test coverage while it lived in Fish.jsx, because Node cannot import
// .jsx. These pin the behaviour that the extraction had to preserve.

const sardine = { id: 'test-sardine', species: 'amblygaster-sirm', biome: 'ocean', size: 1 }
const mako = { id: 'test-mako', species: 'isurus-oxyrinchus', biome: 'ocean', size: 1 }
const mola = { id: 'test-mola', species: 'mola-alexandrini', biome: 'ocean', size: 1 }

const sardineSwim = resolveSwimProfile(sardine)
const makoSwim = resolveSwimProfile(mako)

// --- swim profiles resolve off real species data -----------------------------------

assert.equal(sardineSwim.bodyLengthWU, 1.08, 'sardine swim profile carries the species body length')
assert.equal(makoSwim.bodyLengthWU, 17.8, 'mako swim profile carries the corrected 4.45 m body length')
assert.equal(resolveSwimProfile({ species: 'not-a-species' }).bodyLengthWU, 1, 'unknown species falls back to the default profile')
assert.equal(creatureBodyLength({ ...sardine, size: 0.5 }, sardineSwim), 0.54, 'body length scales with individual size')

// --- swim bounds -------------------------------------------------------------------

const bounds = swimBounds('epipelagic', sardineSwim, 1)

assert.ok(bounds.yMin < bounds.yMax, 'vertical bounds are ordered')
assert.ok(bounds.zMin < bounds.zMax, 'depth bounds are ordered')
assert.equal(bounds.xMin, -bounds.x, 'x bounds are symmetric about the centre line')
assert.equal(bounds.xMax, bounds.x, 'x bounds are symmetric about the centre line')

// Open Sea now reaches through the camera plane instead of stopping the animals short.
assert.ok(bounds.zMax > 10, 'Open Sea permits swimming beyond its resting camera')
assert.ok(bounds.zMin < bounds.zMax, 'near edge is nearer than the far edge')

// The volume is a frustum, not a box: it is wider at the near plane than at the far one.
const nearX = swimXRangeAtZ(bounds, bounds.zMax).xMax
const farX = swimXRangeAtZ(bounds, bounds.zMin).xMax
assert.ok(farX > nearX, 'the volume widens with distance from the camera, matching the camera frustum')
assert.equal(bounds.x, Math.max(nearX, farX), 'bounds.x is the widest half-width in the volume')

// Concrete widths, so a change to the tank camera's FOV, aspect, or safe fraction has to
// be a deliberate edit here rather than a silent reshaping of where every fish may swim.
const defaultBounds = swimBounds('epipelagic', { bodyLengthWU: 1 }, 1)
assert.ok(Math.abs(swimXRangeAtZ(defaultBounds, -15).xMax - 29.181592) < 1e-5, 'default half-width at z=-15 is unchanged')
assert.ok(Math.abs(swimXRangeAtZ(defaultBounds, 0).xMax - 12.969596) < 1e-5, 'default half-width at the camera plane is unchanged')

// Check the camera-space result rather than just pinning the new configuration numbers:
// every Open Sea species can pass over the viewer, and side walls stay out of a wide frame.
const openSea = TANKS.find(tank => tank.species.includes(sardine.species))
for (const species of openSea.species) {
  const creature = { species, depthZone: 'epipelagic', size: species === 'rhincodon-typus' ? 0.3 : 1 }
  const swim = resolveSwimProfile(creature)
  const room = swimBounds(creature.depthZone, swim, creature.size)
  const overhead = new THREE.Vector3(0, (room.yMin + room.yMax) / 2, 20)
  const unclamped = overhead.clone()
  clampToSwimBounds(overhead, room)
  assert.ok(overhead.equals(unclamped), `${species} can swim over and beyond the camera`)
  assert.ok(room.zMin < -60, `${species} can retreat farther into open water`)
  for (const aspect of [9 / 16, 16 / 9, 21 / 9]) {
    const camera = new THREE.PerspectiveCamera(61, aspect, 0.1, 200)
    camera.position.set(0, openSea.camera.y, 10)
    camera.lookAt(0, openSea.camera.lookY, 0)
    camera.updateMatrixWorld()
    for (const z of [-80, -60, -40, -20, 0]) {
      for (const y of [room.yMin, room.yMax]) {
        const edge = new THREE.Vector3(swimXRangeAtZ(room, z).xMax, y, z).project(camera)
        assert.ok(Math.abs(edge.x) > 1, `${species} side wall stays outside a ${aspect} frame`)
      }
    }
  }
}

// A big fish earns a larger margin off every derived wall. Tested on synthetic profiles
// because every shipped species overrides boundsYMin/boundsZMin/boundsZMax outright, which
// would mask the derivation this is checking.
const smallDerived = swimBounds('epipelagic', { bodyLengthWU: 1 }, 1)
const largeDerived = swimBounds('epipelagic', { bodyLengthWU: 18 }, 1)
assert.ok(largeDerived.yMin > smallDerived.yMin, 'a larger fish is held further off the floor')
assert.ok(largeDerived.yMax < smallDerived.yMax, 'a larger fish is held further off the ceiling')
assert.ok(largeDerived.zMax < smallDerived.zMax, 'a larger fish is held further off the near wall')
assert.ok(largeDerived.zMin > smallDerived.zMin, 'a larger fish is held further off the far wall')

// The shipped species do override those walls, and the override has to win.
const makoBounds = swimBounds('epipelagic', makoSwim, 1)
assert.equal(makoBounds.yMin, -14, 'the mako uses its own floor rather than the derived one')
assert.ok(makoBounds.yMax < bounds.yMax, 'the ceiling stays derived, so the larger mako sits further below it')

// Species overrides win over the derived values.
const overridden = swimBounds('epipelagic', { ...sardineSwim, boundsYMin: -1, boundsYMax: 1 }, 1)
assert.equal(overridden.yMin, -1, 'boundsYMin override is used verbatim')
assert.equal(overridden.yMax, 1, 'boundsYMax override is used verbatim')

// An unknown depth zone falls back to the epipelagic band rather than throwing.
assert.deepEqual(
  swimBounds('not-a-zone', sardineSwim, 1),
  swimBounds('epipelagic', sardineSwim, 1),
  'an unknown depth zone falls back to epipelagic',
)

// --- clamping ----------------------------------------------------------------------

const outside = new THREE.Vector3(9999, 9999, 9999)
clampToSwimBounds(outside, bounds)
assert.ok(outside.y <= bounds.yMax && outside.y >= bounds.yMin, 'clamped point lands inside the vertical band')
assert.ok(outside.z <= bounds.zMax && outside.z >= bounds.zMin, 'clamped point lands inside the depth band')
assert.ok(outside.x <= swimXRangeAtZ(bounds, outside.z).xMax, 'clamped point lands inside the width at its own depth')

const alreadyInside = new THREE.Vector3(0, (bounds.yMin + bounds.yMax) / 2, (bounds.zMin + bounds.zMax) / 2)
const before = alreadyInside.clone()
clampToSwimBounds(alreadyInside, bounds)
assert.deepEqual(
  [alreadyInside.x, alreadyInside.y, alreadyInside.z],
  [before.x, before.y, before.z],
  'a point already inside the volume is left untouched',
)

// x is clamped against the width at the clamped z, not the widest point in the volume.
// Regression guard: clamping x first would let a fish sit outside the near-plane frustum.
const nearPlane = new THREE.Vector3(bounds.x, 0, bounds.zMax + 5000)
clampToSwimBounds(nearPlane, bounds)
assert.ok(nearPlane.x <= swimXRangeAtZ(bounds, nearPlane.z).xMax + 1e-9, 'x is clamped against the width at its final depth')

const contactPoint = new THREE.Vector3(bounds.x, (bounds.yMin + bounds.yMax) / 2, bounds.zMax + 1)
const contactMask = clampToSwimBoundsWithContacts(contactPoint, bounds)
assert.ok(contactMask & SWIM_BOUNDARY_CONTACT_RIGHT, 'the clamp reports its right-side contact')
assert.ok(contactMask & SWIM_BOUNDARY_CONTACT_FRONT, 'the clamp reports its simultaneous front contact')
assert.equal(
  clampToSwimBoundsWithContacts(alreadyInside, bounds),
  0,
  'an interior clamp reports no boundary contact',
)

// --- boundary avoidance ------------------------------------------------------------

const bodyLength = creatureBodyLength(sardine, sardineSwim)
// A per-frame heading step small enough that the avoidance tightening can exceed it;
// a large open-water step already covers the arc and is returned unchanged.
const baseStep = 0.005
const midY = (bounds.yMin + bounds.yMax) / 2
const openWater = new THREE.Vector3(0, midY, (bounds.zMin + bounds.zMax) / 2)

// Aimed along a wall rather than at it: nothing to avoid, so the base turn cap stands.
assert.equal(
  boundaryAvoidanceTurnStep(baseStep, openWater, new THREE.Vector3(1, 0, 0).normalize(), bounds, sardineSwim, bodyLength, 2, 1 / 60),
  baseStep,
  'skimming parallel to a wall leaves the open-water turn cap unchanged',
)

// Nose against the ceiling, pointed straight at it: the cap has to open up.
const atCeiling = new THREE.Vector3(0, bounds.yMax - 0.01, (bounds.zMin + bounds.zMax) / 2)
const tightened = boundaryAvoidanceTurnStep(baseStep, atCeiling, new THREE.Vector3(0, 1, 0), bounds, sardineSwim, bodyLength, 2, 1 / 60)
assert.ok(tightened > baseStep, 'bearing down on a wall raises the per-frame turn cap')

// The tightening is monotonic in urgency: closer to the wall never turns slower.
const halfWay = new THREE.Vector3(0, midY + (bounds.yMax - midY) * 0.5, (bounds.zMin + bounds.zMax) / 2)
const halfWayStep = boundaryAvoidanceTurnStep(baseStep, halfWay, new THREE.Vector3(0, 1, 0), bounds, sardineSwim, bodyLength, 2, 1 / 60)
assert.ok(tightened >= halfWayStep, 'the turn cap never eases as the wall gets closer')

// It is a cap, never a floor: a zero-speed fish cannot be forced to turn.
assert.equal(
  boundaryAvoidanceTurnStep(baseStep, atCeiling, new THREE.Vector3(0, 1, 0), bounds, sardineSwim, bodyLength, 0, 1 / 60),
  baseStep,
  'a stationary fish keeps the base turn cap',
)

// The projected side is sloped: travelling toward the camera can hit it even with no X motion.
// The former fixed-X ray missed this entirely, leaving the mako's wide turn cap unchanged.
const edgeMako = { ...mako, depthZone: 'epipelagic', size: 0.82 }
const edgeMakoBounds = swimBounds(edgeMako.depthZone, makoSwim, edgeMako.size)
const edgeMakoBodyLength = creatureBodyLength(edgeMako, makoSwim)
const edgeMakoY = (edgeMakoBounds.yMin + edgeMakoBounds.yMax) / 2
const edgeMakoSideZ = edgeMakoBounds.zMin + 2
const edgeMakoSideX = swimXRangeAtZ(edgeMakoBounds, edgeMakoSideZ).xMax
const sideLookahead = new THREE.Vector3(edgeMakoSideX - 0.5, edgeMakoY, edgeMakoSideZ)
assert.ok(
  boundaryAvoidanceTurnStep(baseStep, sideLookahead, new THREE.Vector3(0, 0, 1), edgeMakoBounds, makoSwim, edgeMakoBodyLength, 5.073, 1 / 60) > baseStep,
  'toward-camera travel near a sloped side tightens the turn before contact',
)
const makoOpenWater = new THREE.Vector3(
  0,
  edgeMakoY,
  (edgeMakoBounds.zMin + edgeMakoBounds.zMax) / 2,
)
assert.equal(
  boundaryAvoidanceTurnStep(baseStep, makoOpenWater, new THREE.Vector3(1, 0, 0), edgeMakoBounds, makoSwim, edgeMakoBodyLength, 5.073, 1 / 60),
  baseStep,
  'the corrected side ray leaves a mako in open water unchanged',
)

// --- reached-distance thresholds ---------------------------------------------------

assert.ok(
  soloAgentReachedDistance(mola, 9.6) < soloAgentReachedDistance({ ...sardine }, 9.6),
  'Mola uses a tighter arrival threshold than a normal fish of the same length',
)
assert.ok(soloAgentReachedDistance(mola, 9.6) <= 3.0, 'Mola arrival threshold is capped')
assert.ok(soloAgentReachedDistance(sardine, 0.1) >= 0.7, 'arrival threshold has a floor for very small fish')

// --- seeded randomness is deterministic --------------------------------------------

const a = mulberry32(1234)
const b = mulberry32(1234)
assert.equal(randomRange(a, 0, 1), randomRange(b, 0, 1), 'the same seed yields the same sequence')
assert.notEqual(randomRange(mulberry32(1), 0, 1), randomRange(mulberry32(2), 0, 1), 'different seeds diverge')

const paired = randomRangeFromPair(mulberry32(7), [5, 5], [0, 0])
assert.equal(paired, 5, 'a degenerate pair returns its single value')
assert.equal(randomRangeFromPair(mulberry32(7), null, [3, 3]), 3, 'a missing pair falls back')

// --- boid steering ------------------------------------------------------------------

// The registry is module state shared by every fish, so each case cleans up after itself.
function withRegistry(entries, fn) {
  for (const [creature, swim, position] of entries) {
    const host = { position: new THREE.Vector3(position.x, position.y, position.z) }
    updateFishRegistry(host, creature, swim, null, new THREE.Vector3(0, 0, -1))
  }
  try {
    return fn()
  } finally {
    const ids = []
    forEachFish((_entry, id) => ids.push(id))
    ids.forEach(unregisterFish)
  }
}

const steering = new THREE.Vector3()
const self = { position: new THREE.Vector3(0, 0, -15) }

// With nobody else in the tank there is nothing to steer around.
withRegistry([], () => {
  computeBoidSteering(steering, self, sardine, sardineSwim)
  assert.equal(steering.lengthSq(), 0, 'a lone fish gets no boid steering')
})

// Very close in from +x: separation wins and pushes the fish back along -x.
withRegistry([[{ ...sardine, id: 'neighbour' }, sardineSwim, { x: 0.05, y: 0, z: -15 }]], () => {
  computeBoidSteering(steering, self, sardine, sardineSwim)
  assert.ok(steering.lengthSq() > 0, 'a close neighbour produces steering')
  assert.ok(steering.x < 0, 'separation pushes away from a neighbour crowding in from +x')
})

// Loosely spaced in from +x: cohesion wins and pulls the fish toward the group instead.
// The sign flip between these two cases is the whole point of the separation/cohesion
// balance — a regression that lost it would leave a school either clumping or scattering.
withRegistry([[{ ...sardine, id: 'neighbour' }, sardineSwim, { x: 1.0, y: 0, z: -15 }]], () => {
  computeBoidSteering(steering, self, sardine, sardineSwim)
  assert.ok(steering.x > 0, 'cohesion pulls toward a neighbour holding a comfortable distance')
})

// A neighbour in a different biome is invisible, however close it is.
withRegistry([[{ ...sardine, id: 'other-biome', biome: 'reef' }, sardineSwim, { x: 0.35, y: 0, z: -15 }]], () => {
  computeBoidSteering(steering, self, sardine, sardineSwim)
  assert.equal(steering.lengthSq(), 0, 'neighbours in another biome are ignored')
})

// A neighbour far outside the perception radius is ignored.
withRegistry([[{ ...sardine, id: 'distant' }, sardineSwim, { x: 400, y: 0, z: -15 }]], () => {
  computeBoidSteering(steering, self, sardine, sardineSwim)
  assert.equal(steering.lengthSq(), 0, 'a neighbour beyond the threat radius produces no steering')
})

// Steering saturates rather than accumulating — this is what keeps a dense school from
// snapping a fish across the tank in one frame. 275 of the tank's sardines are real, so
// this bound is load-bearing, not theoretical.
function crowdSteering(count) {
  return withRegistry(
    Array.from({ length: count }, (_, i) => [
      { ...sardine, id: `crowd-${i}` },
      sardineSwim,
      { x: 0.2 + i * 0.01, y: (i % 5) * 0.05, z: -15 + (i % 7) * 0.05 },
    ]),
    () => {
      const out = new THREE.Vector3()
      computeBoidSteering(out, self, sardine, sardineSwim)
      return out.length()
    },
  )
}

const crowd40 = crowdSteering(40)
const crowd120 = crowdSteering(120)
// 0.7 is the sardine's own boids.maxWeight, not a global ceiling.
assert.ok(crowd40 <= sardineSwim.boids.maxWeight + 1e-9, 'boid steering stays within the species maxWeight in a dense school')
assert.equal(crowd120, crowd40, 'steering saturates: tripling the crowd does not increase it')

// Every shipped species overrides its boid weights, so the module-level defaults are only
// reachable through a profile with no `boids` block. Without this, a regression in the
// fallback weights would go unnoticed until a new species shipped without a tuned config.
const defaultSwim = { bodyLengthWU: 1.08 }
const defaultFish = { id: 'default-self', species: 'amblygaster-sirm', biome: 'ocean', size: 1 }

function defaultSteeringAt(distance) {
  return withRegistry([[{ ...defaultFish, id: 'd-0' }, defaultSwim, { x: distance, y: 0, z: -15 }]], () => {
    const out = new THREE.Vector3()
    computeBoidSteering(out, self, defaultFish, defaultSwim)
    return out.clone()
  })
}

// Both of these are sign flips rather than magnitude pins, so they survive retuning but
// still fail if a default weight is lost. Each distance is chosen to sit clear of the
// maxWeight clamp, where any weight would produce the same saturated answer.
const defaultClose = defaultSteeringAt(0.25)
assert.ok(defaultClose.x < 0, 'default separation weight wins at close range')
assert.ok(defaultClose.length() <= 0.34 + 1e-9, 'default steering respects the default maxWeight')

const defaultLoose = defaultSteeringAt(1.0)
assert.ok(defaultLoose.x > 0, 'default cohesion weight wins at a comfortable distance')

// Pressed on all sides, the default profile saturates at exactly the default maxWeight.
const defaultCrowd = withRegistry(
  Array.from({ length: 8 }, (_, i) => [
    { ...defaultFish, id: `dc-${i}` },
    defaultSwim,
    { x: 0.05 + i * 0.015, y: (i % 3) * 0.03, z: -15 + (i % 4) * 0.02 },
  ]),
  () => {
    const out = new THREE.Vector3()
    computeBoidSteering(out, self, defaultFish, defaultSwim)
    return out.length()
  },
)
assert.ok(Math.abs(defaultCrowd - 0.34) < 1e-9, 'default steering saturates at the default maxWeight of 0.34')

// Alignment: a neighbour's heading has to change the answer. With the alignment weight
// lost, these two cases — same neighbour, same distance, opposite headings — collapse
// to the same steering.
function steeringForNeighbourHeading(forward) {
  return withRegistry([], () => {
    updateFishRegistry(
      { position: new THREE.Vector3(1.0, 0, -15) },
      { ...defaultFish, id: 'aligned' },
      defaultSwim,
      null,
      new THREE.Vector3(...forward),
    )
    const out = new THREE.Vector3()
    computeBoidSteering(out, self, defaultFish, defaultSwim)
    return out.clone()
  })
}
const withNeighbourHeadingPlusX = steeringForNeighbourHeading([1, 0, 0])
const withNeighbourHeadingMinusX = steeringForNeighbourHeading([-1, 0, 0])
assert.ok(
  Math.abs(withNeighbourHeadingPlusX.x - withNeighbourHeadingMinusX.x) > 0.05,
  'a neighbour\'s heading changes the steering, so alignment is actually applied',
)
assert.ok(withNeighbourHeadingPlusX.x > withNeighbourHeadingMinusX.x, 'alignment steers toward the neighbour\'s heading')

// --- threat evasion -------------------------------------------------------------------

// Prey evade the mako's path over the next second, not just where it is now. Every case sits
// the mako beyond the sardine's perception radius (~3.7 WU) so collision separation, which is
// still radial from its centre, stays out of the answer and only the threat push is measured.
function steeringFromMako([x, y, z], forward, speed) {
  return withRegistry([], () => {
    updateFishRegistry({ position: new THREE.Vector3(x, y, z) }, { ...mako, id: 'threat' }, makoSwim, null, new THREE.Vector3(...forward), speed)
    const out = new THREE.Vector3()
    computeBoidSteering(out, self, sardine, sardineSwim)
    return out.clone()
  })
}

// Passing 0.8 WU to one side: a stationary mako pushes the sardine ahead along its line; a
// moving one pushes it straight off its path, and harder, because the path comes that close.
const passingStill = steeringFromMako([-5, 0, -15.8], [1, 0, 0], 0)
const passingMoving = steeringFromMako([-5, 0, -15.8], [1, 0, 0], 6)
assert.ok(passingStill.x > Math.abs(passingStill.z), 'a stationary threat pushes radially, mostly along its line')
assert.ok(Math.abs(passingMoving.x) < 1e-9 && passingMoving.z > 0, 'a moving threat pushes the sardine sideways off its path')
assert.ok(passingMoving.length() > passingStill.length() * 1.5, 'a path that will pass close is a stronger threat than where the mako is now')

// Out of range now, but in range within the lookahead: only the moving mako is noticed. The
// range toward a mako is its own body length (17.8 WU here), not the sardine's ~7 WU.
assert.equal(steeringFromMako([-21, 0, -15.5], [1, 0, 0], 0).lengthSq(), 0, 'a stationary threat beyond the radius is ignored')
assert.ok(steeringFromMako([-21, 0, -15.5], [1, 0, 0], 6).x > 0, 'an approaching threat is avoided before it arrives')

// Swimming away, the closest point of the path is where the mako is now: no better, no worse.
assert.deepEqual(
  steeringFromMako([-5, 0, -15], [-1, 0, 0], 6).toArray(),
  steeringFromMako([-5, 0, -15], [-1, 0, 0], 0).toArray(),
  'a threat swimming away is treated exactly as a stationary one',
)

// Dead ahead of a charging mako neither side is nearer; the sardine still breaks sideways at
// full strength instead of freezing on a zero-length push.
const deadOn = steeringFromMako([-5, 0, -15], [1, 0, 0], 6)
assert.ok(Math.abs(deadOn.x) < 1e-9 && Math.abs(deadOn.z) > 0.4, 'dead on the path the sardine breaks sideways, hard')

// threatLevelAt is the per-frame startle check. Fish.jsx startles a fish into a burst at 0.25.
function threatLevelFromMako([x, y, z], forward, speed) {
  return withRegistry([], () => {
    updateFishRegistry({ position: new THREE.Vector3(x, y, z) }, { ...mako, id: 'threat' }, makoSwim, null, new THREE.Vector3(...forward), speed)
    return threatLevelAt(self.position, sardine, sardineSwim)
  })
}
const chargingLevel = threatLevelFromMako([-5, 0, -15], [1, 0, 0], 6)
const idleLevel = threatLevelFromMako([-12, 0, -15], [1, 0, 0], 0)
assert.ok(chargingLevel > 0.75, 'a sardine dead ahead of a charging mako is at near-maximum alarm')
assert.ok(idleLevel > 0 && idleLevel < 0.1, 'a mako idling 12 WU away is noticed but far below a startle')
assert.equal(threatLevelFromMako([-21, 0, -15.5], [1, 0, 0], 0), 0, 'a stationary mako beyond the threat radius raises no alarm')

// Detection range scales with the predator: the mako idling 12 WU away (above) is noticed, well
// past the sardine's own ~7 WU threat radius, but a small predator at the same distance is not.
assert.equal(
  withRegistry([[{ id: 'far-mahi', species: 'coryphaena-hippurus', biome: 'ocean', size: 0.4 }, resolveSwimProfile({ species: 'coryphaena-hippurus' }), { x: -12, y: 0, z: -15 }]], () =>
    threatLevelAt(self.position, sardine, sardineSwim)),
  0,
  'a mahi 12 WU away goes unnoticed where a mako would not',
)

// The escape direction a startled fish dashes along points off the threat's path, not ahead of it.
const escapeFromPassing = withRegistry([], () => {
  updateFishRegistry({ position: new THREE.Vector3(-5, 0, -15.8) }, { ...mako, id: 'threat' }, makoSwim, null, new THREE.Vector3(1, 0, 0), 6)
  const escape = new THREE.Vector3()
  threatLevelAt(self.position, sardine, sardineSwim, escape)
  return escape
})
assert.ok(Math.abs(escapeFromPassing.length() - 1) < 1e-9, 'the escape direction is a unit vector')
assert.ok(Math.abs(escapeFromPassing.x) < 1e-9 && escapeFromPassing.z > 0.99, 'a sardine beside a passing mako escapes straight off its path')

// Only fish with menace count: a packed school around the sardine is no threat to it.
assert.equal(
  withRegistry(
    Array.from({ length: 30 }, (_, i) => [{ ...sardine, id: `calm-${i}` }, sardineSwim, { x: 0.2 + i * 0.05, y: 0, z: -15 }]),
    () => threatLevelAt(self.position, sardine, sardineSwim),
  ),
  0,
  'a crowd of sardines is no threat to a sardine',
)

// The hierarchy holds: nothing in the tank alarms the mako.
assert.equal(
  withRegistry([[{ id: 'mahi', species: 'coryphaena-hippurus', biome: 'ocean', size: 1 }, resolveSwimProfile({ species: 'coryphaena-hippurus' }), { x: 1, y: 0, z: -15 }]], () =>
    threatLevelAt(self.position, mako, makoSwim)),
  0,
  'a mahi alongside the mako does not alarm it',
)

// Unregistering a threat removes it from the per-frame check too, not just from the registry.
withRegistry([], () => {
  updateFishRegistry({ position: new THREE.Vector3(-5, 0, -15) }, { ...mako, id: 'leaving' }, makoSwim, null, new THREE.Vector3(1, 0, 0), 6)
  assert.ok(threatLevelAt(self.position, sardine, sardineSwim) > 0.75, 'the charging mako alarms the sardine')
  unregisterFish('leaving')
  assert.equal(threatLevelAt(self.position, sardine, sardineSwim), 0, 'once it unmounts it alarms nobody')
})

// The threats each fish minds are listed once and kept, so the lists must follow every change: a
// threat arriving after the first look, moving to another reserve, joining the fish's own school,
// and one entry that another fish asked about first.
withRegistry([], () => {
  const look = (school = null) => {
    updateFishRegistry({ position: self.position }, sardine, sardineSwim, school)
    return threatLevelAt(self.position, sardine, sardineSwim)
  }
  const place = (creature, school = null) => updateFishRegistry(
    { position: new THREE.Vector3(-5, 0, -15) }, creature, makoSwim, school, new THREE.Vector3(1, 0, 0), 6,
  )
  const late = { ...mako, id: 'late' }
  place({ ...mako, id: 'elsewhere', biome: 'reef' })
  assert.equal(look(), 0, 'a mako in another reserve alarms nobody')
  place(late)
  const alarmed = look()
  assert.ok(alarmed > 0.75, 'a mako that arrives after the first look is minded')
  place({ ...late, biome: 'reef' })
  assert.equal(look(), 0, 'moved to another reserve it is not')
  place(late)
  assert.equal(look(), alarmed, 'and back again it is')
  const school = { id: 'mixed', count: 2 }
  place(late, school)
  assert.equal(look(school), 0, 'schoolmates do not alarm each other')
  assert.equal(look(), alarmed, 'leaving the school, the fish minds it again')
  unregisterFish('late')
  unregisterFish('elsewhere')
  assert.equal(look(), 0, 'gone, it alarms nobody')
  unregisterFish(sardine.id)
})

// A predatory school does not frighten itself. Neighbour separation and prey response remain.
withRegistry([], () => {
  const tuna = { id: 'school-tuna-a', species: 'thunnus-albacares', biome: 'ocean', size: 0.56 }
  const mate = { ...tuna, id: 'school-tuna-b' }
  const swim = resolveSwimProfile(tuna)
  const school = { id: 'predatory-school', count: 2 }
  const fish = { position: new THREE.Vector3(0, 0, -15) }
  const forward = new THREE.Vector3(1, 0, 0)
  updateFishRegistry(fish, tuna, swim, school, forward, 4)
  updateFishRegistry({ position: new THREE.Vector3(-4, 0, -15) }, mate, swim, school, forward, 4)
  assert.equal(threatLevelAt(fish.position, tuna, swim), 0, 'a tuna recognises its schoolmate')
  const debug = { neighbors: Array.from({ length: 2 }, () => ({ pos: new THREE.Vector3(), forward: new THREE.Vector3() })), ...Object.fromEntries(['threat', 'separation', 'alignment', 'cohesion', 'result'].map(key => [key, new THREE.Vector3()])) }
  computeBoidSteering(new THREE.Vector3(), fish, tuna, swim, school, forward, debug)
  assert.equal(debug.threat.lengthSq(), 0, 'schoolmates do not add a predator-evasion push')
  assert.ok(debug.separation.lengthSq() > 0, 'schoolmates still separate to avoid contact')
  assert.ok(threatLevelAt(self.position, sardine, sardineSwim) > 0, 'tuna still alarm nearby prey')
  updateFishRegistry(fish, tuna, swim, null, forward, 4)
  assert.ok(threatLevelAt(fish.position, tuna, swim) > 0, 'unrelated fish keep the normal threat response')
  unregisterFish(tuna.id)
  unregisterFish(mate.id)
})

// --- escape arc turning -----------------------------------------------------------------

// A startled fish carves its U-turn with yawToward. The ordinary rotateDirectionToward lerps, so
// aimed dead astern it does not turn at all on the first step (it only flips past halfway) —
// which is exactly the snap the escape arc replaces.
const astern = new THREE.Vector3(0, 0, -1)
assert.equal(rotateDirectionToward(new THREE.Vector3(0, 0, 1), astern, 0.3).x, 0, 'the lerping turn stalls on a target dead astern')
const openWaterAstern = new THREE.Vector3(0, 0, 1)
turnDirectionTowardWithBoundaryRecovery(openWaterAstern, astern, 0.3, false, 1)
assert.deepEqual(openWaterAstern.toArray(), [0, 0, 1], 'open-water turning retains the established lerp behavior')
const boundaryAstern = new THREE.Vector3(0, 0, 1)
turnDirectionTowardWithBoundaryRecovery(boundaryAstern, astern, 0.3, true, 1)
assert.ok(boundaryAstern.x > 0, 'active boundary recovery breaks the dead-astern tie on its stable side')
assert.ok(Math.abs(new THREE.Vector3(0, 0, 1).angleTo(boundaryAstern) - 0.3) < 1e-9, 'boundary recovery advances at the true angular cap')

const uTurn = new THREE.Vector3(0, 0, 1)
let uTurnSteps = 0
while (uTurn.angleTo(astern) > 1e-9 && uTurnSteps < 50) {
  const before = uTurn.clone()
  yawToward(uTurn, astern, 0.3, 1)
  uTurnSteps += 1
  if (uTurn.angleTo(astern) > 1e-9) assert.ok(Math.abs(before.angleTo(uTurn) - 0.3) < 1e-9, 'every step of the U-turn sweeps the full allowed angle')
}
assert.equal(uTurnSteps, Math.ceil(Math.PI / 0.3), 'a U-turn takes exactly as many steps as its angle allows, with no stall')
assert.ok(yawToward(new THREE.Vector3(0, 0, 1), astern, 0.3, 1).x > 0, 'side +1 turns dead astern one way')
assert.ok(yawToward(new THREE.Vector3(0, 0, 1), astern, 0.3, -1).x < 0, 'side -1 turns it the other')
assert.ok(yawToward(new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, -0.2), 0.3, 1).x < 0, 'off dead astern it takes the shorter way whatever the side')
// Headings either side of the -z axis are 20° apart the short way but 340° the long way. The
// side hint points the long way here, and must not win over the shorter turn.
const acrossSeam = new THREE.Vector3(Math.sin(THREE.MathUtils.degToRad(170)), 0, Math.cos(THREE.MathUtils.degToRad(170)))
const acrossSeamTarget = new THREE.Vector3(-acrossSeam.x, 0, acrossSeam.z)
const acrossSeamBefore = acrossSeam.angleTo(acrossSeamTarget)
yawToward(acrossSeam, acrossSeamTarget, 0.1, -1)
assert.ok(Math.abs(acrossSeamBefore - acrossSeam.angleTo(acrossSeamTarget) - 0.1) < 1e-9, 'a turn across the -z axis goes the short way round')

// pitchToward is the vertical half: heading unchanged, tilt stepped by at most the allowed angle.
const tilting = pitchToward(new THREE.Vector3(1, 0, 0), new THREE.Vector3(1, 1, 0), 0.2)
assert.ok(Math.abs(Math.atan2(tilting.y, Math.hypot(tilting.x, tilting.z)) - 0.2) < 1e-12, 'pitch steps by the allowed angle')
assert.ok(Math.abs(tilting.z) < 1e-12 && tilting.x > 0, 'and the heading stays put')
assert.ok(Math.abs(tilting.length() - 1) < 1e-12, 'and the direction stays a unit vector')
assert.ok(Math.abs(pitchToward(new THREE.Vector3(1, 0, 0), new THREE.Vector3(1, 0.05, 0), 0.2).y - Math.sin(Math.atan2(0.05, 1))) < 1e-12, 'a pitch within reach is matched exactly')

// Together they turn an escape at exactly its own rate: one yaw step, no second step on top.
const arcStep = new THREE.Vector3(0, 0, 1)
yawToward(arcStep, new THREE.Vector3(1, 0, 0), 0.1, 1)
pitchToward(arcStep, new THREE.Vector3(1, 0, 0), 0.1)
assert.ok(Math.abs(arcStep.angleTo(new THREE.Vector3(0, 0, 1)) - 0.1) < 1e-12, 'an escape step turns by exactly its allowed angle')

const pitched = yawToward(new THREE.Vector3(0, 0.3, 1).normalize(), new THREE.Vector3(1, 0, 0), 0.5, 1)
assert.ok(Math.abs(pitched.y - new THREE.Vector3(0, 0.3, 1).normalize().y) < 1e-12, 'the arc turns heading only, leaving pitch for the ordinary step')
assert.ok(Math.abs(pitched.length() - 1) < 1e-12, 'and keeps the direction a unit vector')

// Ten deterministic mako edge approaches exercise the same steer -> turn-cap -> integrate ->
// clamp feedback used at runtime. Each starts exactly on a sloped side, aimed through it, with an
// inward target dead astern — the old normalized lerp could hold that pose indefinitely.
for (let run = 0; run < 10; run += 1) {
  const side = run % 2 === 0 ? 1 : -1
  const zT = 0.38 + run * 0.022
  const z = THREE.MathUtils.lerp(edgeMakoBounds.zMin, edgeMakoBounds.zMax, zT)
  const x = side * swimXRangeAtZ(edgeMakoBounds, z).xMax
  const position = new THREE.Vector3(x, edgeMakoY, z)
  const k = swimXRangeAtZ(edgeMakoBounds, z).xMax - swimXRangeAtZ(edgeMakoBounds, z + 1).xMax
  const heading = new THREE.Vector3(side, 0, k).normalize()
  const initialHeading = heading.clone()
  const target = position.clone().addScaledVector(heading, -edgeMakoBodyLength * 0.8)
  clampToSwimBounds(target, edgeMakoBounds)
  const targetDirection = new THREE.Vector3()
  let contacts = clampToSwimBoundsWithContacts(position, edgeMakoBounds)
  let escapedAt = null

  for (let frame = 0; frame < 360; frame += 1) {
    shapeSoloAgentSteeringDesired(targetDirection, position, target, heading, edgeMako, makoSwim)
    if (contacts) shapeDirectionForBoundaryContacts(targetDirection, position, edgeMakoBounds, contacts)
    const openStep = maxTurnRadiansForSpeed(makoSwim, edgeMakoBodyLength, 5.073, 1 / 60)
    const turnStep = boundaryAvoidanceTurnStep(
      openStep,
      position,
      heading,
      edgeMakoBounds,
      makoSwim,
      edgeMakoBodyLength,
      5.073,
      1 / 60,
    )
    turnDirectionTowardWithBoundaryRecovery(
      heading,
      targetDirection,
      turnStep,
      contacts !== 0 || turnStep > openStep + 1e-9,
      run % 4 < 2 ? 1 : -1,
    )
    position.addScaledVector(heading, 5.073 / 60)
    contacts = clampToSwimBoundsWithContacts(position, edgeMakoBounds)

    const legalHalfX = swimXRangeAtZ(edgeMakoBounds, position.z).xMax
    assert.ok(Math.abs(position.x) <= legalHalfX + 1e-9, `mako soak ${run} remains inside the sloped side bounds`)
    assert.ok(position.z >= edgeMakoBounds.zMin - 1e-9 && position.z <= edgeMakoBounds.zMax + 1e-9, `mako soak ${run} remains inside the depth bounds`)
    if (!(contacts & (SWIM_BOUNDARY_CONTACT_LEFT | SWIM_BOUNDARY_CONTACT_RIGHT))
      && legalHalfX - Math.abs(position.x) > 0.05) {
      escapedAt = frame + 1
      break
    }
  }

  assert.ok(escapedAt != null && escapedAt < 360, `mako soak ${run} leaves the contacted side instead of dwelling there`)
  assert.ok(initialHeading.angleTo(heading) > 0.5, `mako soak ${run} visibly banks during recovery`)
}

// --- school formation fits its bounds -------------------------------------------------------

// The leader keeps the school's goal this far from the vertical bounds, so it must reach every
// member's slot — a slot past it is a fish flattened against yMax. It should also be tight, or
// the school is kept needlessly out of the top and bottom of its band.
for (const count of [2, 95, 180, 275]) {
  const school = { id: `fit-${count}`, count, index: 0 }
  let highest = 0
  for (let index = 0; index < count; index += 1) {
    const slot = schoolFormationOffset({ ...school, index }, { ...sardine, id: `fit-${count}-${index}` })
    highest = Math.max(highest, Math.abs(slot.vertical))
  }
  const extent = schoolFormationVerticalHalfExtent(school, sardine)
  assert.ok(highest <= extent + 1e-9, `every slot of a ${count}-fish school sits within its vertical half-extent`)
  // A pair fills two slots and never reaches the formation's full height; a real school does.
  if (count >= 95) assert.ok(extent - highest < 0.25, `and the half-extent of a ${count}-fish school is not loose`)
}
assert.ok(Math.abs(schoolFormationVerticalHalfExtent({ id: 's', count: 180 }, sardine) - 3.98) < 0.01, 'the 180-sardine school reaches ~3.98 WU above and below its centre')

// The same across the ground plane: every slot, whichever way the school heads, sits within its
// horizontal half-extent, so a goal kept that far (plus the soft wall) inside the side, front and
// back walls keeps the whole formation off them.
for (const count of [2, 95, 180, 275]) {
  const school = { id: `fit-${count}`, count, index: 0 }
  let widest = 0
  for (let index = 0; index < count; index += 1) {
    const slot = schoolFormationOffset({ ...school, index }, { ...sardine, id: `fit-${count}-${index}` })
    widest = Math.max(widest, Math.hypot(slot.lateral, slot.longitudinal))
  }
  const extent = schoolFormationHorizontalHalfExtent(school, sardine)
  assert.ok(widest <= extent + 1e-9, `every slot of a ${count}-fish school sits within its horizontal half-extent`)
  if (count >= 95) assert.ok(extent - widest < 0.6, `and the horizontal half-extent of a ${count}-fish school is not loose (${(extent - widest).toFixed(2)} spare)`)
}

// The top bound is the water surface and stays hard: a fish held against it glides along it
// instead of pointing into it. Alignment spreads whatever the heading is through the school, so a
// heading left pitched into the ceiling kept a whole school pinned there.
const glideBounds = { yMin: -10, yMax: 3.9 }
const noseUp = new THREE.Vector3(0.3, 0.8, -0.5).normalize()
assert.equal(glideAlongCeiling(noseUp, new THREE.Vector3(0, 3.9, -15), glideBounds), true, 'a fish on its ceiling pointing up is flattened')
assert.equal(noseUp.y, 0, 'its heading no longer points into the ceiling')
assert.ok(Math.abs(noseUp.length() - 1) < 1e-12 && noseUp.x > 0 && noseUp.z < 0, 'and it keeps its horizontal direction')
const noseDownAtTop = new THREE.Vector3(0, -0.4, -1).normalize()
assert.equal(glideAlongCeiling(noseDownAtTop, new THREE.Vector3(0, 3.9, -15), glideBounds), false, 'a fish on its ceiling already heading down is left alone')
const noseUpBelowTop = new THREE.Vector3(0, 0.4, -1).normalize()
assert.equal(glideAlongCeiling(noseUpBelowTop, new THREE.Vector3(0, 3.5, -15), glideBounds), false, 'a fish below its ceiling may still climb')
const noseDownAtFloor = new THREE.Vector3(1, -0.5, 0).normalize()
assert.equal(glideAlongCeiling(noseDownAtFloor, new THREE.Vector3(0, -10, -15), glideBounds), false, 'the floor has no glide rule; the soft wall turns fish away first')

// The soft walls: nothing in open water, a push away from a bound that grows as it nears, and
// strong enough at the bound to outweigh a heading pointed straight into it.
assert.equal(verticalBoundRepulsion(-3, glideBounds, 1.8), 0, 'open water has no wall push')
assert.equal(verticalBoundRepulsion(3.9 - 1.8, glideBounds, 1.8), 0, 'the push starts at the edge of the band')
assert.ok(verticalBoundRepulsion(3.5, glideBounds, 1.8) < verticalBoundRepulsion(3.0, glideBounds, 1.8), 'nearer the ceiling pushes down harder')
assert.ok(verticalBoundRepulsion(3.0, glideBounds, 1.8) < 0, 'the ceiling pushes down')
assert.ok(verticalBoundRepulsion(-9.5, glideBounds, 1.8) > 0, 'the floor pushes up')
assert.ok(verticalBoundRepulsion(3.9, glideBounds, 1.8) < -1, 'at the ceiling the push outweighs a heading straight up')
assert.ok(verticalBoundRepulsion(-10, glideBounds, 1.8) > 1, 'and at the floor one straight down')
assert.equal(verticalBoundRepulsion(3.9, glideBounds, 0), 0, 'no band, no push')

// The side, front and back walls get the same two rules. They were only a clamp, which held a fish
// on the wall still pointing into it; alignment spread that heading, and in review a whole school
// of 95 sardines sat on the front wall for 12 s, then folded into its corner with a side wall.
{
  const wallBounds = { yMin: -10, yMax: 3.9, zMin: -30, zMax: -7 }
  const push = new THREE.Vector3()
  const middleZ = -18
  const halfX = swimXRangeAtZ(wallBounds, middleZ).xMax
  const sideK = halfX - swimXRangeAtZ(wallBounds, middleZ + 1).xMax
  const rightWallNormal = new THREE.Vector3(1, 0, sideK).normalize()
  const leftWallNormal = new THREE.Vector3(-1, 0, sideK).normalize()
  assert.deepEqual(horizontalBoundRepulsion(push, new THREE.Vector3(0, 0, middleZ), wallBounds, 1.8).toArray(), [0, 0, 0], 'open water has no wall push')
  assert.equal(horizontalBoundRepulsion(push, new THREE.Vector3(0, 0, -7 - 1.8), wallBounds, 1.8).z, 0, 'the push starts at the edge of the band')
  const nearFront = horizontalBoundRepulsion(push, new THREE.Vector3(0, 0, -7.5), wallBounds, 1.8).z
  const lessNearFront = horizontalBoundRepulsion(push, new THREE.Vector3(0, 0, -8.2), wallBounds, 1.8).z
  assert.ok(nearFront < lessNearFront && lessNearFront < 0, 'the front wall pushes back, harder nearer it')
  assert.ok(horizontalBoundRepulsion(push, new THREE.Vector3(0, 0, -7), wallBounds, 1.8).z < -1, 'at the front wall the push outweighs a heading straight into it')
  assert.ok(horizontalBoundRepulsion(push, new THREE.Vector3(0, 0, -30), wallBounds, 1.8).z > 1, 'and at the back wall')
  assert.ok(horizontalBoundRepulsion(push, new THREE.Vector3(halfX, 0, middleZ), wallBounds, 1.8).dot(rightWallNormal) < -1, 'the right wall pushes inward harder than an outward heading')
  assert.ok(horizontalBoundRepulsion(push, new THREE.Vector3(-halfX, 0, middleZ), wallBounds, 1.8).dot(leftWallNormal) < -1, 'the left wall pushes inward harder than an outward heading')
  // The side walls follow the camera's view: narrower near the front. A fish 1 WU inside the
  // back of the tank's side wall is well outside the front's, so it is pushed there only.
  const frontHalfX = swimXRangeAtZ(wallBounds, -7.5).xMax
  assert.ok(frontHalfX < halfX, 'the side walls are closer together near the front')
  assert.ok(horizontalBoundRepulsion(push, new THREE.Vector3(frontHalfX - 0.2, 0, -7.5), wallBounds, 1.8).x < 0, 'the side push is read at the fish\'s own depth')
  assert.equal(horizontalBoundRepulsion(push, new THREE.Vector3(halfX, 0, middleZ), wallBounds, 0).lengthSq(), 0, 'no band, no push')
  assert.equal(horizontalBoundRepulsion(push, new THREE.Vector3(halfX, 0, middleZ), wallBounds, 1.8).y, 0, 'and never a vertical one')

  const intoFront = new THREE.Vector3(0.3, 0.2, 0.9).normalize()
  assert.equal(glideAlongWalls(intoFront, new THREE.Vector3(0, 0, -7), wallBounds), true, 'a fish on the front wall heading into it is turned')
  assert.equal(intoFront.z, 0, 'its heading no longer points into the wall')
  assert.ok(Math.abs(intoFront.length() - 1) < 1e-12 && intoFront.x > 0 && intoFront.y > 0, 'and it keeps the rest of its direction')
  const awayFromFront = new THREE.Vector3(0.3, 0, -0.9).normalize()
  assert.equal(glideAlongWalls(awayFromFront, new THREE.Vector3(0, 0, -7), wallBounds), false, 'one already heading away is left alone')
  const intoFrontInside = new THREE.Vector3(0, 0, 1)
  assert.equal(glideAlongWalls(intoFrontInside, new THREE.Vector3(0, 0, -8), wallBounds), false, 'one short of the wall may still swim toward it')
  const intoRight = new THREE.Vector3(0.9, 0, -0.4).normalize()
  assert.equal(glideAlongWalls(intoRight, new THREE.Vector3(halfX, 0, middleZ), wallBounds), true, 'on the right wall heading into it, it is turned')
  assert.ok(Math.abs(intoRight.dot(rightWallNormal)) < 1e-9 && intoRight.z < 0, 'it follows the real sloped side plane')
  const straightIntoBack = new THREE.Vector3(0, 0, -1)
  glideAlongWalls(straightIntoBack, new THREE.Vector3(4, 0, -30), wallBounds)
  assert.ok(Math.abs(straightIntoBack.length() - 1) < 1e-12 && straightIntoBack.x < 0 && straightIntoBack.z === 0, 'heading straight into a wall, it turns along it toward the middle')
  const intoCorner = new THREE.Vector3(0.7, 0, 0.7).normalize()
  const cornerHalfX = swimXRangeAtZ(wallBounds, -7).xMax
  glideAlongWalls(intoCorner, new THREE.Vector3(cornerHalfX, 0, -7), wallBounds)
  assert.ok(Math.abs(intoCorner.length() - 1) < 1e-12 && intoCorner.z < 0, 'wedged in a corner, it turns out of it along the side wall, back into the tank')
}

// A mako exposes the side-plane mismatch most clearly: pure +Z narrows the legal X range, so a
// heading with x=0 is still outward at the right edge. It must acquire the coupled -X tangent.
{
  const sidePosition = new THREE.Vector3(edgeMakoSideX, edgeMakoY, edgeMakoSideZ)
  const sideK = edgeMakoSideX - swimXRangeAtZ(edgeMakoBounds, edgeMakoSideZ + 1).xMax
  const rightNormal = new THREE.Vector3(1, 0, sideK).normalize()
  const towardCamera = new THREE.Vector3(0, 0, 1)
  assert.equal(glideAlongWalls(towardCamera, sidePosition, edgeMakoBounds), true, 'toward-camera travel on the right side is outward')
  assert.ok(towardCamera.x < 0 && towardCamera.z > 0, 'side glide couples -X with +Z along the frustum plane')
  assert.ok(Math.abs(towardCamera.dot(rightNormal)) < 1e-9, 'the corrected glide has no outward side component')
  const tangentAdvance = sidePosition.clone().addScaledVector(towardCamera, 0.25)
  assert.ok(tangentAdvance.x <= swimXRangeAtZ(edgeMakoBounds, tangentAdvance.z).xMax + 1e-9, 'the corrected glide advances without needing a clamp')

  const exactTangent = new THREE.Vector3(
    swimXRangeAtZ(edgeMakoBounds, edgeMakoSideZ + 1).xMax - edgeMakoSideX,
    0,
    1,
  ).normalize()
  const exactTangentBefore = exactTangent.clone()
  assert.equal(glideAlongWalls(exactTangent, sidePosition, edgeMakoBounds), false, 'a true side-plane tangent is already valid')
  assert.ok(exactTangent.angleTo(exactTangentBefore) < 1e-12, 'a valid side tangent is unchanged')

  const inwardDespitePositiveX = new THREE.Vector3(0.25, 0, -1).normalize()
  const inwardBefore = inwardDespitePositiveX.clone()
  assert.equal(glideAlongWalls(inwardDespitePositiveX, sidePosition, edgeMakoBounds), false, 'rearward widening makes a positive-X heading inward')
  assert.ok(inwardDespitePositiveX.angleTo(inwardBefore) < 1e-12, 'an already-inward side route is preserved')

  const corner = new THREE.Vector3(
    swimXRangeAtZ(edgeMakoBounds, edgeMakoBounds.zMax).xMax,
    edgeMakoY,
    edgeMakoBounds.zMax,
  )
  const cornerTarget = corner.clone().add(new THREE.Vector3(10, 0, 10))
  const cornerDesired = new THREE.Vector3()
  shapeSoloAgentSteeringDesired(
    cornerDesired,
    corner,
    cornerTarget,
    new THREE.Vector3(1, 0, 1).normalize(),
    edgeMako,
    makoSwim,
  )
  const cornerSideK = swimXRangeAtZ(edgeMakoBounds, edgeMakoBounds.zMax).xMax
    - swimXRangeAtZ(edgeMakoBounds, edgeMakoBounds.zMax + 1).xMax
  const cornerRightNormal = new THREE.Vector3(1, 0, cornerSideK).normalize()
  assert.ok(Number.isFinite(cornerDesired.x + cornerDesired.y + cornerDesired.z), 'corner recovery remains finite')
  assert.ok(Math.abs(cornerDesired.length() - 1) < 1e-12, 'corner recovery remains normalized')
  assert.ok(cornerDesired.dot(cornerRightNormal) <= 1e-9, 'corner recovery satisfies the sloped side plane')
  assert.ok(cornerDesired.z <= 1e-9, 'corner recovery also satisfies the front plane')
  const cornerAdvance = corner.clone().addScaledVector(cornerDesired, 0.25)
  assert.ok(cornerAdvance.z <= edgeMakoBounds.zMax + 1e-9, 'corner recovery does not cross the front plane')
  assert.ok(cornerAdvance.x <= swimXRangeAtZ(edgeMakoBounds, cornerAdvance.z).xMax + 1e-9, 'corner recovery does not cross the side plane')

  const postBoidOutward = new THREE.Vector3(1, 0, 1).normalize()
  assert.equal(
    shapeDirectionForBoundaryContacts(
      postBoidOutward,
      corner,
      edgeMakoBounds,
      SWIM_BOUNDARY_CONTACT_RIGHT | SWIM_BOUNDARY_CONTACT_FRONT,
    ),
    true,
    'runtime contact feedback corrects an outward direction added after base steering',
  )
  assert.ok(postBoidOutward.dot(cornerRightNormal) < 0 && postBoidOutward.z < 0, 'contact feedback leaves both corner planes strictly inward')

  // The rear-side normals are obtuse, so a naive sequence of projections can make the first
  // plane outward again. The combined active-set correction must satisfy both at once.
  const rearCorner = new THREE.Vector3(
    swimXRangeAtZ(edgeMakoBounds, edgeMakoBounds.zMin).xMax,
    edgeMakoY,
    edgeMakoBounds.zMin,
  )
  const rearSideK = swimXRangeAtZ(edgeMakoBounds, edgeMakoBounds.zMin).xMax
    - swimXRangeAtZ(edgeMakoBounds, edgeMakoBounds.zMin + 1).xMax
  const rearRightNormal = new THREE.Vector3(1, 0, rearSideK).normalize()
  const rearCornerOutward = new THREE.Vector3(1, 0, -0.2).normalize()
  shapeDirectionForBoundaryContacts(rearCornerOutward, rearCorner, edgeMakoBounds)
  assert.ok(rearCornerOutward.dot(rearRightNormal) <= 1e-9, 'rear-corner recovery satisfies the sloped side plane')
  assert.ok(rearCornerOutward.z >= -1e-9, 'rear-corner recovery also satisfies the back plane')
}

// --- school alarm wave -------------------------------------------------------------------

// A startled member's alarm spreads through its school as a wave: it reaches nearer fish first,
// weakens with distance, outruns the predator, and fades.
const alarmAt = x => new THREE.Vector3(x, 0, -15)
const wave = { alarms: [] }
raiseSchoolAlarm(wave, alarmAt(0))
assert.equal(schoolAlarmAt(wave, alarmAt(0)), 1, 'the startled fish is fully alarmed at once')
assert.equal(schoolAlarmAt(wave, alarmAt(6)), 0, 'a fish 6 WU away has not been reached yet')
advanceSchoolAlarms(wave, 0.5)
const alarmNear = schoolAlarmAt(wave, alarmAt(3))
const alarmFar = schoolAlarmAt(wave, alarmAt(6))
assert.ok(alarmNear > alarmFar && alarmFar > 0, 'once reached, nearer fish are more alarmed')
assert.equal(schoolAlarmAt(wave, alarmAt(12.5)), 0, 'the alarm does not reach past its range')
assert.equal(schoolAlarmAt(null, alarmAt(0)), 0, 'a fish with no school has no school alarm')

// The point of a wave: it tells a fish 5 WU away about a mako before the mako could get there.
const race = { alarms: [] }
raiseSchoolAlarm(race, alarmAt(0))
advanceSchoolAlarms(race, (5 / 4.7) * 0.5)
assert.ok(schoolAlarmAt(race, alarmAt(5)) > 0, 'the alarm crosses 5 WU in half the time a cruising mako takes')

advanceSchoolAlarms(wave, 6)
assert.ok(schoolAlarmAt(wave, alarmAt(0)) < 0.1, 'the alarm fades once the wave has passed')

// A mako pass startles dozens of neighbours at once; they add one wave, not dozens.
const merged = { alarms: [] }
raiseSchoolAlarm(merged, alarmAt(0))
raiseSchoolAlarm(merged, alarmAt(0.5))
assert.equal(merged.alarms.length, 1, 'a startle beside a fresh wave joins it')
raiseSchoolAlarm(merged, alarmAt(6))
assert.equal(merged.alarms.length, 2, 'a startle elsewhere starts its own wave')
advanceSchoolAlarms(merged, 0.5)
raiseSchoolAlarm(merged, alarmAt(0.5))
assert.equal(merged.alarms.length, 3, 'and so does a later startle in the same place')

const capped = { alarms: [] }
for (let i = 0; i < 20; i += 1) raiseSchoolAlarm(capped, alarmAt(i * 2))
assert.equal(capped.alarms.length, 12, 'live waves are capped')
advanceSchoolAlarms(capped, 60)
assert.equal(capped.alarms.length, 0, 'spent waves are dropped')

// --- registry accessors -------------------------------------------------------------

withRegistry([[sardine, sardineSwim, { x: 1, y: 2, z: -15 }]], () => {
  const entry = getFishEntry(sardine.id)
  assert.ok(entry, 'a registered fish is readable by id')
  assert.equal(entry.species, 'amblygaster-sirm', 'the entry carries its species')
  assert.equal(entry.biome, 'ocean', 'the entry carries its biome')
  assert.equal(entry.schoolId, null, 'an unschooled fish has no school id')
  assert.equal(entry.speed, 0, 'a fish registered without a speed reads as stationary')
  // Every frame after the first updates the existing entry, so speed must be refreshed there
  // too — otherwise it stays at its first-frame 0 and evasion silently never happens.
  updateFishRegistry({ position: new THREE.Vector3(1, 2, -15) }, sardine, sardineSwim, null, new THREE.Vector3(0, 0, -1), 1.5)
  assert.equal(getFishEntry(sardine.id).speed, 1.5, 'an existing entry picks up its new speed')
})
assert.equal(getFishEntry(sardine.id), undefined, 'an unregistered fish reads back as undefined')

// --- per-frame allocation caches ------------------------------------------------------

// swimBounds is called several times per fish per frame, so each swim profile keeps the last
// bounds it produced. Same arguments -> the same shared object; it must be frozen so no caller
// can corrupt another fish's bounds, and different arguments must not return stale bounds.
const cachedBounds = swimBounds('epipelagic', sardineSwim, 0.8)
assert.equal(swimBounds('epipelagic', sardineSwim, 0.8), cachedBounds, 'repeat calls reuse one bounds object')
assert.ok(Object.isFrozen(cachedBounds), 'shared bounds are frozen')
const otherZone = swimBounds('mesopelagic', sardineSwim, 0.8)
assert.notEqual(otherZone, cachedBounds, 'a different depth zone is not served from the cache')
// The sardine sets its own vertical bounds, so check the zone reaches the numbers with the mako,
// whose top still comes from its depth band.
const makoEpipelagic = swimBounds('epipelagic', makoSwim, 1)
assert.ok(swimBounds('mesopelagic', makoSwim, 1).yMax < makoEpipelagic.yMax, 'and really is the deeper band')
assert.deepEqual(swimBounds('epipelagic', makoSwim, 1), makoEpipelagic, 'switching back recomputes the same bounds (the cache holds only the last)')
assert.equal(cachedBounds.yMax, 3.9, 'the sardine\'s top bound sits just under the water surface')
assert.deepEqual(
  swimBounds('epipelagic', { ...sardineSwim }, 0.8),
  swimBounds('epipelagic', sardineSwim, 0.8),
  'a fresh profile with the same values computes the same bounds',
)

// Boid params are cached per swim profile too, keyed by species so a profile object shared
// across species (as tests do) can never hand one species another's menace.
withRegistry([], () => {
  const sharedSwim = { bodyLengthWU: 2 }
  updateFishRegistry({ position: new THREE.Vector3() }, { ...mako, id: 'p1' }, sharedSwim)
  updateFishRegistry({ position: new THREE.Vector3(5, 0, 0) }, { ...sardine, id: 'p2' }, sharedSwim)
  assert.equal(getFishEntry('p1').repulser, true, 'the mako is a repulser')
  assert.equal(getFishEntry('p2').repulser, false, 'the sardine is not, even through the same profile')
  assert.equal(getFishEntry('p1').repulsionScale, 2.2, 'the mako gets the repulser scale')
  assert.equal(getFishEntry('p2').repulsionScale, 1, 'the sardine does not inherit it from the cache')
})

// --- large-body clearance --------------------------------------------------------------

// A mako crossing just above the middle of a whale shark: as spheres among a few neighbours they
// barely react (the mako's boid forces cap at 0.06), but as capsules the mako is pushed up and
// over, well past that cap. Far apart, nothing.
{
  const whaleShark = { id: 'whale-shark', species: 'rhincodon-typus', lifeStage: 'juvenile', biome: 'ocean', size: 1 }
  const whaleSwim = resolveSwimProfile(whaleShark)
  assert.equal(whaleSwim.bodyLengthWU, 24, 'a juvenile whale shark is 24 WU at size 1')
  const crossingMako = { id: 'crossing-mako', species: 'isurus-oxyrinchus', biome: 'ocean', size: 1 }
  const makoSelf = { position: new THREE.Vector3(6, 0.5, -20) }
  withRegistry([
    [whaleShark, whaleSwim, { x: 0, y: 0, z: -20 }],
    [crossingMako, makoSwim, { x: 6, y: 0.5, z: -20 }],
  ], () => {
    computeBoidSteering(steering, makoSelf, crossingMako, makoSwim, null, new THREE.Vector3(-1, 0, 0))
    assert.ok(steering.y > 0.5, `a mako crossing a whale shark's back is pushed over it (got y ${steering.y.toFixed(3)})`)
    assert.ok(Math.abs(steering.x) < 1e-6, 'the push leaves out its own heading, so it dodges rather than brakes')
  })
  const farMako = { position: new THREE.Vector3(80, 0.5, -20) }
  withRegistry([
    [whaleShark, whaleSwim, { x: 0, y: 0, z: -20 }],
    [crossingMako, makoSwim, { x: 80, y: 0.5, z: -20 }],
  ], () => {
    computeBoidSteering(steering, farMako, crossingMako, makoSwim, null, new THREE.Vector3(-1, 0, 0))
    assert.ok(steering.length() <= 0.0600001, 'a whale shark far off adds no clearance push')
  })
}

// --- module constants still shared with Fish.jsx -------------------------------------

assert.equal(SWIM_BOX.z, 7.4, 'the swim box depth is unchanged by the extraction')

console.log('fish swim tests passed')

// Wide-winged school startup: every animal must fit without collapsing rows against a wall.
// Exercise many visit seeds and every pair at the maximum tank size, in the shared travel frame.
const ray = { id: '464', species: 'mobula-munkiana', depthZone: 'epipelagic', size: 0.85 }
const raySwim = resolveSwimProfile(ray)
const rayBounds = swimBounds(ray.depthZone, raySwim, ray.size)
const rayWidth = raySwim.bodyLengthWU * ray.size * raySwim.schoolFormation.spacingScale
assert.equal(raySwim.burstEnabled, false)
assert.equal(raySwim.turnSpeedupEnabled, false)
for (let visit = 0; visit < 40; visit += 1) {
  const school = { id: `ray-spawn-${visit}`, count: 60, index: 0 }
  const state = getSchoolState(school, ray, raySwim)
  const slots = []
  for (let index = 0; index < school.count; index += 1) {
    const slot = schoolFormationOffset({ ...school, index }, { ...ray, id: String(464 + index) })
    const heading = state.migrationDir
    const position = state.center.clone().add(new THREE.Vector3(
      heading.z * slot.lateral + heading.x * slot.longitudinal,
      slot.vertical,
      -heading.x * slot.lateral + heading.z * slot.longitudinal,
    ))
    assert.ok(position.toArray().every(Number.isFinite), 'spawn coordinates are finite')
    assert.ok(position.distanceTo(clampToSwimBounds(position.clone(), rayBounds)) < 1e-9, 'no slot needs a boundary clamp')
    assert.ok(Math.hypot(slot.lateral, slot.longitudinal) <= schoolFormationHorizontalHalfExtent(school, ray) + 1e-9)
    assert.ok(Math.abs(slot.vertical) <= schoolFormationVerticalHalfExtent(school, ray) + 1e-9)
    for (const other of slots) {
      assert.ok(
        ((slot.lateral - other.lateral) / (rayWidth * raySwim.schoolFormation.lateralBodyLengths)) ** 2 +
        ((slot.longitudinal - other.longitudinal) / (rayWidth * raySwim.schoolFormation.longitudinalBodyLengths)) ** 2 +
        ((slot.vertical - other.vertical) / (rayWidth * raySwim.schoolFormation.verticalBodyLengths)) ** 2 >= 1 - 1e-9,
        'the anisotropic wing-clearance envelopes do not overlap',
      )
    }
    slots.push(slot)
  }
  assert.equal(new Set(slots.map(slot => slot.vertical.toFixed(5))).size, 60, 'no shared height layers')
  assert.equal(new Set(slots.map(slot => slot.lateral.toFixed(5))).size, 60, 'no shared lateral columns')
  releaseSchoolState(school.id, state)
}
console.log('ray school spawn: 40 visits, 60 slots each; bounds and pairwise wing clearance passed')

// Comfortable position band: no continual station tug, then an eased return. The free band is
// 0.15 of a width (0.6 WU for a 4 WU ray), eased back to full by 0.4 (1.6 WU).
assert.equal(schoolPositionCorrection(0.5, 4, raySwim.schoolFormation), 0)
assert.equal(schoolPositionCorrection(0.6, 4, raySwim.schoolFormation), 0)
const bandCorrection = schoolPositionCorrection(1.0, 4, raySwim.schoolFormation)
assert.ok(bandCorrection > 0 && bandCorrection < schoolPositionCorrection(1.5, 4, raySwim.schoolFormation))
// Height errors count against the narrower layer gap.
assert.ok(Math.abs(formationLayerScale(raySwim.schoolFormation) - 1.25 / 0.6) < 1e-9)
assert.equal(schoolPositionCorrection(1, 4, {}), 1, 'legacy profiles retain their correction')

// A larger adult must not inherit the juvenile's compact camera-edge turns.
// Its room contains the tuna school's room, with enough extra side clearance
// for half of the 9.3 m body to leave view before meeting a side wall.
{
  const adult = { id: 'adult-whale-room', species: 'rhincodon-typus', lifeStage: 'adult', depthZone: 'epipelagic', size: 9.3 / 20 }
  const juvenile = { ...adult, id: 'juvenile-whale-room', lifeStage: 'juvenile', size: 1 }
  const tuna = { ...adult, id: 'tuna-room', species: 'thunnus-albacares', size: 0.6 }
  const adultSwim = resolveSwimProfile(adult)
  const adultRoom = swimBounds(adult.depthZone, adultSwim, adult.size)
  const juvenileRoom = swimBounds(juvenile.depthZone, resolveSwimProfile(juvenile), juvenile.size)
  const tunaRoom = swimBounds(tuna.depthZone, resolveSwimProfile(tuna), tuna.size)
  assert.ok(adultRoom.zMin < tunaRoom.zMin && adultRoom.zMax > tunaRoom.zMax, 'adult can roam beyond both ends of the tuna room')
  assert.ok(adultRoom.yMin < tunaRoom.yMin && adultRoom.yMax >= tunaRoom.yMax, 'adult has more depth without raising the surface limit')
  for (let z = tunaRoom.zMin; z <= tunaRoom.zMax; z += 5) {
    assert.ok(swimXRangeAtZ(adultRoom, z).xMax > swimXRangeAtZ(tunaRoom, z).xMax + creatureBodyLength(adult, adultSwim) / 2, 'adult side walls clear the tuna room by more than half its body')
  }
  // No live row is a juvenile since 2026-10-28; its profile takes the shared Open Sea room,
  // while the adult keeps its own wider wedge.
  assert.equal(juvenileRoom.wedge?.margin, 36, 'juvenile uses the shared Open Sea wedge')
  assert.equal(adultRoom.wedge?.margin, 150, 'adult keeps its own wider wedge')
}

// Broad walls are turning space, not a request to spawn/patrol off camera.
// Goal clipping must keep spawn and chosen goals in the inner region while
// leaving the outer wall object and an unconfigured species unchanged.
{
  const adult = { id: 'visible-whale', species: 'rhincodon-typus', lifeStage: 'adult', depthZone: 'epipelagic', size: 9.3 / 20 }
  const swim = resolveSwimProfile(adult)
  const bounds = swimBounds(adult.depthZone, swim, adult.size)
  const before = JSON.stringify(bounds)
  const room = insetSwimBox(bounds, creatureBodyLength(adult, swim), 0, swim.goalBounds)
  const rand = mulberry32(410)
  const point = new THREE.Vector3()
  const heading = new THREE.Vector3(1, 0, 0)
  const from = new THREE.Vector3(0, -5, -60)
  const insideGoal = point => Math.abs(point.x) <= swim.goalBounds.halfX
    && point.y >= swim.goalBounds.yMin && point.y <= swim.goalBounds.yMax
    && point.z >= swim.goalBounds.zMin && point.z <= swim.goalBounds.zMax
  assert.ok(room.zMax > room.zMin && room.x > 0, 'the goal region has room to travel')
  for (let i = 0; i < 100; i++) {
    assert.ok(insideGoal(pickSoloAgentTarget(point, adult, swim, rand)), 'fresh shark starts among its visible goals')
    pickGoalAcross(point, from, room, rand, heading)
    assert.ok(insideGoal(point), 'roaming goals stay in the visible region')
  }
  assert.equal(JSON.stringify(bounds), before, 'goal clipping never moves the wide walls')
  const legacy = insetSwimBox(bounds, 10)
  assert.equal(legacy.zMin, bounds.zMin + 10, 'omitting goal bounds keeps legacy inset behavior')
  const clipped = insetSwimBox(bounds, 10, 0, { halfX: 9999, yMin: -9999, yMax: 9999, zMin: -9999, zMax: 9999 })
  assert.ok(clipped.zMin >= bounds.zMin + 10 && clipped.zMax <= bounds.zMax - 10, 'oversized goal region remains inside walls')
}
