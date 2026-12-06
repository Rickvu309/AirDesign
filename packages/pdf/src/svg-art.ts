import type * as doom from "@airdesign/doom"
import { Content, type Matrix, num } from "./content.js"
import { pathOps } from "./svg-path.js"

export type SvgNode = readonly [string, Readonly<Record<string, unknown>>, (readonly SvgNode[])?]

export type SvgArt = {
  readonly viewBox: string
  readonly nodes: readonly SvgNode[]
  readonly root?: Readonly<Record<string, unknown>>
  readonly stretch?: boolean
}

type Style = Readonly<Record<string, string>>

const inherited = [
  "fill",
  "fillRule",
  "fillOpacity",
  "stroke",
  "strokeWidth",
  "strokeOpacity",
  "strokeLinecap",
  "strokeLinejoin",
  "strokeMiterlimit",
  "strokeDasharray",
  "strokeDashoffset",
  "clipRule",
  "color",
  "visibility",
] as const

const unpainted = new Set([
  "defs",
  "clipPath",
  "mask",
  "linearGradient",
  "radialGradient",
  "stop",
  "title",
  "desc",
  "metadata",
])
const containers = new Set(["g", "svg", "a", "switch"])

type Scene = {
  readonly ids: ReadonlyMap<string, SvgNode>
  readonly area: { readonly w: number; readonly h: number }
}

const kappa = 0.5522847498
const identity: Matrix = [1, 0, 0, 1, 0, 0]

const multiply = ([a, b, c, d, e, f]: Matrix, [g, h, i, j, k, l]: Matrix): Matrix => [
  a * g + c * h,
  b * g + d * h,
  a * i + c * j,
  b * i + d * j,
  a * k + c * l + e,
  b * k + d * l + f,
]

const text = (value: unknown): string | undefined =>
  typeof value === "string" ? value : typeof value === "number" ? String(value) : undefined

const number = (value: unknown, fallback = 0): number => {
  const parsed = Number.parseFloat(text(value) ?? "")
  return Number.isFinite(parsed) ? parsed : fallback
}

const fraction = (value: unknown, fallback: number): number => {
  const raw = text(value)
  if (raw === undefined) return fallback
  return raw.trim().endsWith("%") ? number(raw) / 100 : number(raw, fallback)
}

export function parseTransform(value: unknown): Matrix {
  let matrix = identity
  for (const [, name, args] of (text(value) ?? "").matchAll(/(\w+)\s*\(([^)]*)\)/g)) {
    const v = (args ?? "")
      .split(/[\s,]+/)
      .filter((part) => part !== "")
      .map(Number)
    const [a = 0, b, c, d = 0, e = 0, f = 0] = v
    const step: Matrix =
      name === "matrix"
        ? [a, b ?? 0, c ?? 0, d, e, f]
        : name === "translate"
          ? [1, 0, 0, 1, a, b ?? 0]
          : name === "scale"
            ? [a, 0, 0, b ?? a, 0, 0]
            : name === "rotate"
              ? (() => {
                  const t = (a * Math.PI) / 180
                  const [cx, cy] = [b ?? 0, c ?? 0]
                  const turn: Matrix = [Math.cos(t), Math.sin(t), -Math.sin(t), Math.cos(t), 0, 0]
                  return multiply(multiply([1, 0, 0, 1, cx, cy], turn), [1, 0, 0, 1, -cx, -cy])
                })()
              : name === "skewX"
                ? [1, 0, Math.tan((a * Math.PI) / 180), 1, 0, 0]
                : name === "skewY"
                  ? [1, Math.tan((a * Math.PI) / 180), 0, 1, 0, 0]
                  : identity
    matrix = multiply(matrix, step)
  }
  return matrix
}

const named: Readonly<Record<string, doom.Hex>> = {
  black: "#000000",
  white: "#ffffff",
  red: "#ff0000",
  green: "#008000",
  blue: "#0000ff",
  gray: "#808080",
  grey: "#808080",
  yellow: "#ffff00",
  orange: "#ffa500",
  silver: "#c0c0c0",
}

type Ink =
  | { readonly kind: "none" }
  | { readonly kind: "color"; readonly hex: doom.Hex; readonly alpha: number }
  | { readonly kind: "url"; readonly id: string }

