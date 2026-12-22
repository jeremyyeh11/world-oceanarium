import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import { LITE_GPU } from '../utils/lightingMode'

// Draws the tank for the lighting redesign (docs/lighting.md): the scene into a buffer with its
// depth, ambient occlusion worked out from that depth at half resolution, a depth-aware blur, and
// the two multiplied onto the canvas.
//
// The scene buffer holds finished display colours, not linear light. three only tone maps and
// encodes when it draws to the canvas or to an XR target, and it blends fog after both; a plain
// linear buffer would shift every tuned water colour. Flagging the target as an XR one gives the
// buffer exactly the canvas's picture, and shares the shader programs WarmScene compiled for it.

const SAMPLES = LITE_GPU ? 8 : 14
const AO_SCALE = 0.5
// Frames per shadow redraw. Most of it is the reef, which never moves; an animal's soft shadow a
// few frames late does not show. Every frame cost about 3 ms of GPU time on a desktop card.
const SHADOW_INTERVAL = LITE_GPU ? 4 : 2

const VERTEX = /* glsl */`
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`

const VIEW_POSITION = /* glsl */`
  uniform sampler2D tDepth;
  uniform mat4 uInverseProjection;
  vec3 viewPosition(vec2 uv, float depth) {
    vec4 clip = vec4(vec3(uv, depth) * 2.0 - 1.0, 1.0);
    vec4 view = uInverseProjection * clip;
    return view.xyz / view.w;
  }
`

// Scalable ambient obscurance: samples on a spiral around the pixel, each blocking light by how
// far it rises above the surface and how close it is.
const AO_FRAGMENT = /* glsl */`
  varying vec2 vUv;
  uniform vec2 uTexel;
  uniform float uRadius;
  uniform float uPixelsPerUnit;
  uniform float uFade;
  ${VIEW_POSITION}
  void main() {
    float depth = texture2D(tDepth, vUv).r;
    if (depth >= 0.99999) { gl_FragColor = vec4(1.0, 1.0, 1.0, 1.0); return; }
    vec3 p = viewPosition(vUv, depth);

    // The normal from the nearer neighbour on each side, so it does not smear over an edge.
    vec2 dx = vec2(uTexel.x, 0.0);
    vec2 dy = vec2(0.0, uTexel.y);
    vec3 right = viewPosition(vUv + dx, texture2D(tDepth, vUv + dx).r) - p;
    vec3 left = p - viewPosition(vUv - dx, texture2D(tDepth, vUv - dx).r);
    vec3 up = viewPosition(vUv + dy, texture2D(tDepth, vUv + dy).r) - p;
    vec3 down = p - viewPosition(vUv - dy, texture2D(tDepth, vUv - dy).r);
    vec3 n = normalize(cross(abs(right.z) < abs(left.z) ? right : left, abs(up.z) < abs(down.z) ? up : down));

    float distance = -p.z;
    // Near the lens a world radius covers most of the screen; cap it to keep samples close.
    float radiusUv = min(uRadius * uPixelsPerUnit / distance, 0.12);
    float spin = 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    float bias = 0.02 + distance * 0.0015;
    float sum = 0.0;
    float aspect = uTexel.x / uTexel.y;
    for (int i = 0; i < ${SAMPLES}; i++) {
      float t = (float(i) + 0.5) / float(${SAMPLES});
      float angle = t * 6.2831853 * 5.0 + spin;
      vec2 uv = vUv + vec2(cos(angle) * aspect, sin(angle)) * t * radiusUv;
      vec3 v = viewPosition(uv, texture2D(tDepth, uv).r) - p;
      float vv = dot(v, v);
      float falloff = max(0.0, 1.0 - vv / (uRadius * uRadius));
      sum += falloff * falloff * max(0.0, dot(v, n) - bias) / sqrt(vv + 0.0001);
    }
    float ao = clamp(1.0 - sum * 2.0 / float(${SAMPLES}), 0.0, 1.0);
    // Water hides contact shading with distance, as the fog hides everything else.
    float haze = uFade * distance;
    ao = mix(1.0, ao, exp(-haze * haze * 1.6));
    gl_FragColor = vec4(ao, clamp(distance / 200.0, 0.0, 1.0), 0.0, 1.0);
  }
`

const BLUR_FRAGMENT = /* glsl */`
  varying vec2 vUv;
  uniform sampler2D tAo;
  uniform vec2 uStep;
  void main() {
    vec2 centre = texture2D(tAo, vUv).rg;
    float sum = centre.r;
    float weights = 1.0;
    for (int i = 1; i <= 3; i++) {
      for (int side = -1; side <= 1; side += 2) {
        vec2 s = texture2D(tAo, vUv + uStep * float(i * side)).rg;
        float w = exp(-float(i * i) * 0.18) * max(0.0, 1.0 - abs(s.g - centre.g) * 200.0 / (0.6 + centre.g * 12.0));
        sum += s.r * w;
        weights += w;
      }
    }
    gl_FragColor = vec4(sum / weights, centre.g, 0.0, 1.0);
  }
`

const COMPOSITE_FRAGMENT = /* glsl */`
  varying vec2 vUv;
  uniform sampler2D tScene;
  uniform sampler2D tAo;
  uniform vec3 uShade;
  uniform float uStrength;
  uniform int uView;
  void main() {
    vec3 colour = texture2D(tScene, vUv).rgb;
    float ao = pow(texture2D(tAo, vUv).r, uStrength);
    if (uView == 1) { gl_FragColor = vec4(vec3(ao), 1.0); return; }
    // Sink toward deep water rather than black.
    colour *= mix(uShade, vec3(1.0), ao);
    // A sub-step of noise, so long water gradients don't show 8-bit bands.
    float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
    gl_FragColor = vec4(colour + grain / 255.0, 1.0);
  }
`

