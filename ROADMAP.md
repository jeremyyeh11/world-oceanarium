# World Oceanarium Roadmap

Purpose: keep active maintenance work, feature ideas, release blockers, and follow-up notes in one ordered place so review TODOs do not get lost.

Ordering rule: keep code cleanup/maintenance separate from feature work. Within each section, list current work first, then priority, then chronological discovery order. Only reorder manually when Jeremy/YK asks.

Status labels:
- `Current in development` — actively being worked/reviewed in the current dev bucket.
- `Next` — should happen before clean release if current item passes.
- `Blocked / waiting review` — implemented or partially implemented, needs human/device judgement.
- `Backlog` — known follow-up, not blocking current release unless promoted.
- `Archive candidate` — remove or move to archive once completed and pushed to a clean public release.

## Current work

### Photo mode

Status: `Backlog` — Jeremy (2026-12-23): "we might want to do some special filter effects next time for photo mode".

- [ ] Offer the archived [cel look](docs/cel-look.md) as a filter, with its strength dial.

### Yellowfin Tuna follow-ups

Status: `Next` — after clean `v0.40.0`, accepted from `v0.40.0-dev_6` on 2026-10-27.
[PR #168](https://github.com/jeremyyeh11/world-oceanarium/pull/168) ·
[Contract and validation](docs/species-preparation.md).

- [ ] Measure physical-phone performance and track any resulting rendering work;
  desktop samples and simulated movement checks are not a physical-phone benchmark.

### Atlas measurement clarity

Status: `Backlog` — requested during `v0.39.0-dev_4` review (2026-10-27).

- [ ] Make length conventions and regional/estimated/longevity context clear consistently
  across the Atlas in a separate copy pass. The two new entries currently omit FL and
  parenthetical notes at Jeremy's request; research context stays in the preparation notes.

### Photo texture sources

Status: `Backlog` — audit of v0.38.0–v0.40.0 (2026-10-28, `v0.40.1-dev_1`).

- [ ] Find the source page and licence of each photo texture credited as "Unknown source"
  (`IMAGE_CREDITS` ids `unknown-*` in `src/data/sources.js`, 19 entries), and the link and
  licence for the two that name only a photographer (Simon Ilett, Guy Stevens / Manta Trust).
  Replace each with a full credit.
- [x] Remove the IHC Melbourne logo from the mako GLB (`v0.40.1-dev_1`).

### Giant Sea Fan follow-ups

Status: `Backlog` — clean `v0.38.0` accepted on 2026-10-26; shipped work is under Released / archived. Contract: `docs/procedural/coral-sway.md`.

- [ ] Physical-phone review of sway, visibility and density; no physical-phone measurements claimed.
- [ ] Check visible lattice below the holdfast using texture alpha; raw plane vertices include transparent margins.
- [ ] Photo sources of the orange and pink fans, credited as "Unknown source" for now (yellow: Diego Delso, CC BY-SA 4.0, credited). See Photo texture sources.
- [ ] Habitat depth follow-up: *Annella mollis* lives 10–40 m deep; The Reefs is drawn as 0–10 m.
- [ ] A `fan` coral form for reef fish (hover/patrol beside the lattice); `docs/reef-behavior.md`.

### Reserve follow-ups (after `v0.35.0`)

- [ ] Refine the descent sprites with Jeremy. `Next`
- [ ] Refine the descent with Jeremy (diver sprite, copy: "Into the blue"). `Next`
- [ ] Device check: phone landscape and iPad, first dive and revisit times, back button against the follow card, selector scroll. `Next`
- [ ] Physical-phone cold/warm/rapid-switch and memory review of #153's loader. `Backlog`
- [ ] Decide whether the speculative budget should cover a whole second reserve (today about four files per visit); Open Sea's fish models are evicted and re-fetched after The Reefs under the 192 MiB target. `Backlog`

### Remoras (week 1 of the species series)

Status: `Current in development` — week 1 shipped in clean `v0.16.0` (2026-09-28, from `v0.16.0-dev_17`): the ride system, all eight species' data, and the Live Sharksucker on Jeremy's model (revised in `dev_17`). The Whitefin Sharksucker model followed in clean `v0.17.1` and its Atlas tile in clean `v0.17.3`; the six remaining stand-ins were removed in `v0.37.0-dev_2` (Jeremy, 2026-10-25): their species entries stay, with no model, on no tank, listed in `docs/fish-queue.md` until their models land. The open items below carry into the next bucket. The remoras still without a model (Marlinsucker, Whalesucker, Slender Suckerfish) are not tracked here (Jeremy, 2026-11-04): new species come from `docs/fish-queue.md`. History: #102 was opened as `dev_1`, rebased onto `dev_6` and `dev_13`; `dev_8` retuned the body wave, `dev_9` sampled ride spots from the host mesh, `dev_10` added escorting, `dev_11` bent clamped riders and slowed the remora wave, `dev_12` fixed the latch snapping, and `dev_15`–`dev_17` were Atlas and model patches.

Reference:
- System: [`docs/ride-hosts.md`](docs/ride-hosts.md); code in the ride section of [`src/components/fishSwim.js`](src/components/fishSwim.js); tests in [`tests/fishRide.test.mjs`](tests/fishRide.test.mjs).
- Species: the eight `Echeneidae` entries in [`src/data/species.js`](src/data/species.js).

Subtasks:
- [x] Ride system: host groups and anchors, weighted host choice, approach → latch → attached → release, fade and surface rules, tank-switch persistence.
- [x] Species data and Atlas copy for all eight, from FishBase; true-length placeholders until models land.
- [x] Mako and Mola anchors measured off their meshes.
- [x] Jeremy review (2026-09-26, local preview): remoras clipped through the host while finding a spot, and the rigid stand-ins had no tail beat. Fixed with host clearance ellipsoids, staging points, swing-round waypoints, a push-out clamp, and a docking stage, plus generated stand-in GLBs on the real `caudal-vertex` wave.
- [x] Live Sharksucker GLB (2026-09-27, from the `feat/echeneis-naucrates` branch, model only). Recentred with `model.position`, disc moving with the head through the new `followBodyMeshNames`, and the ride fit now uses the model's measured top line (`backProfile`, from the new `scripts/fit-rider-model.mjs`).
- [x] Revised Live Sharksucker model (2026-09-28, `dev_17`): narrower head, single-surface disc. Same fit numbers; body depth, disc, pectoral and pelvic lengths measured inside published ranges.
- [x] Production `creatures` now has four Live Sharksuckers. Whitefins intentionally remain dev-only for a later population release; the tables continue to diverge by design.
- [x] Clamped remoras bend their rear body onto the host's skin (2026-09-28, `dev_11`, Jeremy: "bend it"). The fit picks the bend with the tilt; the `caudal-vertex` shader draws it (`uProceduralHug`). A full-size sharksucker's tail reaches the mako's skin on 14 of 18 spots.
- [x] Remora swim wave slowed after review ("they look like snakes", 2026-09-28): `waveSpeed 4.4 → 3.0`, `waveTravel 4.6 → 3.2`.
- [x] Fins pivot at their roots (2026-09-28, `dev_9`). The sharksucker GLB's `pectoral.r` and `pelvic.r` share their left twin's origin; the renderer now finds each fin's root and turns it there, so no asset change is needed.
- [x] Ride spots sampled from each host's mesh by face normal, host capacity by length, rider spacing, and riders following the host's caudal wave (2026-09-28, `dev_9`, Jeremy's review: "limit suckers by host size", "more asymmetrical", "use the mesh's face normals").
- [ ] Jeremy feel review on device: latch, ride, and release on the mako and the Mola.

Follow-ups (`Backlog`):
- [ ] Riders moving between anchors on the same host (real remoras relocate when disturbed).
- [ ] Mouth and gill-chamber riding (white suckerfish in mantas, juvenile spearfish remoras) — needs hosts with open mouths first.
- [x] Remoras escort a host loosely when they have no spot or have just let go (2026-09-28, `dev_10`, Jeremy's review).
- [ ] Week 2's non-attaching followers (pilot fish, golden trevally, rainbow runner) can reuse the remoras' `escort` stage: a `hitchhiker` block that never attaches, only escorts. Pilot fish hold ahead of the snout and golden trevally off the pectorals, so they need their own station ranges.

### Nature of Code autonomous-agents review (`v0.15.8` bucket onward)

Status: `Current in development` — all three planned branches are in: `perf/frame-cost` shipped in clean `v0.15.8`, `feat/predator-response` merged as `v0.16.0-dev_3` (#105) and `feat/school-neighbours` as `v0.16.0-dev_6`. `v0.16.0` was promoted clean on 2026-09-28 with the remoras. What remains is the backlog below.

Reference:
- Source: [Nature of Code ch. 5, Autonomous Agents](https://natureofcode.com/autonomous-agents/), compared against `fishSwim.js` / `Fish.jsx` and measured live in the Open Sea (281 fish, desktop dev build). Before this work: frame 2.8–3.2 ms, of which render ~1.7–2.1 ms and simulation ~1.1 ms; the neighbour search was only ~0.04 ms per frame.
- Split into one branch per risk level, so a rejected look can be dropped without losing the rest.

Subtasks:
- [x] `perf/frame-cost` — hide the tap-target proxies and remove per-frame allocations (#103, shipped in clean `v0.15.8`). No behaviour change, proven against `main` by an equivalence harness.
- [x] `feat/predator-response` — all three steps, merged as `v0.16.0-dev_3` (#105) after Jeremy's review.
  - [x] Evade the threat's path, not its position (the chapter's pursue/evade). Prey push away from the closest point of the threat's path over the next 1 s (`BOID_THREAT_LOOKAHEAD_SECONDS`), so a sardine beside a passing mako breaks sideways off its line instead of fleeing ahead down it, and a charging mako is noticed before it is in range. The registry gained `speed`. With speed 0 the push is identical to before.
  - [x] Detection range scales with the predator: a threat is noticed from at least one of its own body lengths away (`BOID_THREAT_BODY_LENGTH_REACH`), not only from the prey's own capped ~6–8 WU. Only the mako is long enough for this to change anything: sardines and mahi now notice it from ~16.7 WU; sardines startle within ~7.4 WU of its path (was ~3) and mahi within ~4.6 WU (was 2.15, so they never visibly escaped).
  - [x] A real threat startles a fish into an escape. `threatLevelAt` runs every frame against only the fish with menace (`THREAT_ENTRIES`: the mako and the mahi), because the boid steering is only re-decided every 1–2.6 s. The escape is an arc, not a snap: the fish carves toward the escape direction on a 0.8-body-length turning circle while it accelerates to 2.5× its burst speed, curling into the turn through the ordinary turn deformation, amplified. A mahi's turn builds 172 → ~290°/s over ~0.65 s. The tail whips at up to ~3.5× its cruise stroke and ~2× the beat, on the detailed model and the instanced sardine layer (which draws nearly every sardine near a predator). A 1.6–2.6 s per-fish cooldown follows a startle only; idle bursts no longer block one. Idle bursts and normal turns are unchanged.
  - [x] School-wide alarm (state-dependent weights, Exercises 5.14 / 5.18). A startle drops an alarm event; it spreads through the school as a wave at 15 WU/s (~3× a cruising mako), weakening to nothing at 12 WU and fading ~2.2 s after it arrives (`raiseSchoolAlarm` / `schoolAlarmAt`, aged by the leader since members' clocks differ). Alarmed fish pack toward 40% of the formation spacing with up to 2.5× the pull to their slot, cruise at up to 1.8× idle without drifting, startle at half the threat level, and flinch with an ordinary burst as the wave arrives. Staged pass: 177 of 180 alarmed within ~1.8 s; median nearest-neighbour distance ~1.05 → ~0.8 WU. The school's overall radius does not shrink, since escapes split it around the mako first. If the packing still reads too subtle on a phone, the next notch is 25% spacing and a longer alarm reach.
  - [x] Sardine school flattened into a sheet against its top bound, and on a long run got trapped there (all 180 at `yMax`, pointing ~30° up). Two pre-existing causes, fixed on this branch at Jeremy's call: the goal was only inset ~0.6–0.9 WU from the bounds while the formation is ±3.98 WU tall (now inset by `schoolFormationVerticalHalfExtent`), and the bound clamp left headings pitched into the bound for alignment to spread (fish on a vertical bound now glide along it via `glideAlongVerticalBound`, and slots are clamped inside the bounds). Two-minute soak after the fix: vertical spread never below 2.08 WU (big school) / 1.33 WU (small); 0–9 sardines on a bound in steady state. One reading of 65 on the bottom bound, most likely the recovery dive right after the pinned school let go.
  - Evidence caveat: the before/after numbers come from staged passes (the mako teleported near a school or a mahi). Early ones measured mostly how fast sardines cleared out from under a mako dropped onto them, not a natural approach.
  - Note: the mako's registry position sits near its gills, not its centre — snout 4.9 WU ahead, tail 11.6 WU behind (measured off the live mesh). No asset change needed: it is where the model turns from. The collision sphere (7.0 WU around the origin) overhangs the snout ~2 WU and stops ~4.6 WU short of the tail tip; `Backlog` unless clipping shows. Its `debugForwardOffsetRatio` was measured from the tail end (0.697) and is now 0.303, so debug vectors start at the snout.
- [x] `feat/school-neighbours` — merged as `v0.16.0-dev_6` after Jeremy's review in the browser pane.
  - [x] Threats read straight from `THREAT_ENTRIES`; social neighbours gathered only within perception. Behaviour-identical (125,120 checks against `dev_3`, max difference 1.7×10⁻¹⁶); a decision 9.5 → 4.4 µs.
  - [x] Sardines watch 6 nearest neighbours, not 14 (Katz et al. 2011).
  - [x] Station keeping by speed: 25% faster per body length the slot lies ahead, within 0.7–1.5× idle (`SCHOOL_STATION_GAIN`). One ~85 s run each: fewer stragglers in both schools (5.2 → 3.0, 3.8 → 2.1); other metrics mixed.
  - [x] Soft vertical walls: sardine ceiling raised to just under the surface (`boundsYMax` 3.9), schools steered away within ~2 body lengths of a vertical bound (`verticalBoundRepulsion`), the formation compresses near a bound instead of clamping, and the glide rule applies at the surface only. Two-minute run: at most 4 sardines on the surface and 3 on the floor at once; never more than 17% of a school in one 0.15 WU layer.
- [x] Soft front, back and side walls for schools (`fix/school-walls`, `v0.16.0-dev_13`): the same push, glide, formation squeeze and goal inset the top and bottom got in `dev_6`. Jeremy's review found a school pinned into a front-side corner (a vertical line of sardines). Live, pinned samples went from 46 of 104 to 0 of 107.
- [ ] Mako wander plus occasional long search runs when prey is sparse (Sims 2008, Humphries 2010) instead of random destinations. `Backlog`
- [ ] A gentle ocean current (flow field) that carries drifters like the Mola and biases schools. `Backlog`
- [ ] A few informed fish lead the school instead of one shared goal (Couzin 2005). High risk to school cohesion. `Backlog`
- [ ] One flock loop plus a spatial grid for sardines. Only worth it if sardine numbers approach ~1,000; ~2–3 days. `Backlog`

Explicitly rejected — do not re-propose:
- Force-based steering: the turn-radius arcs already prevent the sideways strafing it produces.
- Path following: removed earlier because schools read as conga lines.
- Sine lookup tables and quadtrees: negligible gains in modern JavaScript, overkill below ~1,000 fish.
- The chapter's wall behaviour: the predictive boundary avoidance is already better.

### Procedural animation doc set

Status: `Current in development` — hub and four implemented type contracts are written. Three proposed type docs await their first asset.

Reference:
- Gate: [`scripts/verify-procedural-docs.mjs`](scripts/verify-procedural-docs.mjs) — doc coverage for every shipping procedural type.
- Hub: [`docs/procedural/README.md`](docs/procedural/README.md) — shared asset contract, runtime drivers, motion primitives, creature/type index.
- Implemented: [`caudal-wave.md`](docs/procedural/caudal-wave.md), [`mask-fin-row.md`](docs/procedural/mask-fin-row.md), [`disc-wave.md`](docs/procedural/disc-wave.md), [`foil-flap.md`](docs/procedural/foil-flap.md).
- Proposed: [`bell-pulse.md`](docs/procedural/bell-pulse.md), [`limb-step.md`](docs/procedural/limb-step.md), [`pleopod-beat.md`](docs/procedural/pleopod-beat.md).
- Superseded: [`docs/procedural-caudal-fish.md`](docs/procedural-caudal-fish.md) kept as the `v0.14.0`–`v0.15.3` review record.

Subtasks:
- [x] Split docs by motion architecture rather than by creature, with a "new doc only when it needs a new shader type" rule.
- [x] Migrate the caudal and Mola contracts out of the review doc into per-type docs.
- [x] Record the Mako pelvic-fin weld as a shared rule instead of a per-species outcome.
- [x] Enforce doc coverage: `scripts/verify-procedural-docs.mjs` fails when a procedural type ships with no contract in `docs/procedural/`, and warns when a shipping type's doc is still marked `Proposed`. Chained ahead of the GLB inspection in `npm run verify:procedural-fish-assets`.
- [x] Add stop-and-ask instructions for new motion architectures to AGENTS.md and the new-species checklist, so an unwritten type surfaces in conversation rather than only at the gate.
- [x] Close the gaps a live agent test exposed (comb jelly / ctenophore prompt): require the world-unit size check before motion design, require naming the closest existing type and why it was rejected, require naming which layer produces thrust, and point the type docs back at the checklist's biological prerequisites.
- [ ] Validate each `Proposed` doc against its first real asset and promote it to `Implemented`. `Backlog`
- [x] Decide whether `foil-flap` merges into `mask-fin-row` once a turtle exists — both are root-pivoted rotation from a painted weight, and the only real difference is span-axis twist. Kept separate (Jeremy, 2026-10-31): the turtle also needs a mirrored shoulder stroke, a stroke-and-glide clock and a speed surge ([`foil-flap.md`](docs/procedural/foil-flap.md)).
- [ ] Prototype the `limb-step` gait before committing to an architecture; foot-planting may not fit the GPU vertex path at all. `Backlog`

Known runtime work the docs assume but that does not exist yet:
- [ ] Shared bounds across meshes — uniforms derive min/max from each mesh's own `geometry.boundingBox`, except a mesh in `followBodyMeshNames`, which takes the body's (`proceduralBoundsGeometry` in `fishMotionRig.js`). No type can name another bounds source yet. Blocks `bell-pulse`. `Backlog`
- [ ] Opt-in material overrides — `buildMaterial` in `fishMaterials.js` makes every fish opaque with `opacity = 1`; only `model.alphaBlend` and `model.alphaTest` opt out, for a whole model. A base opacity, `side`, `renderOrder` and `alphaToCoverage` per mesh are missing. The fade (`setFishOpacity`) already multiplies the material's own opacity. Blocks any translucent species. `Backlog`
- [ ] Impulse-and-decay locomotion coupling for pulse-propelled animals. Blocks `bell-pulse` and `pleopod-beat`. `Backlog`

Test evidence:
- Live test, "add a comb jelly, how would you implement the procedural animation?" — the agent correctly refused `bell-pulse` on biological grounds, proposed a new type contract before implementing, found both applicable runtime blockers, and correctly reasoned that impulse-and-decay coupling does not apply to ciliary rowing. It did not compute the animal's world-unit size (a sea gooseberry is ~0.08 WU against a 1.08 WU sardinella, so its whole design premise was sub-pixel), did not pick a species slug, and did not argue against the closest existing type. Fixes above address all three.

Review gates:
- [x] `AGENTS.md` and the README index point at the hub; the README index also regained the missing `deforming-ocean-surface.md` row.
- [ ] Jeremy confirms the type split and the per-doc template before the first new-type implementation starts.

## Shipped, with open follow-ups

### Launch checklist fixes

Status: shipped in clean `v0.53.1` (2026-12-28), accepted from `v0.53.1-dev_4`,
[PR #208](https://github.com/jeremyyeh11/world-oceanarium/pull/208), from a launch checklist run against clean
`v0.53.0`. What it left open is in the Maintenance backlog, Launch checklist follow-ups.

- [x] `npm audit`: 12 packages with known advisories down to none.
- [x] Page description, share image, `robots.txt` and `sitemap.xml`; they name world-oceanarium.com since `v0.53.2` (#209).
- [x] A 404 page in the site's own look.
- [x] The loading screen says when the animals did not load, with Retry; no reserve opens without them.
- [x] Safari gets the reserves' code back after a dropped connection.
- [x] The landing card fits a phone held sideways, Enter always starts the dive, and the notched buttons show the keyboard focus.
- [x] Jeremy accepted #208 for clean promotion and merge on 2026-12-28.
- [ ] On a real iPhone: the sideways landing card, and Reload after a lost connection. `Backlog`

### Lighting redesign

Status: shipped in clean `v0.53.0` (2026-12-24), accepted from `v0.53.0-dev_5`,
[PR #207](https://github.com/jeremyyeh11/world-oceanarium/pull/207) · [Contract](docs/lighting.md).
Replaces `v0.52.0-dev_1`, the same redesign on the old renderer, which was never released.

- [x] Sun shadows, ambient occlusion, water surface and per-reserve looks in all three reserves.
- [x] Move every 3D view to `WebGPURenderer` with TSL shaders and a WebGL 2 fallback, and remove the classic look.
- [x] Try a cel look on whole reserves. Jeremy kept it for the water surface only; the rest is archived ([how to bring it back](docs/cel-look.md)).
- [x] Jeremy accepted #207 for clean promotion and merge on 2026-12-24.
- [ ] Look and frame rate of each reserve on a physical phone. `Backlog`
- [ ] Frame rate on a laptop with integrated graphics. `Backlog`

### The Reefs' baked corals

Status: shipped in clean `v0.50.3` (2026-12-22), accepted from `v0.50.3-dev_1`,
[PR #206](https://github.com/jeremyyeh11/world-oceanarium/pull/206), from the load audit of `v0.50.1`.

- [x] Coral and clam placement solved ahead of time (`npm run bake:corals`) with a stale-file test in CI.
- [x] Jeremy accepted #206 for clean promotion and merge on 2026-12-22.
- [ ] Time to enter The Reefs on a physical phone. `Backlog`

### Faster first load

Status: shipped in clean `v0.50.2` (2026-12-22), accepted from `v0.50.2-dev_1`,
[PR #205](https://github.com/jeremyyeh11/world-oceanarium/pull/205), from a load audit of `v0.50.1`.

- [x] WebP fish textures and Atlas tiles, no Atlas download on the landing screen, year-long caching, local fonts.
- [x] Jeremy accepted #205 for clean promotion and merge on 2026-12-22.
- [ ] Physical-phone check of the fish textures and the first load. `Backlog`
- [x] Bake The Reefs' coral placement at build time (shipped in `v0.50.3`, above).
- [x] Shader link freeze entering The Reefs: shaders are now built in the background and shared by a species (`v0.53.0`).
- [ ] Measure that on a phone. `Backlog`
- [x] Split the bundle so the landing screen does not wait for the 3D code: 143 KB gzipped (`v0.53.0`).
- [ ] The Reefs needs about 390 MB of decoded textures, the others about 80 MB: measure on a phone first. `Backlog`

### The Shallows seagrass

Status: shipped in clean `v0.50.0` (2026-11-05), accepted by Jeremy: "merge both to main".
[PR #199](https://github.com/jeremyyeh11/world-oceanarium/pull/199) was merged into
[PR #181](https://github.com/jeremyyeh11/world-oceanarium/pull/181).

- [x] Reference-led ribbon leaves from segmented planes; eight patchy beds rooted in
  the existing sand, avoiding boulders; instanced chunks and noise-texture displacement.
- [x] Headless desktop and phone-size render checks; no console or shader errors.
- [x] Jeremy accepted the preview for merge (2026-11-05).
- [ ] Physical-phone review of density, colour, sway and frame time. `Backlog`
- [ ] Retake the reserve card to show the accepted seagrass scenery. `Backlog`

### East Pacific Green Turtle (The Shallows)

Status: shipped in clean `v0.50.0` (2026-11-05), accepted from `dev_5`,
[PR #181](https://github.com/jeremyyeh11/world-oceanarium/pull/181). Atlas model/tile and
reserve support ship. Two adult females were stocked in production on 2026-11-10.
The male remains on hold. Record: [`docs/species-preparation.md`](docs/species-preparation.md).

- [x] Research, Atlas copy, Averages and Lifecycle; hidden entry, draft swim and escort-only `rideHost` (`turtle`); study credits; data test.
- [x] `foil-flap` contract proposal: Blender contract, computed masks, config keys, review gates, why not `mask-fin-row`.
- [x] Jeremy approved `foil-flap-vertex` and surfacing to breathe now and then (2026-10-31).
- [x] `foil-flap-vertex` (`dev_2`): shader in `Fish.jsx` with pivots read from the paint, stroke-group and glide clock in `src/utils/foilFlap.js` (tank and Atlas), on a generated stand-in (`scripts/build-turtle-placeholder.mjs`, 698 vertices, 1 m shell), verifier target, clock tests. Checked: glide share idle 0.45, cruise 0.37, fast 0.18; symmetric; tip down and back on the downstroke; twist leads; shell still; flipper edges outside the shell within 2.2% at cruise, 6.1% at full burst in a turn. Seen in the Atlas locally (un-hidden for the check only).
- [x] Count and life stage: three adults, one male and two females (Jeremy, 2026-11-01).
- [x] A male variant model (Jeremy, 2026-11-01): the female model with a longer tail (2026-11-05), in `sexVariants.male`.
- [x] Handoff (Jeremy, 2026-11-01): flippers as separate named objects in the `.blend`, joined and painted by an intake script.
- [ ] Ken Kiefer's reply about the belly photo, which ships without permission by Jeremy's call (2026-11-05: "ship it, swap if asked", as the giant clam): with a yes, the credit becomes "used with permission"; with a no or a takedown request, swap for a plain cream plastron (docs/species-preparation.md).
- [x] Jeremy's female (`dev_3`, 2026-11-05): `scripts/paint-foil-flap-masks.py` joins the flippers, turns them right way out, paints the masks, crops and shrinks the photos (54.3 MB to 388 KB) and exports; stand-in and generator removed; in the Atlas for review; three image credits. The stand-in's Atlas pose framed her on desktop and phone.
- [ ] Jeremy's male (the female with a longer tail) through the same script, in `sexVariants.male` — on hold by Jeremy, 2026-11-05; female preview first.
- [x] Clearance from the female's rigid mesh: center `[0, 0, -0.15]`, radii `[0.54, 0.25, 0.86]` in shell lengths; all rigid vertices within normalized radius 0.905. Escort-only: no attachment anchors needed.
- [x] `dev_4`: The Shallows roster, low goals y −24…−20, timed breathing visits, and shared foil clock with downstroke impulse-and-decay. Surfacing tests pass at 30/60/120 Hz; visual tuning remains.
- [x] Two adult female `creatures_dev` rows (2026-11-05): IDs 1187–1188, sizes 0.48/0.64 → 77/81 cm shells. Dev 836 → 838. Before/after snapshots and full prior-row comparisons passed.
- [x] Two adult female production rows (2026-11-10): IDs 1484–1485, with the same 77 and 81 cm shell lengths. Production 841 → 843; both backups verified all earlier rows were identical.
- [x] Headless desktop and phone-size reserve smoke checks include both dev turtles, with no console or shader errors.
- [ ] Detailed trevally escort, follow framing and surface/body visual review; physical-phone frame time. `Backlog`
- [x] Isolated runtime-rendered, left-facing three-quarter head tile captured from the dev reserve before clean promotion.
- [x] Jeremy accepted turtle and seagrass together for clean `v0.50.0` (2026-11-05).


### Giant Clam (The Reefs)

Status: shipped in clean `v0.49.0` (2026-11-04), accepted from `v0.49.0-dev_7`,
[PR #180](https://github.com/jeremyyeh11/world-oceanarium/pull/180) ·
[Prep, proposals and GLB contract](docs/species-preparation.md). The open items below are
follow-ups.

Subtasks:
- [x] Hidden species entry (no model, no rows, not in `landscapeSpecies`): IUCN CR 2024 (Neo & Li),
  SeaLifeBase, NOAA, Pearson & Munro 1991, credited in `STUDY_CREDITS`. Weight stays Unknown.
- [x] Jeremy's decisions (2026-11-01): 4 clams, on the open sand at the bommies' feet in the
  front half of the basin with one mid-phone view, 60–120 cm, static first.
- [x] Jeremy's GLB (2026-11-02): one open clam, shell and mantle on separate materials, 1.11 m.
- [x] `dev_2`: kit script, placement module (`giantClams` in landscapes.js), rock obstacles, Atlas
  specimen and pose, unhidden, `landscapeSpecies`, in-tank tile, photo credits.
- [x] A clam in the resting view (`dev_3`, Jeremy: "By any rock"): the first lies by any rock the
  camera sees, left of centre on desktop.
- [x] Jeremy's review: "ok lets merge" (2026-11-04).
- [ ] No clam fits the phone's middle yet: table plates on the bommie in front of the outcrop hide
  that sand. Options if wanted: a smaller clam allowed there, or the in-view clam on a low rock
  ledge. `Backlog`
- [x] Texture sources (Jeremy, 2026-11-02): mantle from Bernard Dupont's Commons photo
  (CC BY-SA 2.0); shell from Andrew Green's Reef Life Survey photo, used without permission on
  Jeremy's call, to be taken down if asked.
- [x] Asked Andrew Green for permission to use his photo for the shell, through Reef Life
  Survey's contact form (Jeremy, 2026-11-02).
- [ ] Andrew Green's reply (none yet, 2026-11-04; the shell stays in use until then, credited "all
  rights reserved"): keep with his preferred credit ("used with permission"), or take the shell
  texture down.
- [x] Mantle breathing (`dev_5`, Jeremy 2026-11-04): a coral-sway config with the new `swell`
  option (docs/procedural/coral-sway.md, Giant clam mantle).
- [ ] Shadow flinch (the mantle pulling in when a fish passes over): new type doc first, only on
  Jeremy's yes. `Backlog`

### Spearfish Remora (The Reefs)

Status: shipped in clean `v0.48.0` (2026-11-03), accepted from `v0.48.0-dev_4`,
[PR #178](https://github.com/jeremyyeh11/world-oceanarium/pull/178) ·
[Preparation and intake](docs/species-preparation.md) · [Ride hosts](docs/ride-hosts.md).

- [x] Facts and ride data in `species.js`; host range credited (Anislado-Tolentino et al.
  2022); no age, maturity or fecundity data published, so those Atlas fields stay Unknown.
- [x] Size floor: 30–50 cm (1.2–2.0 WU), above 27 cm.
- [x] Host: the Mola's 12 spots regenerate unchanged from its GLB, and the rider lies on all of
  them (worst disc lift 2.2 mm); a full-size Mola carries 5–8 at once.
- [x] Jeremy (2026-10-30): four, 30–50 cm, sharing the reserve's one Mola (id 21).
- [x] Jeremy's GLB and intake (`dev_2`): rig-free body, separate suction disc and four paired
  fins, two opaque photo textures; fitted with `scripts/fit-rider-model.mjs` (source length
  3.5093, disc 25% of total length); `npm test` fits its top line on every Mola spot.
- [x] Four `creatures_dev` rows (`dev_3`, ids 1183–1186) and the Atlas tile; all four ride the
  Mola and run the full let-go and re-attach cycle, and the top rider lets go before a sun-bask
  lifts it out of the water (seen live).
- [x] Texture source (`dev_4`): John Snow's photos on Mexican Fish.com (`snow-spearfish-remora`).
- [x] Jeremy accepted `dev_4` (2026-11-03: "merge"). Production `creatures` ids 1480–1483
  (837 → 841 rows, backed up before and after).
- [x] Retextured (`v0.48.2`, Jeremy: Snow's photos are not to be used): Jeremy's new GLB
  uses Eric L. Chen's iNaturalist photo (CC BY-NC 4.0); `scripts/prepare-spearfish-remora-model.py`
  crops it and splits the disc back out of the body; rider fit re-run (source length 3.5506).
- [x] Atlas tile recaptured with the new texture (`public/atlas/remora-brachyptera-thumbnail.png`,
  rendered in the dev tank, other fish hidden).

### Toadstool Leather Coral

Status: shipped in clean `v0.47.0` (2026-11-02), accepted from `v0.47.0-dev_7`,
[PR #184](https://github.com/jeremyyeh11/world-oceanarium/pull/184) ·
[Preparation and intake](docs/species-preparation.md). Renamed from Leather Coral in
clean `v0.49.1` (2026-11-04, [PR #198](https://github.com/jeremyyeh11/world-oceanarium/pull/198)).

- [x] Prepare the species: research, hidden entry, study credits (`dev_1`).
- [x] Jeremy's four toadstools: kit (`scripts/build-leather-coral-kit.py`), placement on the
  bommies' low ledges and feet before the staghorn, sway along the current, Atlas specimen and
  tile, image credits (`dev_2`).
- [x] Sway 5× stronger, `bend` 0.03 → 0.15, `flutter` 0.1 → 0.2 (Jeremy: "not obvious enough",
  `dev_3`).
- [x] Sway in the cap, not the stalk: flex by height from 35% up (`flexFrom`), `bend` 0.25; caps
  kept out of the rock at both ends of the swing (Jeremy: "sway even more", `dev_4`).
- [x] Caps circle in the level plane: `orbit` 0.8 across the current, a quarter period behind
  (Jeremy: they only seemed to extend up and down, `dev_5`).
- [x] Swing 15% smaller (`bend` 0.25 → 0.21) and half as fast (`period` 7 → 14 s) (Jeremy,
  `dev_6`).
- [x] Swing way down, `bend` 0.21 → 0.08 (Jeremy, after reference videos: "waving way too
  much", `dev_7`).
- [x] Phone review on the Vercel preview (Jeremy: "looks good. lets merge").
- [x] David Burdick (Guam Reef Life) gave permission by email (2026-11-04) for the grey caps'
  photo (`burdick-leather-coral`), and for any of his other photos; credited "used with
  permission" in `v0.48.1`.

### Humphead Wrasse: gentle giant

Status: shipped in clean `v0.46.1` (2026-11-02, [PR #187](https://github.com/jeremyyeh11/world-oceanarium/pull/187)), from `v0.46.1-dev_1`,
branch `fix/humphead-gentle-giant`; the open item below is a follow-up. Jeremy: the humpheads
looked jittery, "bursting every few seconds"; make them a gentle giant.

- [x] Speeds in each fish's own body lengths (`swim.speedFollowsSize`, wrasse only), slower cruise,
  no turn sprint, bursts every 60–120 s at about a third of the old speed, a softer tail stroke,
  slower turns at the rock. Dev tank, 150 s each on a fresh load (desktop browser, about 25 fps
  in the hidden pane), the three wrasses (1.40, 0.93, 0.85 m): tail actions 4.0 → 0.5 per wrasse
  per minute (12 bursts and 18 turn sprints → 4 soft bursts); time above 0.55 own body lengths a
  second 12 / 67 / 86% → 7 / 3 / 5%; peak 3.05 / 3.71 / 4.18 → 0.83 / 0.75 / 0.81 own body
  lengths a second. Not measured on a phone.
- [ ] The occasional tremble Jeremy sees (wrasse and, through their stations, the bluefin):
  not this change; find its cause separately. `Backlog`

### Cauliflower Coral

Status: shipped in clean `v0.45.0` (2026-11-01, [PR #183](https://github.com/jeremyyeh11/world-oceanarium/pull/183)), from `v0.45.0-dev_5`,
branch `species/pocillopora-meandrina`; open items below are follow-ups.
[Prep and intake record](docs/species-preparation.md).

Subtasks:
- [x] Species entry: SeaLifeBase (EN 2023) and the NMFS 2019 status review, credited in
  `STUDY_CREDITS` (`dev_1`).
- [x] Kit (`scripts/build-cauliflower-coral-kit.py`): Jeremy's three colonies at true size, 20, 31
  and 45 cm; photo credits in `IMAGE_CREDITS` (`dev_2`).
- [x] Placement (`src/components/cauliflowerCoralPlacement.js`): bommie tops and upper shoulders,
  loose groups, after the brain corals, before the staghorn (`inBush`); a `thicket` to the reef
  fish. Unit test `tests/cauliflowerCoralPlacement.test.mjs`. In the tank: 20 colonies; staghorn
  298 → 275.
- [x] Atlas specimen, tile, unhidden, on The Reefs' `landscapeSpecies`; desktop, 375 px portrait and
  landscape phone checked.
- [x] Colonies on the front (`dev_4`, Jeremy: "i dont like that thyere all hidden away"): 3 to 4
  more on the camera side of each bommie in frame, lower down, each seen by the resting camera.
  Count in the tank not measured (the dev tank would not load with no window open).
- [x] Front colonies from the camera (`dev_5`; Jeremy on `dev_4`: "i still dont see any from the
  default view"): 12 to 16 colonies on the first rock ledges the resting camera's rays meet, in view
  by construction. Count in the tank not measured either.
- [x] Jeremy's look (2026-11-01, `dev_5`: "Yes, I see them") and go-ahead ("merge").
- [ ] Measure reef fish visits at the bushes (thicket shares now cover staghorn and cauliflower).

### Natural creature edges — v0.44.1

Status: clean `v0.44.1` (2026-11-01), accepted from `v0.44.1-dev_1`, [PR #186](https://github.com/jeremyyeh11/world-oceanarium/pull/186), issue #185. Jeremy explicitly approved clean promotion and merge. Branch `feat/remove-creature-cyan-rim`.

Feel: an animal lit by the water around it, not a neon outline when seen from below.

- [x] Remove only the shared additive cyan backlight rim, for GLBs and instanced sardines.
- [x] Preserve natural PBR/material sheen, body/silhouette shading, caustics, debug outlines, scene brightness, faceted normals and physical water reflections.
- [x] Actual GLB/instanced shader regressions, retained debug-outline test, full local gates, frozen-frame underside comparison and mobile-layout smoke. Reviewed dev-head CI/Vercel passed; clean promotion/main gates recorded in PR #186.
- [x] Jeremy accepted the iteration and authorized release. No physical-phone performance claim.
- [ ] Backlog: make the reversed belly-shadow smoothstep defined; deliberately outside this rim-only patch.


Released features whose sections still hold open items. Their checked subtasks are history; promote an open item to Current work when it is picked up, and move the section to Released / archived once nothing is open.

### Brain Coral

Status: shipped in clean `v0.43.0` (2026-11-01, PR #177), from `v0.43.0-dev_4`, branch
`species/platygyra-daedalea`; open items below are follow-ups.

Subtasks:
- [x] Species entry (hidden): SeaLifeBase (LC 2023; 3–30 m; colonies commonly 1 m or more; the
  understory of Acropora patch reefs), Lapid & Chadwick 2006 (sweeper tentacles), Mangubhai &
  Harrison 2008 (spawning), credited in `STUDY_CREDITS`.
- [x] Placement (`src/components/brainCoralPlacement.js`): boulders on the bommies' ledges and at
  their feet, after the tables and sea fans, before the staghorn (`inMound`); a spot that clashes
  tries the colony smaller. Unit test `tests/brainCoralPlacement.test.mjs`.
- [x] `mound` coral form for the reef fish: side, crown and undercut aims; per-species shares (no
  live-coral pecks for the unicornfish and angelfish). See `docs/reef-behavior.md` (Mounds).
- [x] Kit and Atlas scripts (`scripts/build-brain-coral-kit.py`, `scripts/build-brain-coral-atlas.py`),
  run end to end on a generated stand-in (two domes): 187 KB kit, 1.0 MB Atlas model.
- [x] Measured in the tank with the stand-in kit (desktop, 2026-10-29): 23 colonies;
  staghorn 358 → 310 colonies (−13%); reef fish visits 2 of 141 at a mound, both at a crown.
- [x] Jeremy's model (`dev_2`): four photo-textured boulders, 1.4–1.6 m, 256–768 triangles, each
  with 0.22–0.52 m of underside below its origin (his ground line). Kit: 96 KB GLB and eight
  1024 px maps. Placement keeps the underside in rock or sand and never turns a colony over
  (Jeremy: "dont flip the bottom side up"). In the tank: 24 colonies, 33 cm to 1.2 m, all four
  colours.
- [x] Atlas (`dev_2`): three colonies on a 2.6 m rock (2.0 MB model), checked on desktop, 375 px
  portrait and landscape phone; in-tank tile; unhidden and on The Reefs' `landscapeSpecies`.
- [x] Texture licences: the four photos are not openly licensed. Two carry a
  "CoralsOfTheWorld.org" watermark (their terms: unaltered, personal, non-commercial use only);
  one is "© In-Depth Images Kwajalein" (Kwajalein Underwater, no licence stated; Scott Johnson gave
  permission by email 2026-11-02, credited "used with permission" in `v0.47.2`); the orange
  colony's source is unknown. Credited in `IMAGE_CREDITS`; the watermarked corners lie outside
  the UVs and never reach the baked maps. Jeremy (2026-10-30): keep them, credited; "if anyone
  wants me to take down, i will".
- [x] Black facet on the pale colony (`dev_4`): not Jeremy's mesh (closed, no sharp or inward
  faces) but the kit script. Reducing `_hi` to `_lo` and `_far` collapsed edges across UV island
  seams, leaving a triangle whose UVs spanned the unbaked gap between islands. The script now
  keeps seam vertices out of the reduction, fills the gaps with the neighbouring colour (48 px
  margin) and counts black triangles per level: 0 on all twelve meshes.
- [x] Fish reach the low colonies (`dev_3`): on a trip to a brain coral the reef fish's floor
  drops from y −19 to the sand (−24); every other trip keeps −19. Jeremy (2026-10-31): "maybe we
  allow fish swim lower?". Measured in one session, dip off/on in alternating 2.5 min blocks
  (desktop, 2026-11-01, 71 reef fish): time at a brain coral 2.8% → 4.2%, colonies visited 4 → 6
  a block, pecks at a colony 0 of 31 → 9 of 26 found; time below −19 1.2%; fish in clear view
  57% both ways; no stuck fish, jumps under 1 a minute. Rejected on the way: the floor at −22 for
  every trip (visits 2.8% → 3.2%, clear view 58% → 49%) and double the mound shares (twice the
  trips, all brief pass-overs, time unchanged).
- [ ] Shelters under a colony never find a spot (0 of about 50 tries; the search goes on to rock):
  Jeremy's domes sit buried with no undercut. Drop the mound shelter share or leave it. `Backlog`
- [ ] Phone frame rate at The Reefs with the colonies added (light: 46–768 triangles a colony). `Next`

### White Suckerfish (The Shallows)

Status: shipped in clean `v0.42.0` (2026-10-30, PR #174), from `v0.42.0-dev_3`, branch
`species/remora-albescens`; open items below are follow-ups.
[Ride hosts](docs/ride-hosts.md) · [Fish queue](docs/fish-queue.md).

- [x] Fit ride spots on the giant manta's belly (11, clear of the wings and the moving jaw);
  riders heave with its body; golden trevally still escort it (tests).
- [x] Hold it at 27–30 cm (`sizeRange` 0.9–1.0, the 27 cm floor).
- [x] Jeremy's GLB (2026-10-30): 30 cm, white, separate fins, opaque textures, normals outward.
- [x] Intake (`dev_2`): `fit-rider-model.mjs`, Atlas framing and tile, The Shallows roster slot
  and the manta's room (`SHALLOWS_MANTA_FOLLOWER_BOUNDS`), verifier target.
- [x] Review population: 3 (Jeremy, 2026-10-30). `creatures_dev` ids 1158–1160 (sizes 0, 0.5, 1;
  snapshots before and after). Live check: all three clamped to the manta's belly within about
  five minutes; a free rider sometimes gives up the chase and tries again.
- [ ] Find the two texture photos' sources (`unknown-white-suckerfish`; the disc photo is a
  Springer article figure, `art_3A10`). See Photo texture sources.
- [x] Atlas diet: "Unknown" (was "Unknown; barely any parasitic copepods."). FishBase has no
  diet data for it; the copepod line had no source (2026-10-30).
- [x] A juvenile manta (`dev_3`, Jeremy: "add one more manta, this time a juvenile"):
  `lifeStages.juvenile`, 2.5–3.5 m, the adult model; riders fit it at 2.5 m (tests).
  `creatures_dev` 1161 (3 m) and three more suckerfish (1162–1164, six in all; snapshots before
  and after). Live: the adult carried three riders, the juvenile two with a third on its way;
  the trevally split three and three.
- [x] Twelve white suckerfish (Jeremy, 2026-10-30): `creatures_dev` 1165–1170 added (snapshots
  before and after). Live: 10 of 12 clamped by three minutes, five on each manta, the last two
  docking.
- [x] Jeremy accepted `dev_3` (2026-10-30: "write production rows, and merge clean"). Production
  `creatures` 1457–1459 and 1461–1469, the twelve dev suckerfish (814 → 826 rows; backups before
  and after).
- [x] The juvenile manta's production row: `creatures` 1460, as dev 1161 (3 m, male), written
  2026-11-01 once the live bundle served `v0.42.0` (826 → 827 rows; backups before and after).
- [x] Added the juvenile manta to the next visitor changelog bucket.

### Open Sea wider roaming

Status: shipped in clean `v0.40.2` (2026-10-28, PR #171); open items below are follow-ups. branch `fix/open-sea-wider-roaming` (was PR #166, `codex/open-sea-movement-boundaries`, on `v0.38.1`; refitted onto `v0.40.0`, 2026-10-28).

Feel: open water with passing animals; the viewer should not see a left/right turning wall or a near-camera stop line.

- [x] `v0.38.2-dev_1`: extend side boundaries beyond the visible frame, allowing animals to leave and return naturally; walls `36 + 1.3 × max(0, 10 − z)`, narrower across-room goals.
- [x] Extend the world Z range to −80 through +45, farther away and past the camera at +10, including overhead passes; sharksuckers share the host room.
- [x] Preserve accepted y −16 / 22° camera framing and biological depth/surface constraints, speeds and turning radii.
- [x] `v0.40.2-dev_1`: refitted onto v0.40.0. The shared room goes to sardinella, mahi-mahi, mako and sharksuckers (and the whale shark's unused juvenile profile); the tuna school and the adult whale shark keep their v0.40.0 rooms.
- [ ] Check turning behavior and visibility on desktop, wide screens and portrait before preview acceptance.
- [ ] Sardinella on phones: in the dev_1 browser sample the bait ball was never in a phone's centre strip (0%), and on a 16:9 screen 40% of the time. Jeremy to judge; options are a narrower goal wedge for the sardinella only, or its old z range.
- Validation `v0.40.2-dev_1` (browser, dev rows, 153 s, 492 animals, 2 samples/s): all positions finite, no console errors; some animal on a 16:9 screen 100% of samples, in a phone's centre strip 97%. Per species on 16:9 / phone / past the camera: mako 61% / 21% / 11%, mahi 62% / 12% / 24%, whale shark (adult) 77% / 30% / 12%, tuna 59% / 20% / 3%, sardinella 40% / 0% / 0%. World z reached −135 to +44. Centre sampling ignores partly visible bodies; physical-phone performance unmeasured.
- Validation: real Fish-frame 600 s soak, 180 bait fish / 8 mahi / 1 mako / 1 juvenile whale shark, seed 2; all finite, no wall contacts visible above 1% fog transmission. At >5% transmission, any animal centre in frame in 100% of desktop/wide samples and 69% of portrait samples; big-animal centres in 98% / 99% / 46%. Centre sampling excludes partially visible bodies; physical-phone performance unmeasured.

### The Shallows: animals circling

Status: shipped in clean `v0.37.1` (2026-10-25, branch `fix/shallows-wider-bounds`, #162). Jeremy: everybody in The Shallows swam in a visible circle; leaving the screen and coming back is fine. Fixed with `goalPick: 'across'` and wider rooms (dev_1), then wedge-shaped rooms and a frame that widens up to 21:9 (dev_2; CHANGELOG v0.37.1).

Subtasks:
- [x] Measure the circling (renderless soak, 600 s, 4 seeds): school 12 laps, manta 11.
- [x] `goalPick: 'across'`: far goals anywhere in the room, alternating sides; school depth drifts to its goal; wider boxes; school goal reached at 3.5 body lengths. School under one lap one way, manta 394°.
- [x] `dev_2` (Jeremy: on 21:9 the animals were seen meeting the border and pivoting; a wider window cropped the sand): the frame widens with the window up to 21:9 (`camera.maxStageAspect`), and the swim rooms are wedges (`swim.boundsWedge`) whose walls stay outside a 21:9 frame, goals inside a narrower one.
- [x] `dev_3` (Jeremy: the water surface plane's edge showed, the animals roaming far out): the surface plane follows the camera in grid steps, waves sampled in world space.
- [x] `dev_4` (Jeremy: they stopped short of the camera at an invisible wall): the fronts of both swim volumes moved toward and past the camera; the school's centre now comes within 18–29 WU, the manta within 31–49 WU.
- [x] Jeremy reviewed the preview and asked to ship (2026-10-25). A phone sees at least 10 rays 41–57% of the time and the manta 16–27%.
- [ ] Optional: a soak assertion for laps (longest one-way turn) in `npm test`; the tracking script lived in the session scratchpad.

### Giant Oceanic Manta

Status: shipped in clean `v0.37.0` (2026-10-25, branch `feat/mobula-birostris`, #161). The Shallows' one big animal, on the devil ray's mobuliform disc-wave, with feeding passes; one adult manta in prod (id 682) and dev (id 840); from `v0.42.0` a juvenile too (prod 1460, dev 1161). Open items below are follow-ups.

Subtasks:
- [x] Species data and Atlas copy (`Mobula birostris`) from FishBase and the Sharks and Rays profile: EN (2019, A2bcd+3d), CITES II; at least 7 m disc width (FishBase's 910 cm is an older record), maturity at 3.8–4.6 m, one pup about 1.2 m across; alone or in loose groups. Range checked: tagged mantas move between the Revillagigedo Islands, Bahía de Banderas and Isla Cerralvo in the southern Gulf of California (Environmental Biology of Fishes 2024, doi 10.1007/s10641-024-01622-2).
- [x] Size: 28 WU at 7 m across; adult `sizeRange` 0.57–1.0 (4–7 m).
- [x] Motion notes: same mobuliform config, slower and larger stroke; Blender contract differences in `docs/procedural/disc-wave.md`.
- [x] Jeremy: one adult manta at full size, 4–7 m across (16–28 WU), no juvenile stage (2026-10-24).
- [x] Jeremy's model (2026-10-25, `_blender models/mobula birostris.blend`): mirror and the `open mouth` shape key baked by `scripts/bake-mirror-shape-keys.py` (on a copy, with his tail and wing edits moved from the key into the basis), masks by `scripts/paint-disc-wave-masks.py --span 7`; 593 KB, JPEG textures, opaque. Top texture is Guy Stevens' photo (© Manta Trust), used by Jeremy's call (he will take it down if asked); the eye texture's source (`Mantaraya_Oceanica_-_Mobula_Birostris1`) is unknown; the belly is a generated image.
- [x] Model wired (`dev_1`): `disc-wave-vertex`, `waveSpeed` 1.6 (about 3–4 s per beat), wingtip lift 1.0 m; verifier target. His export was inside out (every face pointing in: the Atlas showed the belly through the back); `paint-disc-wave-masks.py` now turns an inside-out mesh's faces out.
- [x] Atlas data (`dev_1`): maturity widths by sex and life span from the Florida Museum, gestation from NOAA, birth size and weight from FishBase; sizes by sex, weights and ages Unknown where nothing is measured (CHANGELOG v0.37.0). Info-card `mass` fitted to FishBase's one weighed manta (550 cm, 1,050 kg): 1.2 t at 5.8 m, was 5.6 t.
- [x] `rideHost` for the white suckerfish: 11 belly spots, shipped in `v0.42.0` with the suckerfish in The Shallows.
- [x] Swim bounds (`dev_1`): x ±12, y −12 to −6 (the school's middle), z −20 to −65; centre on a 375 px phone's screen in 80 of 80 samples. The school parts round it (`giveWaySlot`, `startles: false`): after spawn, 1 ray inside its wings in 4 of 65 samples (was 4–13 rays in every sample).
- [x] `creatures_dev` row 840 (size 0.6, 5.8 m), Atlas pose (2.3 units, 30° down) and tile, `dev_1`.
- [ ] Jeremy: review on a phone (wingbeat, size against the school, the school opening round it, feeding passes). Shipped before a phone review, on his call.
- [x] Prod `creatures` row 682 (size 0.6, female, same as dev 840), on Jeremy's go-ahead (2026-10-25: "go ahead. 1"); backed up before and after (502 → 503 rows).
- [ ] The school sometimes overlaps the manta for a few seconds right after spawn (spawn places slots before the manta is registered). `Backlog`: Jeremy ships the current avoidance as is (2026-10-25: "no more avoidance work before going live"). Later options: place the starting school round the manta (about 1 h); sideways parting (about half a day, needs the ray soak extended); school-level routing round it (about 1 day).
- [x] Feeding passes (`dev_2`, Jeremy): every 1–3 min it slows to 0.6 of its pace and opens its mouth (his "open mouth" shape key, `proceduralAnimation.feeding` in Fish.jsx) for 10–20 s, easing over about 1.5 s. Checked in the browser with a 5–8 s test interval: the morph opens to 1, closes and reopens on schedule.
- [ ] Feeding passes: unroll the head fins too (the key opens the jaw); maybe feed only near the surface.

### Munk's Devil Ray and The Shallows

Status: shipped in clean `v0.36.0` (2026-10-24, branch `feat/mobula-munkiana`, PR #157). The Shallows holds 218 of Jeremy's rays in one school; physical-phone review remains open. A tighter school, Atlas framing and data, and caustics on the rays shipped in clean `v0.36.1` (2026-10-24, from `v0.36.1-dev_5`, branch `feat/devil-ray-school-spacing`, #158).

Subtasks:
- [x] Species data and Atlas copy (`Mobula munkiana`) from FishBase, the Sharks and Rays profile and Palacios et al. 2021: VU (2018, A2d+3d), CITES II, CMS I and II; common 100 cm disc width, about 130 cm maximum (FishBase's 220 cm is from an older reference); one pup about 35 cm across; schools of thousands; leaps in groups.
- [x] Size: 5.2 WU at 130 cm across; `sizeRange` 0.65–0.85 keeps the tank's rays at 0.85–1.1 m (3.4–4.4 WU).
- [x] Motion proposal: mobuliform `disc-wave` (wings beat together, under one wavelength across the chord, tips lag the root via a new `spanLag`, downstroke faster than the upstroke), with the Blender contract, in `docs/procedural/disc-wave.md`. Not foil-flap: the wing has no shoulder joint.
- [x] Jeremy approved the motion proposal (2026-10-23).
- [x] Shader: `disc-wave-vertex` in `src/components/Fish.jsx` with the mobuliform config, on a generated stand-in (`scripts/build-devil-ray-placeholder.mjs`, 3379 vertices, 1.3 m disc), verifier target (2026-10-23). Checked in the Atlas locally: wings beat together, the tip trails the mid-wing, downstroke about 43% of the beat.
- [ ] Glides: devil rays sometimes glide between beats; the beat is continuous for now. Revisit with the school in the reserve.
- [x] Jeremy's model swapped in (`v0.36.0-dev_2`): masks computed by `scripts/paint-disc-wave-masks.py`, scaled to a 1.3 m disc, JPEG textures (934 KB), verifier target, stand-in GLB removed; `disc-wave.md` promoted to Implemented (mobuliform). Checked in the local paint viewer (`paint-viewer.html?model=…`, uncommitted) and in the tank.
- [x] Break up the repeated top texture in the tight school (`dev_3`, Jeremy, 2026-10-24): soft body-fixed noise multiplied into albedo (0.2, source scale 3), per-fish brightness 0.82–1.12, saturation 0.75–1.2, warmth ±0.035. Separate `id:surface-variation` seed; all three material parts agree; uniforms share one shader program, with an opt-in cache key. Build, existing tests and 60-ID material/randomness checks pass. Browser comparison with variation off/on: the authored markings remain, with restrained differences between individuals; no shader errors.
- [x] `dev_4` review fixes (Jeremy, 2026-10-24): stronger surface variation (noise 0.65; brightness 0.65-1.3, saturation 0.6-1.25, warmth +/-0.08), stable per-ray wingbeat rate 0.78-1.22 from its own stream, and bursts plus turn-triggered speed boosts disabled. Formation correction is gentler (weight 0.22, speed 0.9-1.1, migration response 0.45).
- [x] Body-clearance startup: a deterministic continuous 3D cloud, one set of slots per school, inset before spawning and aligned to the first migration heading; no per-member wall collapse or crossing to mirrored slots. 40 visit seeds with 60 maximum-size rays pass finite/bounds/pairwise ellipsoid-clearance checks and have no shared height layers or lateral columns. Other species retain their existing school formation.
- [x] `dev_5`: replace the embedded `top` material texture with Jeremy's supplied darker dorsal photo (`mexican-fish (3).jpg`), full resolution as quality-94 JPEG; all other asset buffers and material/scene definitions verified unchanged.
- [x] `dev_6`: sustained spacing and organic drift. Centred cloud references keep their initial frame through turns, common goals reserve the full cloud plus turning room, and anisotropic neighbour separation keeps wings apart. Spacing reduced 15% after review; correction is quiet inside 0.2 disc widths and eases in over 0.2-0.45 widths, with slow personal drift and pace variation. Five ten-minute runs of the actual Fish.jsx movement frame retain 3D spread without tight-pair clusters or boundary contact; 40 maximum-size spawn seeds pass. Renderless checks omit landscape obstacles/GPU animation.
- [ ] Jeremy: review `dev_6` spacing tolerance, irregular positions and sustained turns, plus dorsal texture and individual beat rates; physical-phone FPS still unmeasured.
- [ ] Belly colour: from below (the resting camera's view) the rays read dark blue-grey; Munk's devil ray is white underneath. Jeremy's `bottom` texture.
- [x] `dev_7`–`dev_10` Atlas averages and lifecycle (existing template and wording only, per Jeremy): Size and specimen scale both show 1.3 m (disc width), matching the maximum-width specimen; Serrano-López et al. 2021 provides maturity sizes; Palacios et al. 2021 provides nursery/reproductive timing and explicitly inferred gestation/birth-size estimates. Sources credited. Age at maturity, lifespan and mean weight remain unestablished; the Atlas says so.
- [ ] Species-specific disc-width–weight relation for `mass`: FishBase's shape-derived Bayesian relation uses total length and must not be applied to disc width.
- [ ] Is `bodyLengthWU` the disc width (wingspan) or the snout-to-disc length? Speeds are in body lengths per second, so a 1 m-wide ray that is 0.5 m long reads twice as fast one way as the other. Decide when the shader lands.
- [x] Reserve The Shallows (`v0.36.0-dev_1`): `the-shallows` in `TANKS`, landscape `shallows`, 0–10 m, low camera tilted about 22° up (`SHALLOWS_VIEW`), greener water, light shafts, a dark boulder cluster on the left, card still, descent with a new `devil-ray` sprite. Leaping out of the water deferred.
- [x] Recheck portrait framing with 218 rays (`v0.36.1-dev_1`, browser, production rows, 40 s): a 375 px phone's middle strip held at least 30 rays throughout, desktop at least 204 of 218; none through rocks or sand; none nearer the camera than 33.7 WU (the bounds reach z 27, past the camera at z 24, but the goal inset keeps the school back).
- [x] Tighter school like Jeremy's reference photo (`v0.36.1-dev_1`, 2026-10-24): one school per reserve (`schoolMaxSize: Infinity`); cloud sized at a fixed packing for any count (218 rays 17% tighter across), drum clearance, no stacks, never placed overlapping, height drift scaled to the layer gap; the soak checks real body overlap. See CHANGELOG v0.36.1.
- [x] Slots sized to each ray (`v0.36.1-dev_2`): about 12% tighter than dev_1 at 218 rays, but wings overlap more (up to 3 pairs, 4–99 of 600 samples per seed, against dev_1's 1 pair in 1). Tuning (height drift, gap margin, separation start, free band) did not close the gap.
- [x] `v0.36.1-dev_3`: Atlas pose (was falling back to tank scale, "too big in atlas"), Atlas tile and card retaken, averages and lifecycle from Notarbartolo di Sciara 1988 and Serrano-López et al. 2021 (CHANGELOG v0.36.1).
- [x] `v0.36.1-dev_4`: sunlight caustics on the rays' backs near the surface (`caustics.fish` in landscapes.js, The Shallows only). Jeremy to review the strength on a phone; The Reefs could opt in the same way. `dev_5`: larger (11 WU), slower (0.01) net so it slides less.
- [ ] Belly texture is still the original 389 KB PNG (the dorsal replacement reverted dev_2's JPEG export); a JPEG would save about 350 KB.
- [x] Jeremy reviewed dev_2's per-ray spacing ("looks good") and shipped it in `v0.36.1`.
- [ ] Occasional brief wing overlaps in the tighter school (dev_2 trade-off). Density and no overlaps together would need slot-holding reworked, especially through turns. `Backlog`
- [ ] Far bound: seed 17 at 218 rays brushes the back of the swim volume (z -70) once during an early slow turn, shipped and dev_1 alike.
- [ ] Capacity: The Shallows' swim volume fits about the current population. At 600 rays the school is about 70 WU across and touches its bounds; a much larger population needs a bigger volume or a looser cap on goals.
- [x] 60 rays in `creatures_dev` (ids 464–523; prod max was 463, so next free id is 524). Atlas tile and card retaken with Jeremy's model (dev_2).
- [ ] Jeremy: review dev_2 on a phone (card, descent, the school, the wingbeat).
- [ ] Composition on a portrait phone: the school sits in the lower half and the top half is plain bright water.
- [ ] Phone FPS: 218 rays of about 3k vertices each, no LOD; unmeasured on a device.
- [ ] Surface: from the resting view the surface reads as bright water rather than a distinct ceiling; revisit with Jeremy.
- [x] Jeremy requested the clean release and 218 public `creatures` rays (2026-10-24). The larger single cloud passed five seeded movement runs, including ten minutes at 218; public rows are backed up and verified separately.
- [ ] Optional: add a devil ray to the landing dive's montage (`GENERAL_DESCENT`).
- [ ] Projected roster, no species repeated from other reserves (Jeremy, 2026-10-23): giant oceanic manta (*Mobula birostris*, one big animal, same motion), golden cownose ray (*Rhinoptera steindachneri*), East Pacific green turtle, round stingray (*Urobatis halleri*); California sea lion later. Check each range on FishBase/IUCN first.

### Humphead Wrasse

Status: shipped in clean `v0.33.0` (2026-10-22, from `v0.33.0-dev_6`, branch `feat/crassilabrus-undulatus`, #148). The open items below carry over. Next reef fish for The Reefs, chosen over the bumphead parrotfish so the reef gains a focal animal rather than a herd of 15–20 fish at about 5 WU. Jeremy's terminal male swims at The Reefs (dev data), with an Atlas entry and tile.

Subtasks:
- [x] Taxonomy: `Crassilabrus undulatus` (Near et al. 2025, resurrected genus; FishBase still says `Cheilinus`). Slug `crassilabrus-undulatus`; no rows used the old slug.
- [x] Species data and Atlas copy (then `Cheilinus undulatus`) from FishBase, Choat et al. 2006 and the Florida Museum: EN (2024, A2bcd), CITES II; 229 cm SL maximum, 60 cm common; up to 32 years; usually solitary, sometimes pairs; female first, some turn male from about 9 years and 70 cm; length–weight a 0.01445 / b 2.98.
- [x] Size: 9.16 WU at the record; `sizeRange` 0.5–0.65 keeps the tank's fish at 1.15–1.5 m (4.6–6 WU), larger than the grouper (3.2 WU), smaller than the visiting Mola.
- [x] Motion plan: the bannerfish's labriform `caudal-vertex` config (stiff body, wave from about halfway back, pectorals row, tail for rare bursts), slower and heavier. No new motion type.
- [x] Reef behaviour: the most patrol of any resident, short hovers off a face, a bite or two at the rock, little shelter (its ledge is for the night); cruises past and under the tables, rarely at the staghorn.
- [x] Which fish first (Jeremy, 2026-10-22): a terminal male (blue-green, wavy yellowish head lines, forehead hump, thick lips). One male in the tank to start; females (no hump, under about 1 m) later as a second model.
- [x] Jeremy's model (2026-10-22): body plus separate pectorals and pelvics, nose −Z, 20.198 raw long (scaled, not 1 raw = 1 m). Three solid photo PNGs (1920 px) re-encoded as JPEGs, fins resized to 1024 px, BLEND dropped: 9.3 MB -> 0.85 MB. Fin textures credited (Mokkie, CC BY-SA 3.0; LuxTonnerre, CC BY 2.0); body photo by Simon Ilett, uncredited per Jeremy's rule for his own photo picks. Verifier target passes; default `finRootFrom` (fin origins sit at the body).
- [x] Rock clearance: 40 s sampled at 4 Hz, no body vertex inside a rock obstacle (grouper baseline also none). Under 6 WU (5.6 at size 0.75), so no capsule clearance.
- [x] The Reefs roster (one male; Jeremy, 2026-10-22), `creatures_dev` row 458 (male, size 0.75 = 1.4 m), Atlas pose (desktop, 375 px portrait at 0.95, landscape checked), rendered Atlas tile.
- [x] Inside-out body (Jeremy, `dev_1`: "the atlas viewport looks wrong, like normals inside out"): 94% of the body's normals and its winding pointed inward. Flipped in the GLB (`dev_2`), tile re-rendered. Before his next export: Mesh > Normals > Recalculate Outside.
- [ ] Sparse vertex rings at 0.57–0.67 of the length, where the bend starts. Worked out as about 0.1% of body length off the curve at cruise; check on the phone for a kink in a burst. `Next`
- [x] Faceted head (flat shading): kept. Jeremy (2026-10-22): "keep the facet. its my artstyle".
- [x] Averages by sex from Choat et al. 2006 (`dev_3`): ♂ 1.0 m / 13 kg / 25 years, ♀ 0.75 m / 5.7 kg / 30 years. Lifecycle (`dev_4`): females mature at 6–7 years, males from 9; sterility none known.
- [x] Studies credited in the Sources modal (`dev_5`; same Studies section as PR #149, so whichever merges second adds its entries to the other's list): Choat et al. 2006, Sadovy de Mitcheson et al. 2010, Florida Museum, Near et al. 2025.
- [x] Jeremy's revised model (`dev_6`, 2026-10-22): rear body reshaped from 0.44 to 0.78 of the length (28 vertices, sides drawn in by 0.15–0.3 raw toward the tail), more vertices where the bend starts; length, snout, tail and textures unchanged, so scale and pivot stay. Exported inside out again, flipped in the GLB as before; tile re-rendered.
- [x] Jeremy's go-ahead on `v0.33.0-dev_6` (2026-10-22: "pls push both and merge to main CLEAN").
- [ ] Production `creatures` row (one male): the clean tank shows none until it is written, on Jeremy's go-ahead. `Next`

### Atlas averages and lifecycle for every species

Status: shipped in clean `v0.32.2` (2026-10-22, from `v0.32.2-dev_4`, branch `fix/atlas-averages`, #149). Jeremy: "fill in all the averages for all species ... same thing for lifecycle". Sources are cited in comments beside each value in `species.js` and listed in the Sources modal's Studies section. The open item below carries over.

Subtasks:
- [x] Sizes and weights: sex-specific where a study gives them (sharksucker, whale shark), otherwise FishBase's common length or a published catch mean for both sexes; weights from FishBase's length–weight relationship at that length.
- [x] Life expectancy as each sex's oldest aged fish, as the mako and mahi already did (butterflyfish 9, triggerfish 20, grouper 14).
- [x] Lifecycle: maturity and eggs from Kenyan angelfish, Mediterranean/Hawaiian marlinsucker, Gulf sharksucker and Coral Trait Database figures; sterility "None known" where nothing is published.
- [x] Average size and weight for every fish (`dev_2`; Jeremy: "no way we dk whats the average size and weight of something like a raccoon butterflyfish"). With no measured average (butterflyfish, angelfish, triggerfish, white suckerfish, whalesucker), FishBase's Life-history estimate L_opt (Froese & Binohlan 2000) from the maximum length: within 7–15% of the measured common length for the bannerfish and pilot fish, 30–40% over it for the remoras.
- [x] Credits (`dev_3`; Jeremy: databases go in Sources, many fish-size sources listed like the photo credits): a Studies section in the Sources modal (`STUDY_CREDITS` in sources.js) beside Image credits; Coral Trait Database is a Sources entry.
- [x] Checked model estimates, labelled "(estimated)" (`dev_4`; Jeremy: "fill only the estimates that passed your check"): sunfish lifespan 21 years and maturity 7 years at 1.5 m (FishLife, genus Mola); whale shark maturity 30 years (FishLife, species-level, matches its 80-year lifespan); maturity size from max length (Froese & Binohlan) for the pilot fish 39 cm, bannerfish 16 cm, butterflyfish 13 cm. The maturity formula runs 70% high for the marlinsucker, so the sharksuckers and remoras stay Unknown. Genus-level FishLife ages missed known ages by 45–90% (butterflyfish, angelfish, grouper) and are not used.
- [ ] Still Unknown, no published data or checked estimate: remora, sharksucker, pilot fish and bannerfish lifespans; echeneid maturity; coral colony averages (colonies are both sexes). `Backlog`

### Raccoon Butterflyfish

Status: shipped in clean `v0.32.0` (2026-10-21, from `v0.32.0-dev_4`, branch `feat/chaetodon-lunula`, #146): Jeremy's model with shape-key spines, one group of 20 at The Reefs (dev data), Atlas entry (six fish) and tile. The open items below carry over.

Subtasks:
- [x] Species data and Atlas copy from FishBase (`Chaetodon lunula`): 20 cm TL = 0.8 WU, nocturnal, pairs or small groups, LC (2009), up to 9 years, length–weight a 0.02291 / b 3.00.
- [x] Motion plan: the bannerfish's labriform `caudal-vertex` config (stiff deep body, wave from halfway back, pectorals row). No new motion type.
- [x] Reef behaviour: a bottom picker that rests by day, so more peck and shelter than the bannerfish, and it picks polyps at both coral forms (small enough for the staghorn shelter).
- [x] Size: 0.8 WU is under the 1.08 WU floor (AGENTS.md). Jeremy (2026-10-21): "size ok".
- [x] One group of 20 (Jeremy, 2026-10-21). Reef group mode (`group` in species.js, `groupFollowersForCreatures` in Biome, group stations in `advancePairFollow`): a leader and 19 followers that work one patch of reef together; not the sardinella school, which turns reef behaviour off. See `docs/reef-behavior.md` (Home and mates).
- [x] 20 rows in `creatures_dev` (ids 418–437, 10 F / 10 M, size 0.10–0.95). Prod `creatures` needs Jeremy's go-ahead after the clean release.
- [x] Jeremy's model (2026-10-21): 433 KB, 447 px opaque photo texture, separate pectorals and pelvics; verifier target added and passing.
- [x] The Reefs roster, Atlas pose with two of the group (desktop, 375 px portrait, landscape checked), rendered Atlas tile.
- [x] Folding spines: Jeremy's shape keys as a morph target (`dev_4`; `dev_2`/`dev_3` folded painted spines in the shader). Bake: `scripts/bake-mirror-shape-keys.py`.
- [ ] The full raise after a startle is not yet seen live (no startle in the sampled 20 s); check it on the phone. `Next`
- [x] Jeremy's go-ahead on `v0.32.0-dev_4` (2026-10-21: "merge").
- [ ] Production `creatures` rows (20): the clean tank shows none until they are written, on Jeremy's go-ahead. `Next`
- [ ] Phone frame rate with 20 more fish at The Reefs. `Next`

### Fish at the staghorn (coral forms)

Status: shipped in clean `v0.31.4` (2026-10-20, from `v0.31.4-dev_1`, branch `feat/staghorn-fish`, #143). The open items below carry over. Jeremy (2026-10-20): "do fish now interact with the new staghorn corals? if not, establish behavior. there should be some sort of universal behavior to govern all fish interaction with various coral types". They did not: the staghorn was only a steering obstacle, and the reef-site rays passed through it. Design: coral behaviour split by growth form (`table`, `thicket`; `mound`, `fan` and `host` proposed), one table of how each reef mode plays per form, and per-species shares per form. See `docs/reef-behavior.md` (Coral forms).

Subtasks:
- [x] Staghorn solid to the reef-site rays: one surface per patch from the `_far` meshes, trees built in slices.
- [x] Coral forms layer: `CORAL_FORMS` in `reefBehavior.js`, `reef.corals.<form>` shares in `species.js`, `kind` a form in `reefSites.js`.
- [x] Thicket aims: crown hover and pass-over, flank hover and peck, inside shelter for fish up to 0.8 WU (the juvenile angelfish).
- [x] Measured on desktop (shares, trip success, search ms, branch clearance, tree build ms).
- [x] Jeremy's go-ahead on `v0.31.4-dev_1` (2026-10-20: "merge").
- [ ] Thicket flank searches find a spot about a third of the time (rock or a table is often in the way); a search that finds none goes to rock. Raise it if the thickets still read as unused. `Backlog`
- [ ] Fan (gorgonians, soft corals) and host (anemones) forms, when a model arrives. The mound form is built for the Brain Coral (`v0.43.0-dev_1`, Current work). `Backlog`

### Staghorn coral

Status: shipped in clean `v0.31.0` (2026-10-20, from `v0.31.0-dev_3`, branch `feat/staghorn-coral`, #139): Jeremy's staghorn model (*Acropora muricata*) in one-colour patches on the table corals' bommies (his ask after `dev_1`'s separate thickets looked "sad and separate"), an Atlas entry with a three-patch specimen and an in-tank tile.

Subtasks:
- [x] Staghorn kit bake (`scripts/build-staghorn-kit.py`): 42 MB GLB to 1.4 MB plus twelve maps; two colonies per colour.
- [x] `dev_1`: thickets at the foot of 6 bare rocks (96 colonies). Jeremy: "so sad and separate".
- [x] `dev_2`: staghorn on the table bommies, one colour per patch (`src/components/staghornPlacement.js`): 371 colonies on 9 bommies, clear of the plates.
- [x] Live-camera detail levels per bommie (`THREE.LOD`).
- [x] Atlas entry (Endangered, 2023), specimen (`scripts/build-staghorn-atlas.py`) and tile.
- [x] `dev_3`: no pointed blades (higher `_lo`/`_far` budgets, a `_min` level, `_hi` built near the camera on every bommie) and two-sided drawing.
- [x] Close-up texture: shared per-colour maps at about the source's texel density (was a third to a half of it).
- [ ] Sharper than the source photos up close: better source textures from Jeremy, or a tiling corallite detail layer in the shader. `Backlog`
- [x] Jeremy's go-ahead on `v0.31.0-dev_3` (2026-10-20: "push and merge to main").
- [ ] Phone frame rate at The Reefs: the staghorn draws 134k triangles from the resting view, 3.5 times the tables. Trim colonies or the back bommies' detail if it still stutters after the on-screen-window render (v0.35.0-dev_17). `Backlog`
- [ ] Texture provenance: the source GLB's images are named `311551-enhanced`, `1052_C02_05-enhanced` and `StaghornAcroporaCoral5-enhanced`; no source found. Credit in `src/data/sources.js` if any is a Commons/CC photo. `Next`
- [ ] Small reef fish sheltering among the branches (staghorn is a classic damselfish home; the tank's reef fish are all larger). `Backlog`
- [ ] The Atlas specimen GLB is 4.9 MB (the table coral's 3.3 MB): it embeds every colony's maps; `_lo` meshes or shared maps would cut it. `Backlog`

### Table corals

Status: shipped in clean `v0.30.1` (2026-10-19, from `v0.30.1-dev_1`, branch `feat/table-corals`, #136): fish hide under and between the tables, nibble their rims and hang by them; a fainter Atlas sand patch; the coral in the landing species count. Design in `docs/reef-behavior.md` (Corals). The open items below carry over.

Before that, clean `v0.30.0` (2026-10-19, #135): Jeremy's table coral (*Acropora hyacinthus*) model, baked into a three-model kit with three detail levels, placed as dense clusters crowning a few reef rocks after his photo of a bommie, and in the Atlas as a cluster on a small rock.

Subtasks:
- [x] Coral kit bake (`scripts/build-coral-kit.py`): 39 MB GLB to 0.8 MB plus 1024 px colour and normal maps; `_hi` / `_lo` / `_far` meshes.
- [x] Placement against the drawn rocks (`src/components/coralPlacement.js`): ledges, walls and sand at a rock's foot; no floating, no plates through rock or sand, gaps between tiers.
- [x] Dense clusters, fewer of them (Jeremy: "denser clusters but less number of clusters everywhere"): foot / top / shoulder passes per rock; the outcrop plus up to 14 rocks in front of the resting camera, 5 m apart. 130 tables in 9 clusters.
- [x] Scale check: 40 cm to 2.5 m plates against real tables (adults ~1.5 m) and a lineup with a person and three reef fish.
- [x] Fish steer round the plates (`setExtraObstacles` in rockObstacles.js).
- [x] Atlas entry (Endangered, IUCN 2023) with a cluster specimen (`scripts/build-coral-atlas.py`), a 30° camera (`pitchDegrees`), warmed plates, and Jeremy's own tank capture as the tile.
- [x] Image credits: Ryan McMinds (CC BY 2.0), Holobionics (CC BY-SA 4.0).
- [x] Rocks built once per page load (`builtLandscape`): switching to The Reefs had rebuilt them on every one of five render passes.
- [ ] Tank coral colour: plates read pale grey from the resting view; only the Atlas copies are warmed. Jeremy to decide whether the tank gets a warm tint too. `Backlog`
- [ ] The tall foreground pillars carry no tables (TOP_MIN_SPREAD 0.45), so the resting view shows the outcrop and the near mound's clusters only. Option: a few shoulder tables on the pillars. `Backlog`
- [x] Reef fish at the corals (`v0.30.1-dev_1`): the tables join the reef site raycasts (`setCoralSurfaces`); shelters under a plate or between tiers, pecks and hovers at the rim, shares per species (`reef.coral`). Entry points must be reachable (outside the padded steering shapes).
- [x] Atlas sand patch back, fainter (`v0.30.1-dev_1`): RGB(40, 70, 104) on the stage, was RGB(125, 147, 160).
- [x] Landing species count includes the coral (`landscapeSpecies` on The Reefs): 13.
- [x] Jeremy's phone review of `v0.30.1-dev_1` (2026-10-19: "Looks good on my phone").
- [ ] More coral forms for the photo look (massive mounds, encrusting growth; staghorn in progress above). `Backlog`
- [ ] Switching to The Reefs still renders the tank five times while models load (only the rock build is cached); the first-visit stall is now ~230 ms. `Backlog`

### Reef behaviour

Status: shipped in clean `v0.29.0` (2026-10-19, from `v0.29.0-dev_13`, branch `feat/reef-behavior`, #134), with The Reefs' new look (height-graded water, painted rock shade, caustics, the resting camera from Jeremy's diver shot). See `docs/reef-behavior.md`. The open items below carry over.

Subtasks:
- [x] Reef fish wedged between two rocks (pinches, #138) and shivering on the move past a rock (continuous probe, #144): shipped together in clean `v0.31.5` (2026-10-20). Measured: pinned fish 3 → 0; stuck episodes 1.6 → 0.8 a minute with the pinch fix, then 0.66 → 0 at rocks with the probe fix; reef trips settled unchanged. See `docs/reef-behavior.md` (Pinches between rocks, Steering past rocks).
- [x] Jumps on the hand-back from a reef pose or a host: a fish coming back onto the pipeline was snapped in by the clamps (0.1 to 0.8 WU); a cleaner by the sunfish was shoved by the host clearance. Shipped in clean `v0.31.6` (2026-10-21, branch `fix/reef-handback-jumps`, #145). See `docs/reef-behavior.md` (Back on the pipeline).
  - [x] Cause (per-frame trace of the pipeline stages): mostly the rock clamp easing in from inside two overlapping pads, flipping between them (0.1 to 0.27 WU a frame); the swim clamp / sand lift on a fish a pose left outside; the host clearance coming round a fish already inside it (0.12 to 0.2 WU).
  - [x] Fix: the swim clamp, sand lift and host clearance never move a fish further from where it began the frame than its own step plus a return speed (1.2 WU/s, host 2.4); the rock clamp the same while it eases in after a reef pose; out of overlapping pads along their summed normal.
  - [x] Measured (desktop, off/on alternating, 13.2 / 10.5 minutes): hand-back moves over 0.1 WU 13 of 435 → 0 of 387 (largest 0.20 → 0.038); cleaners none over 0.05 either way; shipped code 13.8 minutes: 481 hand-backs, none over 0.05 WU.
  - [x] Jeremy's go-ahead on `v0.31.6-dev_1` (2026-10-21: "its good").
  - [ ] Keep reef poses inside the swim volume and above the sand in the first place (leave direction into the volume); they now ease back in instead. `Backlog`
- [x] `reef` profiles and the patrol / hover / peck / shelter state machine (`reefBehavior.js`); sites raycast from the drawn rocks with BVH trees (`reefSites.js`).
- [x] Reef swim volumes (`REEF_BOUNDS`): down to y -19, back to z -52.
- [x] The reef was mostly off-screen (phone saw 1.5% of the fish at a rock). Jeremy chose a mid-ground outcrop near the centre: two horizontal stacks stepping up to the right, top y -10.7. The phone now sees 15%. Needs his eyes on the composition, at 375 px and on desktop.
- [ ] Caves: the landscape has none, so larger fish rarely find a shelter. Real overhangs or caves would need new landscape pieces.
- [x] Motion review: pecks made gentle (dev_12), then in, out, hang about, move on with no wiggle (dev_13); vibration at rocks fixed (dev_11).
- [ ] Frame time: The Reefs' resting view measured ~7 ms a frame at dev_8 against 2.5 ms at dev_1 (desktop, hidden pane); caustics are ~0.2 ms of it. Cause not found yet.
- [x] Coral: table coral clusters on the rocks in `v0.30.0` (see Table corals); the warm sunlit tops stay.
- [x] Trips given up on the way (about 40% at `v0.30.1-dev_1`, rock and coral alike). Shipped in clean `v0.34.1` (2026-10-23, from `v0.34.1-dev_3`, branch `fix/reef-trip-abandons`, #137). See `docs/reef-behavior.md` (Stages).
  - [x] Cause: a third of trips set off with the site's entry 120° or more behind the fish, and the ordinary lerp turn barely comes round from there (6% of its rate at 170°; 2° to 15° in the first 3 s from 160° to 180° off), so the fish swam on away from the rock and the 3 s progress check gave up about half of them (3% to 5% of the rest). Boid forces were not it (capped at 0.25 for these species, no alignment or cohesion). Second cause: the 45 s travel cap, shorter than a young angelfish's 50 to 100 s move to a new home 28 to 54 WU away.
  - [x] Fix: true-arc turn on reef trips (`reefTurningBack`, Fish.jsx), a first progress window and travel time that allow the turn (`turnSeconds`, reefBehavior.js), cap 120 s (`TRAVEL_MAX_SECONDS`). On `v0.30.1` code (2026-10-19): settled 62% → 84%.
  - [x] Re-measured after the rebase onto `v0.34.0` (2026-10-23, desktop, 12 min each way, raccoon butterflyfish and humphead wrasse included): settled 64% → 79% (rock 68% → 82%, coral 59% → 77%), given up on the way 24% → 9%, patrols reaching their face 59% → 77%, every species up (humphead wrasse 69% → 96%).
  - [x] Shivers: trips with 10+ heading flips went 1.9% → 3.3%. A per-frame trace (2026-10-23) cleared the turn: its true-arc path made 21 of 1517 flips, bursts of 30+ flips were 11 off and 10 on, and flips per fish-minute rose about as much on open-water swims it does not touch (3.7 → 4.8) as on reef trips (6.9 → 8.5); trips that used to be given up now steer round rocks for longer. Most flips came from the rock bend choosing its side afresh each frame in the crease between two rocks: `dev_3` keeps a fish to the side it is going round (`HEAD_ON_SIDE_HOLD`, `ROCK_SIDE_MEMORY_SECONDS`). Flips per fish-minute 8.2 → 6.8 on reef trips, 9.3 → 6.6 for cleaners on the sunfish; trips settled 79% either way.
  - [ ] Shivers left: a fish with its destination far behind (140° to 155°) and a rock alongside, the bend along the face nearly cancelling the pull home (4 bursts of 30+ flips in 10 minutes, with or without the side hold). Tried 2026-10-23: sliding the desired heading along the face instead of the current one when the destination is behind (`steerAroundRocks`). It cleared a wall-beside-the-fish test offline (272 → 2 flips over 60 runs) but not the tank: on reef trips 7.5 → 8.4 flips per fish-minute and 4 → 10 bursts of 30+ (10 minutes each way), so it was left out. Sliding the desired heading always got fish stuck behind a wall in the test and broke the crease fix. `Backlog`
  - [ ] Pops: 42 in one block on 2026-10-23 (none off), from fish not on a reef trip; humphead wrasse jumps of 0.52 and 0.83 WU in two separate runs, with and without the side hold. Cause not traced. `Backlog`
  - [x] Jeremy's review of `v0.34.1-dev_3`: "ok good. lets ship it" (2026-10-23).
- [ ] Trips still given up at the progress check: 5% with the `v0.34.1` changes (2026-10-23). On `v0.30.1` code these were mostly sites round the far side of a rock, which half of all site searches pick (`viewBias`: sites facing the camera wherever the fish is); not re-checked after #144's rock steering. Option: keep only sites with a clear line from the fish. `Backlog`
- [ ] Reef fish called off their trips: 12% of trips end when the fish goes to ride, a cleaner to the sunfish or a pair follower back to its mate, with or without the `v0.34.1` changes (2026-10-23; no startles in 24 minutes). Expected behaviour, but it hides visits; worth checking whether the reef reads busy enough on a phone. `Backlog`

### Squaretail Coral Grouper

Status: shipped in clean `v0.28.0` (2026-10-18, from `v0.28.0-dev_1`, branch `feat/plectropomus-areolatus`, #133). Jeremy's pick for The Reefs: a caudal swimmer, low effort, IUCN Vulnerable, not a shark. The open items below carry over.

Subtasks:
- [x] Species data and Atlas copy from FishBase (`Plectropomus areolatus`): 80 cm TL = 3.2 WU, solitary piscivore, VU (2016, A2bd), sexual pattern unresolved (FishBase says protogynous; Rhodes et al. 2013 found no transitionals; a Solomon Islands study found it gonochoristic), length–weight a 0.01096 / b 3.07.
- [x] Texture photo credited: Rickard Zerpe, Raja Ampat, CC BY 2.0 (`IMAGE_CREDITS` in `src/data/sources.js`). Red Sea Creatures' gallery for this species mixes in Coral Hinds (*Cephalopholis miniata*): use photos with the white-edged square tail and dark pelvic fins.
- [x] Jeremy's model (2026-10-18): body + separate pectoral/pelvic objects, nose −Z, 0.8002 raw = 80 cm → scale 3.999. Texture alpha solid, so the 2.9 MB PNG shipped as a 193 KB JPEG (q85, colours unchanged) with BLEND dropped: GLB 3.0 → 0.35 MB. Verifier target added.
- [x] In the Atlas and The Reefs roster; Sources shows the Zerpe credit.
- [x] Shape review: side view matches FishBase (SL/depth ≈ 3.4, range 2.9–3.9) and the photo. Jeremy narrowed the body (2026-10-18): width 16.2 → 13.7 cm, 72% of depth (was 85%), pectorals moved in to the body surface.
- [ ] Texture touch-ups (optional): the pale hard-edged patch behind the pectoral where the photo's fin was painted out, and the side projection streaking along the top of the back (seen from above). No spiny dorsal (7–8 low spines; folded flat in the reference photo).
- [ ] Atlas framing check at 375 px portrait and landscape phone.
- [ ] Motion: `caudal-vertex` (amplitude 0.04 raw ≈ 0.05 BL, waveSpeed 2.2, waveTravel 4.0, flex 0.30–0.85); swim values in the entry are starting values. Jeremy review on device.
- [x] `creatures_dev`: 3 groupers (ids 412–414, ≈ 51, 59, 69 cm), backed up before/after (`v0.28.0-dev_1`). Production has none.
- [x] Atlas tile: rendered from fish 414 alone in open water, 470 × 470 (`public/atlas/plectropomus-areolatus-thumbnail.png`).
- [ ] Production rows on Jeremy's go-ahead (backup before/after).
- [x] Sexual dimorphism: "Males tend to grow faster and larger than females" (Solomon Islands JCU thesis; Khasanah et al. 2019, whose males-smaller ranges are the camouflage grouper's).
- [ ] Hovering near rock and coral, shared with the angelfish's open reef-behaviour item under The Reefs landscape. `Backlog`

### The Reefs landscape

Status: shipped in clean `v0.25.0` (2026-10-17, from `v0.25.0-dev_11`, branch `feat/reef-landscape`, #130). Jeremy (2026-10-16): The Drift is now The Reefs; it gets a fixed landscape of rocks, then corals. The open items below carry over.

- [x] Rename The Drift to The Reefs (`the-reefs`); The Open Sea untouched.
- [x] Raised sand seabed (y -22), fixed rock layout behind the swim volume, fixed-seed rubble, thinner fog (`dev_1`).
- [x] Jeremy review of `dev_1` on phone: "looks good"; wants more on the sides and some foreground rocks for depth → `dev_2`.
- [x] Jeremy review of `dev_2`: wants taller cliffs on the edges → `dev_3`.
- [x] Jeremy review of `dev_3`: only two layers, and the follow cam shows it is staged → `dev_4` rings of rock all round, mid and far layers, seabed scatter.
- [x] Jeremy review of `dev_4`: rocks too even in height, ring too obvious → `dev_5` outcrops and varied heights.
- [x] Jeremy review of `dev_5` → sent his limestone rocks to kitbash → `dev_6`.
- [x] Jeremy review of `dev_6`: rocks broken (fixed before push: weld before decimating); sand too flat → `dev_7`.
- [x] Jeremy review of `dev_7`: rocks stop at mid-screen, zoom in, add large sand hills → `dev_8`.
- [x] Jeremy review of `dev_8`: more seabed-to-cliff transition, keep side cliffs in frame, off-centre rocks, camera back/down/up → `dev_9`.
- [x] Jeremy review of `dev_9`: too many columns, mountain behind, floating rocks, triangle massif on the right → `dev_10`.
- [x] Jeremy review of `dev_10`: chose fish steering around rocks → `dev_11`.
- [x] Jeremy review of `dev_11` on phone: "looks good"; promoted to clean `v0.25.0`.
- [x] Bring the right massif to the middle distance: fish steer around rocks (`dev_11`, `src/components/rockObstacles.js`).
- [ ] With the zoom, fish leave the frame at the sides more often (swim bounds still assume 60°). Decide whether The Reefs' swim bounds should follow its camera. `Backlog` Up close the foreground placeholders are pale and visibly faceted; real models will fix the facets.
- [x] Jeremy's limestone boulders kitbashed in for the placeholders (`dev_6`). More rocks can join the kit: rebuild with `scripts/build-landscape-kit.py` and list the new indices in `LIMESTONE_KIT.variants`.
- [x] Rocks inside the swim volume: fish avoid rocks (`dev_11`). Reef behaviour such as angelfish keeping close to rock is still open. `Backlog`
- [x] Follow cam no longer orbits into a rock: held on its surface (`dev_11`).
- [x] Corals on the rocks: table coral clusters in `v0.30.0` (see Table corals).

### Situational fish lighting

Status: shipped in clean `v0.24.0` (2026-10-16, from `v0.24.0-dev_4`, branch `feat/situational-fish-lighting`, #128). The open items below carry over. Jeremy (2026-10-09): fish lighting "too flat and similar everywhere"; wants a mix of top-lit, front-lit and back-lit fish.

- [x] Shared top/back/front light term on GLB fish and sardine LODs (`src/utils/fishSituationalLight.js`).
- [x] Jeremy desktop look at `dev_1` (2026-10-15): "looks great", wants a little more contrast → `dev_2`.
- [ ] Jeremy review of `dev_2` on phone: contrast, silhouette and edge glow, and whether species still read in the default view.
- [x] Large fish shade the fish under them, shader-only (`dev_3`): sunfish and mako, four shared caster slots.
- [x] The painted light pools and the four caster slots are gone in `v0.53.0`: real sun shadows and caustics replace them, so their strength is reviewed with the Lighting redesign above.
- [ ] See a sardine school pass under the mako's or the whale shark's shadow.
- [ ] Check mobile frame rate with a full tank (an extra noise lookup and a few ALU ops per fish fragment).

### Whale Shark

Status: shipped in clean `v0.23.0` (2026-10-16, from `v0.24.0-dev_5`, branch `feat/rhincodon-typus`). The open items below carry over. Jeremy (2026-10-16): a juvenile in the Open Sea, bigger than the mako. 6 m (24 WU) juveniles only; see the species entry.

Subtasks:
- [x] Species data from FishBase, maturity and growth from Norman & Stevens 2007 and Meekan et al. 2020.
- [x] Model intake: opaque material, JPEG texture (2.2 → 0.33 MB), verifier target, Atlas framing on desktop and a 375 px phone.
- [x] `creatures_dev` row (2026-10-16): 1 juvenile male, id 410, size parameter 0.5 (24 WU). Insert only: undo is a delete of id 410.
- [x] Jeremy review: accepted for merge (2026-10-16).
- [x] Atlas list tile (`dev_3`): head close-up of fish 410, nothing else in frame, 470 × 470.
- [x] Atlas sorted alphabetically by scientific name (`dev_2`, Jeremy's request).
- [x] Production `creatures` row (2026-10-16, on Jeremy's go-ahead): 1 juvenile male, id 411, size parameter 0.5, with its individual description.
- [ ] Filter-feeding passes near the surface through the sardine schools. `Backlog`
- [x] Remoras ride it (`dev_4`): `shark` host group, 18 belly anchors.
- [x] The mako and the whale shark keep clear of each other (`dev_5`): capsule look-ahead for long bodies. A fast pass can still brush skins (2.7 WU measured); small fish (sardines) are not covered by it.
- [ ] Pilot fish escorting it (they follow whale sharks in the wild), if pilot fish join the Open Sea. `Backlog`

### Clown Triggerfish

Status: shipped in clean `v0.22.0` (2026-10-15, from `v0.22.0-dev_4`, branch `feat/balistoides-conspicillum`). The open items below carry over. Second pick for the reef conversion of The Drift. Jeremy's model, in The Drift and the Atlas, swimming on rippling fins (balistiform `mask-fin-row`). 3 in `creatures_dev`.

Subtasks:
- [x] Species data and Atlas copy from FishBase (`Balistoides conspicillum`): 50 cm TL = 2.0 WU, solitary, LC, length–weight a 0.02692 / b 2.91.
- [x] Motion: balistiform variant of `mask-fin-row` (rippling dorsal and anal fins, tail beats only in bursts), chosen by Jeremy on 2026-10-14. See `docs/procedural/mask-fin-row.md`.
- [x] Model intake: Jeremy's remodel with thin fin blades and `COLOR_1` paint, 0.94 MB, verifier target, Atlas framing checked on desktop and a 375 px phone. Texture: no credit (Jeremy's call).
- [x] `creatures_dev` rows (2026-10-14, on Jeremy's go-ahead): 3, ids 404–406 (sizes 0.66 / 0.82 / 0.97; 1 female, 2 male; adult). Solitary and territorial, so few. Insert only: undo is a delete of those ids. Seen in The Drift locally, no runtime errors.
- [ ] Jeremy review on device: does the ripple read at viewing distance? `finRotationRadians 0.6` is a first pass.
- [x] Atlas tile (`v0.22.1`): tank capture of fish 406, 420 × 420.
- [x] Production `creatures` rows (2026-10-15, on Jeremy's go-ahead): 3, ids 407–409, matching the dev rows.
- [ ] Juveniles (black, white-spotted, few cm): a `lifeStages.juvenile` model is possible later. Sizes are far under the 27 cm floor. `Backlog`

### Juvenile Emperor Angelfish

Status: shipped in clean `v0.21.0` (2026-10-13, from `v0.21.0-dev_2`, branch `feat/juvenile-angelfish`): the `life_stage` column, stage-aware species (`lifeStages`), Jeremy's juvenile model in The Drift and the Atlas, and his revised adult shading. 16 juveniles in production (ids 382–397). The open items below carry over.

Subtasks:
- [x] `life_stage` column (juvenile / adult, default adult) on both tables; all existing rows adult.
- [x] Juvenile model intake (15.4 → 0.41 MB), `caudal-vertex` with pectorals, texture credit (CC BY-SA 4.0).
- [x] 16 `creatures_dev` juveniles (ids 366–381), twice the adults.
- [ ] Jeremy review on device: true-scale juveniles are 8–14 cm (0.32–0.56 WU), under the 27 cm floor. Confirm they read in the tank, or pick a different size.
- [x] Production rows: 16 juveniles (8 female, 8 male, ids 382–397), on Jeremy's go-ahead.
- [ ] Life stage from age (`born_at`): planned, not started. `Backlog`

### Emperor Angelfish

Status: shipped in clean `v0.20.0` (2026-10-13, from `v0.20.0-dev_4`, branch `feat/emperor-angelfish`): Jeremy's adult model in The Drift, pairing and cleaning the sunfish, shown as a pair in the Atlas. 8 in production (ids 358–365). The open items below carry over. First species picked for converting The Drift to a reef tank.

Subtasks:
- [x] Species data and Atlas copy from FishBase (`Pomacanthus imperator`).
- [x] Model intake: textures resized (29.5 → 1.96 MB), labriform `caudal-vertex`, fin cut-out (`model.alphaTest`), Atlas framing on desktop and a 375 px phone, texture credit (CC BY 2.0).
- [x] In The Drift's roster; 8 `creatures_dev` rows (ids 350–357).
- [ ] Pectoral fins: the model has none as separate objects, so the fins that drive its cruise do not row. Add `pectoral.l` / `pectoral.r` in Blender if they should (Jeremy).
- [x] Atlas tile (`dev_3`): tank capture of fish 353, 420 × 420.
- [x] Production rows: 8 (4 female, 4 male, ids 358–365), on Jeremy's go-ahead.
- [ ] Decide the reef conversion: tank name, lighting, and which current residents stay (the bannerfish's home is already Coral Reef).
- [ ] Reef tank scale (Jeremy, 2026-10-12): reconsider the scale for a reef tank, where most classic reef fish fall under the 27 cm floor. `Backlog`
- [ ] Fish migrating between tanks (Jeremy, 2026-10-12): let creatures move across tanks, so The Drift could survive alongside a reef tank with the sunfish and its followers passing between them. Needs a design: today only the active tank simulates and `creaturesForTank` filters each tank's roster. `Backlog`

### Longfin Bannerfish

Status: shipped in clean `v0.19.0` (2026-10-11, from `v0.19.0-dev_3`, branch `feat/heniochus-acuminatus`): Jeremy's model in The Drift, a stiff labriform `caudal-vertex` swimmer whose banner is a same-origin follow part with a per-fish length, following the Mola less often than the pilot fish (see `docs/ride-hosts.md`). `dev_2` fixed the pectoral pivot; `dev_3` added the pilot fish tile. The open items below carry over.

Subtasks:
- [x] Species data and Atlas copy from FishBase; model intake, motion, Atlas framing (desktop, 375 px portrait at 82% fill, landscape phone).
- [x] Banner: separate object in `followBodyMeshNames`, per-fish length (`meshLengthVariation`, 0.8–1.2). Verifier now fails a follow part whose origin is not the body's.
- [x] Follower block: sunfish only (weight 0.4), about a fifth of its time following.
- [x] `creatures_dev` review population: 12 bannerfish (ids 326–337, sizes 0.60–1.00), written 2026-10-11. No prior snapshot (insert only; undo is a delete of those ids).
- [x] Atlas tile: tank capture of fish 336.
- [x] Jeremy review: pectoral pivot fixed in `dev_2`; shipped on his go-ahead (2026-10-11).
- [ ] Production `creatures` rows: none yet. Needs Jeremy's go-ahead on the count.

### Pilot Fish

Status: shipped in clean `v0.18.0` (2026-10-10, from `v0.18.0-dev_2`): Jeremy's model, follows the Mola in The Drift without attaching (`hitchhiker.attaches: false`, see `docs/ride-hosts.md`), breaking off now and then to roam at a quicker cruise (`dev_2`). The open items below carry over.

Subtasks:
- [x] Species data and Atlas copy from FishBase; model intake, `caudal-vertex` motion, Atlas framing.
- [x] Follower mode: escort-only, never attaches, re-stations or roams off when a spell ends.
- [x] `creatures_dev` review population: 18 pilot fish (ids 290–307), written 2026-10-10. The backup script only covers `creatures`, so `creatures_dev` had no snapshot.
- [ ] Production `creatures` rows: none yet, so clean builds show no pilot fish. Needs Jeremy's go-ahead on the count.
- [x] Atlas photo tile: tank capture of fish 306, in the bannerfish PR (`v0.19.0-dev_3`).
- [x] Jeremy feel review on device: roaming share and speed contrast accepted (2026-10-10).

## Code cleanup / maintenance

### Debug-runtime hardening and maintainability

Status: `Backlog`

Reference:
- Follow-up bucket after clean `v0.8.3` release; deferred while `v0.8.4` shipped the accepted creature-moments repulser v1 slice.
- Deferred from v0.8.3 umbrella #8 after `v0.8.3-dev_11` was accepted.

Why this is next:
- `v0.8.3` shipped the visible debug-toolbar polish and cleanup; the remaining value is making the debug path safer and easier to maintain without changing player-facing feel.
- These are mostly technical gates, so they should be validated by behavior-equivalence checks, build, and a short desktop/mobile smoke pass rather than long visual review.

Subtasks:
- [ ] Gate sardine debug globals out of normal runtime while preserving debug/LOD opt-in.
- [ ] Review and split `Fish.jsx` only where it reduces risk/complexity; preserve strict behavior equivalence.
- [ ] Decide and wire the local debug channel at `fish.chiayong.com`.

Review gates:
- Normal public build has no leaked sardine/debug globals unless debug is explicitly enabled.
- Debug mode still shows creature counts, LOD 0/1/2, frustum counts, and selected-creature readouts.
- Follow camera, mobile debug strip, compact mobile version label, and audio unlock behavior remain unchanged.
- `npm run build` passes and browser smoke confirms both normal and debug entry paths.

### Maintenance backlog

#### Static-asset regression follow-up

Status: `Released` — clean `v0.15.5` from `feat/static-assets-follow-atlas-mobile`, accepted by Jeremy on 2026-09-02.

Subtasks:
- [x] Follow camera: static procedural models have no bones, so follow the rendered mesh origin instead of attempting a missing follow bone.
- [x] Follow framing: keep every selected fish centered on its live mesh origin instead of smoothing the sightline back toward its tail.
- [x] Atlas specimens: replace removed authored clips with the corresponding procedural animation paths.
- [x] Atlas Mako framing: shift the hero left enough that its tail clears the stage edge.
- [x] Mobile Atlas: open the species list first from the top-menu button, then open a selected species; provide a back action to return to the list. Desktop behavior stays unchanged.

Review gates:
- [x] `npm run verify:procedural-fish-assets`, `npm run lint`, `npm run build`, and `git diff --check` pass locally.
- [x] Browser QA: static Mahi follow card opens with no missing-bone text/errors; Atlas desktop keeps detail/list grid; portrait mobile opens list first, selection opens detail with `← Species`, and back returns to the list; landscape mobile keeps the desktop-style detail grid.
- [x] Release gates: rebased against current `main`; static-asset contract, lint, build, GitHub Build, and Vercel passed for the accepted review candidate before clean promotion.

#### Creature data backup hygiene

Status: `Backlog`

Reference:
- Backups are JSON snapshots/diffs under `.supabase-creature-backups/`, not Markdown.
- Latest committed production snapshot after `v0.8.3`: `.supabase-creature-backups/snapshots/2026-06-03_03-49-58-066Z_creatures.json`.
- Latest production read during the `v0.12.2` documentation refresh: 95 active creatures = 88 `amblygaster-sirm` + 5 `coryphaena-hippurus` + 1 `isurus-oxyrinchus` + 1 `mola-alexandrini`. `creatures_dev` was not compared in that read.

Subtasks:
- [ ] Before direct Supabase creature writes, run `npm run backup:creatures`; verify after writes and back up again.
- [ ] If creature data starts changing often, consider adding a small report script for count/species/size diffs instead of reading raw JSON.

#### Roadmap hygiene

Status: `Backlog`

Subtasks:
- [ ] When new release blockers or TODO lists come up in chat, add them here with relevant dev patch/bucket version references.
- [ ] When actively working an item, move/set it to `Current in development`.
- [ ] When an item is completed and pushed to clean public release, remove it from active sections or archive it under a dated/archive section.
- [ ] Keep ordering: current work first, then priority, then chronological discovery order unless Jeremy/YK manually asks to reorder.

#### Performance audit follow-ups (`v0.15.3` / `v0.15.4` buckets)

Status: `Backlog` — remaining items deferred on measurement, not blocked.

Reference:
- Raised when Jeremy reported the app felt laggy. Root cause of the "now" was population growth rather than a code regression: the ocean biome holds 282 live creatures, 275 of them `amblygaster-sirm`, grown 21 (May 2026) -> 88 (June) -> 275 (July). Every alive creature mounts its own `<Fish>` with a per-frame `useFrame`, so frame cost tracks a Supabase row count that changes with no commit. Judge any future fix against the live count, not against a dev machine's stale data.
- Accepted outcome, measured by Jeremy on 2026-09-02: **desktop 150 fps, mobile 60 fps**. Mobile is at the vsync ceiling, so there is no remaining frame-rate deficit to recover on either target. The follow cam reads slightly lower, but those fish are close enough to be LOD0 and would not have been touched by the staggering below.

Shipped and accepted:
- [x] Tank canvas `dpr` capped `[1, 2]` -> `[1, 1.5]` (`v0.15.3-dev_1`, #84) — ~44% fewer fragments per pass at the 375x812 review viewport.
- [x] Dropped `mix-blend-mode: multiply` from `.crt-screen` (`v0.15.3-dev_2`, #85) — removed a full-viewport composite per frame. Free because the film flattens to near-black, where multiply and normal blending converge; worst drift 2.7/255.
- [x] Sardine LOD textures down-res'd to 256x144 / 128x72 (`v0.15.3-dev_3`, #86), sized from on-screen length at each LOD's closest draw distance.
- [x] `SardineInstancedLayer` stopped rebuilding its instance list every frame (`v0.15.3-dev_4`, #88) — ~66k object allocations/second removed. Direct CPU saving was only ~14us of a 16,667us budget; the point was GC pressure.
- [x] Fish model assets reconciled after #77 (`v0.15.4`, #89): preload list corrected, five superseded GLBs deleted, mahi base `model.path` and its `proceduralAnimation` moved to the static mesh, sardine LOD ladder made monotonic and rig-free. `public/models` 31.96 MB -> 14.99 MB; bytes fetched to render the full scene 25.28 MB -> ~15 MB.
- [x] Invisible tap-target proxies stopped being drawn (`v0.15.8`, #103). They were transparent opacity-0 meshes, still drawn and depth-sorted — one draw call per fish. Open Sea draw calls 328 -> ~70, frame 2.78 -> ~2.05 ms on desktop dev.
- [x] Per-frame allocations removed from the fish update (`v0.15.8`, #103), including `computeBoidSteering`'s fresh `{ id, other, distanceSq }` per candidate, now pooled. JS heap growth 46 -> 30 MB/s. The full-registry gather out to the threat radius was then removed by `feat/school-neighbours` (`v0.16.0-dev_6`).

Deferred — real but no measured need (revisit only if the population grows again or a device regresses):
- [ ] All 275 sardines run the full swim sim every frame regardless of LOD. The LOD system correctly unmounts `FishModel` (`Fish.jsx:3537`) so bone/mixer work stops, but the outer `useFrame` (`Fish.jsx:2469`) still runs sim, projection and registry writes for every fish. Stagger distant/offscreen sardines to every 2nd-4th frame, keyed off a `creature.id` hash. This is the largest remaining frame-rate lever **and** the only item in the audit that can change how the fish visibly move — which is why it was not taken once the numbers above came in. Bad trade against a non-problem.
- [ ] LOD switching calls `setState` inside `useFrame` (`Fish.jsx:3399`). Each threshold crossing re-renders that `<Fish>` and mounts/unmounts `FishModel`, cloning the GLTF scene and its materials. Prefer toggling `.visible` imperatively. **Partly addressed in `v0.15.6`**: the correctness half is fixed — handing a fish to the instanced layer now waits for the state to commit, so it can no longer be drawn as both a model and an instance. The cost half stands: it is still one `setState` per sardine per threshold crossing, so a camera move that makes the school re-evaluate at once still queues ~275 re-renders. Any imperative-visibility rewrite must keep the `FishModel` unmount, which is what stops the bone-deform `useFrame` for instanced fish.

Still open, unblocked:
- [ ] The mahi texture (`baccb3fdc1`, 1920x1080, 3.48 MB) is byte-identical across `mahi-mahi_female_static_parts.glb` and `mahi-mahi_male_static_parts.glb`. `useGLTF` caches per URL, so it is two separate GPU uploads of one image (~10.5 MB of duplicate VRAM). The sardine equivalent is already resolved — one file, one copy.
- [ ] Self-host the webfont (dupe of the CRT item above): `index.html` render-blocks on a `fonts.googleapis.com` stylesheet for Pixelify Sans + Jersey 15 + IBM Plex Mono (added `v0.17.2-dev_1`), costing a third-party DNS + TLS + fetch before first paint.
- [ ] `public/models` ships 14.99 MB with **no** Draco, meshopt or KTX2 compression on any `.glb`.
- [x] Single ~1.49 MB JS chunk: `TankView` and `EncyclopediaPage` are lazy since `v0.53.0`.
- [ ] One-off hitch on first load was reported but not diagnosed. Distinguish before fixing: a hitch at the *same* moment each reload (first mahi entering view) is 1920x1080 PNG decode plus first-render GPU upload; random timing is network.

Explicitly rejected — do not re-propose:
- `backdrop-filter` cleanup over the live canvas. `crt-retrofit.css` already zeroes `.tank-switcher`, `.tank-back-button`, `.fish-search-input`, `.screenshot-help-card`, `.debug-panel` and `.focus-hint`; what survives the cascade is small buttons and the encyclopedia panels, which is not worth the churn.

#### Launch checklist follow-ups

Status: `Backlog` — left open by the launch checklist run against clean `v0.53.0` (2026-12-25, `v0.53.1` bucket).

Subtasks:
- [ ] A browser smoke test in CI: the tests never open the page.
- [ ] Error tracking and an uptime alert, so a broken page is noticed before a visitor reports it.
- [ ] A restore script for the creature backups, and one tested restore; `npm run backup:creatures` only writes them.
- [ ] A slow-network check of the first load and of entering a reserve.
- [ ] A privacy page: the site runs Vercel Analytics and Speed Insights.
- [ ] Structured data for search engines.
- [ ] An accessibility audit. Already known: the closed controls menu keeps its buttons in the Tab order, unseen; a
  reserve card with the focus only brightens a little (its chamfered shape cuts the glow off); with the browser's text
  at 150% or more, the landing title runs off the right of an upright phone; Tab still reaches everything behind the
  open Atlas; closing the sources or the changelog leaves the focus on nothing.
- [ ] Written rollback steps for a bad release. Know first: the one-year cache rule for `/assets` in `vercel.json` also
  covers missing files, so a Chrome that once got a 404 for a code file keeps failing on that name, through Reload too.
  An older deployment promoted again brings its old names back; a new version makes new ones. Fetching the file with
  `cache: 'reload'` before the reload cures it.
- [ ] The six staghorn JPGs (`public/models/landscape/staghorn-*.jpg`, 5.9 MB) as WebP.
- [ ] README's current-release paragraph, which still describes `v0.14.0`.

## Feature backlog

Future content ideas and parked experiments. None of these are in flight — promote to `Current work` when picked up.

#### Small-fish follow / trail moment

Status: `Backlog`

Reference:
- Deferred follow-up from creature-moments repulser v1 (clean `v0.8.4`): consider a separate small-fish follow/trail moment later without making it feel magnetized.

Subtasks:
- [ ] Add an optional, rare follow/trail response for small fish behind a larger creature, kept soft and observed rather than scripted.

#### Shared deterministic world clock / same living moment

Status: `Backlog`

Reference:
- Parked feature from deleted branch `hold/shared-world-clock-unassigned` (`936c65d`) after Jeremy asked whether World Oceanarium could feel like it is always running for everyone: person A and B see the same broad tank moment, and returning an hour later feels like one hour elapsed instead of a fresh random restart.
- Preferred technical direction was lightweight deterministic world time: shared epoch + stable seeded schedules, not an always-on server simulation.

Subtasks:
- [ ] Rebuild from current `main` if reopened; do not resurrect the stale branch directly.
- [ ] Add a canonical world epoch and elapsed-time helper.
- [ ] Replace startup randomness with deterministic seeds derived from stable creature/school IDs and world time.
- [ ] Seed school route/progress/formation phase so reloads at the same clock time land in the same broad scene.
- [ ] Seed solo-agent startup phase so returning later feels elapsed, not rebooted.
- [ ] Keep visitor-local UI state separate from shared world state.
- [ ] Visual pass: confirm the same living moment feels alive rather than mechanical.

#### Sardine procedural animation feel

Status: `Backlog`

Reference:
- Parked feature from deleted branch `feature/procedural-sardine-animation` (`a956537`) after Jeremy judged the procedural sardine direction not working well enough for the release path.
- `v0.8.5-dev_14` refined sardine snap presets, removed idle/micro-correct/startle-flick lab presets, removed tank-view micro-correct/startle-flick moments, and remapped drift to cruise.
- Keep sardines on authored animation clips for now; revisit movement-input procedural posing only in a future version if there is a stronger authored-feel plan.

Subtasks:
- [ ] Rebuild from current `main` if reopened; do not resurrect the stale branch directly.
- [ ] Preserve as an incomplete/future-version experiment only.
- [ ] Do not reintroduce procedural sardine snap/micro-correct/startle-flick behavior unless explicitly promoted later.
- [ ] If reopened, rebuild procedural sardine posing around live movement inputs without losing the feel/readability of authored clips.

#### Rejected/saved visual experiments

Status: `Backlog`

Reference:
- `v0.8.0-dev_107` appendage-only/outline-related experiment was visually rejected; preserve useful dev-bucket knowledge without returning it to main unless explicitly asked.
- Parked/deleted branch `dev/screen-space-outline` (`1499d47`) used screen-space selection outlines. It was already an ancestor of `main` before deletion, but keep the idea here as a future visual experiment note rather than a live branch.

Subtasks:
- [ ] Do not resurrect screen-space outlines directly unless Jeremy/YK explicitly reopen the visual direction.
- [ ] If reopened, rebuild from current `main` and judge it against readability/feel on desktop and phone, not just technical correctness.
- [ ] If a future visual experiment looks bad, revert main quickly while preserving the experiment in a separate dev branch/bucket for reference.
- [ ] Document branch/bucket name here when such a saved experiment is created.

#### New tank / depth-zone content

Status: `Backlog`

Reference:
- From the tank assemblages work (clean `v0.9.0`): The Drift stays in `epipelagic` for now — revisit a twilight/mesopelagic depth zone later.
- Open backlog decision: whether Supabase `creatures` need per-tank seeding beyond the static-dev set.

Subtasks:
- [ ] Decide whether Supabase `creatures` need per-tank seeding beyond the static-dev set.
- [ ] Consider a twilight/mesopelagic depth zone as a home for The Drift or a new tank.
- [ ] Kelp forest reserve (Jeremy, 2026-11-06): giant kelp (*Macrocystis pyrifera*) as swaying scenery, temperate eastern Pacific. Needs the new reserve checklist in `docs/tank-design.md`; its species go in `docs/fish-queue.md` once picked.

#### Tank switcher scalability

Status: `Backlog`

Revisit when a 3rd/4th tank lands — the inline pill does not scale past ~4. Full write-up in `docs/tank-design.md`.
- Phase 1 (now, 2–4 tanks): inline segmented pill switcher. Keep.
- Phase 2 (~5–8 tanks): group by biome. Switcher becomes biome-scoped; promote the biome choice to a lightweight lobby. Entry point already exists — `TankView` has a latent `onBack` → "Back to biome menu" hook that `App` does not currently wire up.
- Phase 3 (many tanks / depth stratification): two-axis navigator. `DEPTH_ZONES` exists but is unused for navigation; model is pick biome → move vertically through depth zones (scroll-down = deeper) with tanks as stops. Turns the depth axis from a label into real navigation.
- Data model already supports all phases (`tank.biome`, `tank.depthZone` are the grouping keys); only the navigation UI changes.

## Released / archived

### Release audit follow-ups

Status: shipped in clean `v0.50.1` (2026-11-10), accepted from `v0.50.1-dev_1`, branch `fix/audit-follow-ups`,
[PR #203](https://github.com/jeremyyeh11/world-oceanarium/pull/203).
Read-only audit of releases after `v0.40.0` through main `4e31182` completed on 2026-11-10.
Jeremy approved all four fixes, the merged #202 remote-branch deletion and missing-description backfill.

- [x] Add the juvenile manta's production arrival to the next visitor bucket and correct turtle, host, cauliflower and procedural documentation.
- [x] Include the cauliflower placement regression in `npm test` and CI.
- [x] Restrict backup baselines and retention to valid production history; mixed-table regression and independent review pass.
- [x] Filled blank descriptions on 158 production devil rays (IDs 524–681) and 29 development fish on 2026-11-10. Both tables have zero living rows with blank descriptions; counts remain 843/838. Before/after snapshots and full comparisons confirm only the approved description fields changed. See `docs/species-preparation.md` and CHANGELOG.
- [x] Delete the merged `docs/turtle-production-stocking` remote branch after checking its tip still matches #202.
- [x] Build, lint and full tests passed; independent review verified the fixes and both complete data comparisons.
- [x] Jeremy accepted #203 for clean promotion and merge on 2026-11-10.


### Landing species count

Status: shipped in clean `v0.46.2` (2026-11-02, [PR #189](https://github.com/jeremyyeh11/world-oceanarium/pull/189)), from
`v0.46.2-dev_1`, branch `fix/landing-species-count`. Jeremy: the landing page counted more
species than the reserves hold; it should reflect only the current version's roster.

- [x] The landing count is the union of the per-tank counts (roster-filtered rows plus landscape
  corals), so rows written ahead of a release or kept for hidden stand-ins are not counted.

### Bluefin Trevally (The Reefs)

Status: shipped in clean `v0.46.0` (2026-11-02, PR #179), from `v0.46.0-dev_5`, branch
`species/caranx-melampygus`.
[Preparation and intake](docs/species-preparation.md) · [Followers](docs/ride-hosts.md).

- [x] Hidden prep entry, wrasse as an escort-only `reef-forager` host (`dev_1`); Jeremy's calls:
  adults, two or three per wrasse (`dev_2`).
- [x] Model intake, Atlas pose and tile, roster slot, `escort.maxPerHost`, eight `creatures_dev`
  rows (ids 1175–1182) (`dev_3`).
- [x] Fins set into the body from Jeremy's re-export, tile recaptured (`dev_4`).
- [x] Feel review: 35–45 cm FL and `escort.quietTail`, no burst or snap-turn strokes while
  escorting (`dev_5`). Jeremy: "ok looks good".
- [x] Production rows: six (Jeremy: "write 6 instead"), `creatures` ids 1474–1479, 831 → 837.

### Common Remora (The Open Sea)

Status: shipped in clean `v0.44.0` (2026-11-01, PR #176), from `v0.43.0-dev_3`, branch
`species/remora-remora`.
[Ride hosts](docs/ride-hosts.md) · [Fish queue](docs/fish-queue.md).

Felt intention: the classic shark rider, a passenger that is almost never off its host. It
should read as part of the mako or the whale shark, clamped for minutes at a time
(`rideSeconds` 80–180), and only briefly free (`freeSeconds` 10–25). It must not read as a
free-swimming fish that sometimes rides, the way the sharksuckers do.

- [x] Facts and ride data in `species.js` (FishBase: 40 cm common, 86 cm max, LC; hosts
  shark 1, turtle 0.5, cetacean 0.4, large fish 0.4). No published age, maturity or spawning
  data (searched 2026-10-29; the only remora otolith study is on the marlinsucker), so those
  Atlas fields stay Unknown.
- [x] Size floor: 40–86 cm (1.59–3.46 WU), well above 27 cm.
- [x] Hosts: it lies on every spot of the mako and of the whale shark (the skin-fit test now
  covers the whale shark too: 18 spots, no disc lifted above 1.4 mm).
- [x] Room on the hosts: at production sizes the mako (16.7 WU) and the whale shark (37.3 WU)
  take 43.2 WU of riders; the seven sharksuckers use 24.1 WU, leaving about 19 WU, seven
  mid-size common remoras (2.5 WU) at once.
- [x] Jeremy's GLB (2026-11-01): turned right side out (every part came in with its faces
  inward), photos cropped to the fish, BLEND dropped (`scripts/prepare-common-remora-model.py`);
  5.2 MB to 1.4 MB.
- [x] Intake: rider fit (disc 35% of the length), stroke in model units, Atlas source length
  and framing, verifier target, test lists, The Open Sea's roster, out of hiding.
- [x] Photo credits: the body texture is Jeremy's recolour of P. Béarez's FishBase specimen
  photo, which FishBase marks all rights reserved; Béarez gave permission by email
  (2026-11-02), credited "used with permission" in `v0.47.1`. The disc is M. M. Khan's
  photo (CC BY 3.0).
- [x] Four in `creatures_dev` (ids 1171–1174, about 45, 58, 70 and 84 cm; snapshots before and
  after).
- [x] Atlas tile (`public/atlas/remora-remora-thumbnail.png`, `v0.43.0-dev_3`).
- [x] Jeremy's review on the preview (2026-11-01: "looks good").
- [x] Four in production `creatures` (ids 1470–1473, as dev; 827 → 831 rows, backups before and
  after), on Jeremy's go-ahead (2026-11-01).

### Golden Trevally (The Shallows)

Status: shipped in clean `v0.41.0` (2026-10-29, PR #173), from `v0.41.0-dev_2`, branch
`species/gnathanodon-speciosus`; open items below are follow-ups.
[Preparation and GLB handoff](docs/species-preparation.md) ·
[Followers and escort-only hosts](docs/ride-hosts.md).

- [x] Escort-only ride hosts: a `rideHost` with no `anchors` is followed but never ridden.
  The giant oceanic manta is one (`ray` + `large-fish`, clearance sized from its mesh).
- [x] Species entry: FishBase facts, Farrag et al. 2019 life span, follower block with
  stations ahead of and under the manta (clear of the wing beat, tested), swim room.
- [x] Jeremy decided: six adults, 50–75 cm TL (2026-10-28).
- [x] Model intake (`v0.41.0-dev_2`): `scripts/prepare-golden-trevally-model.py` centres the root
  and crops the Commons photo to the fish (4.8 → 1.3 MB, credited); scale from total length;
  the pilot fish's `caudal-wave` config; Atlas pose, source length and tile; roster slot in The
  Shallows; six `creatures_dev` rows (ids 1152–1157, sizes 0–1, three of each sex). In the dev
  tank all six were escorting the manta within 30 s, 7–12 WU from its centre.
- [x] Jeremy accepted `dev_2` (2026-10-29). Production `creatures` ids 1451–1456 (808 → 814 rows).
- [x] Anchors on the manta for the white suckerfish (`scripts/fit-ride-anchors.mjs`): 11 belly
  spots clear of the wings and jaw, shipped in `v0.42.0`.

### v0.40.1 — Giants of the Open Sea (2026-10-28)

Clean `v0.40.1` from `v0.40.1-dev_2`, [PR #170](https://github.com/jeremyyeh11/world-oceanarium/pull/170):
production whale shark 411 made the 9.3 m adult, complete image credits (unknown sources
marked), the IHC Melbourne logo removed from the mako, AGENTS.md collaborator-proof rules
and release hygiene, ROADMAP restructure, unicornfish tile re-render. Photo source hunting
stays open above (Photo texture sources).

### v0.40.0 — Yellowfin Tuna (2026-10-27)

Jeremy requested clean promotion/merge of PR #168 from `v0.40.0-dev_6`.
Shipped model with all four paired fins joined into one runtime primitive, Atlas,
large-school behavior and solo fallback, clean visitor changelog history, and
adult Whale Shark visible goals with broad turning space. Full validation and
299-fish development stocking evidence are in `docs/species-preparation.md`.
Production stocking was separately approved and completed on 2026-10-28:
299 adults, production IDs 1152–1450 (150 female / 149 male), total 509→808.
Both tables were backed up before/after; all prior production rows and all
development rows are unchanged. Physical-phone measurement remains active above.

### v0.39.0 — Bluespine Unicornfish

Accepted 2026-10-27 from `v0.39.0-dev_5`, [PR #165](https://github.com/jeremyyeh11/world-oceanarium/pull/165).
Jeremy approved its appearance/motion, clean promotion/merge and six public unicornfish.

- Supplied static model uses existing caudal/pectoral motion, rock grazing and loose groups;
  57.402794 source units map to the 70 cm maximum / 2.8 WU. Live-coral pecks remain zero.
- Atlas biology, real rendered tile, desktop/portrait/landscape pose and Specimen scale label.
  FL abbreviations and parenthetical notes omitted as requested; research context retained.
- Six adults in each source, 40–55 cm, three of each sex: dev IDs 841–846, public IDs 847–852.
  Public before/after backups confirm 503→509 rows, prior rows unchanged; dev stays at 502.
- Yellowfin data and reel brief prepared but no GLB/roster/rows; remaining work stays active above.

### v0.38.0 — Giant Sea Fan

Accepted 2026-10-26 from `v0.38.0-dev_8`, branch `feat/annella-mollis`. Jeremy: “looks good, promote this to clean v0.38.0 and merge it into main”.

- 25 fans on 19 rock sites, across three photo-textured shapes; wall-mounted sheets project outward, roots buried, staghorn kept clear.
- Shared reserve/Atlas sway: bend 0.06 (+20% amplitude), period 7 s and flutter 0.25 unchanged; both lattice faces lit and detected by reef-site rays.
- Atlas: three fans on limestone, thumbnail, species facts and source credits. New procedural contract and build scripts in `docs/procedural/coral-sway.md`.
- Integrates clean `v0.37.2` debug UI and passes its LOD state through the sea-fan subtree. Remaining follow-ups are in the active backlog above.

Newest first. Each entry shipped as a clean public release and was drained here per the roadmap-hygiene rule.

### v0.37.2 — Focused debug instruments

Status: `Archive candidate` — accepted `v0.37.2-dev_5`, promoted to clean `v0.37.2`, branch `feat/update-debug-menu`, [PR #160](https://github.com/jeremyyeh11/world-oceanarium/pull/160). Jeremy explicitly authorized merge on 2026-10-25 UTC. Retain technical main/deployment verification in release evidence; physical-phone measurements are not claimed.

Feel: inspect one animal, glance at text, then get the instrument out of the view. Flat full-width bottom strip.

- [x] Remove Bones display/control/helpers only; retain rig/animation support and normal simulation.
- [x] Creatures: only Heading/speed, Neighbours, Labels. Selected-only steering/behaviour plain text top left; contextual Mola action.
- [x] Combine Render/Scene into Performance, remove Audio tab/sardine-detail override, make Data persistent top-bar text.
- [x] All reserve GLB colours distinguish actual single/high/low/far/min sources and restore exactly; no forced detail, geometry/LOD changes or new draw calls.
- [x] Live Canvas FPS, CPU frame ms, optional GPU ms, JS heap, full-frame draw calls/triangles and renderer/scene state. Unsupported metrics labelled unavailable.
- [x] Review dev_3: dark-grey single level, left-aligned Data/readout in an explicit code-monospace stack, always-visible debug performance and flat underline keyboard-accessible tabs.
- [x] Dev_4 review fix: remove scalar fish material tint/emission mutations. Real helper regression proves repeated normal/grey/off/pink/off cycles preserve authored values and restore normal shaders; fresh mobile production Reset restores textured fish.
- [x] Dev_5: move Creatures/Performance tabs below the active controls, matching DOM/focus and visual order; no telemetry/simulation changes.
- [x] Keep Reset/Exit, flat >=44px controls and visible-only sampling. Tests/docs in `docs/debug-menu.md`; [PR #160](https://github.com/jeremyyeh11/world-oceanarium/pull/160), issue #159.
- [x] Full local tests/lint/build/procedural checks and desktop/mobile compiled-production QA: no overflow/sub-44px debug buttons, live selected/performance text, all-GLB tint/restoration, persistent Data and Exit/card restoration. Dev_3 browser QA also proves shared monospace/left edge, live measurements on Creatures across tab switches, grey GLBs/legend and actual keyboard tab focus.
- [x] Accepted dev_5 exact-head CI/Vercel passed (`08c7785`); clean promotion reruns local/PR/main gates, with final release evidence in PR #160.
- [x] Jeremy accepted the reviewed iteration and explicitly approved merge. Physical-phone performance remains unmeasured, not a release-blocking approval gate.
- Slow motion/pause: future/backlog, deliberately outside this accepted release; audit coordinated clocks before a separate proposal.

### v0.35.0 — Reserve selector and the descent

Status: shipped in clean `v0.35.0` (2026-10-23, from `v0.35.0-dev_18`, branch `claude/environment-loader-ui-ux-v28m0g`, #155). `Archive candidate`. Landing → selector → loading screen → reserve, with a bottom-left button back to the selector. Open items moved to Reserve follow-ups.

Subtasks:
- [x] Selector, loading screen (files / building / error + retry), bottom-left Tanks button; old tank list removed.
- [x] Attention-ranked boot request and prefetch through #153's loader (`prefetchOrder`).
- [x] Hidden/paused tank under the selector and loader; one canvas per session.
- [x] Public copy says reserves (UI only); opaque landing gate; the descent (diver on a guideline) for the landing dive and each reserve's loading screen.
- [x] Per-reserve depth range (`depthMeters`) for the descent scale and selector card; new reserve checklist in docs/tank-design.md.
- [x] Descent scenery, composed: The Reefs (bannerfish, emperor angelfish, butterflyfish trio, coral garden) and The Open Sea (sardinella school, whale shark). Landing has none (dev_13).
- [x] The Reefs' depth: 0–10 m (dev_9), matching the drawn scene's ~7 m.
- [x] Render only the on-screen window of the 16:9 stage (dev_17): about 4× fewer fragments on a portrait phone, same picture.
- [x] Card preview stills (dev_18), screenshots chosen over sprite scenes after an A/B.
- [x] Phone frame rate after dev_17 (Jeremy, 2026-10-23: "much smoother now, reef is fine").

### v0.35.0 — Budgeted environment-loading infrastructure

Status: shipped in clean `v0.35.0` (2026-10-23, from `v0.34.2-dev_5`, branch `feat/budgeted-environment-loader`, #153, closes #152). `Archive candidate`. Jeremy requested a scalable loading foundation and clear docs/comments; **loading UI belongs to Jeremy and is not implemented here**. Target differs from the already-open `v0.34.1` reef-motion branch.

- [x] Manifest-driven shared-source loading, selected-first queue, latest-wins cancellation and source leases shared with Atlas.
- [x] Idle/pressure-aware speculative admission, byte/count accounting and retirement of unneeded sources/derived landscape caches.
- [x] Loading-state/navigation hooks and comments; API, budgets, adding environments, caveats and rollback in `docs/environment-loading.md`.
- [x] Review/regression fixes and local Node/lint/build/asset/browser gates. CI and deployed-preview evidence tracked on [PR #153](https://github.com/jeremyyeh11/world-oceanarium/pull/153); no merge approval.
- [x] Jeremy's go-ahead (2026-10-23): "merge 153 then 155, clean version". Physical-phone review moved to Reserve follow-ups.

Separate follow-ups: loading UI (Jeremy), mount-time geometry preparation/worker decoding, and steady rendering/Atlas performance. These are not silently included in this infrastructure patch.

### v0.34.0 — Humphead Wrasse females

Status: shipped in clean `v0.34.0` (2026-10-22, from `v0.34.0-dev_1`, branch `feat/humphead-wrasse-female`, #151). `Archive candidate`. Jeremy's female model, the second model planned when the male shipped.

Subtasks:
- [x] Model intake: 10.008 raw, nose −Z, normals outward; texture PNG -> JPEG, `BLEND` dropped (3.2 MB -> 0.58 MB); Diego Delso photo (CC BY-SA 4.0) credited in Sources.
- [x] Female `sexVariant` with the male's swim; `sizeRangeBySex` keeps females at 0.8–1.0 m.
- [x] Atlas: the male shown with a female (`sex` companions); desktop, 375 px portrait and phone landscape checked.
- [x] Two females in `creatures_dev` (460, 461).
- [x] Jeremy's go-ahead (2026-10-22): "promote to clean v0.34.0, merge, then add the two females to prod once it's live".
- [x] Production `creatures` rows 462 and 463, written once the live bundle served `v0.34.0`.

### v0.31.2 — Lossless performance cleanup

Status: clean promotion approved by YK on 2026-10-20 from `v0.31.2-dev_3` (PR #142 / #141, `feat/lossless-performance-cleanup`). Jeremy selected cached fish material targets and lossless PNG cleanup; no water/boids/LOD/input or texture-quality changes. Evidence and rollback: `docs/lossless-performance-cleanup.md`.

- [x] Cache mesh targets with live materials, unchanged frame writes/fades, nested hierarchy invalidation and listener cleanup.
- [x] Equivalence/lifecycle tests and exact lossless comparison: 15 GLBs / 18 PNGs; 3.66 MB saved.
- [x] Three review/fix rounds; all confirmed findings fixed; final independent review has no actionable findings. Node/Python tests, build, procedural checks and review CI/Vercel passed.
- [x] YK explicitly approved merge/clean release after the review summary. Public and dev DB rows untouched.
- [ ] Physical-phone CPU/GPU/touch-scroll A/B measurement remains an optional performance follow-up, not a measured shipping gain or unresolved approval gate. `Backlog`

### v0.26.0 — Diver camera

Status: shipped in clean `v0.26.0` (2026-10-17, from `v0.26.0-dev_2`, branch `feat/diver-camera`, #131). Jeremy (2026-10-17): free cam from the menu, WASD + mouse, eased drag so motion stays smooth. `Archive candidate`; the open item below carries over.

- [x] Diver camera with two-stage eased move and look, menu toggle, Esc to exit, phone touch gestures (`dev_1`).
- [x] Jeremy review of `dev_1`: WASD a bit faster, mouse a bit slower, hide cursor and no click-drag, "esc to exit" → `dev_2` (3 WU/s, 0.0021 rad/px, pointer lock).
- [ ] `Backlog`: tune on device if needed — pointer lock feel on desktop Chrome/Safari, two-finger drift/spread on phone (neither could be exercised in the preview pane).

### v0.15.7 — Sources panel

Status: `Archive candidate` — accepted as clean `v0.15.7` and ready to archive after merge verification.

Reference:
- Data: [`src/data/sources.js`](src/data/sources.js) — the list the panel renders, in order.
- UI: [`src/components/SourcesModal.jsx`](src/components/SourcesModal.jsx), styled by [`src/styles/sources.css`](src/styles/sources.css).

Subtasks:
- [x] Add a Sources key to the top-right menu and a browsable modal behind it.
- [x] Seed the list with FishBase, WoRMS, the IUCN Red List, and this repository.
- [x] Move the key above screenshot mode so the bibliography sits at the top of the menu.
- [ ] Decide whether per-species attribution belongs on an Atlas entry as well, or whether the shared bibliography is enough. `Backlog`

Review gates:
- [x] Escape, the close key, and a backdrop press all dismiss the panel; the list scrolls once it outgrows the card.
- [x] Jeremy accepted the panel and the menu order before promotion.

### v0.15.3 — Static procedural fish runtime assets

Status: `Archive candidate` — accepted for clean `v0.15.3` and ready to archive after merge verification.

Reference:
- Branch: `feat/static-procedural-fish-models`; accepted clean release: `v0.15.3` from review build `v0.15.3-dev_5`.
- Technical/feel contract: [`docs/procedural-caudal-fish.md`](docs/procedural-caudal-fish.md).

Subtasks:
- [x] Move supplied static Sardinella, Mahi, Mako, and Mola GLBs onto the procedural runtime path.
- [x] Keep Mola’s heavy disc body stable while dorsal/anal fins use soft painted-root, independent rotational strokes.
- [x] Replace Mola’s mask export with Jeremy’s finer attachment gradient; slow fin cadence and add only a subtle passive-drift roll.
- [x] Rebase this review branch onto current `main` before final merge checks.
- [x] Collect explicit clean-release / merge approval after final checks.

Review gates:
- [x] Static asset contracts reject clips, bones, and skinning; Mola requires `color_1`.
- [x] Jeremy accepted the current Mola fin feel in `v0.14.0-dev_20` before this mainline rebase.
- [x] Final post-rebase technical and deployment checks pass.

### CRT/pixel interface

Status: `Archive candidate` — shipped clean as `v0.15.0`; follow-ups closed in `v0.15.1`.

Reference:
- Jeremy asked whether the CRT/pixel feel of [krillion.io](https://krillion.io) could be adopted for the UI while the scene stays pseudo-realistic.
- Branch: `feat/crt-pixel-ui`; review builds `v0.15.0-dev_1` (initial pass), `v0.15.0-dev_2` (softening + font + copy), `v0.15.0-dev_3` (drop duplicated tank header), `v0.15.0-dev_4` (follow readout + Atlas dex), `v0.15.0-dev_5` (tank index moved bottom-left and made vertical), `v0.15.0-dev_6` (collapsible tank menu), `v0.15.0-dev_7` (specimen stage as a measurement bay), `v0.15.0-dev_8` (grid fix + diver replaced by a scale bar), `v0.15.0-dev_9` (scale reference relabelled and resourced), `v0.15.0-dev_10` (readout legibility), `v0.15.0-dev_11` (stage banding).
- Atlas direction: adapted Pokedex/HUD, semi-retro, per Jeremy's reference images. Grammar only, not palette.
- Look is quarantined in `src/styles/crt.css` and `src/styles/crt-retrofit.css`; removing the retrofit import reverts it.

Subtasks:
- [x] Extract the CRT recipe from the reference site rather than approximating it.
- [x] Build tokens plus primitives: scanline banding, phosphor glow/split, notched pixel edges.
- [x] Retrofit existing chrome (top controls, tank switcher, search, screenshot help, atlas, focus card).
- [x] Add the landing gate with a dive-down dismissal that also unlocks Web Audio.
- [x] Soften the whole pass after `dev_1` read too sharp; move to Pixelify Sans for real weights.
- [x] Trim landing copy to title, tagline, species count, follow hint.
- [x] Remove the top-centre tank title/zone subtitle now that the switcher dock names the tank.
- [x] Restyle the follow readout out of its glass pill and into the CRT language.
- [x] Reimagine the Atlas as a field dex (chamfers, corner brackets, bracket tags, dex numbers) without losing any data.
- [x] Move the tank switcher bottom-left and rebuild it as a vertical index, fixing the measured clip-at-five-tanks failure on phones.
- [x] Collapse the tank index behind a hamburger showing the active tank, opening upward; chrome-less on compact viewports; same mode adopted by desktop past `TANK_INLINE_LIMIT` tanks.
- [ ] Jeremy to review `dev_2` on device — the scanline pitch is 1px at a 3px pitch and has never been seen at DPR 2–3.
- [ ] Decide whether the global tube film should cover the 3D scene at all, or be scoped to UI surfaces only.
- [ ] Self-host the webfont if the Google Fonts request proves slow on mobile data.
- [ ] In-canvas 3D labels (fish name and debug labels in `Fish.jsx`) render from a font file inside the WebGL scene, so the clean `v0.17.2` type rule (pixel faces for labels, IBM Plex Mono for reading text) does not reach them. Bring them in line if they read as out of place.
- [x] Rework the specimen stage into a measurement bay: graph grid, scale readout naming diver and specimen, diver silhouette moved onto the palette.
- [ ] Atlas dex follow-ups if the direction lands: a species-count readout in the topbar, and a depth-band strip on the specimen stage.
- [x] Replace the in-scene diver sprite with a proportional scale bar; remove the pose editor and persistence that existed only to position it.
- [x] Dead CSS in `index.css` (`.atlas-pose-editor*`, `.encyclopedia-stage-label`, `.atlas-human-scale*`) plus orphaned `public/atlas/diver.png` and `diver.svg` — done on `chore/atlas-dead-css-cleanup` (`v0.15.1-dev_1`).
- [ ] Anything meant to be visible on the specimen stage must live in `.atlas-stage-frame`. The stage's CSS background and its `is-tank-backdrop::after` layer are permanently hidden behind the opaque WebGL canvas.

Review gates:
- [x] Reads soft rather than sharp at arm's length on a phone.
- [x] Scanlines do not shimmer or moire against the moving scene.
- [x] Dive timing feels like descending, not like a modal sliding away.
- [x] Screenshot mode still captures the scene free of interface framing (verified: the tube film, tank dock, top controls and version footnote all clear on entry and restore on exit).
- [ ] Bottom-left tank index does not fight the bottom-right focus card on a phone while following a creature. The dock is still hidden outright while following; the collapsed menu is small enough that it may now be able to coexist.
- [ ] Collapsed tank menu stays legible over bright surface caustics with no container behind it.
- [x] Removed synthetic bold from small type: Jersey 15 is weight-400-only, so `font-weight: 600` was smearing glyphs shut rather than selecting a bold face (`v0.15.2-dev_1`).
- [x] Small-type face chosen: **Jersey 15**, on `feat/jersey-small-type` (`v0.15.1-dev_2`). Picked by rasterising confusable glyph pairs at 10px and diffing pixels; beat Silkscreen, which was the expected winner. Sizes nudged +10% to compensate for its shorter cap height.
- [x] `HUMAN_SCALE_METERS` back to the better-sourced `1.65`; Jersey 15's 5/S overlap measured 53% at the deployed size against Pixelify's 75%.
- [x] IUCN conservation codes raised from ~7.4px to 9.1px on mobile (and 9.9px to 11.2px on desktop).

### Procedural caudal-fish animation

Status: `Archive candidate`

Reference:
- Jeremy requested a clean test that completely deprecates authored animation for Sardinella, Mahi-mahi, and Mako.
- Branch: `feat/procedural-fish-animation`; accepted as clean `v0.14.0` from review build `v0.14.0-dev_4`.
- Technical/feel contract: [`docs/procedural-caudal-fish.md`](docs/procedural-caudal-fish.md).

Subtasks:
- [x] Ignore every authored GLB clip for the three target species.
- [x] Drive procedural pose from live speed, acceleration, turn, burst, and drift/forward-travel state.
- [x] Keep a continuous per-fish wave clock and deterministic phase offset.
- [x] Verify target bone chains for Sardinella, both Mahi variants, and Mako.
- [x] Fix hierarchical angle accumulation that folded the Mahi tail in `v0.14.0-dev_1`.
- [x] Replace male Mahi with Jeremy's static, rig-free mesh and derive deformation from local longitudinal bounds.
- [x] Strengthen the static male Mahi body wave after `v0.14.0-dev_3` read too subtly.
- [x] Preserve separate pectoral/pelvic objects in updated male and female Mahi Blender source files.
- [x] Collect Jeremy release approval.
- [ ] Export the named Mahi fin parts into a future runtime GLB and add independent fin motion; clean `v0.14.0` still uses the reviewed combined static male GLB.
- [ ] Replace the Sardinella/Mako/female-Mahi rig bridges with automatic longitudinal GPU vertex deformation when matching static runtime assets are supplied.

Review gates:
- [x] Sardinella reads lively, not twitchy or synchronized.
- [x] Mahi front body stays stable and rear-body bend follows real steering.
- [x] Mako reads heavy and caudal-powered, not eel-like.
- [x] No authored clip influences target-species pose; Mola behavior remains unchanged.

### Deforming ocean surface

Status: `Archive candidate`

Reference:
- Jeremy requested a separate ocean-surface branch rather than coupling genuine mesh deformation to the cinematic-camera PR.
- Branch: `feat/deforming-ocean-surface`; accepted for clean `v0.13.0` from the historically labeled review build `v0.14.0-dev_12` after Jeremy reju.
- Technical contract: [`docs/deforming-ocean-surface.md`](docs/deforming-ocean-surface.md).

Subtasks:
- [x] Replace the flat plane with a subdivided, vertex-displaced surface.
- [x] Use layered mobile-conscious Gerstner waves with analytic normals.
- [x] Replace the localized fragment treatment with a full-plane physical water material and material-specific CC0 HDR environment.
- [x] Overscan beyond camera range and use a half-resolution refraction target for mobile-conscious physical transmission.
- [x] Retune the material from cyan toward muted cobalt and dissolve its grazing-angle horizon with distance + facing fades.
- [x] Remove the repeated low-angle reflection bands from portrait/level views while retaining the physical surface in steeper upward views.
- [x] Restore low-angle HDR reflection with a much tighter `4.2–8.5 WU` Gerstner spectrum for smaller reflected ripples.
- [x] Break the remaining periodic rhythm into three crossed scales, each pairing waves with different directions, speeds, phases, and incommensurate wavelengths.
- [x] Brighten the material-local HDR reflection without changing global tank or creature lighting.
- [x] Increase coarse-to-fine wavelength separation and lower the resting camera up-pitch so the surface reads less tiled and crowns portrait framing instead of filling half the screen.
- [x] Raise the minimum wave scale from `3.1` to `4.5 WU` and brighten the water-local HDR reflection from `1.15` to `2.2`.
- [x] Increase the water-local HDR intensity to `8.0` so reflected sky highlights shine above the blue water body.
- [x] Render the authored fake god-ray planes only in the settled default camera view; disable them throughout follow/orbit and the return transition.
- [x] Give coarse, medium, and fine wave pairs descending displacement magnitudes while preserving the existing `0.119 WU` maximum summed excursion.
- [x] Collect desktop and physical-phone visual/performance review and Jeremy release approval.

Review gates:
- [x] The ceiling reads as calm moving water, not cloth, chrome, or a noisy special effect.
- [x] No rectangular plane edge appears during upward camera angles.
- [x] Fish remain legible and normal tank performance remains stable on phone.

### Larger Sardinella schools

Status: `Archive candidate`

Reference:
- Jeremy asked to increase the code-level school-size cap from 64 to 180 after adding 187 production Sardinellas.
- Branch: `feat/sardinella-school-size`; accepted for clean `v0.12.3` release from `v0.12.3-dev_1` after Jeremy approval.

Subtasks:
- [x] Raise the shared-school cap to 180 while preserving Mahi-mahi's explicit pair cap.
- [x] Build and browser-smoke `v0.12.3-dev_1`.
- [x] Collect Jeremy release approval.

Review gate:
- [x] 275 live Sardinellas resolve into two logical schools (180 + 95) without obvious frame-rate or formation regressions.

### v0.12.2 — Persistent tank sessions

Status: accepted and promoted as clean `v0.12.2`; Jeremy cleared the visual pass and requested no further changes.

Reference:
- PR: `#63` (`persist-tank-session`).
- Active-tank-only rendering remains intact; hidden tanks freeze rather than consuming background simulation time.

Subtasks:
- [x] Persist each creature's continuity-critical runtime state by creature id across tank unmount/remount.
- [x] Resume position, heading, velocity, committed boid steering, simulation clock, and seed/reset gates without an origin flash or spawn reset.
- [x] Prune runtime snapshots when the live creature set changes.
- [x] Preserve page reload as the intentional fresh-session boundary.
- [x] Build/lint and production deployment passed.
- [x] Jeremy visual pass cleared; no change needed.

Optional future refinement (not release-blocking):
- Persist the shared school migration goal if schools should resume the exact same travel direction; members already resume without teleporting.

### v0.12.1 — Frozen-mahi regression fix

Status: shipped as clean `v0.12.1` after validation against the live production creature set.

Reference:
- Production had five Mahi-mahi, leaving one unpaired creature outside the schooling path.

Subtasks:
- [x] Route every creature not currently in a school through solo roaming, including orphaned members of normally-schooling species.
- [x] Verify all five live Mahi-mahi translate normally; paired and solitary species behavior remains intact.

### v0.12.0 — Unified boids movement

Status: accepted and promoted as clean `v0.12.0` from `v0.12.0-dev_12` after Jeremy approval.

Reference:
- PRs: `#61` (boids-only movement and spline removal) and `#62` (unified schools/solo integrator).

Subtasks:
- [x] Move every creature onto one steer → boids → turn-cap → integrate → clamp pipeline.
- [x] Remove the remaining spline/path plumbing and obsolete solo runtime-envelope machinery.
- [x] Fix Mahi-mahi freeze/backward-swim behavior and preserve coherent sardine clouds / mahi pairs.
- [x] Keep the Mako submerged, visible, smooth at boundaries, and stable in follow mode.
- [x] Preserve Mola sun-bask, depth excursions, surface ceilings, and deep-exit recovery.
- [x] Validate schools, Mako, Mola, cross-species threat response, build, and lint.

### v0.11.0 — Visual/UI refinement

Status: accepted and promoted as clean `v0.11.0` after the visual/UI review pass.

Subtasks:
- [x] Reduce surface domination without changing FOV/position scale cues.
- [x] Remove background/god-ray/seabed seams exposed by orbiting.
- [x] Make follow mode bone-aware, closer, full-yaw, tank-switch safe, and resilient to debug remounts.
- [x] Restrict debug vectors/labels to the selected creature and resolve switcher/debug/mobile overlaps.
- [x] Dispose the biome floor material correctly and expose missing follow-bone diagnostics.

### v0.10.0 — Boid schooling overlay

Status: accepted and promoted as clean `v0.10.0` from `v0.10.0-dev_14` after Jeremy feel review. Lint clean, production build passes.

Reference:
- Jeremy shared a classic boids logic screenshot — separation / alignment / cohesion / speed limit — and asked whether WO can adopt it.
- Branch: `feat/boid-schooling-overlay`.
- `v0.10.0-dev_1` prototypes local boid steering as an overlay on existing shared school paths, keeping the path as calm migration/current bias while nearby schoolmates add capped alignment and cohesion.
- `v0.10.0-dev_2` removes the legacy standalone separation pass, makes boid separation/alignment/cohesion the generic steering layer for all species, and adds species-specific biases for sardines, Mahi-mahi, and Giant Sunfish.
- `v0.10.0-dev_3` exposes boid debug vectors/readouts in debug mode so review can see separation, alignment, cohesion, and final steering.
- `v0.10.0-dev_4` disables spline/path-follow movement so schools now swim from local heading plus boid steering instead of following a hidden route.

Subtasks:
- [x] Create `feat/boid-schooling-overlay` branch from latest `origin/main`.
- [x] Add local alignment/cohesion steering beside existing separation avoidance for schooling fish.
- [x] Replace standalone separation with generic interspecies boid steering for all species.
- [x] Add species-biased boid parameters: sardine high-neighbor schooling, Mahi one-neighbor pair bias, Giant Sunfish low self-avoid / high repulsion.
- [x] Add debug vectors/readouts for separation, alignment, cohesion, and final boid steering.
- [x] Disable spline/path-follow movement for the boid review build.
- [x] `v0.10.0-dev_5` Fix jitter: commit each fish to a boid decision for ~one animation cycle (clamped, per-fish jittered) instead of steering every frame; select a stable nearest-N neighbor set instead of registry-iteration order.
- [x] `v0.10.0-dev_5` Add species reaction hierarchy — `menace`/`wariness` per species; prey flee the mako at a wide radius, nobody minds the mola; add missing mako boid profile.
- [x] `v0.10.0-dev_6` Rework debug overlay: focused fish draws relation-colored connectors to each remembered neighbor (green follow / red avoid / gray neutral), a cyan heading tick per neighbor, and a magenta threat vector; webs gated to the focused fish to stay legible.
- [x] `v0.10.0-dev_7` Suppress boid steering during the mola sun-bask so authored behavior owns the path.
- [x] `v0.10.0-dev_8` Fix schools clumping: re-enable a soft travel destination (school path far exit + intermediate waypoints) with boids as the local overlay; `SCHOOL_TRAVEL_ENABLED` flag, position stays boid-driven.
- [x] `v0.10.0-dev_8` Body-length turn-radius kinematics for schools and solo agents so creatures arc forward through turns instead of pivoting/strafing (`turnRadiusBodyLengths` per species, `maxTurnRadiansForSpeed` = speed/radius).
- [x] `v0.10.0-dev_8` Cut over-frequent swim SFX via a longer global ambient throttle (1.15s) with a responsive follow gap (0.3s).
- [x] `v0.10.0-dev_9` Pitch safeguard: derive visual pitch from actual per-frame vertical travel, not target direction, so hovering fish read level (no swim-bladder look) while genuine ascents/descents still pitch.
- [x] `v0.10.0-dev_9` Clamp per-bone curve-deform turn bend to `maxAngle` so mahi/mako tails stop over-rotating into a kink on sharp turns.
- [x] `v0.10.0-dev_9` Solo turns purely arc-radius based (dropped the fixed-degree cap that widened the effective radius and caused boundary sweeps); mako/mola bank through turns at swim speed.
- [x] `v0.10.0-dev_9` Depth diversity: deepen per-species `boundsYMin` by ecology (mahi shallow/surface-associated, mako + mola deep divers) and widen school vertical traversal (`PATH_VERTICAL_TRAVERSAL_BIAS/JITTER`).
- [x] Browser-smoke both tanks; lint clean, production build passes, no runtime errors.
- [x] `v0.10.0-dev_10` Fix mahi freezing in a C-curl while turning: raise mahi `turnTriggerThreshold` (0.03 → 0.3) so gentle arcs stay on the looping idle clip and bank via curve-deform instead of firing the 5.61s snap; clamp only the static curve-deform bend (keep follow-through/idle-sway oscillation so the tail keeps waving); scale mahi spine bend with turn magnitude (`turnIntentScale` 5.5 → 2.2, `strength` 1.55 → 1.2).
- [x] `v0.10.0-dev_11` Ease mahi curve-deform bend back to straight as forward travel slows (`speedEase01` input + `easeStraightenBySpeed`/`straightenFloor`), so the tail straightens on turn-exit instead of holding a one-sided bend while crawling.
- [x] `v0.10.0-dev_12` Stop mahi tail spinning in circles during turns: mapped mahi `turnLeft`/`turnRight` to the looping `idle` clip (like the mako) so turns no longer replay the 5.61s non-looping snap-sweep clip; the mahi swims continuously and banks via curve-deform.
- [x] `v0.10.0-dev_13` Fix mahi held C-curl during turns: its curve-deform was driven by sustained heading misalignment (the mako's is unused, driven only by per-frame turn rate) and saturated the 5-bone spine. Lowered `maxAngleDegrees` 16 → 8, `turnIntentScale` → 0.25, `strength` → 1.0 so the mahi banks in a subtle curve, not a curl.
- [x] `v0.10.0-dev_14` Widen horizontal swim volume ~1.5x (`GLOBAL_X_DESTINATION_RANGE_SCALE` 0.9 → 1.35) so fish swim off-screen left/right, hiding boundary hard-reset u-turns and decluttering. Widen turn radii (`turnRadiusBodyLengths` per species; default → 2.5) so opposite-direction retargets sweep wide instead of pivoting.
- [x] Jeremy feel review (dev_14): accepted with reju — fish use the full width and swim off-frame to hide resets / declutter; opposite-direction retargets read as wide arcs; mahi banks gently (no C-curl/spin); pitch relaxes when hovering; vertical spread. Promoted to clean `v0.10.0`.

Post-release follow-ups (not release-blocking):
- Radii now exceed the tank depth so u-turns exit frame and may hard-reset off-screen (intended). Revisit only if an on-screen reset becomes visible.
- Movement briefly throttles near a close follow-target on some opposite retargets (possible residual on-the-spot rotation) — could keep forward momentum through turns.
- Mahi `snap_left`/`snap_right` clips are unused for turns — repurpose for sharp evasive turns later if wanted.
- Later `v0.12.0` movement verification reconfirmed the full Mola approach → hold → exit bask sequence and unified turn/travel behavior; Jeremy's `v0.12.2` visual pass is cleared. No on-device visual gate remains open from this release.
- Tuning knobs: `GLOBAL_X_DESTINATION_RANGE_SCALE`, per-species `turnRadiusBodyLengths`, `boundsYMin`, curve-deform `turnIntentScale`/`maxAngleDegrees`/`straightenFloor`, audio `SFX_AMBIENT/FOLLOW_MIN_GAP_SECONDS`.

Accepted gates:
- Sardines travel as a school toward a destination (not clumping in place), reading alive and locally responsive, not chaotic or jittery.
- Creatures bank through turns on a body-length radius — forward motion during turns, no pivoting/strafing/drifting.
- Mahi-mahi pair behavior and Mola solo behavior remain unchanged in intent; sun-bask still fires.
- Cross-species reaction reads: bait steers clear of the mako, tolerates the mola.
- Swim audio is occasional ambient texture, not a constant stream.
- Build passes and desktop browser smoke shows no runtime errors.

Tuning knobs (in `src/data/species.js` per-species `swim.boids`/`swim`, and constants in `Fish.jsx`):
- Per species: `menace`, `wariness`, `neighborCap`, `perceptionBodyLengths`, `separation/alignment/cohesion/maxWeight`, `turnRadiusBodyLengths`.
- Global (`Fish.jsx`): `BOID_DECISION_MIN/MAX_INTERVAL`, `BOID_DECISION_JITTER`, `BOID_THREAT_PERCEPTION_SCALE`, `BOID_THREAT_WEIGHT`, `DEFAULT_TURN_RADIUS_BODY_LENGTHS`, `SCHOOL_TRAVEL_ENABLED`.
- Audio (`useOceanAudio.js`): `SFX_AMBIENT_MIN_GAP_SECONDS`, `SFX_FOLLOW_MIN_GAP_SECONDS`.

### v0.9.0 — Tank assemblages & curation

Status: accepted and promoted as clean `v0.9.0` (merged to `main`) after Jeremy chat approval. Lint clean, production build passes.

Reference:
- Jeremy felt the pelagic ocean tank read as "rojak" (a haphazard mix): a slow-drifting sunfish sharing water with fast pursuit hunters. Root cause — a "tank" was just a biome and rendered every creature tagged with it, with no curation layer.
- Branch: `feat/tank-assemblages`.
- Design doc: `docs/tank-design.md` (full model + how to edit by hand).
- Approach approved in chat: hybrid membership — tanks list species explicitly (deliberate curation) and species carry a `tempo` so a dev-only coherence guard can flag drifter/fast-swimmer clashes.

Subtasks:
- [x] Add `tempo` (`drift`/`cruise`/`sprint`) to the four ocean species.
- [x] Add `TANKS` curation layer + `DEFAULT_TANK_ID` in `species.js`; split the roster into `open-sea` (bait → mahi → mako) and `the-drift` (sunfish).
- [x] `creaturesForTank` resolver + dev coherence guard in `speciesLookup.js`.
- [x] Filter `Biome` by active tank (biome still drives environment); `TankView` shows tank name.
- [x] `activeTankId` state + bottom-center tank switcher in `App.jsx` + styles.
- [x] Per-tank description above the switcher (one line on desktop, wraps only when the viewport is too narrow).
- [x] Per-tank visual signature: `seed` varies surface caustics + background mottle; optional `lighting` palette overrides (The Drift reads calmer/dimmer).
- [x] Document the model in `docs/tank-design.md` and update `AGENTS.md` paths.
- [x] Jeremy review: switcher placement/feel, names/taglines/descriptions, and The Drift lighting — all approved.
- [x] Decision: The Drift stays in `epipelagic` for now (revisit a twilight depth zone later — see Feature backlog).

(Open follow-ups moved to Feature backlog: per-tank Supabase seeding, twilight depth zone, switcher scalability phases 2/3.)

### v0.8.20 — Underwater depth & atmosphere pass

Status: accepted and promoted as clean `v0.8.20` from `v0.8.20-dev_1` after Jeremy approval.

Reference:
- Jeremy asked to fix visual-feel problems from the upward camera: no depth cues, scale mismatch (mola not reading as huge), empty top two-thirds, god rays reading as a pasted decal, and no marine snow.
- Branch: `feat/underwater-depth-atmosphere`.
- Direction approved in chat: deep saturated ocean blue (not teal), luminous surface with bottom-up light absorption; atmosphere-only fill for the empty column (no fake creatures); sunfish bumped to factual 3.3 m.

Subtasks:
- [x] Depth cues: dedicated moody background gradient + aerial-perspective fog haze, decoupled from creature-lighting env map.
- [x] Marine snow: densify (96 → 240) and redistribute into the creature/camera column with sink + height glow.
- [x] God rays: fan divergence from an off-screen sun + dusty grain octave so they read volumetric.
- [x] Scale: Giant Sunfish to factual 3.3 m (`bodyLengthWU` 13.2, GLB `scale` 0.638); verify other species proportionate.
- [x] Camera: ease resting up-pitch (`lookY` 0.35 → -1.5) so fish can occupy the top half of frame.
- [x] Collect Jeremy feel review across color/banding/absorption/UI-stacking iterations; accepted and promoted to clean `v0.8.20`.

Accepted gates:
- Distant creatures fade/desaturate into haze; near subjects keep form and color.
- Mola reads dramatically larger than the mahi-mahi.
- God rays read as volumetric light, not a flat decal layer.
- Build passes.

### v0.8.19 — Shortfin Mako Shark import

Status: accepted and merged to `main` (mako shark branch merge) from `v0.8.19-dev_3` after animation/movement smoothing. Species is live (`Isurus oxyrinchus` in `src/data/species.js`) and later integrated as a boid profile / deep diver in `v0.10.0`.

Reference:
- Jeremy supplied `short fin mako.zip` and asked to add it on a new branch.
- Branch: `feat/shortfin-mako`.

Subtasks:
- [x] Inspect supplied GLB source scale, mesh count, rig, and animation clips.
- [x] Add `Isurus oxyrinchus` species data, tank model path/scale, movement profile, and static-dev review creature.
- [x] Add Atlas source-length scaling and fixed pose for the mako GLB.
- [x] Add one canonical `isurus-oxyrinchus` row to `creatures_dev` for Vercel review, with before/after JSON backups.
- [x] Build/lint/browser-smoke the first review build.
- [x] Patch mako animation snap by keeping burst movement on the continuous swim loop (`v0.8.19-dev_2`).
- [x] Address Jeremy feedback that mako movement was still snappy and the animation was barely visible (`v0.8.19-dev_3`).
- [x] Merged to `main`; scale/feel accepted (later refined via the `v0.10.0` boid + depth passes).

Accepted gates:
- Mako reads as a solitary fast pelagic shark: long committed glides, broad turns, rare acceleration.
- Atlas scale shows the supplied 40.18-unit source model as a 4.0 m review maximum beside the diver.
- Build passes.

### v0.8.18 — Push-away boundary review

Status: accepted and promoted as clean `v0.8.18` from `v0.8.18-dev_3` after Jeremy approval (`reju`).

Reference:
- Jeremy asked for a new branch to push everything away from the camera, then clarified not to move camera/follow constants because swim/reset boundaries are hard-coded.
- Branch: `feat/push-away-camera`.

Subtasks:
- [x] Create fresh branch/worktree from `origin/main`.
- [x] Revert camera/follow-distance pullback from `v0.8.18-dev_1`.
- [x] Push swim boundary start/end Z planes farther away from camera (`-15 WU` in `v0.8.18-dev_3`).
- [x] Keep solo-agent hard reset/runtime envelope derived from shifted swim bounds.
- [x] Build/lint/browser-smoke review build.
- [x] Collect Jeremy/YK feel review — Jeremy approved with `reju`.

Accepted gates:
- [x] Desktop tank default view keeps original camera feel while fish swim farther from camera.
- [x] Follow mode keeps original zoom constants but targets shifted fish positions cleanly.
- [x] No boundary/reset fighting near the front plane.
- [x] No blank/empty first view on phone-sized smoke.

### v0.8.17 — Vercel Speed Insights

Status: accepted and promoted as clean `v0.8.17` from `v0.8.17-dev_1` after Jeremy approval.

Accepted gates:
- Speed Insights package installed and injected once beside Vercel Analytics.
- Main CI passed after merge and clean-version correction.
- Vercel production deployment completed successfully.

Implementation summary:
- Adds `@vercel/speed-insights` and renders `<SpeedInsights />` at the app root.

### v0.8.15 — Mahi-mahi spline-follow body deformation

Status: accepted and promoted as clean `v0.8.15` from `v0.8.15-dev_15` after Jeremy approval.

Reference:
- Jeremy rejected speed-only Mahi-mahi movement tuning and asked whether a general curve deformation can ride on top of the authored animation while the fish follows the spline.
- Jeremy reviewed `v0.8.15-dev_2` and said deformation was not enough; `v0.8.15-dev_3` raises the visible bend while keeping the same additive-after-mixer architecture.
- Jeremy screenshot review of `v0.8.15-dev_3` showed fish still flat in turns. Cause: GLB runtime bone names are `spine001`–`spine007` and the bend axis should be local `z`, so previous deformation was either not finding bones or twisting instead of side-bending.
- Jeremy review of `v0.8.15-dev_4` showed catastrophic pretzel deformation; emergency rollback was `v0.8.15-dev_5` with curve deformation disabled until additive posing was non-accumulating and safely previewed.
- Jeremy rejected leaving deformation disabled; `v0.8.15-dev_6` restores visible deformation with previous-additive removal and safer visible strength.
- Jeremy asked to show bones in debug; `v0.8.15-dev_7` adds a default-on `B` overlay for curve-deform bone chain visibility.
- Jeremy refined bone debug: smaller labels, all bones on selected creatures, unavailable in `View all`, and selected schooling fish should show their shared movement/follow spline.
- Jeremy added male/female Mahi-mahi GLBs and asked for general school logic that mixes available sex variants at approximately 1:1, exactly 1:1 for two-creature Mahi pairs.
- Jeremy asked for selected bone-name fonts to be billboards, unbold, and always rendered in front.
- Jeremy asked for bone-name fonts even smaller, matching the selected name label font.
- Jeremy noticed the forward vector coming from mid-body; GLB origin/pivot is near mid-body, but debug heading should start at the nose.
- Jeremy asked to increase spline deformation while only touching `spine003` through `spine007`.
- Jeremy review of `v0.8.15-dev_13`: effect still not visible; Mahi still seems to rotate on the spot with a flat/straight body. It should bend/curl in the direction it is turning.
- Jeremy review of `v0.8.15-dev_14`: better, but the Mahi curve can be slightly stronger down-chain, random pitch snaps should be eliminated or interpolated, and generated school splines should preserve incoming direction and delay the first turn for all schooling fish.

Subtasks:
- [x] Keep authored GLB animation playback first and additive deformation after mixer update.
- [x] Add model-level deformation tunables for strength, max angle, response, tail bias, burst boost, and speed boost.
- [x] Drive Mahi-mahi spine deformation from live path/follow turn pressure without changing accepted movement speeds.
- [x] Build and browser-smoke `v0.8.15-dev_2`.
- [x] Increase deformation and browser-smoke `v0.8.15-dev_3`.
- [x] Fix bone-name matching / bend axis and browser-smoke `v0.8.15-dev_4`.
- [x] Emergency-disable curve deformation in `v0.8.15-dev_5` after `dev_4` deformation failure.
- [x] Restore non-accumulating deformation and browser-smoke `v0.8.15-dev_6`.
- [x] Add curve-deform bone debug overlay and browser-smoke `v0.8.15-dev_7`.
- [x] Refine selected-creature all-bone debug overlay and browser-smoke `v0.8.15-dev_8`.
- [x] Add Mahi male/female variants plus balanced school sex-model assignment and browser-smoke `v0.8.15-dev_9`.
- [x] Make bone-name labels billboards, normal weight, front-rendered and browser-smoke `v0.8.15-dev_10`.
- [x] Shrink bone-name labels to match selected name label font and browser-smoke `v0.8.15-dev_11`.
- [x] Move model forward-vector debug start to Mahi nose/head offset and browser-smoke `v0.8.15-dev_12`.
- [x] Increase Mahi spline deformation and restrict curve-deform bones to `spine003`-`spine007`; browser-smoke `v0.8.15-dev_13`.
- [x] Drive Mahi curve deformation from sustained follow-spline turn intent, add base `spine003` bend, and browser-smoke `v0.8.15-dev_14`.
- [x] Add 1.05× down-chain bend multiplier, smooth pitch changes, preserve new-school-spline direction, and browser-smoke `v0.8.15-dev_15`.

Accepted gates:
- Mahi-mahi no longer reads as a rigid root rotating through curves.
- Idle/burst/snap authored clips still play at accepted timing.
- Deformation strength can be dialed or disabled from species/model config.

### v0.8.14 — Hotfix: follow camera retargeting

Status: accepted and promoted as clean `v0.8.14` from `v0.8.14-dev_1` after Jeremy approval.

Reference:
- Jeremy reported that follow cam cannot jump to another fish while already following; a tap exits follow cam before the new fish can be selected.
- Root cause: follow-mode pointerdown captured the pointer immediately for possible orbit drag, so direct fish taps in follow mode could be retargeted to the stage and interpreted as a follow-mode exit.

Subtasks:
- [x] Move pointer capture from follow-mode pointerdown to the moment an orbit drag is actually confirmed.
- [x] Keep empty-water tap exiting follow mode.
- [x] Keep orbit-drag release suppression so releasing over another fish does not accidentally retarget.
- [x] Build and browser-smoke `v0.8.14-dev_1`.
- [x] Promote clean `v0.8.14` after approval.

Accepted gates:
- [x] While following fish A, direct tap fish B switches follow target to B without an intermediate exit.
- [x] While following fish A, drag-orbit then release over fish B keeps following fish A.
- [x] Empty-water tap still exits follow mode.
- [x] `npm run build` passes and local browser smoke shows clean `v0.8.14`.

### v0.8.13 — Hotfix: mobile empty tank on clean deployment

Status: accepted and promoted as clean `v0.8.13` from `v0.8.13-dev_1` after Jeremy approval.

Reference:
- Jeremy reported clean `v0.8.12` mobile showed UI/water/version but no visible fish on the Vercel deployment URL.
- Local reproduction with missing browser Supabase env vars showed `0/0` debug load and the same visually empty tank because clean builds did not use static fallback.
- Local mobile smoke with real Supabase data showed fish visible, so the hotfix target is missing-env release fallback, not mobile camera framing.

Subtasks:
- [x] Reproduce the empty tank on clean `v0.8.12` with missing browser Supabase env vars.
- [x] Verify production creature data contains 88 `amblygaster-sirm`, 1 `mola-alexandrini`, and 4 `coryphaena-hippurus`.
- [x] Ship `v0.8.13-dev_1` fallback for missing-env deployments only, with bundled release creature rows matching production counts.
- [x] Mobile-smoke the missing-env path and the real-data path.
- [x] Jeremy approved `v0.8.13-dev_1` for clean `v0.8.13` promotion.

### v0.8.10 / v0.8.12 — Mahi mahi

Status: accepted and promoted as clean `v0.8.10` (from `v0.8.8-dev_16`) and reopened/finished as clean `v0.8.12` (from `v0.8.12-dev_13`) after Jeremy approval.

Reference:
- `v0.8.8-dev_1` starts the isolated Mahi mahi implementation branch from clean `v0.8.7`.
- `v0.8.8-dev_2` shrinks tank-view Mahi-mahi and expands school spacing after Jeremy review: previous fish read too large and tight schooling risked spin-in-place behavior.
- `v0.8.8-dev_3` makes the wired `snap_left` / `snap_right` turn clips visible again after Jeremy reported not seeing turning animations in `dev_2`.
- `v0.8.8-dev_4` reduces the unnatural abruptness from `dev_3` by making snap turns rare/short accents with softer fades and smoother path variation.
- `v0.8.8-dev_10` keeps the stacked Atlas species-group review moving: schooling Atlas groups now use per-fish phase/speed/burst offsets, with Jeremy's latest Mahi-mahi and Giant Sunfish diver silhouette placements.
- `v0.8.8-dev_11` updates Atlas lifecycle facts from Jeremy's notes for Mahi-mahi and spotted sardinella.
- `v0.8.8-dev_12` uppercases Atlas species-list common names for consistency with the right info panel.
- `v0.8.8-dev_13` pushes the spotted sardinella upper-left companion deeper behind the diver silhouette after Jeremy's marked screenshot.
- `v0.8.8-dev_14` restores the spotted sardinella hero position and moves the deeper background companion downward so it remains visible behind the hero.
- `v0.8.8-dev_15` moves that deeper spotted sardinella background companion farther down after Jeremy's follow-up mark.
- `v0.8.8-dev_16` corrects the marked spotted sardinella companion: restores the left-deep companion and moves the lower-left background companion farther down beneath the hero.
- `v0.8.12-dev_1` reopens the Mahi-mahi branch after the accidental merge: keeps Mahi-mahi hidden from Atlas, removes adult Mahi-mahi from schooling behavior, and moves it onto the faster solo-agent movement path for solo/pair adult travel.
- `v0.8.12-dev_2` unhides Mahi-mahi in The Atlas for species-page review.
- `v0.8.12-dev_3` fixes Mahi-mahi solo-agent drift/glitchiness by aligning turn/burst triggers to the current visible forward vector and increasing only Mahi-mahi's solo steering rate so turns read as forward swimming.
- `v0.8.12-dev_4` fixes Mahi-mahi blitzing up/down across the screen by constraining solo-agent vertical target changes and reducing the Mahi-mahi speed envelope.
- `v0.8.12-dev_5` fixes the follow-up Mahi-mahi solo-agent glitches: edge recovery no longer snaps all the way back to inner swim bounds, live course corrections keep the continuous swim loop rather than forcing snap-left/right clips, and burst movement duration now stays inside the authored burst clip.
- `v0.8.12-dev_6` adds Jeremy's supplied Mahi-mahi portrait as the Atlas species-list thumbnail.
- `v0.8.12-dev_7` locks Mahi-mahi GLB animation clips to authored 1× speed, restores snap-left/right turn clips with shorter blending, and tightens/slows solo U-turns so turn motion reads forward instead of backward drift.
- `v0.8.12-dev_8` switches Mahi-mahi to shared pair-group movement capped at two fish per group, reusing the sardine-style pathing blueprint while keeping adult social copy as solo/pairs. Mahi clips stay in-place: idle default, burst/turn animations as accents, movement translation handled by simulation. Static-dev fallback now carries ten `coryphaena-hippurus` rows so local/no-env review also forms pairs.
- `v0.8.12-dev_9` keeps Mahi-mahi authored snap-left/right clips at 1× and lets them play for their full GLB duration after a turn trigger; movement still uses the short turn impulse, so the fish does not get five seconds of forced translation.
- `v0.8.12-dev_10` applies Jeremy's global animation-speed rule: base GLB playback is 1×, each individual varies only from 0.9× to 1.1× regardless of species, and sardinella action holds are long enough for burst/snap clips to finish before returning to idle.
- `v0.8.12-dev_11` fixes Mahi-mahi/schooling authored action recovery: one-shot snap/burst clips now hand back to the cruise/drift loop after their hold when no new snap or burst is triggered.
- `v0.8.12-dev_12` delays only the Mahi-mahi burst movement impulse by 0.45s so it lands with the authored burst body action, while the GLB burst clip plays through at 1×.
- `v0.8.12-dev_13` makes the authored-action movement delay an explicit model override with a 0s default, and raises Mahi-mahi's burst movement delay override to 0.8s after Jeremy's review.
- Jeremy approved `v0.8.12-dev_13` for clean `v0.8.12` promotion.
- Jeremy approved `v0.8.8-dev_16` for clean `v0.8.10` promotion and merge after `v0.8.9` landed on `main` first.

Subtasks:
- [x] Source/prepare Mahi mahi asset and confirm scientific name, scale, orientation, and animation set. Licensing/source approval remains tied to Jeremy-supplied asset provenance.
- [x] Add species data, movement profile, selection copy, static-dev review creatures, and model render path.
- [x] Tune behavior for fast, confident pelagic cruising with readable flashes/turns rather than generic fish movement.
- [x] Reduce tank-view scale and increase loose-school spacing so Mahi-mahi do not dominate the tank or spin in place.
- [x] Retune turn trigger/action timing so authored turn clips fire visibly in the looser-school build.
- [x] Calm abrupt turn feel after review: restore smoother path-led turning and reserve snap clips for larger turns.
- [x] Stage Atlas schooling groups without synchronized/flock-stiff animation, and apply latest approved diver silhouette positions.
- [x] Add Jeremy's supplied Mahi-mahi Atlas thumbnail image.
- [x] Reopen Mahi-mahi adult behavior after accidental merge; move adult Mahi-mahi off schooling and onto a faster solo-agent path for solo/pair travel.
- [x] Fix Mahi-mahi solo-agent drift/glitchy turn triggers so turns use live forward motion instead of stale debug path tangents.
- [x] Fix Mahi-mahi full-screen up/down dashes by limiting vertical target deltas and calming the speed profile.
- [x] Fix follow-up Mahi-mahi teleport/backward/frozen-animation glitches by removing inner-bound recovery snaps, keeping live turns on the continuous swim loop, and shortening burst movement to match the authored clip.
- [x] Restore Mahi-mahi authored snap-left/right visibility, play GLB animations at 1×, and tighten solo U-turn motion.
- [x] Replace solo-agent Mahi-mahi with capped pair-group movement: shared pathing in groups of two, idle as default clip, burst/turn clips as in-place accents with simulation-driven translation.
- [x] Fix Mahi-mahi snap-left/right interruption by decoupling the short movement impulse from the full authored turn-clip playback duration.
- [x] Set global fish GLB playback to 1× with only 0.9×–1.1× per-individual variation, and extend spotted sardinella action holds so burst/snap clips are not cut off.
- [x] Fix one-shot authored actions freezing on their final frame by returning to cruise/drift after the action hold when no new snap/burst fires.
- [x] Align Mahi-mahi burst movement with the authored burst clip by delaying the speed impulse until the body action begins.
- [x] Make authored action movement delay an explicit model override and tune Mahi-mahi burst delay to 0.8s after review.
- [x] Review whether the pair-group Mahi-mahi movement now reads natural enough in tank view, or needs looser spacing/speed tweaks.
- [x] Verify desktop/mobile performance, follow-camera framing, and creature database backup before release.

### v0.8.9 — Camera position polish

Status: accepted and promoted as clean `v0.8.9` after Jeremy approval.

Released from: `v0.8.9-dev_5`.

Accepted gates:
- Jeremy accepted the final lowered tank camera framing after the phone blank-scene regression was fixed.
- Clean build has no temporary camera/DOF debug controls.
- Jeremy's preview/device pass confirmed the page opens and the accepted framing is visible after the phone blank-scene regression fix.
- Final release judgement: `SHIP`.

Implementation summary:
- Lowers and tightens the default tank camera to `y=-3.35`, `z=10`, `lookY=0.35`, `fov=61`.
- Removes the temporary camera and DOF tuning UI, associated CSS/props/state, and the debug postprocess component.
- Keeps existing debug toolbar controls for creature/debug simulation modes.

### v0.8.6 — UI overhaul + encyclopaedia addition

Status: accepted and promoted as clean `v0.8.6` after Jeremy approval.

Released from: `v0.8.6-dev_62`.

Accepted gates:
- The Atlas entry point, species list, model/scale stage, and species-information panel are accepted for clean release.
- Follow-card Atlas entry uses the compact icon beside the common name without crowding the card.
- Atlas mobile layout scrolls naturally and keeps full-bleed square panels.
- `Amblygaster sirm` and `Mola alexandrini` Atlas data/copy are source-safe and review-approved, with unknown fields left explicit.
- `Mola alexandrini` displays as `Giant Sunfish`; alternate common names stay limited in prose and preserved in metadata.
- Jeremy visual pass accepted the release candidate.
- Final release judgement: `SHIP`.

Implementation summary:
- Adds The Atlas as the field-guide layer for World Oceanarium, with species selection, 3D creature stage, diver scale reference, conservation status, and structured species facts.
- Tightens followed-creature info cards into identity-first field cards with a compact Atlas route beside the name.
- Adds responsive Atlas behavior for desktop and phone, including portrait touch-scroll fallback and full-bleed mobile panels.
- Updates Spotted Sardinella and Giant Sunfish copy/data with safer biological fields, sexed averages, lifecycle rows, and preserved alternate-name search metadata.

### v0.8.5 — Follow mode stability

Status: accepted and promoted as clean `v0.8.5` after Jeremy approval.

Released from: `v0.8.5-dev_3`.

Accepted gates:
- Mobile follow mode keeps the focused creature centered instead of biasing framing around the phone info card or stale cropped-stage pan.
- Orbit-drag release over another creature no longer steals follow target selection.
- Pinch/wheel zoom release over another creature no longer steals follow target selection.
- Touch follow gestures recover after finger-up lands on a fish, so the next orbit/zoom gesture works normally.
- Jeremy visual/device pass accepted the release candidate.
- Final release judgement: `SHIP`.

Implementation summary:
- Separates follow manipulation gestures from creature selection with short selection-suppression windows for orbit, pinch, and wheel zoom.
- Handles touch end/cancel in capture and clears stale pinch state after touch-up so mobile follow controls remain responsive.
- Keeps direct tap-to-select behavior available when there was no orbit/zoom manipulation.

### v0.8.4 — Creature moments (schooling behavior around large fish)

Status: accepted and promoted as clean `v0.8.4` after Jeremy approval (repulser v1). Mobile already looked good.

Reference:
- `v0.8.4-dev_1` starts this feature sequence item and visible review patch.
- `v0.8.4-dev_3` added a temporary forced `repel` debug demo for review; `v0.8.4-dev_4` removes it after Jeremy accepted repulser v1.
- Intended feel: authored animal moments, not quests or gamification — the tank should read less like isolated loops and more like creatures sharing space.

Subtasks:
- [x] Add schooling response where small fish subtly repel/part around large fish passing nearby.
- [x] Keep behavior legible, soft, and rare enough that it feels observed rather than scripted.
- [x] Verify sardine school cohesion, performance, and follow-camera readability on desktop and phone for repulser v1.
- [x] Remove the temporary forced `repel` debug demo before clean public release.
- [ ] Follow-up (moved to Feature backlog): consider a separate small-fish follow/trail moment later without making v1 feel magnetized.

### v0.8.3 — Code hygiene and debug-runtime cleanup

Status: accepted and promoted as clean `v0.8.3` after Jeremy approval.

Released from: `v0.8.3-dev_11`.

Reference:
- GitHub umbrella: #8
- Subtasks: #9, #10, #11, #12, #13

Accepted gates:
- Shared species/hash/body-length helpers extracted.
- Confirmed-unused starter-era components/assets removed.
- Bottom debug bar accepted as flat toolbar with creature-level LOD/frustum wording.
- Mobile debug strip accepted for phone-width usability.
- Normal mobile version label shortened while desktop keeps the full `world oceanarium` label.
- Same-creature follow-camera orbit no longer snaps back after non-limit orbit drags.
- Jeremy visual pass accepted the release candidate.
- Final release judgement: `SHIP`.

Implementation summary:
- Moves debug UI toward a cleaner full-width toolbar and compact mobile layout while preserving debug affordances.
- Keeps follow-camera orbit state stable when duplicate same-creature selection events arrive after drag release.
- Removes unused starter files and centralizes creature helper logic for cleaner future species work.

### v0.8.2 — Follow-camera orbit polish

Status: accepted and promoted as clean `v0.8.2` after Jeremy approval.

Released from: `v0.8.2-dev_2`.

Accepted gates:
- Follow-camera orbit stays constrained by yaw/pitch limits.
- Drag release preserves the held orbit angle instead of snapping back to centered follow framing.
- Restarting a drag from a clamped yaw/pitch limit stays smooth instead of jumping toward center.
- Tap-to-exit follow mode remains preserved when the pointer does not become an orbit drag.
- Jeremy visual pass accepted the held-orbit feel.
- Final release judgement: `SHIP`.

Implementation summary:
- Adds persistent limited follow-camera orbit after Jeremy asked for camera orbiting with limits but no snapback.
- Adds incremental pointer-delta dragging for follow orbit, using the current clamped orbit as the baseline for each move instead of recalculating from the original drag start.
- Keeps horizontal follow orbit at ±36° and vertical pitch at ±30° for safer surface/body framing.

### v0.8.1 — Mola recovery polish

Status: accepted and promoted as clean `v0.8.1` after Jeremy approval.

Released from: `v0.8.1-dev_6`.

Accepted gates:
- Mola slow fade recovery restricted to far negative-Z runtime exits.
- X-axis and positive-Z/front hard recovery no longer fade or snap visibly near the camera.
- Mola cannot remain hidden after a recovery fade.
- Debug-only simulation speed controls accepted as a review aid.
- Mola look-at/root orientation transition smoothing accepted.
- Final release judgement: `SHIP`.

Implementation summary:
- Gates depth fade recovery to negative-Z exits, with an opacity watchdog and immediate retarget/clamp recovery for X/front runtime exits.
- Expands and stages positive-Z/front recovery farther offscreen so boundary correction stays hidden.
- Preserves current heading during visible X/front recovery, avoiding sideways clamp-vector snap-turns.
- Adds debug-only simulation speed controls (`1x`, `4x`, `10x`) for faster chance/timer review.
- Smooths Mola solo-agent look-at orientation with quaternion interpolation and extra easing after behavior/stage changes.

### v0.8.0 — Mola alexandrini + solo-agent movement

Status: accepted and promoted as clean `v0.8.0` after Jeremy approval.

Released from: `v0.8.0-dev_126`.

Accepted gates:
- Mola hard-recovery visibility: fade-out/reposition/fade-in accepted.
- Mola fake-lighting banding: warped/noise-broken mask accepted.
- Follow recovery notice on mobile: accepted.
- Mobile follow-camera zoom/framing: accepted.
- Immediate audio startup / Mobile Safari fallback: accepted for clean release after `v0.8.0-dev_126`.
- Final release judgement: `SHIP`.

Implementation summary:
- Adds Giant Sunfish / `Mola alexandrini` as the first large non-schooling solo-agent creature.
- Replaces placeholder behavior with the uploaded Mola GLB and expected movement/sun-bask clips.
- Builds reusable solo-agent movement, broad smooth steering, depth residency, runtime safety envelope, and follow-camera framing for large creatures.
- Adds Mola near-surface sun-basking lifecycle with approach, roll, hold drift, animation isolation, and smooth exit.
- Improves follow mode for large creatures: adaptive distance/FOV, manual zoom authority, surface-footprint clamps, smooth entry/exit, and recovery notices.
- Hardens audio startup/unlock after direct tank entry, including immediate startup attempts and Mobile Safari gesture fallback.
