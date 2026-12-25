import * as doom from "@airdesign/doom"

import { type Art, grown, pathGeometry, union } from "./svg-art.js"
import { cutPath, joined, step, widened } from "./svg-cut.js"
import { dashedStroke } from "./svg-dash.js"
import { type Paints, paintsOf } from "./svg-fills.js"
import { glowsWithin } from "./svg-flat.js"
import { filterOf } from "./svg-filter.js"
import type { Gradient, Painted } from "./svg-paint.js"
import { boxOutline, clipOf, mapped, outlineOf, radiiOf, sectorOf } from "./svg-outline.js"
import {
  defined,
  leave,
  measure,
  referred,
  refuse,
  shapes,
  share,
  silent,
  type SvgSheet,
  type Tag,
  tagged,
  turned,
  viewOf,
} from "./svg-sheet.js"
import { clippedAfter, filtered, sharedClips, softened } from "./svg-soft.js"
import { fittedView } from "./svg-values.js"
import { bounds, type Segment } from "./path-box.js"

type State = {
  readonly matrix: doom.Matrix
  readonly look: Readonly<Record<string, string>>
  readonly clip: string | undefined
  readonly within: readonly Tag[]
}

const visibleEnd = 4
const deepestUse = 64
const inherited = new Set(
  "fill fill-opacity fill-rule stroke stroke-width stroke-opacity stroke-dasharray stroke-dashoffset stroke-linecap stroke-linejoin stroke-miterlimit clip-rule color visibility".split(
    " ",
  ),
)
const unheld: Readonly<Record<string, readonly [plain: string, note: string]>> = {
  "mix-blend-mode": ["normal", "blend modes are not drawn, so colours lie plainly over each other"],
  "paint-order": ["normal", "the stroke lies over the fill, whatever paint-order says"],
  "vector-effect": ["none", "the stroke scales with its transform"],
}
const lostUneven = "a stroke stretched more one way than the other has one even width"
const lostEnds = 'the stroke has round ends. Write stroke-linecap="butt" or "square" to keep them flat'
const lostDash = (marks: "flat" | "round") =>
  `the stroke repeats AirDesign's own dash or dot pattern, with ${marks} marks, not the lengths written`
const lostDot = "it has no width or height, so nothing is drawn"

function subpaths(segments: readonly Segment[]) {
  const parts: Segment[][] = []
  for (const s of segments) {
    if (s.kind === "move" || parts.length === 0) parts.push([])
    parts.at(-1)!.push(s)
  }
  return parts
}

function sharp(segments: readonly Segment[]) {
  return subpaths(segments).some((part) => {
    const lines: { readonly out: number; readonly back: number }[] = []
    const first = part[0]
    let pen = first?.kind === "move" ? first.to : { x: 0, y: 0 }
    const start = pen
    const add = (a: doom.Point, b: doom.Point, c: doom.Point, d: doom.Point) => {
      const way = (from: doom.Point, to: doom.Point) => Math.atan2(to.y - from.y, to.x - from.x)
      const far = (p: doom.Point, q: doom.Point) => Math.hypot(p.x - q.x, p.y - q.y) > 1e-6
      if (far(a, d))
        lines.push({
          out: way(a, far(a, b) ? b : d),
          back: way(far(c, d) ? c : a, d),
        })
    }
    for (const s of part.slice(1)) {
      const to = s.kind === "close" ? start : s.to
      if (s.kind === "cubic") add(pen, s.c1, s.c2, to)
      else add(pen, to, pen, to)
      pen = to
    }
    const closed = part.at(-1)?.kind === "close"
    return lines.some((line, i) => {
      const next = lines[i + 1] ?? (closed ? lines[0] : undefined)
      return next !== undefined && Math.cos(next.out - line.back) < 0.9
    })
  })
}

function joinOf(look: Tag["look"]): "round" | "bevel" | "miter" {
  const join = look["stroke-linejoin"]
  return join === "round" || join === "bevel" ? join : "miter"
}