export function parseColor(raw: string | undefined, current: string | undefined): Ink {
  const value = (raw ?? "").trim()
  if (value === "" || value === "none" || value === "transparent") return { kind: "none" }
  const url = /^url\(\s*['"]?#([^'")]+)['"]?\s*\)/.exec(value)
  if (url !== null) return { kind: "url", id: url[1]! }
  if (value === "currentColor")
    return current === undefined || current === "currentColor"
      ? parseColor("black", undefined)
      : parseColor(current, undefined)
  const hex = /^#([0-9a-f]{3,8})$/i.exec(value)?.[1]
  if (hex !== undefined) {
    const long = hex.length <= 4 ? [...hex].map((digit) => digit + digit).join("") : hex
    const alpha = long.length === 8 ? Number.parseInt(long.slice(6), 16) / 255 : 1
    return { kind: "color", hex: `#${long.slice(0, 6).toLowerCase()}`, alpha }
  }
  const rgb = /^rgba?\(([^)]*)\)/i.exec(value)?.[1]
  if (rgb !== undefined) {
    const parts = rgb.split(/[\s,/]+/).filter((part) => part !== "")
    const channel = (part = "0") =>
      Math.max(0, Math.min(255, Math.round(part.endsWith("%") ? (number(part) * 255) / 100 : number(part))))
    const hexText = parts
      .slice(0, 3)
      .map((part) => channel(part).toString(16).padStart(2, "0"))
      .join("")
    return { kind: "color", hex: `#${hexText}`, alpha: parts[3] === undefined ? 1 : fraction(parts[3], 1) }
  }
  const known = named[value.toLowerCase()]
  return known === undefined ? { kind: "none" } : { kind: "color", hex: known, alpha: 1 }
}

export function ellipseOps(cx: number, cy: number, rx: number, ry: number): string {
  const [kx, ky] = [rx * kappa, ry * kappa]
  const c = (...values: number[]) => `${values.map(num).join(" ")} c`
  return [
    `${num(cx + rx)} ${num(cy)} m`,
    c(cx + rx, cy + ky, cx + kx, cy + ry, cx, cy + ry),
    c(cx - kx, cy + ry, cx - rx, cy + ky, cx - rx, cy),
    c(cx - rx, cy - ky, cx - kx, cy - ry, cx, cy - ry),
    c(cx + kx, cy - ry, cx + rx, cy - ky, cx + rx, cy),
    "h",
  ].join(" ")
}

function rectOps(attributes: SvgNode[1]): string | null {
  const [x, y, w, h] = ["x", "y", "width", "height"].map((name) => number(attributes[name]))
  if (!(w! > 0 && h! > 0)) return null
  const rxRaw = attributes["rx"] ?? attributes["ry"]
  const ryRaw = attributes["ry"] ?? attributes["rx"]
  const rx = Math.min(number(rxRaw), w! / 2)
  const ry = Math.min(number(ryRaw), h! / 2)
  if (rx <= 0 || ry <= 0) return `${num(x!)} ${num(y!)} ${num(w!)} ${num(h!)} re`
  const [kx, ky] = [rx * (1 - kappa), ry * (1 - kappa)]
  const [r, b] = [x! + w!, y! + h!]
  const c = (...values: number[]) => `${values.map(num).join(" ")} c`
  const l = (px: number, py: number) => `${num(px)} ${num(py)} l`
  return [
    `${num(x! + rx)} ${num(y!)} m`,
    l(r - rx, y!),
    c(r - kx, y!, r, y! + ky, r, y! + ry),
    l(r, b - ry),
    c(r, b - ky, r - kx, b, r - rx, b),
    l(x! + rx, b),
    c(x! + kx, b, x!, b - ky, x!, b - ry),
    l(x!, y! + ry),
    c(x!, y! + ky, x! + kx, y!, x! + rx, y!),
    "h",
  ].join(" ")
}

function pointsOps(raw: unknown, close: boolean): string | null {
  const values = (text(raw) ?? "")
    .split(/[\s,]+/)
    .filter((part) => part !== "")
    .map(Number)
  if (values.length < 4) return null
  const ops: string[] = []
  for (let at = 0; at + 1 < values.length; at += 2)
    ops.push(`${num(values[at]!)} ${num(values[at + 1]!)} ${at === 0 ? "m" : "l"}`)
  if (close) ops.push("h")
  return ops.join(" ")
}

