import { type Look, letteringFacts as f } from "./facts.js"

export type Point = readonly [number, number]
export type Body = { readonly cx: number; readonly cy: number; readonly rx: number; readonly ry: number }
export type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
type Arc = readonly ["A", number, number, 0 | 1, 0 | 1, Point]
type Command = readonly ["M" | "L", Point] | readonly ["Q", Point, Point] | Arc | readonly ["Z"]
export type Outline = { readonly commands: readonly Command[]; readonly reach: readonly Point[] }

const turn = Math.PI * 2
const half = Math.PI

const at = ({ cx, cy, rx, ry }: Body, angle: number, scale = 1): Point => [
  cx + rx * scale * Math.cos(angle),
  cy + ry * scale * Math.sin(angle),
]
const extremes = ({ cx, cy, rx, ry }: Body): readonly Point[] => [
  [cx - rx, cy],
  [cx + rx, cy],
  [cx, cy - ry],
  [cx, cy + ry],
]
const minus = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1]]
const middle = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
const along = (from: Point, to: Point, share: number): Point => [
  from[0] + (to[0] - from[0]) * share,
  from[1] + (to[1] - from[1]) * share,
]
const ends = (commands: readonly Command[]): readonly Point[] =>
  commands.flatMap((command) =>
    command[0] === "Z" ? [] : command[0] === "A" ? [command.at(-1) as Point] : (command.slice(1) as Point[]),
  )

export function boundsOf({ commands, reach }: Outline): Box {
  const points = [...ends(commands), ...reach]
  const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)]
  const [x, y] = [Math.min(...xs), Math.min(...ys)]
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}

const number = (value: number) => String(Math.round(value * f.unit) / f.unit)

export function unitPath(commands: readonly Command[], { x, y, w, h }: Box): string {
  const point = ([px, py]: Point) => `${number((px - x) / w)} ${number((py - y) / h)}`
  return commands
    .map((command) => {
      if (command[0] === "Z") return "Z"
      if (command[0] === "A") {
        const [, rx, ry, large, sweep, to] = command
        return `A${number(rx / w)} ${number(ry / h)} 0 ${String(large)} ${String(sweep)} ${point(to)}`
      }
      return command[0] + (command.slice(1) as Point[]).map(point).join(" ")
    })
    .join("")
}

export const ellipse = (body: Body): Outline => ({
  commands: [
    ["M", at(body, 0)],
    ["A", body.rx, body.ry, 1, 1, at(body, half)],
    ["A", body.rx, body.ry, 1, 1, at(body, turn)],
    ["Z"],
  ],
  reach: extremes(body),
})

export const rectangle = ({ cx, cy, rx, ry }: Body): Outline => ({
  commands: [
    ["M", [cx - rx, cy - ry]],
    ["L", [cx + rx, cy - ry]],
    ["L", [cx + rx, cy + ry]],
    ["L", [cx - rx, cy + ry]],
    ["Z"],
  ],
  reach: [],
})

const angleToward = ({ cx, cy, rx, ry }: Body, [x, y]: Point) => Math.atan2((y - cy) / ry, (x - cx) / rx)

export const edgeToward = (body: Body, point: Point, scale = 1) => at(body, angleToward(body, point), scale)

export type Tail = { readonly angle: number; readonly half: number; readonly tip: Point }

export function tailOf(body: Body, tip: Point, size: number, look: Look): Tail {
  const angle = angleToward(body, tip)
  const speed = Math.hypot(body.rx * Math.sin(angle), body.ry * Math.cos(angle))
  return { angle, half: Math.min(half / 2 / 2, (size * look.tailBase) / 2 / speed), tip }
}

export function speech(body: Body, tail: Tail | undefined, look: Look): Outline {
  if (tail === undefined) return ellipse(body)
  const { angle, half: gap, tip } = tail
  const [start, end] = [at(body, angle + gap), at(body, angle - gap)]
  const sign = tip[0] >= body.cx ? 1 : -1
  const [dx, dy] = minus(tip, middle(start, end))
  const swing = ([x, y]: Point): Point => [x - dy * look.tailBend * sign, y + dx * look.tailBend * sign]
  const bent = [swing(middle(end, tip)), swing(middle(tip, start))] as const
  return {
    commands: [["M", start], ["A", body.rx, body.ry, 1, 1, end], ["Q", bent[0], tip], ["Q", bent[1], start], ["Z"]],
    reach: [...extremes(body), ...bent],
  }
}

const countOf = (body: Body, every: number, size: number, least: number, most: number) => {
  const around = Math.PI * (body.rx + body.ry)
  return Math.max(least, Math.min(most, Math.round(around / (size * every))))
}

const nearest = (angles: readonly number[], angle: number) => {
  const gap = (a: number) => Math.abs(Math.atan2(Math.sin(a - angle), Math.cos(a - angle)))
  return angles.reduce((best, each, index) => (gap(each) < gap(angles[best]!) ? index : best), 0)
}

const polygon = (points: readonly Point[]): Outline => ({
  commands: [["M", points[0]!], ...points.slice(1).map((point): Command => ["L", point]), ["Z"]],
  reach: [],
})

