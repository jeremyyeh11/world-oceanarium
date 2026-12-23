import assert from 'node:assert/strict'

// The address bar's settings are read as the module loads.
globalThis.window = { location: { search: '?cel=rockTone:0.5,exposure:0.8,waterLow:0x0b5a6c,rubbish:x' } }
const { CEL, cel, wearSettings } = await import('../src/lighting/cel.js')
const { LIGHTING_LOOKS, LOOK_SETTINGS } = await import('../src/data/lightingLooks.js')

assert.equal(CEL, true)
assert.equal(cel.rockTone.value, 0.5)

// A reserve's own values replace the defaults, never what was asked for, and go with the reserve.
const { value: usual } = cel.sandTone
wearSettings({ sandTone: 0.6, rockTone: 1.3 })
assert.deepEqual([cel.sandTone.value, cel.rockTone.value], [0.6, 0.5])
wearSettings()
assert.deepEqual([cel.sandTone.value, cel.rockTone.value], [usual, 0.5])

for (const look of Object.values(LIGHTING_LOOKS)) {
  assert.deepEqual([look.exposure, look.heightFog.low], [0.8, '#0b5a6c'])
  assert.ok(look.heightFog.mid && look.heightFog.loss.length === 3)
  for (const name in look.settings) assert.ok(name in cel, `${name} is a setting`)
}
assert.equal(typeof LIGHTING_LOOKS['the-reefs'].settings.sunFull, 'number')
for (const name in LOOK_SETTINGS) assert.ok(!(name in cel), `${name} means one thing only`)

console.log('cel settings: OK')
