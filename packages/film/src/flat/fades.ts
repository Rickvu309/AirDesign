import { type FadeStep, multiplyMatrix } from "@airdesign/doom"
import { lay, type Layer, setMatrix, type Sheets, type Tools } from "./brush.js"
import { flipOf, type Matrix, turnOf } from "./geometry.js"

type Onto = { readonly layer: Layer; readonly matrix: Matrix }

export function joiningFades({ path }: Tools, pool: Sheets) {
  return function paintJoined({ layer, matrix }: Onto, { first, levels }: Extract<FadeStep, { kind: "joined" }>) {
    const { brush, region } = layer
    const placed = multiplyMatrix(multiplyMatrix(matrix, turnOf(first.box)), flipOf(first.box))
    for (const { opacity, pieces } of levels) {
      const group = pool.take(region)
      setMatrix(group.brush, placed, region)
      group.brush.lineWidth = 2
      group.brush.lineJoin = "round"
      for (const { d, fill } of pieces) {
        group.brush.fillStyle = fill
        group.brush.strokeStyle = fill
        group.brush.fill(path(d))
        group.brush.stroke(path(d))
      }
      lay(layer, group, opacity * brush.globalAlpha)
      pool.give(group)
    }
  }
}
