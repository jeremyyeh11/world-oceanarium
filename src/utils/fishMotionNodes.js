import { Vector2, Vector3, Vector4 } from 'three'
import {
  Fn, abs, attribute, clamp, cos, cross, dot, float, fract, max, min, mix, normalLocal, normalize,
  positionGeometry, positionLocal, pow, select, sin, uniform, vec2, vec3,
} from 'three/tsl'
import { RIDE_BEND_START } from '../components/fishSwim.js'

// The four rig-free swimming motions as TSL nodes: caudal-vertex, mola-mask-vertex,
// disc-wave-vertex and foil-flap-vertex (docs/procedural/).
//
// Using it:
//   const motion = createFishMotion(proceduralVertex, geometry, helpers)
//   material.positionNode = motion.positionNode   // one material for every fish of the species
//   const values = motion.createValues()          // one per fish
//   mesh.userData.fishMotion = values             // on each of the fish's meshes that take the motion
//   values.phase.value = ...                      // each frame
//
// Bind after cloning a model: Object3D.clone() copies userData, so a clone would keep a dead copy.
//
// Hooks (NodeMaterial.setupPosition): the renderer applies morph targets, then skinning, then
// instancing to positionLocal/normalLocal, and only then evaluates positionNode. So a positionNode
// that reads positionLocal bends the morphed shape (folded spines wave with the body), and the
// other three act on the final local position. An InstancedMesh would hand it placed positions, so
// these are not for instanced fish. material.normalNode is the fragment's view-space normal, too late
// for this: the turned normal is assigned to normalLocal inside positionNode, the way three's own
// morph and skinning nodes do it. Keep turnNormal free of .assign() on its own temporaries: r188
// looks for dead code in the vertex position before it knows the fragment reads the normal
// (NodeBuilder.build, context.position), and silently drops them.
//
// Per-fish values reach the shader through onObjectUpdate, which runs for every drawn object in
// every pass just before that object's uniform buffer is compared and uploaded. A material with
// any node set is refreshed on every draw (NodeMaterialObserver.hasNode), and the shadow pass
// takes the material's positionNode along, so shadows swim too. Each drawn object owns its buffer.

const STATE_NAMES = ['phase', 'speed', 'turn', 'burst']
// The one extra per-fish value some types take: a remora's bend onto its host, a turtle's glide.
const EXTRA_NAME = { 'caudal-vertex': 'hug', 'foil-flap-vertex': 'glide' }
const AXES = ['x', 'y', 'z']
const TAU = 6.2831853

const cache = new WeakMap()
let created = 0

/**
 * The motion for a species' `proceduralAnimation` over `geometry` (whose bounds and paint it
 * reads), or null when there is none to apply. The same config and geometry return the same
 * motion, and equal `key`s mean the same nodes, so they can share one material.
 *
 * `helpers` are the readers of the model in src/components/fishMotionRig.js: proceduralAxisIndex,
 * proceduralAxisMin, proceduralAxisMax, molaMaskFrame, molaFinBases, discWaveSpan and foilFlapRig.
 *
 * - `uniforms`: every value by name, each with `.value`. The per-fish ones (phase, speed, turn,
 *   burst, hug, glide) only move meshes with no `userData.fishMotion`: a lone specimen can write
 *   them directly. The rest are the species' constants.
 * - `createValues()`: one fish's own set of the per-fish values.
 * - `positionNode`: normal and position together, ready for the material. Share this one: a fresh
 *   displace() call is a new node, and the renderer would build its shader again.
 * - `displace(position)`, `turnNormal(normal, restPosition)`: the parts, for composing.
 */
export function createFishMotion(proceduralVertex, geometry, helpers) {
  const build = BUILDERS[proceduralVertex?.type]
  if (!build || !geometry?.getAttribute('position')) return null
  let byConfig = cache.get(geometry)
  if (!byConfig) cache.set(geometry, byConfig = new WeakMap())
  let motion = byConfig.get(proceduralVertex)
  if (!motion) {
    if (!geometry.boundingBox) geometry.computeBoundingBox()
    byConfig.set(proceduralVertex, motion = assemble(proceduralVertex, build, geometry, helpers))
  }
  return motion
}

