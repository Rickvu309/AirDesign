import { type PathSegment, pathLimit, pathSegments } from "@airdesign/doom"
import { type TemplateNode, type TemplateProps, drawBlock, originBox } from "../../tree/index.js"
import { mangaFacts as f } from "./facts.js"
import { type Paint, type Stroke, isShape } from "./ink.js"

type Fill = Exclude<NonNullable<TemplateProps["fills"]>[number], string>
type Bounds = readonly [number, number, number, number]
const hex = (color: string): `#${string}` => `#${color.replace(/^#/, "")}`

const solid = (color: "text" | "background", opacity?: `{${string}}`): Fill =>
  opacity === undefined ? { kind: "solid", color: { var: color } } : { kind: "solid", color: { var: color }, opacity }
const paints: Readonly<Record<Paint, readonly Fill[]>> = {
  ink: [solid("text")],
  paper: [solid("background")],
  tone: [solid("background"), solid("text", "{opacity.300}")],
  shade: [solid("background"), solid("text", "{opacity.650}")],
}

const pointsOf = (segments: readonly PathSegment[]) =>
  segments.flatMap((s) => (s.kind === "close" ? [] : s.kind === "cubic" ? [s.c1, s.c2, s.to] : [s.to]))

function boundsOf(segments: readonly PathSegment[]): Bounds {
  const points = pointsOf(segments)
  const across = points.map((p) => p.x)
  const down = points.map((p) => p.y)
  return [Math.min(...across), Math.min(...down), Math.max(...across), Math.max(...down)]
}

const meets = ([a0, a1, a2, a3]: Bounds, [b0, b1, b2, b3]: Bounds) => a0 < b2 && b0 < a2 && a1 < b3 && b1 < a3
const keyOf = (s: Stroke) =>
  `${s.fill ?? ""}/${s.color ?? ""}/${String(s.opacity ?? "")}/${String(s.blur ?? "")}/${s.stroke ?? ""}/${String(s.width ?? 0)}`
const paintOf = (color: string): `#${string}` | `{${string}}` =>
  color.startsWith("{") ? (color as `{${string}}`) : hex(color)
const fillsOf = (stroke: Stroke): readonly Fill[] => {
  if (stroke.fill === undefined) return []
  if (stroke.color === undefined) return paints[stroke.fill]
  return [
    {
      kind: "solid",
      color: paintOf(stroke.color),
      ...(stroke.opacity === undefined ? {} : { opacity: stroke.opacity }),
    },
  ]
}
const charsOf = (segments: readonly PathSegment[]) =>
  segments.reduce((sum, s) => sum + (s.kind === "cubic" ? f.cubicChars : s.kind === "close" ? 1 : f.pointChars), 0)
const lineOf = (line: number | undefined) => Math.max(f.thinnest, Math.round((line ?? 1) * f.hundredths) / f.hundredths)
type Group = {
  readonly first: Stroke
  readonly shapes: Bounds[]
  readonly paths: (readonly PathSegment[])[]
  chars: number
}

function grouped(strokes: readonly Stroke[]): readonly Group[] {
  const groups: Group[] = []
  for (const stroke of strokes) {
    const segments = pathSegments(stroke.d)
    if (segments.length < 2) continue
    const bounds = boundsOf(segments)
    const chars = charsOf(segments)
    const last = groups.at(-1)
    const fits =
      last !== undefined &&
      keyOf(last.first) === keyOf(stroke) &&
      last.first.name === stroke.name &&
      last.chars + chars < pathLimit - f.pathRoom &&
      !(isShape(stroke) && stroke.name !== "Contour" && last.shapes.some((each) => meets(each, bounds)))
    if (fits) {
      last.paths.push(segments)
      last.shapes.push(bounds)
      last.chars += chars
    } else groups.push({ first: stroke, shapes: [bounds], paths: [segments], chars })
  }
  return groups
}

export function characterLayers(strokes: readonly Stroke[], width: number, height: number): readonly TemplateNode[] {
  const seen = new Map<string, number>()
  return grouped(strokes).map(({ first, paths }) => {
    const count = (seen.get(first.name) ?? 0) + 1
    seen.set(first.name, count)
    const [x0, y0, x1, y1] = boundsOf(paths.flat())
    const edge = (first.stroke === undefined ? 0 : lineOf(first.width)) / 2 + 1
    const left = Math.max(0, Math.min(width - 1, Math.floor(x0 - edge)))
    const top = Math.max(0, Math.min(height - 1, Math.floor(y0 - edge)))
    const right = Math.max(left + 1, Math.min(width, Math.ceil(x1 + edge)))
    const bottom = Math.max(top + 1, Math.min(height, Math.ceil(y1 + edge)))
    const [across, down] = [right - left, bottom - top]
    const written = (scale: number) => {
      const num = (value: number) => {
        const text = String(Math.round(value * scale) / scale)
        return text.startsWith("0.") ? text.slice(1) : text
      }
      const at = (p: { readonly x: number; readonly y: number }) =>
        `${num((p.x - left) / across)} ${num((p.y - top) / down)}`
      return paths
        .flat()
        .map((s) => {
          if (s.kind === "close") return "Z"
          if (s.kind === "cubic") return `C${at(s.c1)} ${at(s.c2)} ${at(s.to)}`
          return `${s.kind === "move" ? "M" : "L"}${at(s.to)}`
        })
        .join("")
    }
    let d = ""
    for (const scale of [f.rounding, f.thousandths, f.hundredths, f.tenths]) {
      d = written(scale)
      if (d.length <= pathLimit) break
    }
    const line =
      first.stroke === undefined
        ? {}
        : { stroke: { weight: lineOf(first.width), align: "center", dash: "solid" } as const }
    return drawBlock({
      type: "shape",
      name: count === 1 ? first.name : `${first.name} ${String(count)}`,
      props: {
        geometry: { kind: "path", d },
        box: { ...originBox(across, down), x: left, y: top },
        absolute: true,
        fills: fillsOf(first),
        strokes:
          first.stroke === undefined
            ? []
            : first.color !== undefined && first.stroke === "ink"
              ? [{ kind: "solid", color: hex("000000") }]
              : first.color !== undefined && first.fill === undefined
                ? [{ kind: "solid", color: paintOf(first.color) }]
                : paints[first.stroke].slice(-1),
        ...(first.blur === undefined ? {} : { effects: [{ kind: "layerBlur" as const, radius: first.blur }] }),
        ...line,
      },
    })
  })
}