function miterOf(sheet: SvgSheet, tag: Tag, look: Tag["look"]): number {
  const limit = measure(sheet, { ...tag, look }, "stroke-miterlimit", 4)
  return limit >= 1 ? limit : 4
}

function strokeOutline(
  sheet: SvgSheet,
  tag: Tag,
  segments: readonly Segment[],
  width: number,
  look: Tag["look"],
  matrix: doom.Matrix,
): string {
  const join = joinOf(look)
  const miterLimit = miterOf(sheet, tag, look)
  return subpaths(segments)
    .map((part) => {
      const [first] = part
      const closed = part.at(-1)?.kind === "close" && first?.kind === "move"
      const again = part.slice(1, 2).filter(({ kind }) => kind !== "close")
      const line = closed ? [...part.slice(0, -1), { kind: "line" as const, to: first.to }, ...again] : part
      const cap = closed && bounds(part) !== undefined ? "butt" : ((look["stroke-linecap"] ?? "butt") as "butt")
      const sector = cap === "butt" ? sectorOf(sheet, tag, matrix, part, width) : undefined
      return sector ?? widened(sheet, tag, doom.segmentsPath(line), width, { join, cap, miterLimit })
    })
    .join("")
}

type Layer = {
  readonly tag: Tag
  readonly part?: string | undefined
  readonly segments: readonly Segment[]
  readonly rule?: string | undefined
  readonly fill?: Paints | undefined
  readonly stroke?: { readonly paints: Paints; readonly style: doom.StrokeStyle } | undefined
  readonly outline?: (() => string) | undefined
  readonly kind?: { readonly geometry: doom.Geometry; readonly radius?: number } | undefined
  readonly opacity: number
}

const flat = ({ fade, box }: Painted) => fade !== undefined || box !== undefined

function flatArt(
  sheet: SvgSheet,
  tag: Tag,
  part: string | undefined,
  { paint, box, fade }: Painted,
  segments: readonly Segment[],
  rule: string | undefined,
  opacity: number,
  gradient: Gradient,
): Art[] {
  const whole = doom.segmentsPath(segments)
  const silhouette = rule === "evenodd" ? joined(sheet, tag, "parity", [whole]) : whole
  const shape = (outline: readonly Segment[], paint: doom.Paint): Art[] => {
    const around = bounds(outline)
    if (around === undefined) return []
    return [
      {
        box: around,
        ink: around,
        opacity: 1,
        props: { fills: [paint], geometry: pathGeometry(sheet, tag, outline, around, true) },
      },
    ]
  }
  const drawn =
    fade === undefined
      ? shape(boxOutline(box!), paint!)
      : fade.bands.flatMap(({ segments: band, color, opacity: share }) =>
          shape(band, { kind: "solid", color, ...(share < 1 ? { opacity: share } : {}) }),
        )
  if (drawn.length === 0) return []
  const soft = fade === undefined ? drawn : [softened(drawn, fade.deviation)]
  const open = fade !== undefined && glowsWithin(sheet, tag, gradient, segments, silhouette)
  const [only, ...more] = open ? soft : clippedAfter(sheet, soft, silhouette, tag)
  if (only === undefined) return []
  if (part !== undefined) return [{ ...only, name: part, opacity }, ...more]
  return open
    ? [{ ...only, tag: tag.name, id: tag.id, name: tag.id, opacity }]
    : grouped(tag.id, opacity, [only, ...more])
}

