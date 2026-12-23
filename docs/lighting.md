# Reserve lighting

How a reserve is drawn (from `v0.53.0`). Every 3D view uses three's `WebGPURenderer`: WebGPU where
the browser has it, its WebGL 2 backend everywhere else. Both run the same shaders, written once as
TSL nodes. Never add GLSL, `onBeforeCompile`, `ShaderMaterial`, `wgslFn` or `glslFn`: they work on
one backend at most.

## The cel look

Light, shadow and water fall in a few broad tones instead of gradients, so photo-textured rock, painted
animals and water look drawn by one hand. It is the default; `?look=real` brings back the smooth look, whose
shaders are as they were (`CEL` is read as a shader is built).

`cel.strength` is the one dial for it: 0 is close to the smooth look, 1 is flat bands with hard edges, and
0.5, the default, a naturally lit scene in calm, soft-edged tones. `?cel=strength:0.7` tries another. Below 1
the bands' edges widen and the smooth look shows through. Whatever is added to the cel look must follow it.
The rest of this page describes the smooth look; what the cel look does otherwise:

- **Settings** — `src/lighting/cel.js`, one line each with its meaning and range. All are uniforms; only the
  rock's facets, the shape of the grass and the size of the painted pictures are set once, by the `strength`
  the page loads with. `?cel=rockTone:0.8,sandTone:0.6` tries values without a rebuild, and also takes the
  names in `LOOK_SETTINGS` (`src/data/lightingLooks.js`) for a reserve's own numbers and colours
  (`waterLow:0x051a40`). A reserve keeps its own under `cel.settings` in its look. Sun, exposure and water
  are those of the smooth look, so that strength 0 matches it: brighten the bands with `sunMid`, `sunFull`
  and `softLight`.
- **Surfaces** — `src/lighting/celLight.js` takes the place of three's lighting model for every standard
  material. It works out three's own light (with relief and shine) and the bands, and mixes them by
  `cel.strength`. The bands: the sun in three, shade in three tones (up, level, down) taken from the painted
  environment, and no shine. A thrown shadow and a side turned away are the same band. `crisp()` is the edge
  to use everywhere: one pixel wide, from `fwidth`, or as soft as asked; `gentle` (`cel.js`) is the softness
  to ask for. Sea fans and seagrass take only part of a thrown shadow, and it creeps gently along each leaf
  of grass, so a turtle passing over does not make the meadow flash.
- **Pictures** — animals and corals mix their photo with a painted copy by `cel.strength`, in the shader, so
  both pictures are on the graphics card. `src/utils/flatPicture.js` paints the copies one after another
  behind the loading screen, about 10 ms each: it keeps the part that a model wears and smooths it. It only
  says where the tones lie; the flat colours are given per species in `SKIN_BY_MODEL`
  (`fishSituationalLight.js`). Where the photo shows a marking badly (shine over a tuna's dark back, bars
  that fade), `paint` there draws it as a shape. Species not listed keep the photo's colours in steps of
  brightness. Far animals use smaller copies of the picture, so they turn into a few broad patches. A
  coral's painted tone is one colour, never paler than the animals, and its photo is dimmed toward that;
  fans, brain corals and clams get two or three tones (`src/utils/coralPaint.js`). Rock and sand mix their
  photos and relief with tones painted from their place in the world (`sceneryMaterials.js`).
- **Water** — `heightFog.js` lets the open water rise in tones and the haze over the sand in layers, at the
  default strength no more than a hint. Haze on animals and corals stays smooth: they would flash as they
  cross from one layer to the next. The first layer has no edge, which would slide over the near sand as the
  camera moves. At full strength a rock has the haze and the sunlight of one point a little above its middle
  (`standsAt`, set in `landscapeRocks.js`), so it is one calm sheet; at the default strength hardly any of
  that is left, or the feet of the far pillars would look like glass.
