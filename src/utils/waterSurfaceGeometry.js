/**
 * Where the water surface sits in world space.
 *
 * It lives apart from `WaterCeiling.jsx`, which draws the surface, so that plain `.js` modules
 * and the Node test runner (which cannot import `.jsx`) can read it without pulling in a renderer.
 */
export const SURFACE_PLANE_Y = 4.6