function assemble(config, build, geometry, helpers) {
  const extra = EXTRA_NAME[config.type]
  const createValues = () => Object.fromEntries(
    [...STATE_NAMES, ...(extra ? [extra] : [])].map(name => [name, { value: 0 }]),
  )
  const own = createValues()
  const valuesOf = object => object.userData.fishMotion ?? own
  // Packed, so a fish costs one update and one compare rather than four.
  const state = uniform(new Vector4()).onObjectUpdate(({ object }, node) => {
    const values = valuesOf(object)
    node.value.set(values.phase.value, values.speed.value, values.turn.value, values.burst.value)
  })
  const fish = { phase: state.x, speed: state.y, turn: state.z, burst: state.w }
  if (extra) fish[extra] = uniform(0).onObjectUpdate(({ object }) => valuesOf(object)[extra]?.value ?? 0)

  const { constants, shape, displace, turnNormal } = build(config, geometry, helpers, fish)
  created += 1
  return {
    key: `${config.type}:${shape}#${created}`,
    uniforms: { ...own, ...constants },
    createValues,
    displace: position => Fn(([p], builder) => displace(p.toVar(), builder))(position),
    turnNormal: (normal, restPosition = positionGeometry) => (
      Fn(([n, rest], builder) => turnNormal(n.toVar(), rest, builder))(normal, restPosition)
    ),
    positionNode: Fn((builder) => {
      // Flat shading takes its normal from the bent surface, and the shadow pass needs none.
      if (builder.geometry.hasAttribute('normal') && !builder.isFlatShading() && !builder.material.isShadowPassMaterial) {
        normalLocal.assign(turnNormal(normalLocal.toVar(), positionGeometry, builder))
      }
      return displace(positionLocal.toVar(), builder)
    })(),
  }
}

// The model's motion paint. An unpainted part of a painted model (an eye) reads as black.
function motionPaint(builder) {
  return builder.geometry.hasAttribute('color_1') ? attribute('color_1', 'vec4').xyz.clamp(0, 1).toVar() : vec3(0)
}

const axis = name => vec3(name === 'x' ? 1 : 0, name === 'y' ? 1 : 0, name === 'z' ? 1 : 0)
const sideOf = x => select(x.lessThan(0), float(-1), float(1))
// Zero-slope quintic: 0 to 1 with no kink at either end.
const quintic = w => w.mul(w).mul(w).mul(w.mul(w.mul(6).sub(15)).add(10))

// A stroke that goes down in `downFraction` of the cycle and back up in the rest, each eased:
// `beat` is 1 at the top and -1 at the bottom, `t` how far through the half it is, `share` that
// half's part of the cycle.
function strokeBeat(angle, downFraction) {
  const down = clamp(downFraction, 0.05, 0.95).toVar()
  const p = fract(angle.div(TAU)).toVar()
  const falling = p.lessThan(down).toVar()
  const share = select(falling, down, down.oneMinus()).toVar()
  const t = select(falling, p, p.sub(down)).div(share).toVar()
  const eased = t.mul(t).mul(t.mul(-2).add(3)).toVar()
  const beat = select(falling, eased.mul(-2).add(1), eased.mul(2).sub(1)).toVar()
  return { beat, falling, share, t }
}

