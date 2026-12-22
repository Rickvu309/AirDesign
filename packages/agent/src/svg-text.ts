import { quote } from "@airdesign/taste"
import { resolveFont, verticalMetrics } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"

import { named, refuse, skip, weightScale, type Layer, type Scope } from "./svg-layers.js"
import { fraction, paintsOf } from "./svg-paint.js"
import { applied, lengthOf, styleOf, type Element, type Style } from "./svg-read.js"

type Anchor = "start" | "middle" | "end"
type Vertical = { readonly ascent: number; readonly descent: number; readonly xHeight: number }

type Look = {
  readonly font: string | undefined
  readonly vertical: Vertical
  readonly bold: boolean
  readonly italic: boolean
  readonly underline: boolean
  readonly strike: boolean
  readonly size: number
  readonly tracking: number
  readonly color: doom.Color | undefined
  readonly alpha: number
}
type Run = { text: string; readonly look: Look }
type Line = {
  readonly x: number
  readonly y: number
  readonly anchor: Anchor
  readonly baseline: string
  runs: Run[]
}
type Computed = {
  readonly size: number
  readonly weight: number
  readonly preserve: boolean
  readonly fade: number
}

const generic = new Set([
  "serif",
  "sans-serif",
  "monospace",
  "cursive",
  "fantasy",
  "system-ui",
  "ui-serif",
  "ui-sans-serif",
  "ui-monospace",
  "ui-rounded",
  "emoji",
  "math",
  "fangsong",
  "-apple-system",
  "blinkmacsystemfont",
])

const themeStandIn = "Inter"
const singleLine = 1.2
const roomFactor = 1.25
const narrowest = 0.6
const anchorShare: Readonly<Record<Anchor, number>> = { start: 0, middle: 0.5, end: 1 }
const aligns: Readonly<Record<Anchor, "left" | "center" | "right">> = { start: "left", middle: "center", end: "right" }

const baselines: Readonly<Record<string, (above: number, below: number, xHeight: number) => number>> = {
  auto: () => 0,
  alphabetic: () => 0,
  middle: (_above, _below, xHeight) => xHeight / 2,
  central: (above, below) => (above - below) / 2,
  hanging: (above) => above * 0.8,
  mathematical: (above) => above / 2,
  "text-before-edge": (above) => above,
  "text-after-edge": (_above, below) => -below,
  ideographic: (_above, below) => -below,
}

const hundredths = (value: number) => Math.round(value * 100) / 100
const clamp = (value: number, { min, max }: { readonly min: number; readonly max: number }) =>
  Math.min(max, Math.max(min, value))
const near = (a: number, b: number, k: number) => Math.abs(a - b) * k <= 0.01

function verticalOf(family: string | undefined): Vertical {
  const { ascent = 1, descent = 0.25, xHeight = 0.5 } = verticalMetrics(family ?? themeStandIn) ?? {}
  return { ascent, descent, xHeight }
}

