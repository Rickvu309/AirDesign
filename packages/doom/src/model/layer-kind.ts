import type { Node } from "./doom.js"
import { propOf } from "./doom-walk.js"
import { inKindTable } from "./kinds.js"

export function kindOf(node: Node): string {
  if (node.type === "slide" || node.type === "slideRow") return node.type
  if (node.type === "frame") return "frame"
  const geometry = propOf(node, "geometry")
  if (geometry?.kind === "line" || geometry?.kind === "path" || inKindTable(geometry)) return geometry.kind
  const fills = propOf(node, "fills") ?? []
  if (fills.some((paint) => paint.kind === "image")) return "picture"
  const painted = [...fills, ...(propOf(node, "strokes") ?? [])].some((paint) => paint.visible !== false)
  return propOf(node, "text") !== undefined && !painted ? "text" : "shape"
}
