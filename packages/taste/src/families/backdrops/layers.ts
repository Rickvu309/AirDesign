import { type TemplateNode, type TemplateProps, counts, drawBlock } from "../../tree/index.js"
import type { Flat } from "./camera.js"
import { backdropFacts as f } from "./facts.js"
import type { Inked, Ring } from "./ink.js"
import type { Paint } from "./marks.js"

type Fill = Exclude<NonNullable<TemplateProps["fills"]>[number], string>

type Alias = `{${string}}`
const hex = (color: string): `#${string}` => `#${color.replace(/^#/, "")}`
const drawn = counts({ upright: 90, veil: 0.85, bloom: 18, halo: 6 })
const veil = "opacity" as const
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
    const cost = ring.points.length * f.lineCost + 1
    if (length + cost > f.pathLimit - f.pathMargin && groups.at(-1)!.length > 0) {
      groups.push([])
      length = 0
    }
    groups.at(-1)!.push(ring)
    length += cost
  }
  return groups
}

const numbersOf = (d: string) => d.match(/-?[\d.]{1,12}/g)?.map(Number) ?? []

function pathChunks(paths: readonly string[]): readonly (readonly string[])[] {
  const groups: string[][] = [[]]
  let cost = 0
  for (const d of paths.flatMap((each) => each.split(/(?=M)/))) {
    const own = (d.match(/[QC]/g)?.length ?? 0) * f.curveCost + (d.match(/[ML]/g)?.length ?? 0) * f.lineCost + 1
    if (cost + own > f.pathLimit - f.pathMargin && groups.at(-1)!.length > 0) {
      groups.push([])
      cost = 0
    }
    groups.at(-1)!.push(d)
    cost += own
  }
  return groups
}

function drawnOf(layer: Inked, paths: readonly string[], name: string, width: number, height: number): TemplateNode {
  const numbers = paths.flatMap(numbersOf)
  const xs = numbers.filter((_, at) => at % 2 === 0),
    ys = numbers.filter((_, at) => at % 2 === 1)
  const edge = (layer.weight ?? 0) / 2 + 1
  const [x0, y0] = [Math.max(0, Math.floor(Math.min(...xs) - edge)), Math.max(0, Math.floor(Math.min(...ys) - edge))]
  const [w, h] = [
    Math.max(1, Math.min(width, Math.ceil(Math.max(...xs) + edge)) - x0),
    Math.max(1, Math.min(height, Math.ceil(Math.max(...ys) + edge)) - y0),
  ]
  let at = 0
  const d = paths
    .join("")
    .replace(/-?[\d.]{1,12}/g, (value) => figure(at++ % 2 === 0 ? (Number(value) - x0) / w : (Number(value) - y0) / h))
  return nodeOf(layer, name, d, x0, y0, w, h, height)
}

function paintOfLayer(layer: Inked): { readonly fill?: Fill; readonly opacity?: Alias | number } {
  if (layer.gradient !== undefined)
    return {
      fill: {
        kind: "gradient",
        shape: "linear",
        angle: drawn.upright,
        stops: [
          { at: 0, color: hex(layer.gradient[0]) },
          { at: 1, color: hex(layer.gradient[1]) },
        ],
      },
    }
  if (layer.color !== undefined && (layer.fill !== undefined || layer.weight === undefined))
    return { fill: { kind: "solid", color: hex(layer.color) } }
  if (layer.fill === undefined) return {}
  const paint = paintOf[layer.fill]
  return { fill: paint.fill, ...(paint.opacity === undefined ? {} : { opacity: paint.opacity }) }
}

function nodeOf(layer: Inked, name: string, d: string, x0: number, y0: number, w: number, h: number, height: number) {
  const painted = paintOfLayer(layer)
  const effects = [
    ...(layer.blur === undefined ? [] : [{ kind: "layerBlur" as const, radius: layer.blur }]),
    ...(layer.glow === undefined
      ? []
      : [
          {
            kind: "dropShadow" as const,
            color: hex(layer.glow),
            [veil]: drawn.veil,
            x: 0,
            y: 0,
            blur: drawn.bloom,
            spread: drawn.halo,
          },
        ]),
  ]
  return drawBlock({
    type: "shape",
    name,
    props: {
      geometry: { kind: "path", d },
      plot: { x: [x0, x0 + w] as const, y: [height - y0 - h, height - y0] as const },
      fills: painted.fill === undefined ? [] : [painted.fill],
      ...(layer.opacity === undefined && painted.opacity === undefined
        ? {}
        : { opacity: layer.opacity ?? painted.opacity }),
      strokes:
        layer.weight === undefined
          ? []
          : [
              layer.color === undefined
                ? ink
                : layer.fill === undefined
                  ? { kind: "solid", color: hex(layer.color) }
                  : { kind: "solid", color: hex("000000") },
            ],
      ...(effects.length === 0 ? {} : { effects }),
      stroke: { weight: layer.weight ?? "{stroke.hairline}", align: "center", dash: "solid" },
    },
  })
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
  return nodeOf(layer, name, d, x0, y0, w, h, height)
}

export function nodesOf(layers: readonly Inked[], width: number, height: number): readonly TemplateNode[] {
  const used = new Map<string, number>()
  const named = (name: string) => {
    const count = (used.get(name) ?? 0) + 1
    used.set(name, count)
    return count === 1 ? name : `${name} ${String(count)}`
  }
  return layers.flatMap((layer) =>
    layer.paths === undefined
      ? chunks(layer.rings).map((rings) => shapeOf(layer, rings, named(layer.name), width, height))
      : pathChunks(layer.paths).map((paths) => drawnOf(layer, paths, named(layer.name), width, height)),
  )
}
