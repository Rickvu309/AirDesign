import { type BufferGeometry, Mesh, PlaneGeometry, ShaderChunk, ShadowMaterial } from "three"
import { swapped } from "../light/look.js"

const skyShare = 0.42

const spots = (() => {
  const source = ShaderChunk.shadowmask_pars_fragment
  const from = source.indexOf("#if NUM_SPOT_LIGHT_SHADOWS > 0")
  return source.slice(from, source.indexOf("#if NUM_POINT_LIGHT_SHADOWS > 0"))
})()
const skies = (() => {
  const source = ShaderChunk.shadowmask_pars_fragment
  return source.slice(source.indexOf("#if NUM_DIR_LIGHT_SHADOWS > 0"), source.indexOf("#if NUM_SPOT_LIGHT_SHADOWS > 0"))
})()

const mask = `float getShadowMask() {
  #ifdef USE_SHADOWMAP
  float sky = 0.0;
  {
  ${skies.replace("shadow *=", "sky +=")}
  }
  float shadow = 1.0;
  ${spots}
  return sky / float( max( NUM_DIR_LIGHT_SHADOWS, 1 ) ) * ${skyShare.toFixed(2)} + shadow * ${(1 - skyShare).toFixed(2)};
  #else
  return 1.0;
  #endif
}`

export function groundOf(geometry: BufferGeometry = new PlaneGeometry(200, 200)): Mesh<BufferGeometry, ShadowMaterial> {
  const material = new ShadowMaterial({ depthWrite: false })
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = swapped(shader.fragmentShader, "#include <shadowmask_pars_fragment>", mask)
  }
  const ground = new Mesh(geometry, material)
  ground.receiveShadow = true
  ground.renderOrder = 2
  return ground
}
