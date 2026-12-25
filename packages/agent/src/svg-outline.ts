import * as doom from "@airdesign/doom"

import { joined } from "./svg-cut.js"
import type { Rect } from "./svg-paint.js"
import { measure, referred, refuse, shapes, silent, spend, type SvgSheet, type Tag, turned } from "./svg-sheet.js"
import { numbersOf } from "./svg-values.js"
import { bounds, type Segment } from "./path-box.js"

export const mapped = (segments: readonly Segment[], matrix: doom.Matrix): Segment[] =>
  segments.map((s) => {
    const p = (point: doom.Point) => doom.applyMatrix(matrix, point)
    return s.kind === "close"
      ? s
      : s.kind === "cubic"
        ? { kind: "cubic", c1: p(s.c1), c2: p(s.c2), to: p(s.to) }
        : { kind: s.kind, to: p(s.to) }
  })

export function reversed(segments: readonly Segment[]): readonly Segment[] {
  const drawn = segments.flatMap((s) => (s.kind === "close" ? [] : [s]))
  const back = drawn.slice(1).map((s, i): Segment => {
    const { to } = drawn[i]!
    return s.kind === "cubic" ? { kind: "cubic", c1: s.c2, c2: s.c1, to } : { kind: "line", to }
  })
  return [{ kind: "move", to: drawn.at(-1)!.to }, ...back.toReversed(), { kind: "close" }]
}

export function sectorOf(
  sheet: SvgSheet,
  tag: Tag,
  matrix: doom.Matrix,
  arc: readonly Segment[],
  width: number,
): string | undefined {
  const [a, b, c, d] = matrix
  const even = Math.abs(a * c + b * d) + Math.abs(a * a + b * b - c * c - d * d) < 1e-6 * (a * a + b * b)
  if (tag.name !== "circle" || !even || arc.at(-1)?.kind === "close") return undefined
  const { x, y } = doom.applyMatrix(matrix, { x: measure(sheet, tag, "cx"), y: measure(sheet, tag, "cy") })
  const wide = width / 2 / (measure(sheet, tag, "r") * Math.hypot(a, b))
  if (wide > 1 + 1e-6) return undefined
  const scaled = (k: number) => mapped(arc, [k, 0, 0, k, x - k * x, y - k * y])
  const [turn, ...back] = reversed(scaled(1 - wide))
  return turn?.kind === "move"
    ? doom.segmentsPath([...scaled(1 + wide), { kind: "line", to: turn.to }, ...back])
    : undefined
}

export function radiiOf(sheet: SvgSheet, tag: Tag): readonly [number, number] {
  const [w, h] = [measure(sheet, tag, "width"), measure(sheet, tag, "height")]
  const rx = measure(sheet, tag, "rx", measure(sheet, tag, "ry"))
  const ry = measure(sheet, tag, "ry", rx)
  return [Math.min(Math.max(0, rx), w / 2), Math.min(Math.max(0, ry), h / 2)]
}

export function outlineOf(sheet: SvgSheet, tag: Tag): readonly Segment[] {
  const written = (tag.look.d?.length ?? 0) + (tag.look.points?.length ?? 0)
  spend(sheet, tag, 5_000 + 200 * written)
  const segments = parsedOutline(sheet, tag)
  spend(sheet, tag, 2_000 * segments.length)
  return segments
}