function passMaterial(fragmentShader, uniforms) {
  return new THREE.ShaderMaterial({
    vertexShader: VERTEX, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false,
  })
}

function createPipeline() {
  const scene = new THREE.WebGLRenderTarget(1, 1, { samples: 4, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) })
  scene.isXRRenderTarget = true
  scene.texture.colorSpace = THREE.SRGBColorSpace
  scene.texture.internalFormat = 'RGBA8'
  scene.texture.generateMipmaps = false
  const aoOptions = { depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter }
  const ao = new THREE.WebGLRenderTarget(1, 1, aoOptions)
  const blurred = new THREE.WebGLRenderTarget(1, 1, aoOptions)
  const aoMaterial = passMaterial(AO_FRAGMENT, {
    tDepth: { value: scene.depthTexture },
    uInverseProjection: { value: new THREE.Matrix4() },
    uTexel: { value: new THREE.Vector2() },
    uRadius: { value: 2 },
    uPixelsPerUnit: { value: 1 },
    uFade: { value: 0.02 },
  })
  const blurMaterial = passMaterial(BLUR_FRAGMENT, { tAo: { value: null }, uStep: { value: new THREE.Vector2() } })
  const compositeMaterial = passMaterial(COMPOSITE_FRAGMENT, {
    tScene: { value: scene.texture }, tAo: { value: ao.texture },
    uShade: { value: new THREE.Color() }, uStrength: { value: 1 }, uView: { value: 0 },
  })
  const quad = new FullScreenQuad()
  const size = new THREE.Vector2()

  return {
    compositeMaterial,
    render(gl, world, camera, { radius, strength, density }) {
      gl.getDrawingBufferSize(size)
      const width = Math.max(1, size.x)
      const height = Math.max(1, size.y)
      if (scene.width !== width || scene.height !== height) {
        scene.setSize(width, height)
        ao.setSize(Math.ceil(width * AO_SCALE), Math.ceil(height * AO_SCALE))
        blurred.setSize(ao.width, ao.height)
      }
      gl.setRenderTarget(scene)
      gl.render(world, camera)

      const uniforms = aoMaterial.uniforms
      uniforms.uInverseProjection.value.copy(camera.projectionMatrixInverse)
      uniforms.uTexel.value.set(1 / width, 1 / height)
      uniforms.uRadius.value = radius
      // Screen heights per world unit at distance 1 (the view offset is in the projection).
      uniforms.uPixelsPerUnit.value = camera.projectionMatrix.elements[5] / 2
      uniforms.uFade.value = density
      quad.material = aoMaterial
      gl.setRenderTarget(ao)
      quad.render(gl)

      quad.material = blurMaterial
      blurMaterial.uniforms.tAo.value = ao.texture
      blurMaterial.uniforms.uStep.value.set(1 / ao.width, 0)
      gl.setRenderTarget(blurred)
      quad.render(gl)
      blurMaterial.uniforms.tAo.value = blurred.texture
      blurMaterial.uniforms.uStep.value.set(0, 1 / ao.height)
      gl.setRenderTarget(ao)
      quad.render(gl)

      compositeMaterial.uniforms.uStrength.value = strength
      quad.material = compositeMaterial
      gl.setRenderTarget(null)
      quad.render(gl)
    },
    dispose() {
      scene.depthTexture.dispose()
      for (const target of [scene, ao, blurred]) target.dispose()
      for (const material of [aoMaterial, blurMaterial, compositeMaterial]) material.dispose()
      quad.dispose()
    },
  }
}

// Which meshes throw and take the sun's shadow. Scenery and animals are built all over the app
// and load at different times, so they are marked here as they appear. Glass-like and unlit
// things (light shafts, bubbles, the water, tap targets) stay out of it.
function markShadows(world) {
  world.traverse(object => {
    if (!object.isMesh || object.userData.shadowsMarked) return
    const material = Array.isArray(object.material) ? object.material[0] : object.material
    if (!material) return
    object.userData.shadowsMarked = true
    if (!material.isMeshStandardMaterial || object.userData.interactionProxy) return
    object.receiveShadow = true
    // The sand takes shadows but lies under everything, so it never throws one.
    object.castShadow = !object.userData.noSunShadow
  })
}

export default function LightingPipeline({ occlusion, density }) {
  const gl = useThree(state => state.gl)
  const pipeline = useMemo(createPipeline, [])
  const frame = useRef(0)

  useEffect(() => () => pipeline.dispose(), [pipeline])
  // Shadows are turned on by the Canvas's own `shadows` prop: r3f resets the renderer's flag from it
  // on every render. Only when to redraw them is decided here.
  useEffect(() => {
    gl.shadowMap.autoUpdate = false
    return () => { gl.shadowMap.autoUpdate = true }
  }, [gl])
  useEffect(() => {
    pipeline.compositeMaterial.uniforms.uShade.value.set(occlusion.color).convertLinearToSRGB()
  }, [pipeline, occlusion.color])

  // A priority above 0 hands the frame's drawing to this callback (r3f stops drawing itself).
  useFrame(({ scene, camera }) => {
    if (frame.current % 30 === 0) markShadows(scene)
    if (frame.current % SHADOW_INTERVAL === 0) gl.shadowMap.needsUpdate = true
    frame.current += 1
    pipeline.render(gl, scene, camera, { ...occlusion, density })
  }, 1)
  return null
}
