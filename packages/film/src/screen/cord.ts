import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, Mesh, Vector3 } from "three"
import { look } from "../light/look.js"
import { circle } from "../pose/numbers.js"
import type { Cord } from "./verbs.js"

const along = 360
const round = 20
const strands = 3

export function cordOf() {
  const geometry = new BufferGeometry()
  const places = new Float32Array((along + 1) * (round + 1) * 3)
  geometry.setAttribute("position", new BufferAttribute(places, 3))
  const corners: number[] = []
  for (let step = 0; step < along; step++)
    for (let side = 0; side < round; side++) {
      const at = step * (round + 1) + side
      corners.push(at, at + 1, at + round + 1, at + 1, at + round + 2, at + round + 1)
    }
  geometry.setIndex(corners)
  const skin = look({ key: "screen-cord", color: new Color(0.62, 0.05, 0.035), roughness: 0.85 })
  const mesh = new Mesh(geometry, skin)
  mesh.castShadow = true
  mesh.receiveShadow = true
  mesh.frustumCulled = false
  mesh.visible = false
  const [point, ahead, side, up, sky] = [
    new Vector3(),
    new Vector3(),
    new Vector3(),
    new Vector3(),
    new Vector3(0, 1, 0),
  ]
  return {
    mesh,
    lay(cord: Cord | undefined, [left, top]: readonly [number, number]) {
      mesh.visible = cord !== undefined && cord.fat > 0.01
      if (cord === undefined || !mesh.visible) return
      const curve = new CatmullRomCurve3(cord.points.map(([x, y, high]) => new Vector3(x + left, high, y + top)))
      const last = curve.getPoint(0)
      let run = 0
      for (let step = 0; step <= along; step++) {
        curve.getPoint(step / along, point)
        curve.getTangent(step / along, ahead)
        side.crossVectors(ahead, sky).normalize()
        up.crossVectors(side, ahead)
        run += point.distanceTo(last) / cord.fat
        last.copy(point)
        for (let turn = 0; turn <= round; turn++) {
          const angle = (turn / round) * circle
          const wide = cord.fat * (0.74 + 0.3 * Math.abs(Math.cos((strands * angle) / 2 + run * 0.8)) ** 0.7)
          const [across, high] = [Math.cos(angle) * wide, Math.sin(angle) * wide]
          const at = (step * (round + 1) + turn) * 3
          places[at] = point.x + side.x * across + up.x * high
          places[at + 1] = point.y + side.y * across + up.y * high
          places[at + 2] = point.z + side.z * across + up.z * high
        }
      }
      geometry.getAttribute("position").needsUpdate = true
      geometry.computeVertexNormals()
    },
    free() {
      geometry.dispose()
      skin.dispose()
    },
  }
}