function parsedOutline(sheet: SvgSheet, tag: Tag): readonly Segment[] {
  const get = (field: string) => measure(sheet, tag, field)
  const { name } = tag
  if (name === "path") {
    const d = tag.look.d?.trim() ?? ""
    const segments = doom.pathSegments(d, true)
    if (d !== "" && d !== "none" && segments.length === 0)
      return refuse(sheet.at, tag, "d must be complete path commands that start with M. Check each command's numbers.")
    return segments
  }
  if (name === "line") return doom.pathSegments(`M${get("x1")} ${get("y1")}L${get("x2")} ${get("y2")}`)
  if (name === "polyline" || name === "polygon") {
    const spots = numbersOf(tag.look.points)
    if (spots.length % 2 === 1) return refuse(sheet.at, tag, "points must be pairs of x and y.")
    return spots.length < 4 ? [] : doom.pathSegments(`M${spots.join(" ")}${name === "polygon" ? "Z" : ""}`)
  }
  if (name === "rect") {
    const [x, y, w, h] = [get("x"), get("y"), get("width"), get("height")]
    if (!(w > 0 && h > 0)) return []
    const [rx, ry] = radiiOf(sheet, tag)
    if (rx === 0 || ry === 0) return doom.pathSegments(`M${x} ${y}h${w}v${h}h${-w}Z`)
    const [across, down] = [w - 2 * rx, h - 2 * ry]
    const arc = (dx: number, dy: number) => `a${rx} ${ry} 0 0 1 ${dx} ${dy}`
    return doom.pathSegments(
      `M${x + rx} ${y}h${across}${arc(rx, ry)}v${down}${arc(-rx, ry)}h${-across}${arc(-rx, -ry)}v${-down}${arc(rx, -ry)}Z`,
    )
  }
  const rx = get(name === "circle" ? "r" : "rx")
  const ry = name === "circle" ? rx : get("ry")
  if (!(rx > 0 && ry > 0)) return []
  const arc = (dx: number, dy: number) => `a${rx} ${ry} 0 0 1 ${dx * rx} ${dy * ry}`
  return doom.pathSegments(`M${get("cx") + rx} ${get("cy")}${arc(-1, 1)}${arc(-1, -1)}${arc(1, -1)}${arc(1, 1)}Z`)
}

export const boxMatrix = ({ x, y, w, h }: Rect): doom.Matrix => [w, 0, 0, h, x, y]
export const boxOutline = ({ x, y, w, h }: Rect) => doom.pathSegments(`M${x} ${y}h${w}v${h}h${-w}Z`)

export function clipOf(sheet: SvgSheet, tag: Tag, matrix: doom.Matrix, held: string | undefined): string | undefined {
  const raw = tag.look["clip-path"]
  if (raw === undefined || raw === "none") return held
  const clip = referred(sheet, tag, raw, ["clipPath"], "clip-path")
  const boxed = clip.look.clipPathUnits === "objectBoundingBox"
  const own = boxed && shapes.has(tag.name) ? bounds(outlineOf(sheet, tag)) : undefined
  if (boxed && own === undefined)
    return refuse(sheet.at, clip, "Give it clipPathUnits userSpaceOnUse and outlines in the drawing's own coordinates.")
  const base = doom.multiplyMatrix(matrix, turned(sheet, clip))
  const start = own === undefined ? base : doom.multiplyMatrix(base, boxMatrix(own))
  const outlines = clip.children.flatMap((child) => {
    if (silent.has(child.name)) return []
    const used = child.name === "use"
    const shape = used ? referred(sheet, child, child.look.href, [...shapes], "href") : child
    if (!shapes.has(shape.name) || [clip, child, shape].some(({ look }) => (look["clip-path"] ?? "none") !== "none"))
      return refuse(sheet.at, child, "A clipPath holds plain shapes only, with no g and no clip-path of their own.")
    const own = doom.multiplyMatrix(start, turned(sheet, child))
    const shift: doom.Matrix = [
      1,
      0,
      0,
      1,
      used ? measure(sheet, child, "x") : 0,
      used ? measure(sheet, child, "y") : 0,
    ]
    const placed = used ? doom.multiplyMatrix(doom.multiplyMatrix(own, shift), turned(sheet, shape)) : own
    const d = doom.segmentsPath(mapped(outlineOf(sheet, shape), placed))
    const rule = shape.look["clip-rule"] ?? child.look["clip-rule"] ?? clip.look["clip-rule"]
    return d === "" ? [] : [rule === "evenodd" ? joined(sheet, shape, "parity", [d]) : d]
  })
  const made = outlines.length > 1 ? joined(sheet, clip, "union", outlines) : (outlines[0] ?? "")
  return held === undefined ? made : joined(sheet, clip, "intersect", [held, made])
}
