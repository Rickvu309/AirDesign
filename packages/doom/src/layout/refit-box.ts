import type { Node } from "../model/doom.js"
import { propOf } from "../model/doom-walk.js"
import type { Props } from "../model/props.js"
import { boundValue, type Variables } from "../model/variables.js"

export function refitBox(
  node: Node,
  variables: Variables,
  before: Props["size"],
  size: Props["size"],
): Props["box"] | undefined {
  const box = propOf(node, "box")
  if (box === undefined) return undefined
  const bound = propOf(node, "bound")
  const valueOf = (side: "x" | "y" | "w" | "h") => {
    const field = `box.${side}`
    const name = bound?.[field]
    const value = name === undefined ? undefined : boundValue(variables, name, field)
    return typeof value === "number" ? value : undefined
  }
  const fit = (position: "x" | "y", length: "w" | "h") => {
    const start = valueOf(position)
    const extent = valueOf(length)
    if (before[length] === size[length]) return [start ?? box[position], extent ?? box[length]] as const
    const ratio = size[length] / before[length]
    const available = size[length] - Math.max(0, start ?? 0)
    const span = extent ?? Math.min(box[length] * ratio, Math.max(0, available))
    return [start ?? Math.max(0, Math.min(box[position] * ratio, size[length] - span)), span] as const
  }
  const [x, w] = fit("x", "w")
  const [y, h] = fit("y", "h")
  return { ...box, x, y, w, h }
}
