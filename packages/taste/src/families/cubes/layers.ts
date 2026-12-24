import { type TemplateNode, type TemplateProps, drawBlock } from "../../tree/index.js"
import { cubeFacts as f } from "./facts.js"
import type { Flat } from "./view.js"

type Look = Pick<TemplateProps, "fills" | "strokes" | "stroke">
export type Stroke = { readonly points: readonly Flat[]; readonly closed: boolean }

const edge = 1
const short = (value: number) => {
  const text = String(Math.round(value * f.rounding) / f.rounding)
  return text.startsWith("0.") ? text.slice(1) : text
}

export function pathLayers(
  name: string,
  strokes: readonly Stroke[],
  look: Look,
  height: number,
): readonly TemplateNode[] {
  const groups: Stroke[][] = []
  let used = Infinity
  for (const stroke of strokes) {
    const cost = stroke.points.length * f.pointChars
    if (used + cost > f.pathLimit) {
      groups.push([])
      used = 0
    }
    groups.at(-1)!.push(stroke)
    used += cost
  }
  return groups.map((group, at) => {
    const points = group.flatMap(({ points: each }) => each)
    const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)]
    const [x0, y0] = [Math.min(...xs) - edge, Math.min(...ys) - edge]
    const [w, h] = [Math.max(...xs) + edge - x0, Math.max(...ys) + edge - y0]
    const placed = ([x, y]: Flat) => `${short((x - x0) / w)} ${short((y - y0) / h)}`
    return drawBlock({
      type: "shape",
      name: at === 0 ? name : `${name} ${String(at + 1)}`,
      props: {
        ...look,
        geometry: {
          kind: "path",
          d: group.map(({ points: each, closed }) => `M${each.map(placed).join("L")}${closed ? "Z" : ""}`).join(""),
        },
        plot: { x: [x0, x0 + w] as const, y: [height - y0 - h, height - y0] as const },
      },
    })
  })
}
