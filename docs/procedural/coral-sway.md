# coral-sway

Shader type: `coral-sway` · Status: **Implemented** (landscape corals, `src/utils/coralSway.js`)

Soft corals rocking in the surge. First used by the Giant Sea Fan (*Annella mollis*), a landscape
species on The Reefs. Unlike the other types here it is not a creature's swim: a coral has no
`swim`, no creature rows and no `proceduralAnimation` block. Its kit meshes are placed on the rocks
(`src/components/seaFanPlacement.js`) and their materials patched by `applyCoralSway`.

## Felt intention

- **What watching it should feel like:** the water moving. A fan leans slowly one way, then back,
  every few seconds, its rim swinging furthest, the way kelp or a curtain shows a breeze you
  cannot see. Neighbouring fans lean a beat apart, so the surge reads as passing through the reef.
- **Why that fits:** sea fans grow broadside to strong tidal currents to sieve plankton
  (SeaLifeBase, after Goh & Chou 1996); the skeleton is flexible, the holdfast fixed.
- **Must not:** wobble like jelly, flap like a flag, move in lockstep with every other fan, or
  move the holdfast. Never so far that it reads as a storm: the reef is calm.

## How it moves

Two vertex attributes, baked when a fan is placed (`addSwayAttributes`), so merged meshes sway too:

- `aSwayFlex`: 0 at the holdfast to 1 at the point of the fan farthest from it.
- `aSway`: xyz the swing direction (the fan's face normal, along the current) times the rim's
  swing in WU; w the fan's phase (its position along the current, plus jitter).

The vertex offset is `aSway.xyz × flex² × (sin t + flutter × flex × sin(2.7 t + 4 flex))`, with
`t = time × 2π / period + phase`. `flex²` keeps the trunk near the holdfast nearly still; the
`flutter` term is a smaller, faster ripple that grows toward the rim. One shared clock
(`SWAY_TIME`, advanced by `useSwayClock` in each canvas) drives every fan; the CPU does nothing
else per frame. The Atlas specimen uses the same code (EncyclopediaPage.jsx `prepareAtlasSway`).

Config (landscapes.js `SEA_FAN_SWAY`, shared by the tank and the Atlas):

| Key | Default | Meaning |
| --- | --- | --- |
| `period` | 7 | Seconds for one swing back and forth (the surge) |
| `bend` | 0.06 | The rim's swing either way, as a share of the fan's height (0.336 WU on a 5.6 WU fan) |
| `flutter` | 0.25 | The faster ripple's share of the swing at the rim |

Normals are not bent with the fan (the swing is a few degrees), and the fish's raycast surfaces
and obstacle boxes stay at the rest pose; the obstacle box is padded instead.

## Seagrass scenery

The Shallows' quick scenery pass (`v0.50.0-dev_5`, Jeremy's reference) uses the same
`SWAY_TIME` clock with texture-driven displacement in `seagrassGeometry.js`; it is
not a new creature animation type. `Seagrass.jsx` mounts it beside the sand.

- One opaque, double-sided ribbon plane per leaf, six vertical segments, tapered
  tip, 4–7 leaves per shoot. Shoot heights 0.9–2.6 WU (22–65 cm), with subsidiary
  leaves at 60–100% of that height; widths 0.055–0.11 WU.
- Fixed-seed placement in eight elliptical beds, mottled density and soft edges;
  spacing 0.85 WU. Each root samples `sandHeight` and sinks 0.18 WU. Padded boulder
  footprints stay clear. Soft leaves do not block fish or pointer selection.
- A generated, seamlessly repeating 64 × 64 two-channel noise texture scrolls
  along current `[0.8, 0.6]`, at 0.035 tiles/s. `bend` 0.3 scales displacement by
  leaf height and height², keeping the root still; a small travelling ripple
  separates the tips. The vertex shader adds the current as it is, because the
  leaf's instance matrix is already applied, so differently rotated leaves share
  the same flow.
