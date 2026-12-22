// The shipped coral placement (landscapes.js `placedCorals`) is what the solver gives today. This
// solves every reef again from its rocks, kits and settings, so it fails when any of them, or a
// *Placement.js file, changes without `npm run bake:corals`.
import assert from 'node:assert/strict'
import { bakeCorals, shippedCorals } from '../scripts/bake-corals.mjs'
import { ENVIRONMENT_MANIFESTS } from '../src/loading/environmentManifest.js'

// Two steps of the file's rounding, in WU: room for another machine's last digit, nothing visible.
const TOLERANCE = 2.1e-5
const rebake = 'run `npm run bake:corals` and commit the file'

const reefs = await bakeCorals()
assert.ok(reefs.length >= 1, 'at least The Reefs has corals')
for (const { id, path, data, placed, decode } of reefs) {
  const shipped = shippedCorals(path)
  assert.deepEqual(Object.keys(shipped), Object.keys(data), `${id}: coral forms changed; ${rebake}`)
  for (const [form, rows] of Object.entries(data)) {
    assert.ok(rows.length > 0, `${id}: the solver places no ${form}`)
    assert.equal(shipped[form].length, rows.length, `${id}: the number of ${form} changed; ${rebake}`)
    rows.forEach((row, i) => {
      assert.equal(shipped[form][i].length, row.length, `${id}: the ${form} fields changed; ${rebake}`)
      const off = row.findIndex((value, k) => !(Math.abs(value - shipped[form][i][k]) <= TOLERANCE))
      assert.equal(off, -1, `${id}: ${form} ${i} moved (value ${off}: ${shipped[form][i][off]} shipped, ${row[off]} now); ${rebake}`)
    })
  }
  // What the tank reads back is the solver's own placement: every field, and every transform
  // within a hundredth of a WU (2.5 mm) at the far edge of the largest coral.
  const read = decode(shipped)
  let worst = 0
  for (const [form, items] of Object.entries(placed)) items.forEach((item, i) => {
    const back = read[form][i]
    item.matrix.elements.forEach((value, k) => { worst = Math.max(worst, Math.abs(value - back.matrix.elements[k])) })
    for (const [name, value] of Object.entries(back)) {
      if (name === 'matrix') continue
      const pairs = typeof value === 'number' ? [[value, item[name]]] : Object.keys(value).map(key => [value[key], item[name][key]])
      for (const [a, b] of pairs) assert.ok(Math.abs(a - b) <= TOLERANCE, `${id}: ${form} ${i} ${name} reads back wrong`)
    }
  })
  assert.ok(worst < 1e-3, `${id}: transforms read back within 0.001: ${worst}`)
  assert.ok(ENVIRONMENT_MANIFESTS.some(manifest => manifest.assets.some(asset => asset.kind === 'json' && asset.url === path)), `${id}: its placement loads with the reserve`)
  console.log(`baked corals: ${id}, ${Object.values(data).flat().length} colonies match the solver (transforms within ${worst.toExponential(1)})`)
}
