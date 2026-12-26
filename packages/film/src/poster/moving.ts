import {
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  type IUniform,
  Mesh,
  type MeshPhysicalMaterial,
  type Side,
} from "three"
import { look, type Look, type Shader, swapped } from "../light/look.js"
import type { Moment } from "../light/show.js"
import { shade } from "../photo/skins.js"

type Moving = {
  readonly mesh: Mesh<BufferGeometry, MeshPhysicalMaterial>
  readonly pose: (moment: Moment, key: number, write: () => Float32Array) => void
  readonly free: () => void
}
type Shape = {
  readonly corners: number
  readonly faces: ArrayLike<number>
  readonly uv?: Float32Array
  readonly inks?: Float32Array
  readonly seams?: (normals: Float32Array) => void
  readonly side: Side
}

const sliding = (share: IUniform<number>) => (shader: Shader) => {
  Object.assign(shader.uniforms, { share })
  shader.vertexShader = `attribute vec3 later;\nuniform float share;\n${swapped(
    shader.vertexShader,
    "#include <begin_vertex>",
    "#include <begin_vertex>\ntransformed = mix(position, later, share);",
  )}`
}

export function movingOf({ corners, faces, uv, inks, seams, side }: Shape, surface: Look): Moving {
  const geometry = new BufferGeometry()
  const fresh = () => new BufferAttribute(new Float32Array(corners * 3), 3).setUsage(DynamicDrawUsage)
  const [open, later, normal] = [fresh(), fresh(), fresh()]
  geometry.setIndex(new BufferAttribute(Uint32Array.from(faces), 1))
  geometry.setAttribute("position", open)
  geometry.setAttribute("later", later)
  geometry.setAttribute("normal", normal)
  if (uv !== undefined) geometry.setAttribute("uv", new BufferAttribute(uv, 2))
  if (inks !== undefined) geometry.setAttribute("color", new BufferAttribute(inks, 3))
  const share = { value: 0 }
  const slide = sliding(share)
  const skin = look({
    ...surface,
    side,
    extend(shader) {
      slide(shader)
      if (inks !== undefined)
        shader.fragmentShader = swapped(shader.fragmentShader, "* through *", "* through * vColor.rgb *")
    },
  })
  const shadow = shade(slide, `${surface.key}-shade`)
  const mesh = new Mesh(geometry, skin)
  mesh.customDepthMaterial = shadow
  mesh.castShadow = true
  mesh.receiveShadow = true
  mesh.frustumCulled = false
  const held: { open: number | null; close: number | null } = { open: null, close: null }

  function set(end: "open" | "close", key: number, write: () => Float32Array) {
    if (held[end] === key) return
    held[end] = key
    const into = end === "open" ? open : later
    const other = end === "open" ? "close" : "open"
    if (held[other] === key) into.array.set((end === "open" ? later : open).array)
    else into.array.set(write())
    into.needsUpdate = true
    if (end === "close") return
    geometry.computeVertexNormals()
    seams?.(normal.array as Float32Array)
    normal.needsUpdate = true
  }

  return {
    mesh,
    pose(moment, key, write) {
      if (moment.when === "between") {
        share.value = moment.share
        return
      }
      share.value = moment.when === "close" ? 1 : 0
      set(moment.when === "close" ? "close" : "open", key, write)
    },
    free() {
      for (const each of [geometry, skin, shadow]) each.dispose()
    },
  }
}