function layerOf(sheet: SvgSheet, { tag, part, segments, rule, fill, stroke, outline, kind, opacity }: Layer): Art[] {
  const tight = bounds(segments)
  if (tight === undefined) return []
  const points = segments.flatMap((s) => (s.kind === "close" ? [] : s.kind === "cubic" ? [s.c1, s.c2, s.to] : [s.to]))
  const filled = tight.w > 0 && tight.h > 0 ? fill?.(tight, points) : undefined
  const dashed = stroke !== undefined && stroke.style.dash !== "solid"
  const lined = stroke?.paints(tight, points, { stroked: true, dashed })
  if (filled?.paint === undefined && lined?.paint === undefined) return []
  if (
    lined?.fade !== undefined ||
    lined?.box !== undefined ||
    (stroke !== undefined && filled !== undefined && flat(filled))
  )
    return grouped(tag.id, opacity, [
      ...(filled?.paint === undefined
        ? []
        : layerOf(sheet, { tag, part: "Fill", segments, rule, fill, kind, opacity: 1 })),
      ...(lined?.paint === undefined
        ? []
        : flat(lined)
          ? layerOf(sheet, {
              tag,
              part: "Stroke",
              segments: doom.pathSegments(outline!()),
              fill: stroke!.paints,
              opacity: 1,
            })
          : layerOf(sheet, { tag, part: "Stroke", segments, stroke, outline, kind, opacity: 1 })),
    ])
  if (filled !== undefined && flat(filled))
    return flatArt(sheet, tag, part, filled, segments, rule, opacity, fill!.gradient!)
  const wound =
    rule === "evenodd" && filled?.paint?.kind === "gradient"
      ? doom.pathSegments(joined(sheet, tag, "parity", [doom.segmentsPath(segments)]))
      : segments
  return [
    {
      tag: tag.name,
      id: part === undefined ? tag.id : undefined,
      name: part ?? tag.id,
      box: tight,
      ink: grown(tight, lined?.paint === undefined ? 0 : stroke!.style.weight / 2),
      opacity,
      props: {
        ...(filled?.paint === undefined ? {} : { fills: [filled.paint] }),
        ...(lined?.paint === undefined ? {} : { strokes: [lined.paint], stroke: stroke!.style }),
        ...(kind?.radius ? { radius: kind.radius } : {}),
        geometry: kind?.geometry ?? pathGeometry(sheet, tag, wound, tight, rule === "evenodd" && wound === segments),
      },
    },
  ]
}

function plainKind(sheet: SvgSheet, tag: Tag, [a, b, c, d]: doom.Matrix, sharpened: boolean): Layer["kind"] {
  if (b !== 0 || c !== 0) return undefined
  if (tag.name === "circle" || tag.name === "ellipse") return { geometry: { kind: "ellipse" } }
  if (tag.name !== "rect") return undefined
  const [rx, ry] = radiiOf(sheet, tag)
  if (rx === 0 || ry === 0) return sharpened ? { geometry: { kind: "rect" } } : undefined
  const [across, down] = [rx * Math.abs(a), ry * Math.abs(d)]
  return Math.abs(across - down) < 0.01 ? { geometry: { kind: "rect" }, radius: across } : undefined
}

function reachesPast(ink: string, clip: string): boolean {
  const [inner, outer] = [ink, clip].map((d) => bounds(doom.pathSegments(d)))
  if (inner === undefined || outer === undefined) return false
  return (
    inner.x < outer.x - 1 ||
    inner.y < outer.y - 1 ||
    inner.x + inner.w > outer.x + outer.w + 1 ||
    inner.y + inner.h > outer.y + outer.h + 1
  )
}

function dashedArt(sheet: SvgSheet, tag: Tag, state: State, opacity: number, drawn: readonly Segment[]): Art[] {
  const { look } = state
  const line = { ...look, fill: "none", "stroke-dasharray": "none", "stroke-linecap": look["stroke-linecap"] ?? "butt" }
  const body = shapeArt(sheet, tag, { ...state, look: { ...look, stroke: "none" } }, 1)
  const lines = drawn.length === 0 ? [] : shapeArt(sheet, tag, { ...state, look: line }, 1, drawn)
  if (body.length === 0 || lines.length === 0) return grouped(tag.id, opacity, [...body, ...lines])
  const part = (name: string, arts: readonly Art[]) => arts.map((art) => ({ ...art, id: undefined, name }))
  return grouped(tag.id, opacity, [...part("Fill", body), ...part("Stroke", lines)])
}

