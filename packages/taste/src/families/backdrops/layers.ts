import { type TemplateNode, type TemplateProps, drawBlock } from "../../tree/index.js"
import type { Flat } from "./camera.js"
import { backdropFacts as f } from "./facts.js"
import type { Inked, Ring } from "./ink.js"
import type { Paint } from "./marks.js"

type Fill = Exclude<NonNullable<TemplateProps["fills"]>[number], string>

type Alias = `{${string}}`
const ink: Fill = { kind: "solid", color: { var: "text" } }
const paintOf: Readonly<Record<Paint, { readonly fill: Fill; readonly opacity?: Alias }>> = {
  paper: { fill: { kind: "solid", color: { var: "background" } } },
  haze: { fill: ink, opacity: "{opacity.100}" },
  mist: { fill: ink, opacity: "{opacity.200}" },
  tone: { fill: ink, opacity: "{opacity.300}" },
  shade: { fill: ink, opacity: "{opacity.650}" },
  ink: { fill: ink },
}

const figure = (value: number) => {
  const text = String(Math.round(value * f.rounding) / f.rounding)
  return text.startsWith("0.") ? text.slice(1) : text
}

function chunks(rings: readonly Ring[]): readonly (readonly Ring[])[] {
  const groups: Ring[][] = [[]]
  let length = 0
  for (const ring of rings) {
    const cost = ring.points.length * f.pointChars + 2
    if (length + cost > f.pathLimit - f.pathMargin && groups.at(-1)!.length > 0) {
      groups.push([])
      length = 0
    }
    groups.at(-1)!.push(ring)
    length += cost
  }
  return groups
}

function shapeOf(layer: Inked, rings: readonly Ring[], name: string, width: number, height: number): TemplateNode {
  const all = rings.flatMap(({ points }) => points)
  const edge = (layer.weight ?? 0) / 2 + 1
  const [x0, y0] = [
    Math.max(0, Math.floor(Math.min(...all.map(([x]) => x)) - edge)),
    Math.max(0, Math.floor(Math.min(...all.map(([, y]) => y)) - edge)),
  ]
  const [w, h] = [
    Math.min(width, Math.ceil(Math.max(...all.map(([x]) => x)) + edge)) - x0,
    Math.min(height, Math.ceil(Math.max(...all.map(([, y]) => y)) + edge)) - y0,
  ]
  const at = ([x, y]: Flat) => `${figure((x - x0) / w)} ${figure((y - y0) / h)}`
  const d = rings.map(({ points, closed }) => `M${points.map(at).join("L")}${closed ? "Z" : ""}`).join("")
  return drawBlock({
    type: "shape",
    name,
    props: {
      geometry: { kind: "path", d },
      plot: { x: [x0, x0 + w] as const, y: [height - y0 - h, height - y0] as const },
      fills: layer.fill === undefined ? [] : [paintOf[layer.fill].fill],
      ...(layer.fill === undefined || paintOf[layer.fill].opacity === undefined
        ? {}
        : { opacity: paintOf[layer.fill].opacity }),
      strokes: layer.weight === undefined ? [] : [ink],
      stroke: { weight: layer.weight ?? "{stroke.hairline}", align: "center", dash: "solid" },
    },
  })
}

export function nodesOf(layers: readonly Inked[], width: number, height: number): readonly TemplateNode[] {
  const used = new Map<string, number>()
  const named = (name: string) => {
    const count = (used.get(name) ?? 0) + 1
    used.set(name, count)
    return count === 1 ? name : `${name} ${String(count)}`
  }
  return layers.flatMap((layer) =>
    chunks(layer.rings).map((rings) => shapeOf(layer, rings, named(layer.name), width, height)),
  )
}