export function shout(body: Body, tail: Tail | undefined, size: number, look: Look): Outline {
  const count = countOf(body, look.spikeEvery, size, look.spikesLeast, look.spikesMost)
  const step = turn / count
  const peaks = Array.from({ length: count }, (_, index) => index * step + step / 2)
  const pointed = tail === undefined ? -1 : nearest(peaks, tail.angle)
  const reach = (index: number) => 1 + (look.shoutReach - 1) * (index % 2 === 0 ? 1 : look.spikeShort)
  return polygon(
    peaks.flatMap((peak, index): readonly Point[] => [
      at(body, index * step),
      index === pointed ? tail!.tip : at(body, peak, reach(index)),
    ]),
  )
}

export function radio(body: Body, tail: Tail | undefined, size: number, look: Look): Outline {
  const count = 2 * countOf(body, look.jagEvery * 2, size, look.jagsLeast, look.jagsMost)
  const from = tail === undefined ? 0 : tail.angle + tail.half
  const span = tail === undefined ? turn : turn - 2 * tail.half
  const jags = Array.from({ length: count + 1 }, (_, index) =>
    at(body, from + (span * index) / count, index % 2 === 1 ? look.radioReach : 1),
  )
  if (tail === undefined) return polygon(jags.slice(0, -1))
  const [end, start] = [jags.at(-1)!, jags[0]!]
  const base = middle(end, start)
  const width = Math.hypot(...minus(start, end))
  const [dx, dy] = minus(tail.tip, base)
  const length = Math.hypot(dx, dy)
  const [nx, ny] = minus(end, start).map((value) => value / width) as [number, number]
  const swing = length * look.zig
  const bend = (index: number, sign: number): Point => {
    const share = (index + 1) / (look.bolts + 1)
    const across = (index % 2 === 0 ? swing : -swing) + (sign * width * (1 - share)) / 2
    return [base[0] + dx * share + nx * across, base[1] + dy * share + ny * across]
  }
  const bends = Array.from({ length: look.bolts }, (_, index) => index)
  return polygon([
    ...jags,
    ...bends.map((index) => bend(index, 1)),
    tail.tip,
    ...bends.toReversed().map((index) => bend(index, -1)),
  ])
}

export function cloud(body: Body, size: number, look: Look): Outline {
  const count = countOf(body, look.bumpEvery, size, look.bumpsLeast, look.bumpsMost)
  const points = Array.from({ length: count + 1 }, (_, index) => at(body, (index * turn) / count))
  const bumps = points.slice(1).map((to, index) => {
    const from = points[index]!
    const chord = Math.hypot(...minus(to, from))
    const radius = chord * look.bumpRound
    const sag = radius - Math.sqrt(radius * radius - (chord / 2) ** 2)
    const [dx, dy] = minus(to, from).map((value) => value / chord) as [number, number]
    const peak = middle(from, to)
    return { to, radius, top: [peak[0] + dy * sag, peak[1] - dx * sag] as Point }
  })
  return {
    commands: [["M", points[0]!], ...bumps.map(({ to, radius }): Command => ["A", radius, radius, 0, 1, to]), ["Z"]],
    reach: bumps.map(({ top }) => top),
  }
}

export function bubbles(body: Body, tip: Point, size: number, look: Look): readonly Body[] {
  const start = edgeToward(body, tip, look.cloudReach)
  const distance = Math.hypot(...minus(tip, start))
  return Array.from({ length: look.bubbles }, (_, index) => {
    const radius = Math.min(size * look.bubble * look.bubbleShrink ** index, distance * look.bubbleRoom)
    const share = (index + 1) / look.bubbles - (index === look.bubbles - 1 ? radius / Math.max(distance, 1) : 0)
    const [cx, cy] = along(start, tip, share)
    return { cx, cy, rx: radius, ry: radius }
  })
}

export function neck(a: Body, b: Body, size: number, look: Look) {
  const wide = (size * look.neck) / 2
  const [from, to] = [[a.cx, a.cy] as Point, [b.cx, b.cy] as Point]
  const length = Math.hypot(...minus(to, from))
  const [nx, ny] = [-(to[1] - from[1]) / length, (to[0] - from[0]) / length]
  const side = (point: Point, share: number): Point => [point[0] + nx * wide * share, point[1] + ny * wide * share]
  const [edgeA, edgeB] = [edgeToward(a, to, look.neckInset), edgeToward(b, from, look.neckInset)]
  const pinch = (sign: number) => side(middle(edgeA, edgeB), sign * look.neckPinch)
  const [a1, a2, b1, b2] = [side(edgeA, 1), side(edgeA, -1), side(edgeB, 1), side(edgeB, -1)]
  const fill: Outline = {
    commands: [["M", a1], ["Q", pinch(1), b1], ["L", b2], ["Q", pinch(-1), a2], ["Z"]],
    reach: [],
  }
  const sides: Outline = {
    commands: [
      ["M", a1],
      ["Q", pinch(1), b1],
      ["M", a2],
      ["Q", pinch(-1), b2],
    ],
    reach: [],
  }
  return { fill, sides }
}
