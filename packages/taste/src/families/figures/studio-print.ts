import { resolveFont } from "@airdesign/fonts"
import table from "../../../files/fonts/print-glyphs.json" with { type: "json" }
import { counts } from "../../tree/index.js"
import type { Point } from "./camera.js"
import { figureFacts } from "./facts.js"
import { number, place } from "./scene.js"
import { exact, fail, isRecord, listed } from "./scene-read.js"
import type { Surface } from "./studio-scene.js"

type PrintGlyphs = {
  readonly scale: number
  readonly chars: string
  readonly faces: Readonly<
    Record<
      string,
      {
        readonly a: number
        readonly d: number
        readonly g: readonly string[]
        readonly p: string
        readonly k: readonly number[]
      }
    >
  >
}

const ink = counts({ roughness: 0.55, black: 0.008, muted: 0.55 })

export function inkOf(
  { material, color }: Print,
  materials: ReadonlyMap<string, Surface>,
  colorOf: (hex: unknown, name: string) => Point,
  muted: Surface | undefined,
): Surface {
  if (muted)
    return { ...muted, color: [muted.color[0] * ink.muted, muted.color[1] * ink.muted, muted.color[2] * ink.muted] }
  if (material !== undefined) return { ...materials.get(material)!, transmission: 0 }
  return {
    color: color === undefined ? [ink.black, ink.black, ink.black] : colorOf(color, "print color"),
    metalness: 0,
    roughness: ink.roughness,
    coat: 0,
    emission: 0,
    transmission: 0,
  }
}

const segment = counts({ quadratic: 2, cubic: 3, edge: 4, endX: 2, endY: 3, grid: 8 })

export const printCaps = counts({
  text: 64,
  perPart: 48,
  perScene: 160,
  curve: 6,
  facing: 0.3,
  depth: 2,
  wrapAcross: 0.8,
})

const fallbacks: Readonly<Record<string, string>> = { Serif: "Source Serif 4", Monospace: "Source Code Pro" }
const standard = "Geist"
const fields = ["text", "font", "bold", "size", "at", "facing", "wrap", "turn", "material", "color"]
const facings = ["+x", "-x", "+y", "-y", "+z", "-z"] as const
const axes = ["x", "y", "z"] as const
const glyphs = table as PrintGlyphs
const known = new Map([...glyphs.chars].map((char, at) => [char, at]))
const faceIds = new Map([
  [standard, "sans"],
  ["Source Serif 4", "serif"],
  ["Source Code Pro", "mono"],
])
const families = [...faceIds.keys()]
const rate = Math.PI / figureFacts.halfTurn

type Facing = (typeof facings)[number]
type Axis = (typeof axes)[number]

type Print = {
  readonly text: string
  readonly face: string
  readonly font: string
  readonly drawnIn: string
  readonly capital: number
  readonly at: Point
  readonly facing: Facing
  readonly wrap?: Axis
  readonly turn: number
  readonly material?: string
  readonly color?: unknown
}

const unitOf = (name: Facing | Axis): Point => {
  const axis = name.at(-1) as Axis
  const sign = name.startsWith("-") ? -1 : 1
  return [axis === "x" ? sign : 0, axis === "y" ? sign : 0, axis === "z" ? sign : 0]
}

const dotOf = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const crossOf = (a: Point, b: Point): Point => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]

function faceFor(font: string, bold: boolean, where: string) {
  const family = resolveFont(font)
  if (family === undefined)
    return fail("parts", `${where} font is a family from the font catalog, such as ${listed(families)}`)
  const held = families.includes(family.family) ? family.family : (fallbacks[family.category] ?? standard)
  const key = bold && held === standard ? "sansBold" : faceIds.get(held)!
  return { face: key, font: family.family, drawnIn: held }
}

export function printFallbacks(parts: unknown) {
  if (!Array.isArray(parts)) return []
  return parts.flatMap((part: unknown) => {
    const name = isRecord(part) ? part.name : undefined
    return isRecord(part) && typeof name === "string" && Array.isArray(part.print)
      ? part.print.flatMap((print: unknown) => {
          if (!isRecord(print) || typeof print.font !== "string" || typeof print.text !== "string") return []
          const family = resolveFont(print.font)
          if (family === undefined || families.includes(family.family)) return []
          const drawnIn = fallbacks[family.category] ?? standard
          return [{ part: name, text: print.text, font: family.family, drawnIn }]
        })
      : []
  })
}