export function shapeOps([tag, attributes]: SvgNode): string | null {
  switch (tag) {
    case "path": {
      const d = text(attributes["d"])
      return d === undefined || d.trim() === "" ? null : pathOps(d)
    }
    case "rect":
      return rectOps(attributes)
    case "circle": {
      const r = number(attributes["r"])
      return r > 0 ? ellipseOps(number(attributes["cx"]), number(attributes["cy"]), r, r) : null
    }
    case "ellipse": {
      const [rx, ry] = [number(attributes["rx"]), number(attributes["ry"])]
      return rx > 0 && ry > 0 ? ellipseOps(number(attributes["cx"]), number(attributes["cy"]), rx, ry) : null
    }
    case "line": {
      const [x1, y1, x2, y2] = ["x1", "y1", "x2", "y2"].map((name) => num(number(attributes[name])))
      return `${x1!} ${y1!} m ${x2!} ${y2!} l`
    }
    case "polyline":
      return pointsOps(attributes["points"], false)
    case "polygon":
      return pointsOps(attributes["points"], true)
    default:
      return null
  }
}

export function mapOps(ops: string, [a, b, c, d, e, f]: Matrix): string {
  if (a === 1 && b === 0 && c === 0 && d === 1 && e === 0 && f === 0) return ops
  const out: string[] = []
  let values: number[] = []
  for (const part of ops.split(" ")) {
    if (part === "") continue
    if (/^[a-zA-Z*]+$/.test(part)) {
      for (let at = 0; at + 1 < values.length; at += 2) {
        const [x, y] = [values[at]!, values[at + 1]!]
        out.push(num(a * x + c * y + e), num(b * x + d * y + f))
      }
      if (part === "re") {
        const [x, y, w, h] = values as [number, number, number, number]
        out.length -= 4
        out.push(
          mapOps(
            `${num(x)} ${num(y)} m ${num(x + w)} ${num(y)} l ${num(x + w)} ${num(y + h)} l ${num(x)} ${num(y + h)} l h`,
            [a, b, c, d, e, f],
          ),
        )
      } else out.push(part)
      values = []
    } else values.push(Number(part))
  }
  return out.join(" ")
}

function boundsOf(ops: string): { x: number; y: number; w: number; h: number } {
  const xs: number[] = []
  const ys: number[] = []
  let values: number[] = []
  for (const part of ops.split(" ")) {
    if (/^[a-zA-Z*]+$/.test(part)) {
      if (part === "re") {
        const [x = 0, y = 0, w = 0, h = 0] = values
        xs.push(x, x + w)
        ys.push(y, y + h)
      } else
        for (let at = 0; at + 1 < values.length; at += 2) {
          xs.push(values[at]!)
          ys.push(values[at + 1]!)
        }
      values = []
    } else values.push(Number(part))
  }
  if (xs.length === 0) return { x: 0, y: 0, w: 0, h: 0 }
  const [x, y] = [Math.min(...xs), Math.min(...ys)]
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}

const urlOf = (value: unknown) => /^url\(\s*['"]?#([^'")]+)['"]?\s*\)/.exec(text(value) ?? "")?.[1]

type Stop = { readonly at: number; readonly hex: doom.Hex; readonly alpha: number }

function gradientOf(scene: Scene, id: string, style: Style) {
  const chain: SvgNode[] = []
  let at = scene.ids.get(id)
  while (at !== undefined && !chain.includes(at) && (at[0] === "linearGradient" || at[0] === "radialGradient")) {
    chain.push(at)
    const next = text(at[1]["href"])
    at = next?.startsWith("#") ? scene.ids.get(next.slice(1)) : undefined
  }
  const own = chain[0]
  if (own === undefined) return undefined
  const attributes = Object.assign({}, ...chain.toReversed().map((node) => node[1])) as SvgNode[1]
  const stopNodes = chain.find((node) => (node[2] ?? []).some((child) => child[0] === "stop"))?.[2] ?? []
  let floor = 0
  const stops: Stop[] = stopNodes
    .filter((child) => child[0] === "stop")
    .map(([, stop]) => {
      const color = parseColor(text(stop["stopColor"]) ?? "black", style["color"])
      floor = Math.max(floor, Math.min(1, Math.max(0, fraction(stop["offset"], 0))))
      const solid = color.kind === "color" ? color : { hex: "#000000" as const, alpha: color.kind === "none" ? 0 : 1 }
      return { at: floor, hex: solid.hex, alpha: solid.alpha * fraction(stop["stopOpacity"], 1) }
    })
  return { radial: own[0] === "radialGradient", attributes, stops }
}

