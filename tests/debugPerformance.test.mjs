import assert from 'node:assert/strict'
import { BoxGeometry, Color, Matrix4 } from 'three'
import { MeshStandardNodeMaterial } from 'three/webgpu'
import { mrt, positionLocal, vec4 } from 'three/tsl'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { createFrameMeter, createGpuTimer } from '../src/utils/frameProfiler.js'
import { installLodDebug, tagLodGeometry, LOD_DEBUG_COLORS } from '../src/utils/lodDebug.js'

assert.equal(LOD_DEBUG_COLORS[4], '#454545', 'single level uses neutral dark grey in the legend')
let clock = 0
const meter = createFrameMeter(() => clock)
for (let i = 0; i < 60; i++) { meter.begin(); clock += 17; assert.equal(meter.end(), null, 'no Canvas frame, no FPS') }
let sample
for (let i = 0; i < 60; i++) {
  meter.begin(); meter.markRendered(); clock += 4
  sample = meter.end() ?? sample
  clock += 12
}
assert.ok(sample.fps > 0 && sample.cpuMs === 4)
// A fresh interval has exactly 50 rendered frames over 1 second, 4ms CPU each.
clock = 0
const counted = createFrameMeter(() => clock)
for (let i = 0; i < 50; i++) { counted.begin(); counted.markRendered(); clock += 4; sample = counted.end(); clock += 16 }
counted.begin(); counted.markRendered(); clock += 4; sample = counted.end()
assert.equal(sample.fps, 51 * 1000 / 1004)
assert.equal(sample.cpuMs, 4)
assert.equal(sample.frameMs, 1004 / 51)

let begun = 0, results = []
class FakeTimer {
  begin() { assert.ok(!this.active, 'one measurement at a time'); this.active = true; begun++ }
  end() { this.active = false; return new Promise((resolve, reject) => results.push({ resolve, reject })) }
}
const settle = async value => { results.shift().resolve(value); await new Promise(done => setTimeout(done)) }
const timer = createGpuTimer({}, FakeTimer)
timer.begin(); timer.begin(); assert.equal(begun, 1); timer.end(); timer.end()
assert.equal(timer.poll(), null, 'never block for an unavailable GPU result')
timer.begin(); assert.equal(begun, 1, 'one frame is timed at a time')
await settle({ delta: 3.5 }); assert.equal(timer.poll(), 3.5)
timer.begin(); timer.end(); assert.equal(timer.poll(), 3.5, 'the last result stays up while the next is measured')
await settle(null); assert.equal(timer.poll(), null, 'no GPU times, no number')
timer.begin(); timer.end(); results.shift().reject(new Error('device lost')); await new Promise(done => setTimeout(done))
assert.equal(timer.poll(), null)
timer.begin(); timer.dispose(); assert.equal(results.length, 1, 'a frame being timed is closed off')
await settle({ delta: 9 }); assert.equal(timer.poll(), null, 'a result after dispose is dropped')
timer.begin(); assert.equal(results.length, 0); assert.equal(begun, 4)

// The colour the debug view's shader picks for geometry of one level: its `level < step` choices,
// followed by hand.
function shownColour(debug, level) {
  let node = debug.nodes[0]
  while (node.condNode) {
    const { op, aNode, bNode } = node.condNode
    assert.deepEqual([op, aNode.getAttributeName()], ['<', 'debugLodLevel'])
    node = level < bNode.value ? node.ifNode : node.elseNode
  }
  return node.value.toArray()
}
const legend = LOD_DEBUG_COLORS.map(hex => new Color(hex).toArray())
for (const level of [null, 0, 1, 2, 3, 4]) {
  for (const authored of [null, vec4(1, 0, 0, 0.5)]) {
    const material = new MeshStandardNodeMaterial()
    const outputs = authored && mrt({ ambient: authored })
    material.mrtNode = outputs
    material.outputNode = authored
    material.positionNode = positionLocal
    const plainKey = material.customProgramCacheKey()
    const restore = installLodDebug(material, level)
    const debug = material.outputNode
    assert.ok(debug.isNode && debug !== authored, 'the debug colour replaces the final colour')
    assert.equal(material.positionNode, positionLocal, 'motion is untouched')
    assert.notEqual(material.customProgramCacheKey(), plainKey, 'the debug view compiles its own shader')
    const names = new Set()
    debug.traverse(node => { if (node.getAttributeName) names.add(node.getAttributeName()) })
    assert.equal(names.has('debugLodLevel'), level == null, 'a mixed chunk is coloured by its attribute, a whole mesh by its level')
    for (const drawn of [0, 1, 2, 3, 4]) assert.deepEqual(shownColour(debug, drawn), legend[level ?? drawn], 'every level has its own colour of the legend')
    const ambient = material.mrtNode.get('ambient').nodes
    assert.deepEqual(ambient.slice(0, 3).map(node => node.value), [0, 0, 0], 'no soft light for contact shade to take off the tint')
    assert.ok(!ambient[3].isConstNode, 'but it still covers what is behind it')
    if (authored) {
      let found = false
      debug.traverse(node => { found ||= node === authored })
      assert.ok(found, 'cut-out alpha still comes from the authored output')
    }
    restore(); restore()
    assert.equal(material.outputNode, authored)
    assert.equal(material.mrtNode, outputs)
    assert.equal(material.customProgramCacheKey(), plainKey)
    assert.equal(material.userData.debugLodLevel, undefined)
    material.dispose()
  }
}
const parts = [0, 1, 2, 3].map(level => tagLodGeometry(new BoxGeometry().applyMatrix4(new Matrix4().makeTranslation(level, 0, 0)), level))
const beforePositions = parts.map(p => [...p.attributes.position.array])
const merged = mergeGeometries(parts)
assert.deepEqual([...new Set(merged.attributes.debugLodLevel.array)], [0, 1, 2, 3], 'mixed chunk preserves actual source tiers; far/min do not become fake high')
parts.forEach((p, i) => { assert.deepEqual([...p.attributes.position.array], beforePositions[i]); p.dispose() }); merged.dispose()
console.log('performance meters/GPU unsupported-pending-disjoint-context-cleanup, shader chaining/restoration, all-tier mixed GLB geometry tests passed')
