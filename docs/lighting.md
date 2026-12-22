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
| Shadow map | 2048, every 2nd frame | 1024, every 3rd frame |
| Contact shade | half size, 36 reads, separate soft light | quarter size, 12 reads |
| Glow, mirrored reef | yes | no |

Each has four steps, 0 to 3 (`QUALITY` in `src/lighting/quality.js`). The table is step 0, and a
governor picks between them:

- Step 1 has less contact shade and no glow (`high`), or no contact shade (`lite`).
- Step 2 has no contact shade and no mirrored reef, redraws the shadow map every 4th frame and draws
  the scene at 0.8 of its size.
- Step 3 redraws it every 6th frame and draws at 0.65. Shadows then lag a little behind the animals.

It moves down after two 2-second windows in a row averaging over 19 ms a frame, without each window's
longest tenth, so a few held-up frames as files load do not count. Nor do sudden gaps over 250 ms, or
frames drawn behind the loading screen. It tries one step back up after half a minute of quick
frames, and stops trying once a climb does not last. If the lowest step did not make frames at least
10% shorter, the graphics card was not the cause and step 0 returns for good.

The mirrored reef is redrawn every 2nd frame, on the frames the shadow map is not (`redraws`).
Keep the scene itself the same in every step, or each change builds all its shaders again.

## Checking

- `?renderer=webgl` forces the WebGL 2 backend.
- `?quality=high` or `?quality=lite` picks a column above and holds its step 0.
- `canvas.dataset.quality` shows the step in use.

## Cost

Desktop (RTX 5090), 1440 × 810, development build, no frame limit, while another program used most of
the processor and graphics card. Median milliseconds a frame, two to six runs each. Runs varied up
to twofold, so read these as a rough ceiling and not as a comparison of the backends.

| | WebGPU | WebGL 2 |
| --- | --- | --- |
| The Reefs | 3.9–7.7 | 7.6–7.7 |
| The Shallows | 5.5–5.9 | 6.3–6.9 |
| The Open Sea | 12.3–13.8 | 7.3–12.1 |

No physical phone has been measured.
