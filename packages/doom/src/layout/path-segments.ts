import type { Point } from "../model/index.js"

export type PathSegment =
  | { readonly kind: "move" | "line"; readonly to: Point }
  | { readonly kind: "cubic"; readonly c1: Point; readonly c2: Point; readonly to: Point }
  | { readonly kind: "close" }

const counts: Readonly<Record<string, number>> = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 }
const token = /[\s,]*(?:([MLHVCSQTAZmlhvcsqtaz])|([-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?))/y
const flag = /[\s,]*([01])/y

function scan(pattern: RegExp, d: string, at: number) {
  pattern.lastIndex = at
  const match = pattern.exec(d)
  return match === null ? null : { match, end: pattern.lastIndex }
}

function arcCubics(from: Point, values: readonly number[]): readonly PathSegment[] {
  const [rxIn = 0, ryIn = 0, tilt = 0, large = 0, sweep = 0, x = 0, y = 0] = values
  const to = { x, y }
  if (from.x === x && from.y === y) return []
  if (rxIn === 0 || ryIn === 0) return [{ kind: "line", to }]
  const phi = (tilt * Math.PI) / 180
  const cos = Math.cos(phi)
  const sin = Math.sin(phi)
  const dx = (from.x - x) / 2
  const dy = (from.y - y) / 2
  const px = cos * dx + sin * dy
  const py = -sin * dx + cos * dy
  let rx = Math.abs(rxIn)
  let ry = Math.abs(ryIn)
  const grow = (px * px) / (rx * rx) + (py * py) / (ry * ry)
  if (grow > 1) {
    rx *= Math.sqrt(grow)
    ry *= Math.sqrt(grow)
  }
  const top = rx * rx * ry * ry - rx * rx * py * py - ry * ry * px * px
  const bottom = rx * rx * py * py + ry * ry * px * px
  const sign = large === sweep ? -1 : 1
  const scale = sign * Math.sqrt(Math.max(0, top / bottom))
  const cx1 = (scale * rx * py) / ry
  const cy1 = (-scale * ry * px) / rx
  const cx = cos * cx1 - sin * cy1 + (from.x + x) / 2
  const cy = sin * cx1 + cos * cy1 + (from.y + y) / 2
  const angle = (ux: number, uy: number, vx: number, vy: number) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)
  const start = angle(1, 0, (px - cx1) / rx, (py - cy1) / ry)
  let delta = angle((px - cx1) / rx, (py - cy1) / ry, (-px - cx1) / rx, (-py - cy1) / ry)
  if (sweep === 0 && delta > 0) delta -= 2 * Math.PI
  if (sweep !== 0 && delta < 0) delta += 2 * Math.PI
  const pieces = Math.max(1, Math.ceil(Math.abs(delta) / (Math.PI / 2) - 1e-9))
  const step = delta / pieces
  const k = (4 / 3) * Math.tan(step / 4)
  const at = (theta: number): Point => {
    const ex = rx * Math.cos(theta)
    const ey = ry * Math.sin(theta)
    return { x: cos * ex - sin * ey + cx, y: sin * ex + cos * ey + cy }
  }
  const tangent = (theta: number): Point => {
    const ex = -rx * Math.sin(theta)
    const ey = ry * Math.cos(theta)
    return { x: cos * ex - sin * ey, y: sin * ex + cos * ey }
  }
  return Array.from({ length: pieces }, (_, piece): PathSegment => {
    const a = start + piece * step
    const b = a + step
    const head = at(a)
    const end = piece === pieces - 1 ? to : at(b)
    const ta = tangent(a)
    const tb = tangent(b)
    return {
      kind: "cubic",
      c1: { x: head.x + k * ta.x, y: head.y + k * ta.y },
      c2: { x: end.x - k * tb.x, y: end.y - k * tb.y },
      to: end,
    }
  })
}

