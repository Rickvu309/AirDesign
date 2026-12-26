import { Color, Group, Mesh } from "three"
import { look } from "../light/look.js"
import type { Point } from "./outline.js"
import { raised } from "./raised.js"

const arrow: readonly Point[] = [
  [0, 0],
  [0, 17],
  [3.9, 13.4],
  [6.5, 19.4],
  [9.1, 18.3],
  [6.6, 12.4],
  [12, 12.4],
]
const rim: readonly Point[] = [
  [-1.2, -2.8],
  [-1.2, 19.8],
  [3.4, 15.6],
  [5.9, 21.2],
  [10.8, 19.1],
  [8.4, 13.6],
  [14.9, 13.6],
]
const round: readonly Point[] = Array.from({ length: 40 }, (_, at) => {
  const angle = (at / 40) * 2 * Math.PI
  return [18 * Math.cos(angle), 18 * Math.sin(angle)]
})

const grown = 1.3

export function pointerOf(unit: number, touch: boolean) {
  const parts = touch
    ? [{ shape: round, high: 9, low: 0, colour: new Color(0.16, 0.16, 0.18) }]
    : [
        { shape: rim, high: 6, low: 0.8, colour: new Color(0.92, 0.92, 0.92) },
        { shape: arrow, high: 7.8, low: 0, colour: new Color(0.012, 0.012, 0.014) },
      ]
  const group = new Group()
  const meshes = parts.map(({ shape, high, low, colour }) => {
    const geometry = raised([{ shapes: [{ around: shape, holes: [] }], high, round: 0.5, index: 0 }])
    const skin = look({ key: "screen-pointer", color: colour, roughness: 0.4, clearcoat: 0.3 })
    const mesh = new Mesh(geometry.translate(0, low, 0), skin)
    mesh.castShadow = true
    mesh.receiveShadow = true
    mesh.frustumCulled = false
    group.add(mesh)
    return mesh
  })
  group.scale.setScalar(unit * grown)
  return {
    group,
    free() {
      for (const { geometry, material } of meshes) {
        geometry.dispose()
        material.dispose()
      }
    },
  }
}
