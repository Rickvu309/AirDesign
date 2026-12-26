import { CylinderGeometry, Mesh, ShaderMaterial, type Texture } from "three"
import type { Plan } from "./plan.js"

const high = 4

export function postOf(
  { post, metre, spot }: Pick<Plan, "post" | "metre" | "spot">,
  photo: Texture,
): Mesh<CylinderGeometry, ShaderMaterial> | null {
  if (post === null) return null
  const { x, z, wide, strip } = post
  const thing = new Mesh(
    new CylinderGeometry((wide / 2) * metre, (wide / 2) * metre, high * metre, 24, 1, true),
    new ShaderMaterial({
      uniforms: { photo: { value: photo }, strip: { value: strip } },
      vertexShader: `varying vec3 vSide; varying float vHigh;
void main() { vSide = normalize(normalMatrix * normal); vHigh = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `uniform sampler2D photo; uniform vec4 strip; varying vec3 vSide; varying float vHigh;
void main() { gl_FragColor = vec4(texture2D(photo, vec2(strip.x + vSide.x * strip.y * .5, 1. - mix(strip.w, strip.z, vHigh)), 0.).rgb, 1.); }`,
    }),
  )
  thing.position.set(x * metre, spot.y + (high / 2) * metre, z * metre)
  thing.frustumCulled = false
  return thing
}