export function pathSegments(d: string, strict = false): readonly PathSegment[] {
  const out: PathSegment[] = []
  let command = ""
  let args: number[] = []
  let pen: Point = { x: 0, y: 0 }
  let start: Point = pen
  let pull: Point | null = null
  let quad: Point | null = null
  function run(letter: string, raw: readonly number[]) {
    const lower = letter.toLowerCase()
    const relative = letter !== letter.toUpperCase()
    const origin = relative ? pen : { x: 0, y: 0 }
    const v = raw.map((value, at) => {
      if (lower === "a") return at === 5 ? value + origin.x : at === 6 ? value + origin.y : value
      if (lower === "h") return value + origin.x
      if (lower === "v") return value + origin.y
      return value + (at % 2 === 0 ? origin.x : origin.y)
    })
    const spot = (at: number): Point => ({ x: v[at]!, y: v[at + 1]! })
    let nextPull: Point | null = null
    let nextQuad: Point | null = null
    if (lower === "m") {
      pen = spot(0)
      start = pen
      out.push({ kind: "move", to: pen })
    } else if (lower === "l" || lower === "h" || lower === "v") {
      pen = lower === "h" ? { x: v[0]!, y: pen.y } : lower === "v" ? { x: pen.x, y: v[0]! } : spot(0)
      out.push({ kind: "line", to: pen })
    } else if (lower === "c" || lower === "s") {
      const c1 = lower === "c" ? spot(0) : pull === null ? pen : { x: 2 * pen.x - pull.x, y: 2 * pen.y - pull.y }
      const c2 = lower === "c" ? spot(2) : spot(0)
      const to = lower === "c" ? spot(4) : spot(2)
      out.push({ kind: "cubic", c1, c2, to })
      nextPull = c2
      pen = to
    } else if (lower === "q" || lower === "t") {
      const control = lower === "q" ? spot(0) : quad === null ? pen : { x: 2 * pen.x - quad.x, y: 2 * pen.y - quad.y }
      const to = lower === "q" ? spot(2) : spot(0)
      out.push({
        kind: "cubic",
        c1: { x: pen.x + (2 / 3) * (control.x - pen.x), y: pen.y + (2 / 3) * (control.y - pen.y) },
        c2: { x: to.x + (2 / 3) * (control.x - to.x), y: to.y + (2 / 3) * (control.y - to.y) },
        to,
      })
      nextQuad = control
      pen = to
    } else if (lower === "a") {
      out.push(...arcCubics(pen, v))
      pen = spot(5)
    } else {
      out.push({ kind: "close" })
      pen = start
    }
    pull = nextPull
    quad = nextQuad
  }
  let at = 0
  let incomplete = false
  if (strict) {
    d = d.trim()
    if (!/^[Mm]/.test(d) || /,\s*(?:,|[a-z]|$)|[a-z]\s*,/i.test(d)) return []
  }
  while (at < d.length) {
    const wantsFlag = command.toLowerCase() === "a" && (args.length === 3 || args.length === 4)
    const flagged = wantsFlag ? scan(flag, d, at) : null
    if (strict && wantsFlag && !flagged) return []
    const found = flagged ?? scan(token, d, at)
    if (found === null) {
      if (strict) return []
      at += 1
      continue
    }
    at = found.end
    const [letter, number] = flagged === null ? [found.match[1], found.match[2]] : [undefined, found.match[1]]
    if (letter !== undefined) {
      if (strict && (incomplete || args.length > 0)) return []
      incomplete = letter.toLowerCase() !== "z"
      if (!incomplete) run(letter, [])
      command = letter
      args = []
      continue
    }
    const need = counts[command.toLowerCase()]
    if (strict && (!need || !Number.isFinite(Number(number)))) return []
    if (need === undefined || need === 0) continue
    args.push(Number(number))
    if (args.length < need) continue
    incomplete = false
    run(command, args)
    args = []
    if (command === "m") command = "l"
    if (command === "M") command = "L"
  }
  return strict && (incomplete || args.length > 0) ? [] : out
}
