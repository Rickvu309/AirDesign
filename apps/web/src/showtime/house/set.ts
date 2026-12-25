import {
  Color,
  Group,
  InstancedBufferAttribute,
  Mesh,
  Scene,
  type BufferGeometry,
  type InstancedMesh,
  type Material,
  type Object3D,
} from "three"
import { clamp } from "../curves"
import { createLamps, painter, type Lamps, type Paint } from "./light"

export type View = { w: number; h: number }
export type House = {
  readonly lamps: Lamps
  readonly paint: Paint
  readonly scene: Scene
  readonly stage: Group
  readonly crowd: Group
  readonly half: number
  readonly tall: boolean
  readonly lite: boolean
  readonly still: boolean
  readonly view: View
  readonly screen: { readonly w: number; readonly h: number; readonly y: number }
}

export type Cam = {
  x: number
  y: number
  z: number
  aimY: number
  roll: number
  shake: number
  readonly fov: number
}

export function buildHouse(view: View, still: boolean): House {
  const lamps = createLamps()
  const tall = view.w < view.h * 0.8
  const half = tall ? 2.55 : clamp((view.w / view.h) * 3.36 * 0.94, 3.6, 6.4)
  const w = tall ? half * 1.72 : Math.min(5.1, half * 1.02)
  const h = (w * 9) / 16
  const scene = new Scene()
  const crowd = new Group()
  const stage = new Group()
  scene.add(crowd, stage)
  return {
    lamps,
    paint: painter(lamps),
    scene,
    stage,
    crowd,
    half,
    tall,
    lite: tall || view.w < 700,
    still,
    view,
    screen: { w, h, y: h / 2 + 0.86 },
  }
}

export const firstCam = (tall: boolean): Cam => ({
  x: 0,
  y: 1.95,
  z: tall ? 13.4 : 11,
  aimY: tall ? 2.5 : 2.05,
  roll: 0,
  shake: 0,
  fov: tall ? 46 : 34,
})

export function addMesh<G extends BufferGeometry, M extends Material>(geometry: G, material: M, to: Object3D) {
  const mesh = new Mesh(geometry, material)
  mesh.frustumCulled = false
  to.add(mesh)
  return mesh
}

export const tone = (color: string, strength = 1) => new Color(color).multiplyScalar(strength)

export function perCopy(
  mesh: InstancedMesh,
  name: string,
  size: number,
  read: (index: number) => readonly number[],
): InstancedBufferAttribute {
  const values = new Float32Array(mesh.count * size)
  for (let index = 0; index < mesh.count; index += 1) values.set(read(index), index * size)
  const attribute = new InstancedBufferAttribute(values, size)
  mesh.geometry.setAttribute(name, attribute)
  return attribute
}