function shapeArt(sheet: SvgSheet, tag: Tag, state: State, opacity: number, arc?: readonly Segment[]): Art[] {
  const { matrix, look, clip } = state
  if (look.visibility === "hidden" || look.visibility === "collapse" || clip === "") return []
  const outline = outlineOf(sheet, tag)
  if (outline.length === 0) return []
  const local = arc ?? outline
  const own = bounds(outline)
  if (own === undefined) {
    leave(sheet, tag, lostDot)
    return []
  }
  const [a, b, c, d] = matrix
  const area = Math.abs(a * d - b * c)
  if (area < 1e-12) return []
  const segments = mapped(local, matrix)
  const raw = measure(sheet, { ...tag, look }, "stroke-width", 1)
  const width = raw * Math.sqrt(area)
  const fill = tag.name === "line" ? undefined : paintsOf(sheet, tag, look, "fill", matrix, own)
  const paints = width > 0 ? paintsOf(sheet, tag, look, "stroke", matrix, own) : undefined
  const rule = look["fill-rule"]
  const { dash, drawn: arcs } =
    paints === undefined ? { dash: "solid" as const } : dashedStroke(sheet, tag, look, raw, local)
  if (arcs !== undefined) return dashedArt(sheet, tag, state, opacity, arcs)
  const stroke = paints && {
    paints,
    style: { weight: width, align: "center" as const, dash },
  }
  if (stroke && (a * a + b * b + c * c + d * d) / (2 * area) > 1.02) leave(sheet, tag, lostUneven)
  const whole = doom.segmentsPath(segments)
  let outlined: string | undefined
  const wide = () => (outlined ??= strokeOutline(sheet, tag, segments, width, look, matrix))
  const inside = (ink: () => string) =>
    clip === undefined || (!reachesPast(ink(), clip) && cutPath(sheet, tag, ink(), clip, { keep: "outside" }) === "")
  const inkless = stroke !== undefined && look.stroke!.includes("url(") && [own.w, own.h].includes(0)
  const join = joinOf(look)
  const mitred = join === "miter" && miterOf(sheet, tag, look) >= Math.SQRT2
  const kind = arc === undefined ? plainKind(sheet, tag, matrix, stroke === undefined || mitred) : undefined
  const broad = stroke !== undefined && dash === "solid" && width >= visibleEnd
  const ended = broad && local.some((_, i) => local[i]!.kind !== "close" && (local[i + 1]?.kind ?? "move") === "move")
  const cornered = broad && join !== "round" && kind === undefined
  const kept = (ended && ["butt", "square"].includes(look["stroke-linecap"] ?? "")) || (cornered && sharp(segments))
  const plain = !kept && !inkless
  if ((fill === undefined || inside(() => whole)) && (stroke === undefined || (plain && inside(wide)))) {
    if (ended && look["stroke-linecap"] === undefined) leave(sheet, tag, lostEnds)
    if (dash !== "solid") leave(sheet, tag, lostDash(kind === undefined || dash === "dot" ? "round" : "flat"))
    return layerOf(sheet, { tag, segments, rule, fill, stroke, outline: wide, kind, opacity })
  }
  if (dash !== "solid") leave(sheet, tag, lostDash("round"))
  const cut = (ink: string, lines = false) =>
    doom.pathSegments(clip === undefined ? ink : cutPath(sheet, tag, ink, clip, { lines }))
  const body = fill && cut(rule === "evenodd" ? joined(sheet, tag, "parity", [whole]) : whole)
  const line = stroke && (dash === "solid" ? cut(wide()) : cut(whole, true))
  const drawn = dash === "solid" ? { fill: stroke?.paints } : { stroke, outline: wide }
  const made = [
    ...(body
      ? layerOf(sheet, {
          tag,
          part: line && "Fill",
          segments: body,
          fill,
          opacity: 1,
        })
      : []),
    ...(line
      ? layerOf(sheet, {
          tag,
          part: body && "Stroke",
          segments: line,
          ...drawn,
          opacity: 1,
        })
      : []),
  ]
  return grouped(tag.id, opacity, made)
}

function grouped(id: string | undefined, opacity: number, children: readonly Art[]): Art[] {
  const [only] = children
  if (only === undefined) return []
  if (id === undefined && opacity === 1) return [...children]
  if (children.length === 1 && (id === undefined || (id === only.id && only.children === undefined)))
    return [{ ...only, opacity: only.opacity * opacity }]
  const [box, ink] = [union(children.map((each) => each.box)), union(children.map((each) => each.ink))]
  return [{ id, name: id, box, ink, opacity, children }]
}