function caudalMotion(config, geometry, helpers, fish) {
  const { proceduralAxisIndex, proceduralAxisMin, proceduralAxisMax } = helpers
  const source = proceduralAxisIndex(config.sourceAxis, 2)
  const lateral = proceduralAxisIndex(config.lateralAxis, source === 0 ? 2 : 0)
  const tailAtMax = Boolean(config.tailAtMaxZ)
  const along = AXES[source]
  const sideways = AXES[lateral]
  const upward = AXES[3 - source - lateral]
  const u = {
    minSource: uniform(proceduralAxisMin(geometry.boundingBox, source)),
    maxSource: uniform(proceduralAxisMax(geometry.boundingBox, source)),
    amplitude: uniform(config.amplitude ?? 0.16),
    waveTravel: uniform(config.waveTravel ?? 5.2),
    flexStart: uniform(config.flexStart ?? 0.18),
    flexFull: uniform(config.flexFull ?? 0.82),
    turnStrength: uniform(config.turnStrength ?? 0.22),
    burstAmplitude: uniform(config.burstAmplitude ?? 0.55),
    // A clamped remora's bend onto its host starts here; `hug` is its depth at the tail.
    hugStart: uniform(RIDE_BEND_START),
  }

  // How far along the body (0 nose, 1 tail) a coordinate is, and its slope.
  const tailAt = (coordinate) => {
    const bodyLength = max(0.0001, u.maxSource.sub(u.minSource)).toVar()
    const distance = tailAtMax ? coordinate.sub(u.minSource) : u.maxSource.sub(coordinate)
    return { tail01: distance.div(bodyLength).clamp(0, 1).toVar(), slope: float(tailAtMax ? 1 : -1).div(bodyLength).toVar() }
  }
  const swimCurve = ({ tail01, slope: tailSlope }) => {
    const flexRange = max(0.0001, u.flexFull.sub(u.flexStart)).toVar()
    const flexT = tail01.sub(u.flexStart).div(flexRange).clamp(0, 1).toVar()
    const flex = flexT.mul(flexT).mul(flexT.mul(-2).add(3)).toVar()
    const flexSlope = select(
      tail01.greaterThan(u.flexStart).and(tail01.lessThan(u.flexFull)),
      flexT.mul(6).mul(flexT.oneMinus()).div(flexRange).mul(tailSlope),
      float(0),
    ).toVar()
    const wavePhase = fish.phase.sub(tail01.mul(u.waveTravel)).toVar()
    const wave = sin(wavePhase).toVar()
    const waveSlope = cos(wavePhase).mul(u.waveTravel.negate()).mul(tailSlope)
    const stroke = u.amplitude.mul(mix(0.42, 1, fish.speed)).mul(fish.burst.mul(u.burstAmplitude).add(1)).toVar()
    const bend = fish.turn.mul(u.turnStrength).mul(flex).toVar()
    return {
      offset: wave.mul(stroke).mul(flex).add(bend.mul(flex)),
      slope: stroke.mul(waveSlope.mul(flex).add(wave.mul(flexSlope))).add(bend.mul(2).mul(flexSlope)),
    }
  }
  // A clamped remora's rear body bent onto its host: toward its own up (the disc side), easing in
  // as (t - start)^2 so the head and disc stay put. Mirrors rideBendProfile in fishSwim.js.
  const hugCurve = ({ tail01, slope: tailSlope }) => {
    const range = max(0.0001, u.hugStart.oneMinus()).toVar()
    const t = tail01.sub(u.hugStart).div(range).clamp(0, 1).toVar()
    return { offset: fish.hug.mul(t).mul(t), slope: fish.hug.mul(2).mul(t).div(range).mul(tailSlope) }
  }

  return {
    shape: `${along}:${sideways}:${tailAtMax ? 'max' : 'min'}`,
    // The axes pick the shader's swizzles, so changing them later does nothing.
    constants: { ...u, sourceAxis: { value: source }, lateralAxis: { value: lateral }, tailAtMaxZ: { value: tailAtMax ? 1 : 0 } },
    displace(p) {
      const tail = tailAt(p[along])
      p[sideways].addAssign(swimCurve(tail).offset)
      p[upward].addAssign(hugCurve(tail).offset)
      return p
    },
    turnNormal(n, rest) {
      const tail = tailAt(rest[along])
      const swum = normalize(n.sub(axis(along).mul(swimCurve(tail).slope.mul(n[sideways])))).toVar()
      return normalize(swum.sub(axis(along).mul(hugCurve(tail).slope.mul(swum[upward]))))
    },
  }
}

