# Reserve lighting

How a reserve is drawn (from `v0.53.0`). Every 3D view uses three's `WebGPURenderer`: WebGPU where
the browser has it, its WebGL 2 backend everywhere else. Both run the same shaders, written once as
TSL nodes. Never add GLSL, `onBeforeCompile`, `ShaderMaterial`, `wgslFn` or `glslFn`: they work on
one backend at most.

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
  map over the reserve's visible middle. The sun has a size (`shadow.softness` of a look): shadows are
  crisp at contact and blur the further they fall (`src/lighting/sunShadow.js`). Jeremy found a harder,
  higher-contrast sun "really harsh" (2026-12-24). Caustics (`src/utils/caustics.js`)
  are part of the sun's colour, so shadows take them away and no material mentions them.
- **Light from all round** — the environment map painted in `SceneLighting.jsx`: a bright round
  window of sky overhead, the water's colours below, and light thrown back by the sea bed.
- **Water surface** — `src/components/WaterCeiling.jsx`. Sky shows within about 49° of straight up;
  beyond that the surface mirrors the water's own colour. It alone is painted: calm ripples in a few
  soft-edged tones, as far from smooth as `PAINT` says (0 to 1; Jeremy chose 0.7). Ripples:
  `waterWaves.js`. The rest of the painted look is archived: `docs/cel-look.md`.
- **Fish** — `src/components/fishMaterials.js` gives all fish of a species one material per model
  part. What differs between two fish is stored on their meshes (`userData.fishMotion`,
  `userData.fishLook`). Four or more alike are drawn as one instanced mesh (`fishBatches.js`).
  Wet backs and silver scales: `src/utils/fishSituationalLight.js`. Fish stay faceted.
- **Rock and sand** — `src/components/sceneryMaterials.js`.
- **The frame** — `src/lighting/`, run by `LightingPipeline.jsx`. The scene is drawn once with 4x
  multisampling as linear light; then contact shade, glow, ACES tone mapping, a light grade and
  dither happen in one last full-screen draw. The soft light is kept in a second buffer
  (`ambientSplit.js`), so contact shade never dims direct sun. Phones shade the whole colour, less.
- **Placing the scene** — `src/lighting/placedScene.js`. The scene is drawn up to twice a frame
  (shadow map, picture) but walked only once: after every animal has moved, `placeScene`
  works out where everything stands and lists what there is to draw, and both use that. So
  nothing in a tank may move, appear or disappear between a frame's first drawing and its last.
  Move things in a `useFrame` with no priority; the frame runs at 1.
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
| Reads of it a pixel | 28 to find what shades it, 36 for the blur | 14 and 14 |
| Contact shade | half size, 36 reads, separate soft light | quarter size, 12 reads |
| Glow (bright solid things, never the water surface) | yes | no |

Each is a list of steps (`QUALITY` in `src/lighting/quality.js`). The table is step 0, and a governor
picks between them:

| high | lite | |
| --- | --- | --- |
| 1 | | The shadow map is redrawn every 2nd frame. |
| 2 | 1 | Less contact shade and no glow (`high`), or no contact shade (`lite`). |
| 3 | 2 | No contact shade, the shadow map every 4th frame, the scene at 0.8 of its size. |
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
