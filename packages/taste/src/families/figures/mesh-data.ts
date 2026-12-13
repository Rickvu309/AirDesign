import { unpack } from "../packed/index.js"
import type { Point } from "./camera.js"
import { figureFacts } from "./facts.js"
import { dot3, length, refuse, scale, sub, unit } from "./mesh-math.js"

type Shape = Readonly<Record<string, unknown>>

export function unpacked(shape: Shape): Shape {
  if (shape.data === undefined) return shape
  if (shape.vertices !== undefined || shape.faces !== undefined || shape.normals !== undefined)
    refuse("a mesh takes data, or vertices and faces, not both")
  const { data, ...rest } = shape
  return { ...rest, ...unpack(data) }
}

export function angled(
  vertices: readonly Point[],
  corners: readonly (readonly number[])[],
  facing: readonly Point[],
): (index: number, slot: number) => Point {
  return (index, slot) => {
    const corner = corners[index]!
    const at = vertices[corner[slot]!]!
    const u = sub(vertices[corner[(slot + 1) % figureFacts.triple]!]!, at),
      v = sub(vertices[corner[(slot + 2) % figureFacts.triple]!]!, at)
    const turn = Math.acos(Math.max(-1, Math.min(1, dot3(u, v) / (length(u) * length(v)))))
    return scale(unit(facing[index]!), turn)
  }
}