function molaMotion(config, geometry, helpers, fish) {
  const { frame, inverse } = helpers.molaMaskFrame(config)
  const finWaveTravel = config.finWaveTravel ?? 0
  const caudalBurstAmplitude = config.caudalBurstAmplitude ?? 0
  const ripples = finWaveTravel > 0
  const beatsTail = caudalBurstAmplitude > 0
  const bases = ripples ? helpers.molaFinBases(geometry, frame) : null
  const u = {
    finRotationRadians: uniform(config.finRotationRadians ?? 0.46),
    dorsalRootYZ: uniform(new Vector2(...(config.dorsalRootYZ ?? [0, -0.08716]))),
    analRootYZ: uniform(new Vector2(...(config.analRootYZ ?? [0, 0.14121]))),
    dorsalPhaseOffset: uniform(config.dorsalPhaseOffset ?? 0),
    analPhaseOffset: uniform(config.analPhaseOffset ?? 1.08),
    analPhaseRate: uniform(config.analPhaseRate ?? 0.91),
    pectoralAmplitude: uniform(config.pectoralAmplitude ?? 0.014),
    clavusAmplitude: uniform(config.clavusAmplitude ?? 0.016),
    turnStrength: uniform(config.turnStrength ?? 0.012),
    burstAmplitude: uniform(config.burstAmplitude ?? 0.38),
    frame: uniform(frame),
    frameInverse: uniform(inverse),
    finWaveTravel: uniform(finWaveTravel),
    dorsalSpan: uniform(bases?.dorsal ?? new Vector2()),
    analSpan: uniform(bases?.anal ?? new Vector2()),
    analAmplitudeScale: uniform(config.analAmplitudeScale ?? 1),
    caudalBurstAmplitude: uniform(caudalBurstAmplitude),
    caudalBeatRate: uniform(config.caudalBeatRate ?? 1),
  }
  const speedStroke = () => mix(0.42, 1, fish.speed)

  // White/grey is deliberately reserved for pectorals. Removing its shared value leaves the
  // exclusive red/green/blue dorsal, anal, and clavus weights.
  const maskWeights = (builder) => {
    const mask = motionPaint(builder)
    const pectoral = min(mask.x, min(mask.y, mask.z)).toVar()
    const rest = max(0, mask.sub(pectoral)).toVar()
    return { dorsal: rest.x, anal: rest.y, clavus: rest.z, pectoral }
  }
  // Each fin's turn at this vertex (m is in the Mola's frame), and the root it turns about.
  // Shared by the position and the normal so a turned fin is lit as turned.
  const finAngles = (m, weights, builder) => {
    // A rippling (balistiform) fin lags its phase from leading to trailing edge and turns about
    // the body surface under each vertex (molaFinBases()); with no wave (the Mola) each fin
    // swings whole about its fixed root.
    const lag = span => (ripples
      ? span.x.sub(m.x).div(max(0.00001, span.x.sub(span.y))).clamp(0, 1).mul(u.finWaveTravel)
      : float(0))
    const ownRoot = ripples
      ? vec2(0, builder.geometry.hasAttribute('molaFinRoot') ? attribute('molaFinRoot', 'float') : 0).toVar()
      : null
    const stroke = u.finRotationRadians.mul(speedStroke()).mul(fish.burst.mul(u.burstAmplitude).add(1)).toVar()
    const dorsalTurn = sin(fish.phase.add(u.dorsalPhaseOffset).sub(lag(u.dorsalSpan))).mul(stroke)
    const analTurn = sin(fish.phase.mul(u.analPhaseRate).add(u.analPhaseOffset).sub(lag(u.analSpan)))
      .mul(stroke).mul(u.analAmplitudeScale)
    // Quintic easing retains the painter's continuous gradient while holding the first few root
    // loops gentler still: no dead-zone hinge at the attachment.
    return {
      dorsalAngle: quintic(weights.dorsal).mul(dorsalTurn).toVar(),
      analAngle: quintic(weights.anal).mul(analTurn).toVar(),
      dorsalRoot: ownRoot ?? u.dorsalRootYZ,
      analRoot: ownRoot ?? u.analRootYZ,
    }
  }
  // Turns a vector about the forward axis (raw X), so a fin swings in raw Y/Z.
  const turnedYZ = (y, z, angle) => {
    const c = cos(angle).toVar()
    const s = sin(angle).toVar()
    return vec2(y.mul(c).sub(z.mul(s)), y.mul(s).add(z.mul(c)))
  }

  return {
    shape: `${config.maskAttribute ?? 'color_1'}:${ripples ? 'ripple' : 'swing'}:${beatsTail ? 'tail' : 'rudder'}`,
    constants: u,
    displace(p, builder) {
      // Work in the Mola's raw frame (+X forward, +Y lateral, +Z down); identity for the Mola.
      const value = u.frame.mul(p).toVar()
      const weights = maskWeights(builder)
      const { dorsalAngle, analAngle, dorsalRoot, analRoot } = finAngles(value, weights, builder)
      // Each fin turns about its own root, a real tip arc instead of a side-to-side translation.
      const dorsalArm = value.yz.sub(dorsalRoot).toVar()
      const afterDorsal = turnedYZ(dorsalArm.x, dorsalArm.y, dorsalAngle).add(dorsalRoot).toVar()
      const analArm = afterDorsal.sub(analRoot).toVar()
      const afterAnal = turnedYZ(analArm.x, analArm.y, analAngle).add(analRoot).toVar()
      const x = value.x.toVar()
      const y = afterAnal.x.toVar()
      const z = afterAnal.y.toVar()

      const side = sideOf(x).toVar()
      const pectoralStroke = sin(fish.phase.mul(0.82).add(side.mul(0.72))).mul(u.pectoralAmplitude).mul(speedStroke())
      const lean = fish.turn.mul(u.turnStrength).toVar()
      z.addAssign(weights.pectoral.mul(pectoralStroke))
      x.addAssign(weights.pectoral.mul(side).mul(lean))
      const clavus = weights.clavus
      if (beatsTail) {
        // A balistiform tail: still while the fins cruise, beating side to side in a burst and
        // leaning into turns.
        const tail = clavus.mul(clavus).mul(clavus.mul(-2).add(3)).toVar()
        const beat = sin(fish.phase.mul(u.caudalBeatRate)).mul(u.caudalBurstAmplitude).mul(fish.burst)
        y.addAssign(tail.mul(beat.add(lean)))
      } else {
        // The clavus is a restrained rear rudder, never a shark tail.
        x.addAssign(clavus.mul(sin(fish.phase.mul(0.57).add(0.45))).mul(u.clavusAmplitude).mul(speedStroke()))
        z.addAssign(clavus.mul(lean))
      }
      return u.frameInverse.mul(vec3(x, y, z))
    },
    // Turns the normal with its fin (about the forward axis), so lighting follows the stroke.
    turnNormal(n, rest, builder) {
      const m = u.frame.mul(rest).toVar()
      const value = u.frame.mul(n).toVar()
      const { dorsalAngle, analAngle } = finAngles(m, maskWeights(builder), builder)
      return u.frameInverse.mul(vec3(value.x, turnedYZ(value.y, value.z, dorsalAngle.add(analAngle))))
    },
  }
}

