/* global __ASSET_VERSIONS__ */
// A public file's URL with its content hash (`/models/x.glb?v=1a2b3c4d`), so the browser can keep
// it for a year without asking the server again (vercel.json) and still gets a changed file at
// once: new bytes, new URL. The hashes come from vite.config.js at build time; the dev server and
// the Node tests have none and use the plain path.
const VERSIONS = typeof __ASSET_VERSIONS__ === 'undefined' ? {} : __ASSET_VERSIONS__

export function assetUrl(path) {
  const version = VERSIONS[path]
  return version ? `${path}?v=${version}` : path
}