const channels = (hex: doom.Hex) =>
  [1, 3, 5].map((at) => num(Number.parseInt(hex.slice(at, at + 2), 16) / 255)).join(" ")

function stitched(stops: readonly Stop[], value: (stop: Stop) => string): string {
  const padded = [
    ...(stops[0]!.at > 0 ? [{ ...stops[0]!, at: 0 }] : []),
    ...stops,
    ...(stops.at(-1)!.at < 1 ? [{ ...stops.at(-1)!, at: 1 }] : []),
  ]
  const pieces = padded
    .slice(1)
    .map((stop, at) => `<< /FunctionType 2 /Domain [0 1] /C0 [${value(padded[at]!)}] /C1 [${value(stop)}] /N 1 >>`)
  if (pieces.length === 1) return pieces[0]!
  const bounds = padded.slice(1, -1).map((stop) => num(stop.at))
  return `<< /FunctionType 3 /Domain [0 1] /Functions [${pieces.join(" ")}] /Bounds [${bounds.join(" ")}] /Encode [${pieces.map(() => "0 1").join(" ")}] >>`
}

function paintGradient(
  content: Content,
  scene: Scene,
  ops: string,
  rule: string,
  id: string,
  style: Style,
  alpha: number,
): void {
  const gradient = gradientOf(scene, id, style)
  if (gradient === undefined || gradient.stops.length === 0) return
  const { radial, attributes, stops } = gradient
  if (stops.length === 1) {
    const [only] = stops
    content.saved(() =>
      content
        .alpha(alpha * only!.alpha)
        .fillColor(only!.hex)
        .op(`${ops} f${rule}`),
    )
    return
  }
  const user = text(attributes["gradientUnits"]) === "userSpaceOnUse"
  const bounds = boundsOf(ops)
  if (!user && (bounds.w === 0 || bounds.h === 0)) return
  const length = (name: string, fallback: number, side: number) => {
    const raw = text(attributes[name])
    if (raw === undefined) return user ? fallback * side : fallback
    return raw.trim().endsWith("%") ? (number(raw) / 100) * (user ? side : 1) : number(raw)
  }
  const { w: vw, h: vh } = scene.area
  const coords = radial
    ? (() => {
        const [cx, cy, r] = [
          length("cx", 0.5, vw),
          length("cy", 0.5, vh),
          length("r", 0.5, Math.hypot(vw, vh) / Math.SQRT2),
        ]
        const [fx, fy] = [
          text(attributes["fx"]) === undefined ? cx : length("fx", 0.5, vw),
          text(attributes["fy"]) === undefined ? cy : length("fy", 0.5, vh),
        ]
        return [fx, fy, 0, cx, cy, r]
      })()
    : [length("x1", 0, vw), length("y1", 0, vh), length("x2", 1, vw), length("y2", 0, vh)]
  const objects = content.resources.objects
  const shading = (space: string, fn: string) => {
    const ref = objects.ref()
    objects.put(
      ref,
      `<< /ShadingType ${radial ? "3" : "2"} /ColorSpace /${space} /Coords [${coords.map(num).join(" ")}] /Function ${fn} /Extend [true true] >>`,
    )
    return content.resources.shading(ref)
  }
  const colors = shading(
    "DeviceRGB",
    stitched(stops, (stop) => channels(stop.hex)),
  )
  const fades = stops.some((stop) => stop.alpha < 1)
  content.saved(() => {
    content.op(`${ops} W${rule} n`)
    if (!user) content.transform([bounds.w, 0, 0, bounds.h, bounds.x, bounds.y])
    content.transform(parseTransform(attributes["gradientTransform"]))
    if (fades) {
      const mask = new Content(content.resources).op(
        `${shading(
          "DeviceGray",
          stitched(stops, (stop) => num(stop.alpha)),
        )} sh`,
      )
      content.op(`${content.resources.softMask("Luminosity", mask)} gs`)
    }
    content.alpha(alpha).op(`${colors} sh`)
  })
}

