# Reserve lighting

How the lighting redesign (from `v0.52.0-dev_1`) draws a reserve. It runs on the same WebGL
renderer as before.

## The parts

- **Sun and shadows** — `ShadowSun` in `src/components/SceneLighting.jsx`. One directional light
  from `src/utils/sun.js` with one shadow map over the reserve's visible middle. The Canvas's
  `shadows` prop (`TankView.jsx`) turns shadows on; setting `gl.shadowMap.enabled` anywhere else
  does not last, because r3f resets it from that prop on every render. Caustics
  (`src/utils/caustics.js`) are sunlight, so a shadow takes them too.
- **Contact shading (ambient occlusion)** — `src/components/LightingPipeline.jsx`. The scene is
  drawn into a buffer with its depth, occlusion is worked out from that depth at half resolution,
  blurred, and multiplied on. This component draws the frame: its `useFrame` priority is 1, which
  stops r3f drawing by itself.
- **Water surface** — `src/components/WaterCeiling.jsx`. Seen from below, the sky shows only inside
  a window about 49° either side of straight up; outside it the surface mirrors the water. It
  mirrors the water's colour, not the animals.
- **Reflected world** — each look's `envStops`, a bright sky overhead and dark water below.

The scene buffer holds finished display colours, not linear light: fog is blended after tone
mapping in three r177, so a linear buffer would shift every tuned water colour. The buffer is
flagged as an XR target to get the canvas's exact output. Recheck this when three is upgraded.

## Changing a reserve

Edit its entry in `src/data/lightingLooks.js`, which is merged over the tank's `lighting` in
`src/data/species.js`. A reserve with no entry there keeps the classic look.

New meshes with a standard material throw and take shadows by themselves (`markShadows`). Set
`userData.noSunShadow` on one that should only take them, as the sand does.

## Comparing with the old look

Add `?lighting=classic` to the address. Remove that switch and the classic paths once the new look
is accepted: `src/utils/lightingMode.js`, `WaterSurface.jsx`, and `.tank-top-exposure` and
`.tank-depth-absorption` in `src/index.css`.

## Cost

- Phones and tablets (`LITE_GPU`) use a 1024 shadow map redrawn every 4th frame and 8 occlusion
  samples. Desktop uses 2048, every 2nd frame and 14 samples.
- Desktop, The Reefs at 1440 × 810, dev build: about 9 ms of CPU a frame against about 24 ms for
  the classic look, whose transmissive water drew the opaque scene a second time.
- Redrawing the shadow map every frame cost about 3 ms of GPU time on the same machine. GPU totals
  for the two looks varied too much between runs to compare.
- No physical phone has been measured.

## WebGPU

Not used. three's `WebGPURenderer` does not support `onBeforeCompile`, `ShaderMaterial` or
`RawShaderMaterial`, which the fish, corals, seagrass, caustics, height fog, bubbles and water all
rely on, so moving means rewriting those shaders in TSL first.
