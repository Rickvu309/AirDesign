import { num } from "./content.js"

const counts: Readonly<Record<string, number>> = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 }
const token = /[\s,]*(?:([MLHVCSQTAZmlhvcsqtaz])|([-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?))/y
const flag = /[\s,]*([01])/y

type Point = readonly [number, number]

function arcCurves(from: Point, args: readonly number[]): number[][] {
  const [rxIn = 0, ryIn = 0, tilt = 0, large = 0, sweep = 0, x = 0, y = 0] = args
  const [x1, y1] = from
  if (rxIn === 0 || ryIn === 0) return [[x1, y1, x, y, x, y]]
  if (x1 === x && y1 === y) return []
  const phi = (tilt * Math.PI) / 180
  const cos = Math.cos(phi)
  const sin = Math.sin(phi)
  const dx = (x1 - x) / 2
  const dy = (y1 - y) / 2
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
  const cx = cos * cx1 - sin * cy1 + (x1 + x) / 2
  const cy = sin * cx1 + cos * cy1 + (y1 + y) / 2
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
    return [cos * ex - sin * ey + cx, sin * ex + cos * ey + cy]
  }
  const tangent = (theta: number): Point => {
    const ex = -rx * Math.sin(theta)
    const ey = ry * Math.cos(theta)
    return [cos * ex - sin * ey, sin * ex + cos * ey]
  }
  const curves: number[][] = []
  for (let piece = 0; piece < pieces; piece += 1) {
    const a = start + piece * step
    const b = a + step
    const [ax, ay] = at(a)
    const [bx, by] = piece === pieces - 1 ? [x, y] : at(b)
    const [tax, tay] = tangent(a)
    const [tbx, tby] = tangent(b)
    curves.push([ax + k * tax, ay + k * tay, bx - k * tbx, by - k * tby, bx, by])
  }
  return curves
}

function scan(pattern: RegExp, d: string, at: number) {
  pattern.lastIndex = at
  const match = pattern.exec(d)
  return match === null ? null : { match, end: pattern.lastIndex }
}

export function pathOps(d: string): string {
  const out: string[] = []
  let command = ""
  let args: number[] = []
  let pen: Point = [0, 0]
  let start: Point = [0, 0]
  let pull: Point | null = null
  let quad: Point | null = null
  const curve = (c: readonly number[]) => out.push(`${c.map(num).join(" ")} c`)
  function run(letter: string, raw: readonly number[]) {
    const lower = letter.toLowerCase()
    const relative = letter !== letter.toUpperCase()
    const [ox, oy] = relative ? pen : [0, 0]
    const v = raw.map((value, at) => {
      if (lower === "a") return at === 5 ? value + ox : at === 6 ? value + oy : value
      if (lower === "h") return value + ox
      if (lower === "v") return value + oy
      return value + (at % 2 === 0 ? ox : oy)
    })
    let nextPull: Point | null = null
    let nextQuad: Point | null = null
    if (lower === "m") {
      out.push(`${num(v[0]!)} ${num(v[1]!)} m`)
      pen = [v[0]!, v[1]!]
      start = pen
    } else if (lower === "l" || lower === "h" || lower === "v") {
      pen = lower === "h" ? [v[0]!, pen[1]] : lower === "v" ? [pen[0], v[0]!] : [v[0]!, v[1]!]
      out.push(`${num(pen[0])} ${num(pen[1])} l`)
    } else if (lower === "c" || lower === "s") {
      const first: Point =
        lower === "c" ? [v[0]!, v[1]!] : pull === null ? pen : [2 * pen[0] - pull[0], 2 * pen[1] - pull[1]]
      const rest = lower === "c" ? v.slice(2) : v
      curve([...first, ...rest])
      nextPull = [rest[0]!, rest[1]!]
      pen = [rest[2]!, rest[3]!]
    } else if (lower === "q" || lower === "t") {
      const control: Point =
        lower === "q" ? [v[0]!, v[1]!] : quad === null ? pen : [2 * pen[0] - quad[0], 2 * pen[1] - quad[1]]
      const end: Point = lower === "q" ? [v[2]!, v[3]!] : [v[0]!, v[1]!]
      curve([
        pen[0] + (2 / 3) * (control[0] - pen[0]),
        pen[1] + (2 / 3) * (control[1] - pen[1]),
        end[0] + (2 / 3) * (control[0] - end[0]),
        end[1] + (2 / 3) * (control[1] - end[1]),
        ...end,
      ])
      nextQuad = control
      pen = end
    } else if (lower === "a") {
      for (const each of arcCurves(pen, v)) curve(each)
      pen = [v[5]!, v[6]!]
    } else {
      out.push("h")
      pen = start
    }
    pull = nextPull
    quad = nextQuad
  }
  let at = 0
  while (at < d.length) {
    const wantsFlag = command.toLowerCase() === "a" && (args.length === 3 || args.length === 4)
    const flagged = wantsFlag ? scan(flag, d, at) : null
    const found = flagged ?? scan(token, d, at)
    if (found === null) {
      at += 1
      continue
    }
    at = found.end
    const [letter, number] = flagged === null ? [found.match[1], found.match[2]] : [undefined, found.match[1]]
    if (letter !== undefined) {
      if (letter === "z" || letter === "Z") run(letter, [])
      command = letter
      args = []
      continue
    }
    const need = counts[command.toLowerCase()]
    if (need === undefined || need === 0) continue
    args.push(Number(number))
    if (args.length < need) continue
    run(command, args)
    args = []
    if (command === "m") command = "l"
    if (command === "M") command = "L"
  }
  return out.join(" ")
}