- **Shadows** — the shadow of a thrower more than `shadowHigh` WU up is pale (`SceneLighting.jsx`), so the
  ray school does not break up the sand while a turtle near it keeps a dark one.
- **Seagrass** — the stronger the look, the more each clump is one tone and the fewer, broader and more
  splayed its leaves. They throw no shadow (`seagrassGeometry.js`).
- **Surface, shafts, specks** — fine ripples that give way to a few broad ones as the strength rises, no
  mirrored reef; two slices of soft blades; fewer specks.
- **Frame** — no contact shade, no glow and no second buffer.

## Changing a reserve

Edit its entry in `src/data/lightingLooks.js`, which explains each setting. A reserve with no entry
borrows The Open Sea's look. Only the Atlas, which passes no look, is lit by plain lamps without
shadows. Caustics, sand colour and rock shade are part of the landscape (`src/data/landscapes.js`).
A tank's `lighting` in `src/data/species.js` keeps only its card's colours and `godRays`.

Water colours are given as wanted on the screen: `heightFog.js` works back through the tone mapping.

## The parts

- **Renderer** — `src/utils/createRenderer.js`. Picks the backend, rebuilds the canvas after a lost
  GPU, and shows `RendererNotice` when nothing can draw.
- **Water** — `src/utils/heightFog.js`. One medium for the haze over things (`scene.fogNode`) and
  the empty water behind them (`scene.backgroundNode`), so far rocks melt into it without an edge.
  Red goes first, then green; the water is dark at the sea bed and bright by the surface. Its
  numbers are read from `scene.userData.water`, so another reserve needs no new shaders.
- **Sun** — `ShadowSun` in `src/components/SceneLighting.jsx`. One directional light with one shadow
  map over the reserve's visible middle and its own soft filter. Caustics (`src/utils/caustics.js`)
  are part of the sun's colour, so shadows take them away and no material mentions them.
- **Light from all round** — the environment map painted in `SceneLighting.jsx`: a bright round
  window of sky overhead, the water's colours below, and light thrown back by the sea bed.
- **Water surface** — `src/components/WaterCeiling.jsx`. Sky shows within about 49° of straight up;
  beyond that the surface mirrors the water and, on desktop, the reef and the larger animals
  (`src/utils/waterMirror.js`, a small second drawing of the scene). Ripples: `waterWaves.js`.
- **Fish** — `src/components/fishMaterials.js` gives all fish of a species one material per model
  part. What differs between two fish is stored on their meshes (`userData.fishMotion`,
  `userData.fishLook`). Four or more alike are drawn as one instanced mesh (`fishBatches.js`).
  Wet backs and silver scales: `src/utils/fishSituationalLight.js`. Fish stay faceted.
- **Rock and sand** — `src/components/sceneryMaterials.js`.
- **The frame** — `src/lighting/`, run by `LightingPipeline.jsx`. The scene is drawn once with 4x
  multisampling as linear light; then contact shade, glow, ACES tone mapping, a light grade and
  dither happen in one last full-screen draw. The soft light is kept in a second buffer
  (`ambientSplit.js`), so contact shade never dims direct sun. Phones shade the whole colour, less.
- **Placing the scene** — `src/lighting/placedScene.js`. The scene is drawn up to three times a frame
  (reflection, shadow map, picture) but walked only once: after every animal has moved, `placeScene`
  works out where everything stands and lists what there is to draw, and all three use that. So
  nothing in a tank may move, appear or disappear between a frame's first drawing and its last.
  Move things in a `useFrame` with no priority; the reflection runs at 0.5 and the frame at 1.
- **Light shafts and marine snow** — `src/components/UnderwaterFX.jsx`. A tank's
  `lighting.godRays: false` leaves the shafts out: The Reefs and The Shallows do.

New meshes with a standard material throw and take shadows by themselves (`markShadows`). Set
`userData.noSunShadow` on one that should only take them, as the sand does. A material from a GLB
goes through `toNodeMaterial()` before it gets nodes of its own.