- About 19,500 leaves in 37 spatial chunks (20 WU), sharing geometry, texture and
  material. Bounds include the maximum sway. CPU frame work is the shared clock
  only; mounted resources are disposed on unmount, without a new source cache.
- Normals do not follow this small ribbon bend. Lighting/palette of the
  reserve stays unchanged. Reference photo is not embedded or shipped.

Headless desktop and phone-size screenshots render without console/shader errors.
Density/movement acceptance and physical-phone frame time remain review work.

## Blender contract: sea fan

Jeremy's source: `_blender models/annella mollis.glb`. Build the kit with:

```
"C:/Program Files/Blender Foundation/Blender 5.2/blender.exe" -b --factory-startup \
  --python scripts/build-sea-fan-kit.py -- "<path>/annella mollis.glb" public <preview-dir>
```

`--alpha="<image key>=<mask>"` replaces a lattice texture's alpha with a black and white mask
(white solid). Jeremy's fans read "too see through" (2026-10-26); he painted fuller masks
(`annella mollis alpha orange|pink|yellow.jpg` beside the source) and then baked them into the
GLB's own textures (34/18/32% solid), so the current build needs no `--alpha`.

It writes `public/models/landscape/sea-fans.glb` (every fan, for the tank), prints each fan's
size, triangles and materials, and warns where the model breaks the contract. Then build the
Atlas specimen (all three fans on a low limestone rock: the orange in the middle, the yellow and
pink leaning out left and right, after Jeremy's sketch) from it:

```
"C:/Program Files/Blender Foundation/Blender 5.2/blender.exe" -b --factory-startup   --python scripts/build-sea-fan-atlas.py -- public/models/landscape   public/models/fish/annella-mollis/annella-mollis.glb <preview-dir>
```

1. **Real size, metres.** 1 unit = 1 m. Fans 0.75 to 2 m tall (most colonies are 76 to 150 cm).
2. **One to three fans per file**, of different shapes, each its own top-level object (child
   objects are fine: each top-level object and its children make one fan). The placement scales
   them to 3 to 7.5 WU tall, so a few distinct silhouettes beat many sizes of one.
3. **Upright, facing front view.** +Z up, the lattice spread across X and Z, facing −Y (what the
   front view sees). A fan modelled lying flat in the XY plane (Jeremy's first three, 2026-10-26)
   is stood up by the script, turned about its root so the least of it hangs below the root
   (within 70° of the root-to-middle direction). **The object's origin is the holdfast:** put it
   at the root of the trunk (taking the trunk's lowest point instead left fans floating).
   Lattice hanging below the root can only go into the rock, so the fan fits fewer spots; the
   yellow fan's 31 cm does. Transforms need not be applied.
4. **Trunk and main branches: low-poly tubes.** 6 sides, 3 to 6 main branches, flat shaded
   (the faceted style). They give the fan its thickness where it matters.
5. **Lattice: one plane, subdivided at least 8 × 8,** so it can bend. Trim it to the fan's
   outline: placement tests the plane's vertices against the rock, tables and staghorn, so the
   empty corners of a rectangle count as fan and cost it room on the bommies.
6. **Lattice material: alpha clip.** Image texture Alpha → **Math node, Round** → Principled BSDF
   Alpha. The exporter writes that as `alphaMode: MASK` (cutoff 0.5); for another cutoff use Math
   nodes for `1 - (alpha < cutoff)`. Never Blend: overlapping blended fans sort wrongly. An alpha
   wired straight in (Blend) gets the Round node from the script.
7. **Paint the mesh thicker than life.** A fan far off is drawn from a small mip of the texture,
   where thin strands average below the cutoff and vanish. Keep strands at least about 1.5% of
   the texture's width (15 px on 1024). The runtime smooths the cut edges with alpha to coverage.
8. **Texture: PNG with alpha.** The script scales a lattice's image to 2048 px at most and an
   image only the branches use to 1024, and writes WebP (Jeremy's first GLB was 76 MB with
   photo textures up to 4720 px; the kit is 4.1 MB). His fans are photo cut-outs; credit each
   photo in src/data/sources.js IMAGE_CREDITS.
9. **Budget: up to 3000 triangles a fan** (the yellow fan's branches are 4,646; fine for three
   models). No bones, animation clips or shape keys.

## Leather coral (since `v0.47.0-dev_2`)

The second species on this type: toadstools of *Sarcophyton glaucum* on The Reefs
(`src/components/leatherCoralPlacement.js`). Felt intention: a few fat, fleshy toadstools that
lean slowly with the surge, the cap rocking on its stalk as one thick body. Must not wobble like
jelly or flutter like a fan's rim, and must not look still (`dev_2` did).

- Swing direction: the landscape's current (`leatherCorals.current`, the fans' value), horizontal.
  A toadstool has no face, so every colony swings the same way; `phase` comes from its position
  along the current, as a fan's (at its own, slower period since `dev_6`).
- Flex by height (since `dev_4`, Jeremy: sway the caps more than the stem): `addSwayAttributes`
  with `up` (the colony's own up, leant with its ledge) and `flexFrom` measures flex as height up
  the colony over its height, 0 below `flexFrom` and rising to 1 at the top. With the shader's
  flex², the stalk stands still, its top barely leans and the cap rocks on it. `dev_2` and `dev_3`
  used the fans' straight-line distance from the foot, which spread the swing down the stalk.
- Config `LEATHER_CORAL_SWAY` (landscapes.js): `period` 14, `bend` 0.08 (the top's swing either
  way, a share of the colony's height), `flutter` 0.2, `flexFrom` 0.35. The two knobs: `bend` for
  how far, `flexFrom` for where (higher keeps more of the stalk still). A toadstool is about a
  twentieth of a fan's height, so it needs a larger share: 0.03 (`dev_2`) swung a 50 cm toadstool
  1.5 cm ("not obvious enough"), 0.15 (`dev_3`) still too little, 0.25 (`dev_4`, `dev_5`) good but
  15% too much, 0.21 (`dev_6`) "waving way too much" once Jeremy watched reference videos; 0.08
  (`dev_7`) rocks its top about 4 cm, in the cap with the stalk still and circling, which is what
  0.03 lacked. The period was the fans' 7 s until
  `dev_6`, when Jeremy halved the frequency: the heavy caps circled too fast.
- `orbit` 0.8 (since `dev_5`): swinging only along the current, the cap moved toward and away
  from the resting camera and read as stretching up and down (Jeremy, 2026-11-02). The shader adds
  a swing across the current, level, `orbit` times the swing along it and a quarter period behind
  (`vec3(-aSway.z, 0, aSway.x) × flex² × orbit × cos t`), so the cap circles on its stalk in an
  ellipse and reads from any side. An optional `applyCoralSway` setting: the fans have none and
  compile the same shader as before.
- Placement keeps the cap out of the rock and sand at the four ends of its swing
  (leatherCoralPlacement.js), and the staghorn keeps the cap's swing clear (`inToadstool`). The
  Atlas measures flex by each toadstool's own height (EncyclopediaPage.jsx `prepareAtlasSway`).

### Blender contract: leather coral

Jeremy's source: `_blender models/sarcophyton glaucum.glb`. Build the kit, then the Atlas specimen:

```
"C:/Program Files/Blender Foundation/Blender 5.2/blender.exe" -b --factory-startup \
  --python scripts/build-leather-coral-kit.py -- "<path>/sarcophyton glaucum.glb" public/models/landscape <preview-dir>
"C:/Program Files/Blender Foundation/Blender 5.2/blender.exe" -b --factory-startup \
  --python scripts/build-leather-coral-atlas.py -- public/models/landscape \
  public/models/fish/sarcophyton-glaucum/sarcophyton-glaucum.glb <preview-dir>
```

1. **Real size, metres.** Toadstools 30 to 80 cm tall or across (colonies reach 80 cm).
2. **One object per colony,** its cap (or two or three heads on one stalk) joined to its stalk:
   one object, one origin, so it bends as one animal. Several colonies in one file; they need not
   be welded.
3. **The origin at the bottom of the stalk, in the middle** (where it meets the rock): the sway
   bends from it. Up +Z in Blender.
4. **Polyps withdrawn:** a smooth stalk and a folded cap of a few big folds, the polyps a speckle in
   the texture, never geometry.
5. **The cap's underside and the stalk are bare** (polyps grow on top only): Solidify's material
   offset puts the stalk's material on the underside and rim.
6. **Photo textures, any UV maps.** The script cuts each photo to the part its faces use, scales it
   to 1024 px at most, moves every face onto one UV map and makes every material opaque (an export
   set to Blend draws the far side through the near). Credit each photo in IMAGE_CREDITS.
7. **Budget: up to 3,000 triangles a colony.** No bones, clips, shape keys or vertex colour.

## Giant clam mantle (since `v0.49.0-dev_5`)

The third config on this type, and the first that is not a coral: the mantle of *Tridacna gigas*
on The Reefs (`src/components/giantClamPlacement.js`, Landscape.jsx `GiantClams`). Jeremy
(2026-11-04): the clam "doesn't seem to move ... at least the mantle if the shell is not going to
open and close". Felt intention: something very old and very still that is plainly alive, its
mantle slowly swelling over the shell's lips and settling back. Must not snap shut, lean with the
surge like a coral, or wobble like jelly.

- Swell, not sway: `addSwayAttributes(..., swell: true)` swings each vertex along the surface's
  own outward normal instead of one direction, so the mantle breathes in and out rather than
  leaning. The normals of the faces round each point are averaged (area-weighted), so the
  flat-shaded mesh's split vertices move together and no facet opens. The shading normals stay
  the faceted ones.
- Flex by height, as the leather coral: `up` (the clam's own up, leant with the sand) and
  `flexFrom`, so the mantle deep in the gape stays still and its upper part, spilling over the
  lips, moves most. Only the material named `part` (the mantle) gets the shader and attributes;
  the shell is the plain static kit material.
- Config `GIANT_CLAM_MANTLE_SWAY` (landscapes.js): `period` 9, `bend` 0.06 (the swell at the top,
  a share of the clam's height: about 2.5 cm on a 1 m clam, 0.1 WU), `flutter` 0.15, `flexFrom`
  0.45, `swell: true`, `part: 'mantle'`. Each clam's phase comes from where it lies. No `orbit`.
- The Atlas sways only the `part` meshes, swelling (EncyclopediaPage.jsx `prepareAtlasSway`).
- Not built: the shadow flinch (the mantle pulling in and the gape narrowing when a fish passes
  overhead). It is event-driven, not periodic, and would need its own type doc first.

## Intake checklist

1. Run the kit script; read its warnings and preview.
2. Set species.js `maxBodyLengthMeters` to fan0's size (kit print-out) and EncyclopediaPage.jsx
   `MODEL_SOURCE_LENGTH_UNITS_BY_SPECIES['annella-mollis']` to the specimen's largest extent
   (Atlas print-out).
3. Give the landscape its `seaFans` block (landscapes.js), drop species.js `hiddenInAtlas`, and
   add `'annella-mollis'` to The Reefs' `landscapeSpecies` (all done for the first fans, `dev_2`).
4. Phone (375 px) review of the resting view: the fans read, sway gently, do not flicker far off,
   and none clips a rock, table or staghorn colony or floats.
5. Atlas tile in the same build (docs/new-species-checklist.md §6).
6. No creature rows: corals are landscape.

## Review gates

- No fan inside a rock, table plate or staghorn colony; no holdfast floating or under an overhang.
- The sway reads at the resting view on a phone and stays calm: no lockstep, no flag-flapping.
- The lattice does not shimmer or vanish at 60 to 90 WU.
- The staghorn still crowns the bommies: fans go in before it and it keeps clear of them
  (`inFan`), so a fan costs a bommie a few colonies.

## Known limits

- Reef fish treat fans as solid (site rays, obstacle field) but never visit them: the `fan` coral
  form has no modes yet (docs/reef-behavior.md, Coral forms).
  Fan site-ray surfaces are two-sided; unlike solid rocks, their single-sheet backs must also
  stop an approach. `reefSites.js` selects a separate shared DoubleSide material for `fan` only.
- The Reefs is drawn as 0 to 10 m deep; *Annella mollis* lives at 10 to 40 m. Jeremy's call.
- The sight test (`minVisible`) only checks the rock: a fan can still sit behind a table, the
  staghorn (placed after it) or a fish.

## Placement (seaFanPlacement.js)

Jeremy (2026-10-26, on `dev_2`): fans floated, clipped into corals and walls, only ever stood
upright, and were too few. Since `dev_3`:

- Rock only: a ray from outside meets a rock face (tops, slopes and walls; not an overhang's
  underside or rock at the sand); the fan grows along the face's normal tipped up (`GROW_UP`),
  its face turned toward the current. Its holdfast is sunk 4% of its height into the rock and
  must test as inside rock, so none floats.
- Clashes: a 14 × 14 grid over the fan's face (where the model has lattice) and 24 branch points
  must stay out of every drawn rock (not only the bommie's), the sand, every table's plate and
  stalk, and every fan already placed; only points within 12% of the fan's height of the holdfast
  (by distance) may touch rock. The staghorn, placed after, keeps its sample points and its body
  clear of the fans (`inFan` with an extra margin).
- Stances (`dev_5`): with the strict rock test most spots failed because a fan facing the current
  ran its lattice along the rock it grows from, so a spot tries up to eight stances (`VARIANTS`:
  turned up to 69° from the current, or tipped further out from the face) before giving up.
- Count: `perCluster` 3–6 on each table bommie, and 1–3 on each of up to 30 other rocks in front
  of the camera (`scatter`), at 2.2–6 WU. On desktop (`dev_5`): 25 fans (want about 140: tables
  crowd the bommies), 22 in frame, 11 in a phone's centre crop; dive to placed about 12 s (was 9),
  phone time unmeasured.
- Audit (`dev_5`, raycasts against rock seen from both sides; an earlier one-sided audit could
  not see inside rock and proved nothing): every holdfast is inside rock; 0.5% of sampled lattice
  points are inside rock (2.4% before the distance rule and stances), thin edges between the test
  points.
- Lighting: a fan is shaded as one thin sheet the sun shines through (`applyCoralSway`): its
  normal always leans to the sun's side, so neither face reads dark or missing.
- Orientation (`dev_6`, Jeremy: fans must not face the rock wall): faces steeper than 45° use
  local flow along the wall (`surfaceNormal × up`). The fan's sheet projects out from the wall,
  with its face normal exactly tangent to it. Both signs of that flow axis and three upward
  leans (0.35, 0.9, 2) are tried to fit asymmetric branches; no yaw fallback may turn it toward
  the wall. Gentler tops keep the authored current and yaw variation. The placed fan retains
  `surfaceNormal` for orientation audits. The dev_6 layout: 14 fans, all three shapes, five fan
  centres in a 375 × 812 resting-camera crop; zero floating roots. Physical-phone review pending.
- Density (`dev_7`, Jeremy: restore around 25): scatter host spacing 6.5 WU (was 8), with 2–4
  candidate fans per rock (was 1–3), up to the same 30 host rocks. The shipped kits produce
  25 fans on 19 sites, all three shapes, five centres in the phone camera crop. Wall orientation,
  per-fan clearance, visibility threshold and size range are unchanged; all holdfasts remain
  inside rock. Placement is baked (`npm run bake:corals`), with no work in the browser.
- Sway (`dev_8`, Jeremy: +20% intensity, no faster): `bend` 0.05 → 0.06 scales the complete
  displacement by 1.2 in the tank and Atlas. Period 7 s, flutter share 0.25 and its 2.7×
  frequency multiplier stay unchanged. The larger clearance still gives 25 fans on 19 sites.
