import * as THREE from 'three'

// A landscape's placed corals as compact data (landscapes.js `placedCorals`): written by
// scripts/bake-corals.mjs from the solver (solveCorals.js), read back by the tank (Landscape.jsx).
// Each form is a list of rows, one number after another in the order of its FIELDS.

const BOX = ['x', 'y', 'z', 'width', 'height', 'depth', 'yaw']
const PLATE = ['x', 'y', 'z', 'radius', 'thickness']
const FIELDS = {
  tables: { model: 'number', matrix: 'matrix', plate: PLATE, obstacle: BOX },
  fans: { model: 'number', matrix: 'matrix', base: 'vector', height: 'number', reach: 'number', width: 'number', normal: 'vector', phase: 'number', obstacle: BOX },
  mounds: { model: 'number', matrix: 'matrix', site: 'number', base: 'vector', centre: 'vector', top: 'number', reach: 'number', obstacle: BOX },
  bushes: { model: 'number', matrix: 'matrix', site: 'number', base: 'vector', centre: 'vector', top: 'number', reach: 'number', obstacle: BOX },
  toadstools: { model: 'number', matrix: 'matrix', base: 'vector', height: 'number', top: 'number', reach: 'number', phase: 'number', swing: 'number', obstacle: BOX },
  clams: { model: 'number', matrix: 'matrix', base: 'vector', height: 'number', obstacle: BOX },
  staghorn: { model: 'number', matrix: 'matrix', site: 'number', patch: 'number', base: 'vector', centre: 'vector', reach: 'number', obstacle: BOX },
}

// Hundredths of a millimetre in the tank: far under a pixel.
const round = value => Math.round(value * 1e5) / 1e5 || 0

const position = new THREE.Vector3()
const rotation = new THREE.Quaternion()
const scale = new THREE.Vector3()

export function encodeCorals(placed) {
  return Object.fromEntries(Object.entries(placed).map(([form, items]) => [form, items.map(item => {
    const row = []
    for (const [name, type] of Object.entries(FIELDS[form])) {
      const value = item[name]
      if (type === 'number') row.push(value)
      else if (type === 'vector') row.push(value.x, value.y, value.z)
      else if (type === 'matrix') {
        // Every coral is scaled the same along all three axes.
        value.decompose(position, rotation, scale)
        row.push(...position.toArray(), ...rotation.toArray(), scale.x)
      } else row.push(...type.map(key => value[key]))
    }
    if (!row.every(Number.isFinite)) throw new Error(`${form}: a placed coral has a value that is not a number`)
    return row.map(round)
  })]))
}

export function decodeCorals(data) {
  return Object.fromEntries(Object.entries(data).map(([form, rows]) => [form, rows.map(row => {
    let at = 0
    const next = () => row[at++]
    const item = {}
    for (const [name, type] of Object.entries(FIELDS[form])) {
      if (type === 'number') item[name] = next()
      else if (type === 'vector') item[name] = new THREE.Vector3(next(), next(), next())
      else if (type === 'matrix') {
        position.set(next(), next(), next())
        rotation.set(next(), next(), next(), next()).normalize()
        scale.setScalar(next())
        item[name] = new THREE.Matrix4().compose(position, rotation, scale)
      } else item[name] = Object.fromEntries(type.map(key => [key, next()]))
    }
    return item
  })]))
}