Shaders are built before a reserve shows (`WarmScene`, `docs/environment-loading.md`). Settings that
change between reserves should be uniforms, or each change builds shaders again.

## Quality

`src/utils/lightingMode.js` calls a touch device `lite` and everything else `high`:

| | high | lite |
| --- | --- | --- |
| Shadow map | 2048, every frame | 1024, every 3rd frame |
| Contact shade | half size, 36 reads, separate soft light | quarter size, 12 reads |
| Glow | yes | no |
| Mirrored reef | every frame | no |

Each is a list of steps (`QUALITY` in `src/lighting/quality.js`). The table is step 0, and a governor
picks between them:

| high | lite | |
| --- | --- | --- |
| 1 | | The shadow map and the mirrored reef are redrawn every 2nd frame, in turn. |
| 2 | 1 | Less contact shade and no glow (`high`), or no contact shade (`lite`). |
| 3 | 2 | No contact shade and no mirrored reef, the shadow map every 4th frame, the scene at 0.8 of its size. |
| 4 | 3 | The shadow map every 6th frame, the scene at 0.65 of its size. |

Animals move every frame, so a shadow redrawn less often follows them in small jerks. That is why the
first `high` step redraws everything, and why its step 1 gives up nothing else: a still picture is the
same. It costs 0.3 to 1.2 ms of processor time a frame (most in The Reefs), so it is the first thing to
go when something else keeps the computer busy: as soon as 3 frames in 100 miss their turn, over a 2-second
window. It is tried only once more.

Otherwise the governor moves down after two 2-second windows in a row averaging over 19 ms a frame,
without each window's longest tenth, so a few held-up frames as files load do not count. Nor do sudden gaps over 250 ms, or
frames drawn behind the loading screen. It tries one step back up after half a minute of quick
frames, and stops trying once a climb does not last. If the lowest step did not make frames at least
10% shorter, the graphics card was not the cause and step 0 returns for good (`high`: step 1).

The cel look has its own, shorter lists (`CEL_QUALITY`): only how often shadows are redrawn and the
resolution. `high` starts with a redraw every frame, `lite` with every other. This has not been timed on a
real phone.

No step builds shaders: a change comes in the middle of a dive, and building them froze the picture for
70 to 180 ms. `framePipeline.js` builds everything step 0 asks for, once, and the other steps only
switch parts off or turn uniforms down. So keep the scene itself the same in every step, and ask for
nothing in a lower step that step 0 leaves out.

## Checking

- `?renderer=webgl` forces the WebGL 2 backend.
- `?quality=high` or `?quality=lite` picks a column above and holds its step 0.
- `canvas.dataset.quality` shows the step in use.

## Cost

Desktop (RTX 5090), 1440 × 810, development build, no frame limit, `v0.53.0-dev_1`. Median milliseconds a
frame, two runs each. Another program used the graphics card on and off, so runs varied up to twofold.

| | WebGPU | WebGL 2 |
| --- | --- | --- |
| The Reefs | 4.4–7.3 | 15.3–15.4 |
| The Shallows | 3.5–5.4 | 6.5–7.4 |
| The Open Sea | 5.6 | 9.0–9.3 |

JavaScript a frame, `v0.53.0-dev_1` against `dev_2`: 1563 × 1309, optimised build, WebGPU, mean of the
10-second runs in which the processor was otherwise free.

| | dev_1 | dev_2 |
| --- | --- | --- |
| The Reefs | 7.1 ms | 6.5 ms |
| The Shallows | 6.0 ms | 6.6 ms (one run) |
| The Open Sea | 9.5 ms | 7.3 ms |

`dev_2` also redraws shadows and reflections every frame, which uses up the saving in The Shallows. In
both, a program that fills the processor (a Blender render) makes frames miss their turn.

No physical phone has been measured.
