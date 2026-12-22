import { brainCoralsOf } from '../data/landscapes'
import { kitModels, meshesByName } from './coralKits'
import { makeLandscapeChunks } from './landscapeRocks'
import { coralClusters, measureCoral, placeCorals } from './coralPlacement'
import { inFan, measureFan, placeSeaFans } from './seaFanPlacement'
import { inMound, measureMound, placeBrainCorals } from './brainCoralPlacement'
import { inBush, measureBush, placeCauliflowerCorals } from './cauliflowerCoralPlacement'
import { inToadstool, measureToadstool, placeLeatherCorals } from './leatherCoralPlacement'
import { inClam, measureClam, placeGiantClams } from './giantClamPlacement'
import { measureColony, placeStaghorn } from './staghornPlacement'

// Places every coral and clam of a landscape against its drawn rocks. NOT shipped to the browser:
// it takes seconds and always gives the same answer, so scripts/bake-corals.mjs runs it and the
// tank loads the result (bakedCorals.js). Each form keeps clear of the ones placed before it, so
// the order here is part of the layout.

// The placement modules are generators: they once ran in the browser, a slice a frame.
function finish(placement) {
  let step
  do { step = placement.next() } while (!step.done)
  return step.value
}

// sceneOf(path): a kit's loaded glTF scene.
export function solveCorals(landscape, sceneOf) {
  const { view } = landscape
  const { chunks, coralRocks } = makeLandscapeChunks(landscape, meshesByName(sceneOf(landscape.kit.path)), { coralHosts: true })
  // Every drawn rock, for the sight tests.
  const sightRocks = chunks.map(chunk => chunk.geometry)
  const clusters = coralClusters(landscape, coralRocks, view)
  const meshesOf = kit => meshesByName(sceneOf(kit.path))
  const placed = {}
  // What the next form keeps clear of besides the tables, or null.
  const taken = []
  const avoid = () => (taken.length ? (point, extra) => taken.some(inside => inside(point, extra)) : null)

  const { kit } = landscape.corals
  const tableMeshes = meshesOf(kit)
  const tables = finish(placeCorals(landscape, clusters, kit.models.map(model => measureCoral(tableMeshes[`${model.name}_hi`])), view))
  placed.tables = tables

  if (landscape.seaFans) {
    const { models, sources } = kitModels(sceneOf(landscape.seaFans.kit.path), 'fan')
    const measures = models.map(parts => measureFan(parts.map(part => ({ geometry: part.geometry, masked: sources[part.material].alphaTest > 0 }))))
    const fans = finish(placeSeaFans(landscape, clusters, tables, measures, view, sightRocks, coralRocks))
    placed.fans = fans
    taken.push((point, extra) => inFan(fans, point, extra))
  }
  if (brainCoralsOf(landscape)) {
    const meshes = meshesOf(landscape.brainCorals.kit)
    const measures = landscape.brainCorals.kit.models.map(model => measureMound(meshes[`${model.name}_lo`]))
    const mounds = finish(placeBrainCorals(landscape, clusters, tables, measures, view, avoid()))
    placed.mounds = mounds
    taken.push((point, extra) => inMound(mounds, point, extra))
  }
  if (landscape.cauliflowerCorals) {
    const meshes = meshesOf(landscape.cauliflowerCorals.kit)
    const measures = landscape.cauliflowerCorals.kit.models.map(model => measureBush(meshes[`${model.name}_lo`]))
    const bushes = finish(placeCauliflowerCorals(landscape, clusters, tables, measures, view, avoid(), sightRocks))
    placed.bushes = bushes
    taken.push((point, extra) => inBush(bushes, point, extra))
  }
  if (landscape.leatherCorals) {
    const { models } = kitModels(sceneOf(landscape.leatherCorals.kit.path), 'leather')
    const measures = models.map(parts => measureToadstool(parts.map(part => part.geometry)))
    const toadstools = finish(placeLeatherCorals(landscape, clusters, tables, measures, view, avoid()))
    placed.toadstools = toadstools
    taken.push((point, extra) => inToadstool(toadstools, point, extra))
  }
  if (landscape.giantClams) {
    const { models } = kitModels(sceneOf(landscape.giantClams.kit.path), 'clam')
    const measures = models.map(parts => measureClam(parts.map(part => part.geometry)))
    const clams = finish(placeGiantClams(landscape, clusters, tables, measures, view, avoid(), sightRocks))
    placed.clams = clams
    taken.push((point, extra) => inClam(clams, point, extra))
  }
  if (landscape.staghorn) {
    const meshes = meshesOf(landscape.staghorn.kit)
    const measures = landscape.staghorn.kit.models.map(model => measureColony(meshes[`${model.name}_far`]))
    placed.staghorn = finish(placeStaghorn(landscape, clusters, tables, measures, view, avoid()))
  }
  return placed
}