export function readPrints(raw: unknown, part: string, materials: ReadonlyMap<string, Surface>): readonly Print[] {
  const where = `${part} print`
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > printCaps.perPart)
    return fail("parts", `${where} is a list of 1 to ${String(printCaps.perPart)} prints`)
  return raw.map((item: unknown) => {
    if (!isRecord(item)) return fail("parts", `${where} is an object`)
    exact(item, "parts", fields, `${where} takes ${fields.join(", ")}`)
    const text = item.text
    if (typeof text !== "string" || text.trim() === "" || [...text].length > printCaps.text)
      return fail("parts", `${where} text is 1 to ${String(printCaps.text)} characters on one line`)
    const stray = [...text].find((char) => !known.has(char))
    if (stray !== undefined)
      return fail(
        "parts",
        `${where} text holds letters, digits, punctuation and ° ± µ × ÷ © ® ™ € ½ ¼ ¾ ² ³ and minus signs; ${JSON.stringify(stray)} is not one`,
      )
    if (item.bold !== undefined && typeof item.bold !== "boolean")
      return fail("parts", `${where} bold is true or false`)
    const font = item.font === undefined ? standard : item.font
    if (typeof font !== "string") return fail("parts", `${where} font is a family name`)
    const facing = facings.find((each) => each === item.facing)
    if (facing === undefined) return fail("parts", `${where} facing is ${listed(facings)}`)
    const wrap = item.wrap === undefined ? undefined : axes.find((each) => each === item.wrap)
    if (item.wrap !== undefined && wrap === undefined) return fail("parts", `${where} wrap is ${listed(axes)}`)
    if (wrap !== undefined && facing.at(-1) === wrap)
      return fail("parts", `${where} wrap is the axis the label goes round, so facing points across it`)
    if (item.material !== undefined && item.color !== undefined)
      return fail("parts", `${where} takes material or color, not both`)
    if (item.color !== undefined && (typeof item.color !== "string" || !/^#[a-f\d]{6}$/i.test(item.color)))
      return fail("parts", `${where} color is a six-digit hex color`)
    if (item.material !== undefined && (typeof item.material !== "string" || !materials.has(item.material)))
      return fail("parts", `${where} material is a name from studio.materials`)
    return {
      text,
      ...faceFor(font, item.bold === true, where),
      capital: number(figureFacts.smallest, figureFacts.reach)(item.size, `${where} size`),
      at: place(item.at, `${where} at`),
      facing,
      ...(wrap === undefined ? {} : { wrap }),
      turn:
        item.turn === undefined ? 0 : number(-figureFacts.halfTurn, figureFacts.halfTurn)(item.turn, `${where} turn`),
      ...(item.material === undefined ? {} : { material: item.material }),
      ...(item.color === undefined ? {} : { color: item.color }),
    }
  })
}

type Outline = {
  readonly edges: Float64Array
  readonly left: number
  readonly right: number
  readonly low: number
  readonly high: number
}

const outlines = new Map<string, Outline>()

function outlineOf(face: string, at: number): Outline {
  const key = `${face}\u0000${String(at)}`
  const found = outlines.get(key)
  if (found) return found
  const path = glyphs.faces[face]!.g[at]!
  const tokens = path.match(/[MLQCZ]|-?\d+/g) ?? []
  const edges: number[] = []
  let x = 0,
    y = 0,
    sx = 0,
    sy = 0,
    t = 1
  const next = () => Number(tokens[t++])
  const line = (nx: number, ny: number) => {
    edges.push(x, y, nx, ny)
    x = nx
    y = ny
  }
  while (t < tokens.length) {
    const command = tokens[t++]
    if (command === "M") {
      if (x !== sx || y !== sy) line(sx, sy)
      x += next()
      y += next()
      sx = x
      sy = y
    } else if (command === "L") line(x + next(), y + next())
    else if (command === "Q" || command === "C") {
      const count = command === "Q" ? segment.quadratic : segment.cubic
      const points: number[] = [x, y]
      for (let k = 0; k < count; k++) points.push(x + next(), y + next())
      for (let s = 1; s <= printCaps.curve; s++) {
        const u = s / printCaps.curve,
          v = 1 - u
        const weights =
          count === segment.quadratic
            ? [v * v, segment.quadratic * v * u, u * u]
            : [v * v * v, segment.cubic * v * v * u, segment.cubic * v * u * u, u * u * u]
        let px = 0,
          py = 0
        for (let k = 0; k < weights.length; k++) {
          px += weights[k]! * points[2 * k]!
          py += weights[k]! * points[2 * k + 1]!
        }
        if (s === printCaps.curve) {
          px = points.at(-2)!
          py = points.at(-1)!
        }
        line(px, py)
      }
    } else if (command === "Z") line(sx, sy)
  }
  if (x !== sx || y !== sy) line(sx, sy)
  let left = Infinity,
    right = -Infinity,
    low = Infinity,
    high = -Infinity
  for (let k = 0; k < edges.length; k += 2) {
    left = Math.min(left, edges[k]!)
    right = Math.max(right, edges[k]!)
    low = Math.min(low, edges[k + 1]!)
    high = Math.max(high, edges[k + 1]!)
  }
  const outline = { edges: Float64Array.from(edges), left, right, low, high }
  outlines.set(key, outline)
  return outline
}

const advanceOf = (face: string, at: number) => Number(/^\d+/.exec(glyphs.faces[face]!.g[at]!)![0])

function kerningOf(face: string) {
  const { p, k } = glyphs.faces[face]!
  return new Map(k.map((value, at) => [p.slice(2 * at, 2 * at + 2), value]))
}

const capOf = (face: string) => outlineOf(face, known.get("H")!).high

type Placed = Outline & { readonly x: number }

function lineOf({ text, face }: Print) {
  const kerning = kerningOf(face)
  const chars = [...text]
  const placed: Placed[] = []
  let x = 0
  for (const [at, char] of chars.entries()) {
    const index = known.get(char)!
    const outline = outlineOf(face, index)
    if (outline.edges.length) placed.push({ ...outline, x })
    x += advanceOf(face, index) + (kerning.get(char + (chars[at + 1] ?? "")) ?? 0)
  }
  return { placed, width: x }
}

const offsets = counts({ near: 1, far: 3 })
const samples = [
  -offsets.near,
  -offsets.far,
  offsets.far,
  -offsets.near,
  offsets.near,
  offsets.far,
  -offsets.far,
  offsets.near,
].map((step) => step / segment.grid)

let near = false

function windingOf(edges: Float64Array, u: number, v: number, soft = 0) {
  let winding = 0
  for (let k = 0; k < edges.length; k += segment.edge) {
    const x0 = edges[k]!,
      y0 = edges[k + 1]!,
      x1 = edges[k + segment.endX]!,
      y1 = edges[k + segment.endY]!
    if (
      soft &&
      !near &&
      u >= Math.min(x0, x1) - soft &&
      u <= Math.max(x0, x1) + soft &&
      v >= Math.min(y0, y1) - soft &&
      v <= Math.max(y0, y1) + soft
    )
      near = true
    if (y0 <= v ? y1 <= v : y1 > v) continue
    const side = (x1 - x0) * (v - y0) - (u - x0) * (y1 - y0)
    winding += y1 > y0 ? (side > 0 ? 1 : 0) : side < 0 ? -1 : 0
  }
  return winding
}

function coverageOf(placed: readonly Placed[], u: number, v: number, soft: number) {
  const inside: Placed[] = []
  let solid = false
  near = false
  for (const glyph of placed) {
    const gx = u - glyph.x
    if (gx < glyph.left - soft || gx > glyph.right + soft || v < glyph.low - soft || v > glyph.high + soft) continue
    inside.push(glyph)
    if (windingOf(glyph.edges, gx, v, soft)) solid = true
  }
  if (!near) return solid ? 1 : 0
  let hits = 0
  for (const glyph of inside)
    for (let k = 0; k < samples.length; k += 2)
      if (windingOf(glyph.edges, u - glyph.x + samples[k]! * soft, v + samples[k + 1]! * soft)) hits |= 1 << (k / 2)
  let count = 0
  for (; hits; hits &= hits - 1) count++
  return (2 * count) / samples.length
}

export function printOf(
  prints: readonly Print[],
  inks: readonly number[],
  center: Point,
  [a, b, c]: readonly [Point, Point, Point],
  [sx, sy, sz]: Point,
) {
  const [mx, my, mz] = center
  const laid = prints.map((print) => {
    const n = unitOf(print.facing)
    const k = print.wrap === undefined ? undefined : unitOf(print.wrap)
    const up = k ?? (print.facing.endsWith("z") ? ([0, 1, 0] as const) : ([0, 0, 1] as const))
    const right = crossOf(n, up)
    const { placed, width } = lineOf(print)
    const low = Math.min(0, ...placed.map((glyph) => glyph.low)),
      high = Math.max(0, ...placed.map((glyph) => glyph.high))
    const cap = capOf(print.face)
    const em = print.capital / cap
    const along = Math.abs(dotOf(right, [sx, sy, sz])) || 1,
      upward = Math.abs(dotOf(up, [sx, sy, sz])) || 1
    const turn = print.turn * rate
    return {
      print,
      n,
      k,
      up,
      right,
      placed,
      width,
      low,
      high,
      cap,
      em,
      cos: Math.cos(turn),
      sin: Math.sin(turn),
      stretch: Math.sqrt(along * upward),
    }
  })
  return (x: number, y: number, z: number, scale: number, nx: number, ny: number, nz: number) => {
    const dx = x - mx,
      dy = y - my,
      dz = z - mz
    const p: Point = [
      (dx * a[0] + dy * a[1] + dz * a[2]) / sx,
      (dx * b[0] + dy * b[1] + dz * b[2]) / sy,
      (dx * c[0] + dy * c[1] + dz * c[2]) / sz,
    ]
    const lx = (nx * a[0] + ny * a[1] + nz * a[2]) * sx,
      ly = (nx * b[0] + ny * b[1] + nz * b[2]) * sy,
      lz = (nx * c[0] + ny * c[1] + nz * c[2]) * sz
    const norm = Math.sqrt(lx * lx + ly * ly + lz * lz) || 1
    const normal: Point = [lx / norm, ly / norm, lz / norm]
    let coverage = 0,
      ink = -1
    for (const [
      at,
      { print, n, k, up, right, placed, width, low, high, cap, em, cos, sin, stretch },
    ] of laid.entries()) {
      const q: Point = [p[0] - print.at[0], p[1] - print.at[1], p[2] - print.at[2]]
      let u: number, v: number
      if (k === undefined) {
        if (dotOf(normal, n) < printCaps.facing || Math.abs(dotOf(q, n)) > print.capital * printCaps.depth) continue
        u = dotOf(q, right)
        v = dotOf(q, up)
      } else {
        v = dotOf(q, k)
        const radial: Point = [q[0] - v * k[0], q[1] - v * k[1], q[2] - v * k[2]]
        const radius = Math.sqrt(radial[0] * radial[0] + radial[1] * radial[1] + radial[2] * radial[2])
        if (!radius || Math.abs(dotOf(normal, k)) > printCaps.wrapAcross || dotOf(normal, radial) <= 0) continue
        u = Math.atan2(dotOf(radial, right), dotOf(radial, n)) * radius
      }
      const tu = (u * cos + v * sin) / em + width / 2,
        tv = (v * cos - u * sin) / em + cap / 2
      const soft = 1 / (scale * stretch * em)
      if (tu < -soft || tu > width + soft || tv < low - soft || tv > high + soft) continue
      const cover = coverageOf(placed, tu, tv, soft)
      if (cover > coverage) {
        coverage = cover
        ink = inks[at]!
      }
    }
    return coverage > 0 ? { coverage, ink } : undefined
  }
}