// disc-wave-vertex (docs/procedural/disc-wave.md): a ray's wings beat up and down together, the
// wave travelling front to back across the chord and the tips lagging the root. Lengths are in
// the model's source units (1 = 1 m by the contract).
function discMotion(config, geometry, helpers, fish) {
  const u = {
    amplitude: uniform(config.amplitude ?? 0.2),
    waveTravel: uniform(config.waveTravel ?? 0.6),
    spanLag: uniform(config.spanLag ?? 0.9),
    downFraction: uniform(config.downFraction ?? 0.42),
    marginRampPower: uniform(config.marginRampPower ?? 1.6),
    idleAmplitudeFloor: uniform(config.idleAmplitudeFloor ?? 0.5),
    burstAmplitude: uniform(config.burstAmplitude ?? 0.4),
    turnStrength: uniform(config.turnStrength ?? 0.35),
    heave: uniform(config.heave ?? 0.06),
    tailAmplitude: uniform(config.tailAmplitude ?? 0.05),
    span: uniform(helpers.discWaveSpan(geometry)),
  }
  const effort = () => mix(u.idleAmplitudeFloor, 1, fish.speed)
  const discStroke = () => u.amplitude.mul(effort()).mul(fish.burst.mul(u.burstAmplitude).add(1)).toVar()

  // A wing vertex's lift and its slope across the span (dy/dx). R ramps from the body to the
  // wingtip; G runs leading edge to trailing edge, so the chord carries a short wave; the tip
  // lags the root by spanLag, so the wing curls after the stroke. A turn beats the outer wing
  // harder.
  const wingLift = (p, mask, bodyStroke) => {
    const r = mask.x
    const side = sideOf(p.x).toVar()
    const ramp = pow(r, u.marginRampPower).toVar()
    const stroke = bodyStroke.mul(side.mul(fish.turn).mul(u.turnStrength).add(1)).toVar()
    const wing = strokeBeat(fish.phase.sub(mask.y.mul(u.waveTravel)).sub(r.mul(u.spanLag)), u.downFraction)
    const lift = stroke.mul(ramp).mul(wing.beat).toVar()
    const slope = () => {
      const rampSlope = select(r.greaterThan(0), u.marginRampPower.mul(pow(r, u.marginRampPower.sub(1))), float(0))
      const beatSlope = select(wing.falling, float(-2), float(2))
        .mul(wing.t.mul(6).mul(wing.t.oneMinus()).div(wing.share)).div(TAU)
      const rPerX = side.div(max(0.0001, u.span.y.sub(u.span.x)))
      return stroke.mul(rampSlope.mul(wing.beat).sub(ramp.mul(beatSlope).mul(u.spanLag))).mul(rPerX)
    }
    return { lift, slope }
  }

  return {
    shape: 'color_1',
    constants: u,
    displace(p, builder) {
      const mask = motionPaint(builder)
      const stroke = discStroke()
      const { lift } = wingLift(p, mask, stroke)
      // The wing bends rather than stretches: draw the vertex in toward the body by about the
      // length its lift adds to the span.
      const reach = max(u.span.y.mul(0.05), abs(p.x).sub(u.span.x)).toVar()
      const drawIn = sideOf(p.x).mul(min(lift.mul(lift).div(reach.mul(2)), reach.mul(0.5)))
      p.x.subAssign(drawIn)
      // The body heaves a little against the wings: it rises as they press down. Riders on a
      // manta heave with it through fishSwim.js discBodyHeave; keep the two in step.
      const root = strokeBeat(fish.phase.sub(mask.y.mul(u.waveTravel)), u.downFraction)
      p.y.addAssign(lift.sub(u.heave.mul(stroke).mul(root.beat)))
      // The tail trails the heave, its tip later than its root, and leans into turns.
      const tail = mask.z
      const tailReach = tail.mul(tail).mul(u.tailAmplitude).toVar()
      p.y.addAssign(tailReach.mul(effort()).mul(sin(fish.phase.sub(1.2).sub(tail.mul(2.4)))))
      p.x.addAssign(tailReach.mul(fish.turn).mul(2))
      return p
    },
    // Lighting follows the beat: the normal tips with the wing's slope across the span.
    turnNormal(n, rest, builder) {
      return normalize(vec3(n.x.sub(wingLift(rest, motionPaint(builder), discStroke()).slope().mul(n.y)), n.yz))
    },
  }
}

