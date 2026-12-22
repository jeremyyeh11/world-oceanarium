import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { SURFACE_PLANE_Y } from '../utils/waterSurfaceGeometry'
import { SUN_DIRECTION } from '../utils/sun'

// The water surface from below (docs/lighting.md), as light really behaves there. Looking up within
// about 49° of straight overhead you see out: the whole sky squeezed into one bright round window.
// Beyond that the surface is a mirror of the water beneath (total internal reflection). Ripples
// bend both, so the window's rim breaks into moving flashes.
//
// Worked out per pixel from the ripples' slope alone: one flat quad and no second drawing of the
// scene, which the transmission material it replaces needed. The mirror shows the water's colour,
// not the animals.
const VERTEX = /* glsl */`
  varying vec3 vWorld;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`

const FRAGMENT = /* glsl */`
  varying vec3 vWorld;
  uniform float uTime;
  uniform vec2 uSeed;
  uniform vec3 uSky;
  uniform vec3 uSun;
  uniform vec3 uMirror;
  uniform vec3 uDeep;
  uniform vec3 uSunDirection;
  uniform float uDensity;

  // Slope of one travelling ripple; it fades out before it is finer than the pixels can show.
  vec2 ripple(vec2 p, vec2 direction, float wavelength, float slope, float speed, float footprint) {
    float k = 6.2831853 / wavelength;
    float visible = 1.0 - smoothstep(0.15, 0.6, footprint / wavelength);
    return direction * slope * visible * cos(dot(direction, p) * k + uTime * speed);
  }

  void main() {
    vec3 toSurface = vWorld - cameraPosition;
    float range = length(toSurface);
    vec3 view = toSurface / range;
    if (view.y <= 0.0) discard;

    vec2 p = vWorld.xz + uSeed;
    float footprint = max(length(dFdx(p)), length(dFdy(p)));
    // Bend the lines the ripples run along, so crests wander instead of ruling the surface.
    p += 0.9 * vec2(sin(p.y * 0.31 + uTime * 0.21), sin(p.x * 0.27 - uTime * 0.17));
    p += 0.35 * vec2(sin(p.y * 0.93 - uTime * 0.38), sin(p.x * 0.81 + uTime * 0.33));
    vec2 slope = ripple(p, vec2(0.94, 0.34), 17.0, 0.035, 0.75, footprint)
      + ripple(p, vec2(-0.39, 0.92), 11.0, 0.045, 0.95, footprint)
      + ripple(p, vec2(0.18, -0.98), 6.3, 0.060, 1.30, footprint)
      + ripple(p, vec2(-0.85, -0.52), 4.1, 0.065, 1.60, footprint)
      + ripple(p, vec2(0.61, 0.79), 2.6, 0.060, 2.05, footprint)
      + ripple(p, vec2(-0.97, 0.26), 1.7, 0.045, 2.60, footprint);
    // Facing down, toward the viewer.
    vec3 n = normalize(vec3(slope.x, -1.0, slope.y));

    float cosWater = clamp(dot(-view, n), 0.0, 1.0);
    float sinAir2 = 1.333 * 1.333 * (1.0 - cosWater * cosWater);
    vec3 mirrored = reflect(view, n);
    vec3 colour = mix(uMirror, uDeep, smoothstep(0.0, 0.9, -mirrored.y));
    // Past the critical angle all the light turns back. The fine ripples too small to draw blur that
    // edge, so it is crossed over a short band instead of cut.
    float open_ = 1.0 - smoothstep(0.80, 1.06, sinAir2);
    if (open_ > 0.0) {
      float cosAir = sqrt(max(1.0 - sinAir2, 0.004));
      float rs = (1.333 * cosWater - cosAir) / (1.333 * cosWater + cosAir);
      float rp = (1.333 * cosAir - cosWater) / (1.333 * cosAir + cosWater);
      float reflected = clamp(0.5 * (rs * rs + rp * rp), 0.0, 1.0);
      vec3 tilted = view * 1.333 + (1.333 * cosWater - cosAir) * n; // refract()
      vec3 out_ = normalize(tilted);
      float towardSun = max(dot(out_, uSunDirection), 0.0);
      vec3 sky = mix(uMirror, uSky, mix(0.35, 0.8, out_.y)) + uSun * (0.18 * pow(towardSun, 5.0) + 1.3 * pow(towardSun, 90.0));
      colour = mix(colour, sky, open_ * (1.0 - reflected));
    }

    // Water between here and the surface: the background, which is that water's own colour, shows
    // through in its place. Near the horizon the plane is all distance, so it goes entirely.
    float haze = uDensity * range;
    float alpha = exp(-haze * haze * 0.55) * smoothstep(0.05, 0.3, view.y);
    gl_FragColor = vec4(colour, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export default function WaterCeiling({ seed = 0, water, density }) {
  const mesh = useRef(null)
  const material = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: {
      uTime: { value: 0 },
      uSeed: { value: new THREE.Vector2((seed * 7.31) % 97, (seed * 3.17) % 89) },
      uSky: { value: new THREE.Color(water.sky) },
      uSun: { value: new THREE.Color(water.sun) },
      uMirror: { value: new THREE.Color(water.mirror) },
      uDeep: { value: new THREE.Color(water.deep) },
      uSunDirection: { value: SUN_DIRECTION },
      uDensity: { value: density },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  }), [seed, water, density])
  useEffect(() => () => material.dispose(), [material])

  useFrame(({ clock, camera }) => {
    material.uniforms.uTime.value = clock.getElapsedTime()
    // Always centred on the camera, so its edge is never in reach; the ripples are placed by
    // world position and don't move with it.
    mesh.current?.position.set(camera.position.x, SURFACE_PLANE_Y, camera.position.z)
  })

  return (
    <mesh ref={mesh} rotation={[-Math.PI / 2, 0, 0]} material={material} raycast={() => null} frustumCulled={false} renderOrder={-1}>
      <planeGeometry args={[360, 360]} />
    </mesh>
  )
}