function usedArt(sheet: SvgSheet, tag: Tag, state: State, opacity: number): Art[] {
  const kinds = ["symbol", "g", ...shapes, "use"]
  const target = referred(sheet, tag, tag.look.href, kinds, "href")
  if (state.within.length >= deepestUse)
    return sheet.at.refuse(
      "limit",
      `${tagged(tag)}: use inside use goes at most ${String(deepestUse)} deep. Point it at the shape itself.`,
    )
  if (state.within.includes(target))
    return refuse(sheet.at, tag, "It draws a part that holds this same use. Move the shared shapes into defs.")
  const shift: doom.Matrix = [1, 0, 0, 1, measure(sheet, tag, "x"), measure(sheet, tag, "y")]
  let matrix = doom.multiplyMatrix(state.matrix, shift)
  let { clip } = state
  const view = target.name === "symbol" ? viewOf(sheet.at, target, sheet.area) : undefined
  if (view !== undefined) {
    const [w, h] = [measure(sheet, tag, "width", sheet.area.w), measure(sheet, tag, "height", sheet.area.h)]
    if (!(w > 0 && h > 0)) return []
    if (target.look.overflow !== "visible") {
      const d = doom.segmentsPath(mapped(boxOutline({ x: 0, y: 0, w, h }), matrix))
      const held = clip
      clip = held === undefined ? d : step(sheet, tag, () => joined(sheet, tag, "intersect", [held, d]))
    }
    matrix = doom.multiplyMatrix(matrix, fittedView(target.look.preserveAspectRatio, view, { w, h }))
  }
  const named = {
    ...target,
    id: tag.id ?? target.id,
    name: target.name === "symbol" ? "g" : target.name,
  }
  const within = [...state.within, target]
  return grouped(undefined, opacity, artOf(sheet, named, { ...state, matrix, clip, within }))
}

function paintedArt(sheet: SvgSheet, tag: Tag, own: State, opacity: number): Art[] {
  if (tag.name === "use") return usedArt(sheet, tag, own, opacity)
  if (shapes.has(tag.name)) return step(sheet, tag, () => shapeArt(sheet, tag, own, opacity))
  const children: Art[] = []
  for (const child of tag.children) children.push(...artOf(sheet, child, own))
  return grouped(tag.id, opacity, sharedClips(children))
}

export function artOf(sheet: SvgSheet, tag: Tag, state: State): Art[] {
  if (silent.has(tag.name) || defined.has(tag.name) || tag.look.display === "none") return []
  sheet.drawn += 1
  if (sheet.drawn > doom.limits.svgElements)
    return sheet.at.refuse(
      "limit",
      `${tagged(tag)}: one draw paints at most ${doom.limits.svgElements.toLocaleString("en-US")} elements, counting each repeat. Repeat fewer parts with use.`,
    )
  const opacity = share(sheet, tag, "opacity")
  if (opacity === 0) return []
  for (const [field, [plain, note]] of Object.entries(unheld))
    if ((tag.look[field] ?? plain) !== plain) leave(sheet, tag, note)
  const matrix = doom.multiplyMatrix(state.matrix, turned(sheet, tag))
  const kept = Object.entries(tag.look).filter(([field, value]) => inherited.has(field) && value !== "inherit")
  const look = { ...state.look, ...Object.fromEntries(kept) }
  const clip = step(sheet, tag, () => clipOf(sheet, tag, matrix, state.clip))
  const filter = filterOf(sheet, tag)
  if (filter === undefined) return paintedArt(sheet, tag, { ...state, matrix, look, clip }, opacity)
  if (clip === "") return []
  const sharp = paintedArt(sheet, tag, { ...state, matrix, look, clip: undefined }, opacity)
  return step(sheet, tag, () => [...clippedAfter(sheet, filtered(sheet, sharp, filter, matrix), clip)])
}
