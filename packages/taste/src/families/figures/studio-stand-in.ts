import { counts } from "../../tree/index.js"
import { partAt } from "./studio-anchors.js"
import type { Pass } from "./studio-depth.js"
import { type Faces, stride } from "./studio-scene.js"

const corner = counts({ b: 6, c: 12, id: 18 })

export function standIn(faces: Faces, pass: Pass, part: number): number | undefined {
  let [sx, sy, n] = [0, 0, 0]
  for (let a = 0; a < faces.length; a += stride) {
    if (partAt(faces[a + corner.id]! + 1) !== part) continue
    for (const at of [0, corner.b, corner.c]) [sx, sy, n] = [sx + faces[a + at]!, sy + faces[a + at + 1]!, n + 1]
  }
  if (n === 0) return undefined
  const { ids, front, width, height, x0, y0, scale } = pass
  const [col, row] = [Math.floor((sx / n - x0) * scale), Math.floor((sy / n - y0) * scale)]
  if (col < 0 || row < 0 || col >= width || row >= height) return undefined
  const i = row * width + col
  return ids[i] || front[i] ? i : undefined
}

export const coverOf = (pass: Pass, i: number) => partAt(pass.ids[i] || pass.front[i]!)