const dash = (style: Style, scale: number): string => {
  const raw = style["strokeDasharray"]
  const values =
    raw === undefined || raw === "none"
      ? []
      : raw
          .split(/[\s,]+/)
          .filter((part) => part !== "")
          .map(Number)
  const list =
    values.some((value) => !Number.isFinite(value) || value < 0) || values.every((value) => value === 0) ? [] : values
  const doubled = list.length % 2 === 1 ? [...list, ...list] : list
  return `[${doubled.map((value) => num(value * scale)).join(" ")}] ${num(number(style["strokeDashoffset"]) * scale)} d`
}

function paintShape(content: Content, scene: Scene, ops: string, style: Style, opacity: number): void {
  const fill = parseColor(style["fill"] ?? "black", style["color"])
  const rule = style["fillRule"] === "evenodd" ? "*" : ""
  const fillAlpha = opacity * fraction(style["fillOpacity"], 1)
  if (fill.kind === "url") paintGradient(content, scene, ops, rule, fill.id, style, fillAlpha)
  else if (fill.kind === "color")
    content.saved(() =>
      content
        .alpha(fillAlpha * fill.alpha)
        .fillColor(fill.hex)
        .op(`${ops} f${rule}`),
    )
  const strokeInk = parseColor(style["stroke"], style["color"])
  const stroke =
    strokeInk.kind === "url"
      ? (() => {
          const first = gradientOf(scene, strokeInk.id, style)?.stops[0]
          return first === undefined ? undefined : { hex: first.hex, alpha: first.alpha }
        })()
      : strokeInk.kind === "color"
        ? strokeInk
        : undefined
  const width = fraction(style["strokeWidth"], 1)
  if (stroke === undefined || width <= 0) return
  const cap = { butt: 0, round: 1, square: 2 }[style["strokeLinecap"] ?? "butt"] ?? 0
  const join = { miter: 0, round: 1, bevel: 2 }[style["strokeLinejoin"] ?? "miter"] ?? 0
  content.saved(() =>
    content
      .alpha(1, opacity * fraction(style["strokeOpacity"], 1) * stroke.alpha)
      .strokeColor(stroke.hex)
      .op(
        `${num(width)} w ${String(cap)} J ${String(join)} j ${num(number(style["strokeMiterlimit"], 4))} M ${dash(style, 1)}`,
      )
      .op(`${ops} S`),
  )
}

function styleOf(parent: Style, attributes: SvgNode[1]): Style {
  const out: Record<string, string> = { ...parent }
  for (const name of inherited) {
    const value = text(attributes[name])
    if (value !== undefined && value !== "inherit") out[name] = value
  }
  return out
}

function clipOf(scene: Scene, id: string): string | undefined {
  const clip = scene.ids.get(id)
  if (clip?.[0] !== "clipPath") return undefined
  const outer = parseTransform(clip[1]["transform"])
  let evenodd = false
  const ops: string[] = []
  const visit = (node: SvgNode, matrix: Matrix) => {
    const [tag, attributes] = node
    const here = multiply(matrix, parseTransform(attributes["transform"]))
    if (tag === "use") {
      const target = scene.ids.get(text(attributes["href"])?.slice(1) ?? "")
      if (target !== undefined)
        visit(target, multiply(here, [1, 0, 0, 1, number(attributes["x"]), number(attributes["y"])]))
      return
    }
    if (tag === "g") {
      for (const child of node[2] ?? []) visit(child, here)
      return
    }
    const shape = shapeOps(node)
    if (shape === null) return
    if (text(attributes["clipRule"]) === "evenodd") evenodd = true
    ops.push(mapOps(shape, here))
  }
  for (const child of clip[2] ?? []) visit(child, outer)
  return ops.length === 0 ? "0 0 0 0 re W n" : `${ops.join(" ")} W${evenodd ? "*" : ""} n`
}

