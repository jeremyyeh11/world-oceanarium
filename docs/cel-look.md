# The cel look (archived)

A drawn look for the whole reserve: light and shadow in a few flat bands, photo textures turned into
painted shapes, water in layers. Built and reviewed in December 2026 (`v0.53.0-dev_3`) and taken out again:
Jeremy keeps the natural look with only the water surface painted (`docs/lighting.md`, Water surface).
It is kept because he may want it as a filter in a photo mode.

![Left: flat bands with hard edges. Right: the gentler version, at half strength](images/cel-look.webp)

## Where it is

| Tag | Picture above | What it holds |
| --- | --- | --- |
| `archive/cel-look` | right | The version to start from. One dial, `cel.strength`, from near the natural look (0) to flat bands (1), live |
| `archive/cel-look-flat` | left | The first version, before the dial: slightly different rock colours and surface shapes |

To see it: `git worktree add ../cel-look archive/cel-look`, copy `.env.local` there, `npm install`, `npm run dev`.
`?cel=strength:0.7` sets the dial, `?cel=name:value,name:value` any other setting, `?look=real` the natural
look. Its own `docs/lighting.md` explains every part.

`git diff 06b036d archive/cel-look` is all of it, and nothing else.

## The effects, each usable alone

- **Banded light** (`src/lighting/cel.js`, `celLight.js`): sun in three bands, shade in three tones, on every
  standard material, in place of three's own lighting model.
- **Painted animals and corals** (`src/utils/flatPicture.js`, `coralPaint.js`, `fishSituationalLight.js`):
  photos smoothed into flat shapes, with colours chosen by hand for most species.
- **Painted rock, sand and seagrass** (`sceneryMaterials.js`, `landscapeRocks.js`, `seagrassGeometry.js`).
- **Layered water and haze** (`src/utils/heightFog.js`).
- **Contour lines** (`src/lighting/outline.js`): tried and dropped, they set animals and rocks apart from
  corals and water. Only in commit `7d486ae`, which both tags contain.

## Bringing it back for a photo mode

- The look is chosen as the page loads, because it builds other shaders. A photo mode would build them when
  it opens, behind a short wait, then turn `cel.strength` freely: it is a uniform.
- The rock's facets, the shape of the grass and the size of the painted pictures are set once, by the
  strength at load.
- Preparing the pictures costs about 0.3 s in The Reefs on a fast desktop, longer on a phone, and keeps a second
  copy of each on the graphics card.
- A frame was no slower than in the natural look on a desktop. No phone was measured.
- Species, corals and landscapes added since have no hand-picked colours: they fall back to their photo's
  own in steps of brightness.