function faceOf(list: string | undefined, scope: Scope): { family: string; weight?: number } | undefined {
  const names = (list ?? "")
    .split(",")
    .map((name) =>
      name
        .trim()
        .replace(/^(['"])(.*)\1$/, "$2")
        .trim(),
    )
    .filter((name) => name !== "")
  for (const name of names) {
    if (generic.has(name.toLowerCase())) continue
    const family = resolveFont(name)?.family
    if (family === undefined) continue
    if (family.toLowerCase() === name.toLowerCase() || doom.familyOf(name) === name) return { family }
    return { family, weight: doom.paintedFace(name, 400, undefined).weight }
  }
  const unknown = names.find((name) => !generic.has(name.toLowerCase()))
  if (unknown === undefined) return undefined
  return refuse(
    `${quote(unknown)} in ${scope.at} is not in AirDesign's font catalog, so nothing landed. Name a family the catalog holds, such as Inter, Montserrat, Lora or Playfair Display.`,
  )
}

function weightOf(raw: string | undefined, parent: number): number | undefined {
  const value = raw?.trim().toLowerCase()
  if (value === undefined || value === "normal") return 400
  if (value === "bold") return 700
  if (value === "bolder") return parent < 350 ? 400 : parent < 550 ? 700 : 900
  if (value === "lighter") return parent < 550 ? 100 : parent < 750 ? 400 : 700
  const number = Number(value)
  return value !== "" && number >= 1 && number <= 1000 ? number : undefined
}

function computedOf(
  style: Style,
  parentStyle: Style,
  parent: Computed,
  element: Element,
  scope: Scope,
  fade: number,
): Computed {
  const rawSize = style["font-size"]
  const size = rawSize === parentStyle["font-size"] ? parent.size : lengthOf(rawSize, parent.size, parent.size)
  if (size === undefined || size <= 0) skip(scope, `font-size ${quote(rawSize ?? "")} is not a size this import reads.`)
  const rawWeight = style["font-weight"]
  const weight = rawWeight === parentStyle["font-weight"] ? parent.weight : weightOf(rawWeight, parent.weight)
  if (weight === undefined) skip(scope, `font-weight ${quote(rawWeight ?? "")} is not a weight this import reads.`)
  const space = element.attrs["xml:space"]
  return {
    size: size === undefined || size <= 0 ? parent.size : size,
    weight: weight ?? parent.weight,
    preserve: space === undefined ? parent.preserve : space === "preserve",
    fade: parent.fade * fade,
  }
}

function inkOf(style: Style, scope: Scope, fade: number): { color: doom.Color | undefined; alpha: number } | "none" {
  const fill = style.fill ?? "black"
  if (/^\s*(none|transparent)\s*$/i.test(fill)) return "none"
  const box = { x: 0, y: 0, w: 0, h: 0 }
  const [paint] = paintsOf({ ...style, fill }, "fill", {
    ids: scope.doc.ids,
    sheet: scope.doc.sheet,
    viewport: scope.doc.viewport,
    skip: (note) => skip(scope, note),
    bounds: box,
    matrix: scope.matrix,
    placed: { box, rotation: 0 },
  })
  const alpha = (paint === undefined ? fraction(style["fill-opacity"]) : (paint.opacity ?? 1)) * fade
  if (paint?.kind === "solid") return { color: paint.color, alpha }
  if (paint?.kind === "gradient") {
    skip(scope, "A gradient fill on text draws as its first stop color.")
    return { color: paint.stops[0]?.color, alpha }
  }
  return { color: undefined, alpha }
}

function lookOf(style: Style, computed: Computed, scope: Scope, k: number): Look | undefined {
  const ink = inkOf(style, scope, computed.fade)
  if (ink === "none") {
    skip(scope, "Text with fill none is left out.")
    return undefined
  }
  const face = faceOf(style["font-family"], scope)
  const asked = face?.weight !== undefined && computed.weight === 400 ? face.weight : computed.weight
  const weight = Math.min(900, Math.max(100, Math.round(asked / 100) * 100))
  const stored = face === undefined ? { bold: weight >= 600 } : doom.storedFace(face.family, weight)
  if (face === undefined && weight !== 400 && weight !== 700)
    skip(
      scope,
      `font-weight ${String(asked)} draws ${stored.bold ? "bold" : "regular"} in the deck's theme font. Name a catalog family to keep it.`,
    )
  const decoration = style["text-decoration"] ?? ""
  if (decoration.includes("overline")) skip(scope, "text-decoration overline is not drawn.")
  const spacing = style["letter-spacing"]
  const tracking = spacing === undefined || spacing === "normal" ? 0 : lengthOf(spacing, computed.size, computed.size)
  if (tracking === undefined) skip(scope, `letter-spacing ${quote(spacing ?? "")} is not a length this import reads.`)
  return {
    font: "font" in stored ? stored.font : undefined,
    vertical: verticalOf(face?.family),
    bold: stored.bold,
    italic: /^\s*(italic|oblique)/.test(style["font-style"] ?? ""),
    underline: decoration.includes("underline"),
    strike: decoration.includes("line-through"),
    size: hundredths(clamp(computed.size * k, doom.textLimits.size)),
    tracking: hundredths(clamp((tracking ?? 0) * k, doom.textLimits.tracking)),
    color: ink.color,
    alpha: ink.alpha,
  }
}

const spanOf = (look: Look, end: number): doom.Span => ({
  end,
  ...(look.font === undefined ? {} : { font: look.font }),
  bold: look.bold,
  ...(look.italic ? { italic: true } : {}),
  ...(look.underline ? { underline: true } : {}),
  ...(look.strike ? { strike: true } : {}),
  size: look.size,
  tracking: look.tracking,
  ...(look.color === undefined ? {} : { color: look.color }),
})

const lookValue = (look: Look) => [spanOf(look, 0), look.alpha]

function linesOf(element: Element, scope: Scope, k: number): readonly Line[] {
  const { w: vw, h: vh } = scope.doc.viewport
  const lines: Line[] = []
  let line: Line | undefined
  let penY = 0
  let space = true
  const position = (target: Element, name: "x" | "y" | "dx" | "dy", size: number) => {
    const parts = (target.attrs[name] ?? "").trim().split(/[\s,]+/)
    if (parts.length > 1) skip(scope, `${name} lists one position per letter; the text keeps only the first.`)
    return lengthOf(parts[0] === "" ? undefined : parts[0], name.endsWith("x") ? vw : vh, size)
  }
  const start = (x: number, y: number, style: Style) => {
    const anchor = style["text-anchor"]
    const baseline = style["dominant-baseline"] ?? "auto"
    if (!(baseline in baselines)) skip(scope, `dominant-baseline ${quote(baseline)} draws on the alphabetic baseline.`)
    line = {
      x,
      y,
      anchor: anchor === "middle" || anchor === "end" ? anchor : "start",
      baseline: baseline in baselines ? baseline : "auto",
      runs: [],
    }
    lines.push(line)
    penY = y
    space = true
  }
  const write = (raw: string, look: Look | undefined, preserve: boolean) => {
    let text = preserve ? raw.replace(/[\t\n\r]/g, " ") : raw.replace(/[ \t\n\r]+/g, " ")
    if (!preserve && space && text.startsWith(" ")) text = text.slice(1)
    if (text === "" || look === undefined || line === undefined) return
    space = text.endsWith(" ")
    const last = line.runs.at(-1)
    if (last !== undefined && doom.sameValue(lookValue(last.look), lookValue(look))) last.text += text
    else line.runs.push({ text, look })
  }
  const visit = (target: Element, style: Style, computed: Computed) => {
    const look = target.children.some((child) => typeof child === "string")
      ? lookOf(style, computed, scope, k)
      : undefined
    for (const child of target.children) {
      if (typeof child === "string") {
        write(child, look, computed.preserve)
        continue
      }
      if (child.name !== "tspan" && child.name !== "a") {
        if (child.name !== "title" && child.name !== "desc")
          skip(scope, `The ${quote(child.name)} element inside text is not drawn, so its letters are left out.`)
        continue
      }
      const own = styleOf(child, style, scope.doc.sheet(child))
      if (own.display === "none") continue
      const inner = computedOf(own, style, computed, child, scope, fraction(own.opacity))
      const [x, y, dx, dy] = (["x", "y", "dx", "dy"] as const).map((name) => position(child, name, inner.size))
      if (x !== undefined || y !== undefined) {
        if (x === undefined && line !== undefined && line.runs.length > 0)
          skip(scope, "A <tspan> with y but no x starts a new line at the line's x.")
        start((x ?? line?.x ?? 0) + (dx ?? 0), (y ?? penY) + (dy ?? 0), own)
      } else if ((dx ?? 0) !== 0 || (dy ?? 0) !== 0) {
        skip(scope, "dx and dy inside a line are not drawn, so those letters stay on the line.")
        penY += dy ?? 0
      }
      visit(child, own, inner)
    }
  }
  const computed = computedOf(scope.style, {}, { size: 16, weight: 400, preserve: false, fade: 1 }, element, scope, 1)
  const [x, y, dx, dy] = (["x", "y", "dx", "dy"] as const).map((name) => position(element, name, computed.size))
  start((x ?? 0) + (dx ?? 0), (y ?? 0) + (dy ?? 0), scope.style)
  visit(element, scope.style, computed)
  for (const each of lines) {
    const last = each.runs.at(-1)
    if (last !== undefined && !computed.preserve) last.text = last.text.replace(/ +$/, "")
    each.runs = each.runs.filter((run) => run.text !== "")
  }
  return lines.filter((each) => each.runs.length > 0)
}

const tallest = (line: Line) => Math.max(...line.runs.map((run) => run.look.size))

const boxesOf = (line: Line) =>
  line.runs.map(({ look }) => ({ size: look.size, ascent: look.vertical.ascent, descent: look.vertical.descent }))

const lineOf = (line: Line) => [
  line.anchor,
  line.baseline,
  line.runs[0]!.look.size,
  line.runs[0]!.look.vertical,
  boxesOf(line),
]

function grouped(lines: readonly Line[], k: number): readonly (readonly Line[])[] {
  const groups: Line[][] = []
  for (const line of lines) {
    const group = groups.at(-1)
    const last = group?.at(-1)
    const gap = last === undefined ? 0 : line.y - last.y
    const step = group !== undefined && group.length > 1 ? group[1]!.y - group[0]!.y : gap
    const scale = last === undefined ? 0 : (gap * k) / tallest(last)
    const joins =
      last !== undefined &&
      near(line.x, last.x, k) &&
      doom.sameValue(lineOf(line), lineOf(last)) &&
      gap > 0 &&
      near(gap, step, k) &&
      scale >= doom.textLimits.lineHeight.min &&
      scale <= doom.textLimits.lineHeight.max
    if (joins) group!.push(line)
    else groups.push([line])
  }
  return groups
}

const roomOf = (line: Line) =>
  line.runs.reduce(
    (total, { text, look }) =>
      total +
      [...text].reduce((sum, char) => sum + Math.max(narrowest, doom.estimateAdvance(char)) * look.size, 0) +
      [...text].length * Math.max(0, look.tracking),
    0,
  )

function layerOf(element: Element, scope: Scope, lines: readonly Line[], k: number, rotation: number): Layer {
  const [first] = lines as readonly [Line, ...Line[]]
  const size = tallest(first)
  const lineHeight = lines.length > 1 ? ((lines[1]!.y - first.y) * k) / size : singleLine
  const height = size * lineHeight
  const lead = first.runs[0]!.look
  const above = Math.round(lead.vertical.ascent * lead.size)
  const below = Math.round(lead.vertical.descent * lead.size)
  const shift = baselines[first.baseline]!(above, below, lead.vertical.xHeight * lead.size)
  const top = shift - doom.lineBaseline(boxesOf(first), height)
  const hugs = first.anchor === "start" && rotation === 0
  const w = Math.ceil(Math.max(...lines.map(roomOf)) * roomFactor)
  const h = height * lines.length
  const center = applied(scope.matrix, {
    x: first.x + (w / 2 - anchorShare[first.anchor] * w) / k,
    y: first.y + (top + h / 2) / k,
  })
  const runs = lines.flatMap((line, index) =>
    line.runs.map((run, at) => ({
      ...run,
      text: run.text + (at === line.runs.length - 1 && index < lines.length - 1 ? "\n" : ""),
    })),
  )
  const spans: doom.Span[] = []
  let end = 0
  let before: unknown
  for (const run of runs) {
    end += run.text.length
    const value = lookValue(run.look)
    if (doom.sameValue(value, before)) spans.pop()
    spans.push(spanOf(run.look, end))
    before = value
  }
  if (new Set(runs.map((run) => run.look.alpha)).size > 1)
    skip(scope, "Letters with different opacities draw at the first one's opacity.")
  const opacity = fraction(scope.style.opacity) * lead.alpha
  return {
    type: "shape",
    ...named(element),
    props: {
      box: { x: center.x - w / 2, y: center.y - h / 2, w, h, rotation, flipH: false, flipV: false },
      geometry: { kind: "rect" },
      fills: [],
      strokes: [],
      text: {
        chars: runs.map((run) => run.text).join(""),
        spans,
        paras: lines.map(() => ({ align: aligns[first.anchor], lineHeight })),
        style: "body",
        resize: hugs ? "widthAndHeight" : "height",
        alignV: "top",
        ...(hugs ? {} : { wrap: "none" as const }),
      },
      ...(opacity < 1 ? { opacity: Math.max(0, opacity) } : {}),
    },
  }
}

export function textLayers(element: Element, scope: Scope): readonly Layer[] {
  const m = scope.matrix
  const sx = Math.hypot(m[0], m[1])
  const sy = Math.hypot(m[2], m[3])
  if (Math.abs(m[0] * m[2] + m[1] * m[3]) > 1e-6 * sx * sy) skip(scope, "Skewed text is drawn upright.")
  else if (Math.abs(sx - sy) > 1e-6 * Math.max(sx, sy)) skip(scope, "Text scaled unevenly draws at one even scale.")
  if (m[0] * m[3] - m[1] * m[2] < 0) skip(scope, "Mirrored text draws unmirrored.")
  const stroke = scope.style.stroke
  if (stroke !== undefined && stroke !== "none") skip(scope, "Text outlines (stroke) are not drawn.")
  for (const unread of ["textLength", "writing-mode", "baseline-shift"])
    if (element.attrs[unread] !== undefined || scope.style[unread] !== undefined)
      skip(scope, `${unread} on text is not drawn.`)
  const k = weightScale(m)
  const turn = (Math.atan2(m[1], m[0]) * 180) / Math.PI
  const rotation = Math.abs(turn) < 1e-9 ? 0 : Math.round(turn * 1e6) / 1e6
  if (!(k > 0)) return []
  return grouped(linesOf(element, scope, k), k).map((lines) => layerOf(element, scope, lines, k, rotation))
}