function maskOf(content: Content, scene: Scene, id: string, root: Style): string | undefined {
  const mask = scene.ids.get(id)
  if (mask?.[0] !== "mask") return undefined
  const inner = new Content(content.resources)
  const [, attributes, children] = mask
  if (text(attributes["maskUnits"]) === "userSpaceOnUse" && attributes["width"] !== undefined) {
    const [x, y, w, h] = ["x", "y", "width", "height"].map((name) => number(attributes[name]))
    inner.op(`${num(x!)} ${num(y!)} ${num(w!)} ${num(h!)} re W n`)
  }
  const style = styleOf(root, attributes)
  for (const child of children ?? []) paintNode(inner, scene, child, style, root)
  return content.resources.softMask("Luminosity", inner)
}

function paintNode(content: Content, scene: Scene, node: SvgNode, parent: Style, root: Style): void {
  const [tag, attributes, children] = node
  if (unpainted.has(tag) || text(attributes["display"]) === "none") return
  const style = styleOf(parent, attributes)
  const opacity = Math.max(0, Math.min(1, fraction(attributes["opacity"], 1)))
  if (opacity === 0) return
  const clipId = urlOf(attributes["clipPath"])
  const maskId = urlOf(attributes["mask"])
  let matrix = parseTransform(attributes["transform"])
  let draw: (into: Content, fold: number) => void
  let both = false
  if (containers.has(tag)) {
    draw = (into) => {
      for (const child of children ?? []) paintNode(into, scene, child, style, root)
    }
    both = true
  } else if (tag === "use") {
    const target = scene.ids.get(text(attributes["href"])?.slice(1) ?? "")
    if (target === undefined || target === node) return
    matrix = multiply(matrix, [1, 0, 0, 1, number(attributes["x"]), number(attributes["y"])])
    draw = (into) => paintNode(into, scene, target, style, root)
    both = true
  } else {
    const ops = shapeOps(node)
    if (ops === null || style["visibility"] === "hidden") return
    both =
      parseColor(style["fill"] ?? "black", style["color"]).kind !== "none" &&
      parseColor(style["stroke"], style["color"]).kind !== "none"
    draw = (into, fold) => paintShape(into, scene, ops, style, fold)
  }
  content.saved(() => {
    content.transform(matrix)
    const clip = clipId === undefined ? undefined : clipOf(scene, clipId)
    if (clip !== undefined) content.op(clip)
    const mask = maskId === undefined ? undefined : maskOf(content, scene, maskId, root)
    if (mask === undefined && (opacity === 1 || !both)) {
      draw(content, opacity)
      return
    }
    const inner = new Content(content.resources)
    draw(inner, 1)
    if (mask !== undefined) content.op(`${mask} gs`)
    content.alpha(opacity).op(`${content.resources.group(inner)} Do`)
  })
}

function idsOf(nodes: readonly SvgNode[], into = new Map<string, SvgNode>()): Map<string, SvgNode> {
  for (const node of nodes) {
    const id = text(node[1]["id"])
    if (id !== undefined && !into.has(id)) into.set(id, node)
    idsOf(node[2] ?? [], into)
  }
  return into
}

export function paintSvg(content: Content, art: SvgArt, w: number, h: number, base: Style, opacity = 1): void {
  const [vx = 0, vy = 0, vw = 0, vh = 0] = art.viewBox.split(/[\s,]+/).map(Number)
  if (!(vw > 0 && vh > 0 && w > 0 && h > 0)) return
  const sx = art.stretch === true ? w / vw : Math.min(w / vw, h / vh)
  const sy = art.stretch === true ? h / vh : sx
  const view: Matrix = [sx, 0, 0, sy, (w - vw * sx) / 2 - vx * sx, (h - vh * sy) / 2 - vy * sy]
  const scene: Scene = { ids: idsOf(art.nodes), area: { w: vw, h: vh } }
  const root = styleOf(base, art.root ?? {})
  const paint = (into: Content) =>
    into.saved(() => {
      into.op(`0 0 ${num(w)} ${num(h)} re W n`).transform(view)
      for (const node of art.nodes) paintNode(into, scene, node, root, root)
    })
  if (opacity >= 1) paint(content)
  else content.group(opacity, paint)
}