// foil-flap-vertex (docs/procedural/foil-flap.md): a turtle's fore-flippers stroke down and back
// together from the shoulders, each blade twisting ahead of the stroke, in groups with glides
// between (src/utils/foilFlap.js); the hind flippers trail as rudders. Lengths in the model's
// source units (1 = 1 m by the contract).
function foilMotion(config, geometry, helpers, fish) {
  const rig = helpers.foilFlapRig(geometry, config)
  const u = {
    strokeRadians: uniform(config.strokeRadians ?? 0.7),
    strokeAxisSweep: uniform(config.strokeAxisSweep ?? 0.35),
    downFraction: uniform(config.downFraction ?? 0.38),
    twistRadians: uniform(config.twistRadians ?? 0.5),
    twistLead: uniform(config.twistLead ?? 0.6),
    sweepRadians: uniform(config.sweepRadians ?? 0.15),
    sweepLead: uniform(config.sweepLead ?? 1.2),
    glideBack: uniform(config.glideBackRadians ?? 0.9),
    glideDown: uniform(config.glideDownRadians ?? 0.2),
    rudderRadians: uniform(config.rudderRadians ?? 0.35),
    trimRadians: uniform(config.trimRadians ?? 0.08),
    turnStrength: uniform(config.turnStrength ?? 0.3),
    burstAmplitude: uniform(config.burstAmplitude ?? 0.3),
    idleAmplitudeFloor: uniform(config.idleAmplitudeFloor ?? 0.6),
    foreRoot: uniform(rig.foreRoot ?? new Vector3()),
    foreSpan: uniform(rig.foreSpan ?? new Vector3(1, 0, 0)),
    hindRoot: uniform(rig.hindRoot ?? new Vector3()),
  }
  const rotate = (v, axis, angle) => {
    const c = cos(angle).toVar()
    return v.mul(c).add(cross(axis, v).mul(sin(angle))).add(axis.mul(dot(axis, v)).mul(c.oneMinus()))
  }

  // One vertex (or its normal) in the rest frame: nose at -Z, +Y up. side comes from the rest
  // position; the left side is mirrored onto the right's pivots and back. R strokes, G twists,
  // B steers; black (the shell, head and neck) never moves.
  const flap = (v, rest, builder, isPoint) => {
    // A point turns about its pivot; a direction (a normal) only turns.
    const turnAbout = (value, pivot, about, angle) => (
      isPoint ? rotate(value.sub(pivot).toVar(), about, angle.toVar()).add(pivot) : rotate(value, about, angle.toVar())
    ).toVar()
    const mask = motionPaint(builder)
    const stroke = quintic(mask.x).toVar()
    const twist = quintic(mask.y).toVar()
    const hind = quintic(mask.z).toVar()
    const up = vec3(0, 1, 0)
    const side = sideOf(rest.x).toVar()
    const mirror = vec3(side, 1, 1).toVar()
    const glide = clamp(fish.glide, 0, 1).toVar()
    const amount = mix(u.idleAmplitudeFloor, 1, fish.speed).mul(fish.burst.mul(u.burstAmplitude).add(1)).toVar()
    // A turn strokes the outer flipper harder.
    const sideAmount = amount.mul(side.mul(fish.turn).mul(u.turnStrength).add(1)).toVar()

    // Twist about the blade's own span, ahead of the stroke: the leading edge pitches down
    // going down and up coming back, flat in the glide.
    const lead = strokeBeat(fish.phase.add(u.twistLead), u.downFraction)
    const leadVelocity = select(lead.falling, float(-4), float(4)).mul(lead.t).mul(lead.t.oneMinus())
    const twistAngle = u.twistRadians.mul(sideAmount).mul(leadVelocity).mul(glide.oneMinus()).mul(twist)
    let turned = turnAbout(v.mul(mirror).toVar(), u.foreRoot, u.foreSpan, twistAngle)
    // Stroke about a fore-aft axis through the shoulder, tilted up at the rear so the tip goes
    // down and back on the power stroke. The glide holds the flipper a little below level.
    const { beat } = strokeBeat(fish.phase, u.downFraction)
    const strokeAxis = vec3(0, sin(u.strokeAxisSweep), cos(u.strokeAxisSweep)).toVar()
    const strokeAngle = mix(u.strokeRadians.mul(sideAmount).mul(beat), u.glideDown.negate(), glide)
    turned = turnAbout(turned, u.foreRoot, strokeAxis, strokeAngle.mul(stroke))
    // Sweep about the vertical: the tip's path opens into a figure-eight; the glide lays the
    // flipper back along the shell.
    const sweep = u.sweepRadians.mul(sideAmount).mul(sin(fish.phase.add(u.sweepLead)))
    turned = turnAbout(turned, u.foreRoot, up, mix(sweep, u.glideBack.negate(), glide).mul(stroke))
    // Rudders: both hind flippers yaw the same way, so mirrored the angle flips with the side.
    turned = turnAbout(turned, u.hindRoot, up, fish.turn.mul(u.rudderRadians).mul(side).mul(hind))
    // A small trailing trim that follows the stroke late; it never drives.
    const trail = strokeBeat(fish.phase.sub(1.4), u.downFraction)
    const trim = u.trimRadians.mul(amount).mul(trail.beat).mul(glide.oneMinus())
    turned = turnAbout(turned, u.hindRoot, vec3(1, 0, 0), trim.mul(hind))
    return select(stroke.add(twist).add(hind).greaterThan(0), turned.mul(mirror), v)
  }

  return {
    shape: 'color_1',
    constants: u,
    displace: (p, builder) => flap(p, positionGeometry, builder, true),
    turnNormal: (n, rest, builder) => normalize(flap(n, rest, builder, false)),
  }
}

const BUILDERS = {
  'caudal-vertex': caudalMotion,
  'mola-mask-vertex': molaMotion,
  'disc-wave-vertex': discMotion,
  'foil-flap-vertex': foilMotion,
}
