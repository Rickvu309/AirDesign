import { type Look, letteringFacts as f } from "./facts.js"

export type Point = readonly [number, number]
export type Body = {
  readonly cx: number
  readonly cy: number
  readonly rx: number
  readonly ry: number
  readonly shoulder?: number
  readonly full?: number
  readonly swell?: number
}
export type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
type Arc = readonly ["A", number, number, 0 | 1, 0 | 1, Point]
type Command = readonly ["M" | "L", Point] | readonly ["Q" | "C", ...Point[]] | Arc | readonly ["Z"]
export type Outline = { readonly commands: readonly Command[]; readonly reach: readonly Point[] }

const [turn, half] = [Math.PI * 2, Math.PI]
const { steps, bezier } = f

export const isBand = (body: Body) => body.swell !== undefined

type Curve = readonly [Point, Point, Point, Point]

const mix = (weights: readonly number[], points: readonly Point[]): Point => [
  weights.reduce((sum, weight, index) => sum + weight * points[index]![0], 0),
  weights.reduce((sum, weight, index) => sum + weight * points[index]![1], 0),
]

const curveAt = (curve: Curve, t: number) =>
  mix([(1 - t) ** bezier, bezier * (1 - t) ** 2 * t, bezier * (1 - t) * t ** 2, t ** bezier], curve)

const slopeAt = ([a, b, c, d]: Curve, t: number) =>
  mix([bezier * (1 - t) ** 2, 2 * bezier * (1 - t) * t, bezier * t ** 2], [minus(b, a), minus(c, b), minus(d, c)])

const normalAt = (curve: Curve, t: number): Point => {
  const [dx, dy] = slopeAt(curve, t)
  const length = Math.hypot(dx, dy) || 1
  return [dy / length, -dx / length]
}

function piece(curve: Curve, from: number, to: number): Curve {
  const [a, d] = [curveAt(curve, from), curveAt(curve, to)]
  const [sa, sd] = [slopeAt(curve, from), slopeAt(curve, to)]
  const third = (to - from) / bezier
  return [a, [a[0] + sa[0] * third, a[1] + sa[1] * third], [d[0] - sd[0] * third, d[1] - sd[1] * third], d]
}

function curvesOf({ cx, cy, rx: w, ry: h, shoulder, full }: Body): readonly Curve[] {
  const [run, rise] = [Math.min(shoulder!, w), h * full!]
  const quarter = (x: number, y: number, back: boolean) => {
    const flat = [w, 0, w, rise, w - run, h, 0, h]
    const points = Array.from({ length: flat.length / 2 }, (_, at): Point => [
      cx + x * flat[2 * at]!,
      cy + y * flat[2 * at + 1]!,
    ])
    return (back ? points.toReversed() : points) as unknown as Curve
  }
  return [quarter(1, 1, false), quarter(-1, 1, true), quarter(-1, -1, false), quarter(1, -1, true)]
}

function tableOf(body: Body) {
  const curves = curvesOf(body)
  const lengths = curves.map((curve) =>
    Array.from({ length: steps }, (_, index) => curveAt(curve, index / steps)).reduce<number[]>(
      (all, point, index) => [...all, all.at(-1)! + Math.hypot(...minus(curveAt(curve, (index + 1) / steps), point))],
      [0],
    ),
  )
  const total = lengths.reduce((sum, each) => sum + each.at(-1)!, 0)
  const starts = lengths.reduce<number[]>((all, each) => [...all, all.at(-1)! + (each.at(-1)! / total) * turn], [0])
  return { curves, lengths, total, starts }
}

type Table = ReturnType<typeof tableOf>

const wrapped = (angle: number) => ((angle % turn) + turn) % turn
const within = (value: number, least: number, most: number) => Math.min(most, Math.max(least, value))

function tOn({ lengths, total, starts }: Table, index: number, angle: number) {
  const [run, marks] = [((angle - starts[index]!) / turn) * total, lengths[index]!]
  const step = within(
    marks.findLastIndex((mark) => mark <= run),
    0,
    steps - 1,
  )
  const span = marks[step + 1]! - marks[step]!
  return within((step + (span === 0 ? 0 : (run - marks[step]!) / span)) / steps, 0, 1)
}

function placeOf(table: Table, angle: number) {
  const t = wrapped(angle)
  const index = within(
    table.starts.findLastIndex((mark) => mark <= t),
    0,
    table.curves.length - 1,
  )
  return { index, t: tOn(table, index, t) }
}

function offsetAt(table: Table, angle: number, out: number): Point {
  const { index, t } = placeOf(table, angle)
  const [[x, y], [nx, ny]] = [curveAt(table.curves[index]!, t), normalAt(table.curves[index]!, t)]
  return [x + nx * out, y + ny * out]
}

const at = (body: Body, angle: number, scale = 1): Point =>
  isBand(body)
    ? offsetAt(tableOf(body), angle, (scale - 1) * body.swell!)
    : [body.cx + body.rx * scale * Math.cos(angle), body.cy + body.ry * scale * Math.sin(angle)]

export const grown = (body: Body, scale: number): Body => {
  if (!isBand(body)) return { ...body, rx: body.rx * scale, ry: body.ry * scale }
  const out = (scale - 1) * body.swell!
  return { ...body, rx: body.rx + out, ry: body.ry + out }
}

function nearestOn(body: Body, point: Point) {
  const table = tableOf(body)
  const far = (angle: number) => Math.hypot(...minus(offsetAt(table, angle, 0), point))
  const fine = steps * f.fine
  const closest = (from: number, span: number) =>
    Array.from({ length: fine + 1 }, (_, index) => from + (span * index) / fine).reduce((a, b) =>
      far(b) < far(a) ? b : a,
    )
  const best = closest(0, turn)
  return { angle: wrapped(closest(best - turn / fine, (2 * turn) / fine)) }
}

export function least(fits: (value: number) => boolean, low: number, high: number) {
  let [a, b] = [low, high]
  for (let round = 0; round < steps; round++) {
    const middle = (a + b) / 2
    if (fits(middle)) b = middle
    else a = middle
  }
  return b
}

export function insideOf(body: Body, point: Point) {
  if (!isBand(body)) return ((point[0] - body.cx) / body.rx) ** 2 + ((point[1] - body.cy) / body.ry) ** 2 < 1
  const [dx, dy] = [Math.abs(point[0] - body.cx), Math.abs(point[1] - body.cy)]
  const quarter = curvesOf(body)[0]!
  const t = least((share) => curveAt(quarter, share)[0] - body.cx <= dx, 0, 1)
  return dx < body.rx && dy < curveAt(quarter, t)[1] - body.cy
}

export function brushed(body: Body, thick: number, under: number, floor: number): Outline {
  const table = tableOf(body)
  const fine = steps * f.fine
  const below = Array.from({ length: fine + 1 }, (_, index) => (table.starts[2]! * index) / fine).filter(
    (angle) => offsetAt(table, angle, 0)[1] >= floor,
  )
  const [start, stop, count] = [below[0] ?? 0, below.at(-1) ?? 0, steps / 2]
  const ring = (out: (share: number) => number) =>
    Array.from({ length: count + 1 }, (_, index) =>
      offsetAt(table, start + ((stop - start) * index) / count, out(index / count)),
    )
  const taper = (share: number) => thick * Math.sin(half * share) ** 2 * (1 + (1 - share) * f.lean)
  const loop = [...ring(taper), ...ring(() => -under).toReversed()]
  const next = (index: number) => loop[(index + 1) % loop.length]!
  const turns = loop.map((point, index): Command => ["Q", point, middle(point, next(index))])
  return { commands: [["M", middle(loop.at(-1)!, loop[0]!)], ...turns, ["Z"]], reach: [] }
}

const perimeterOf = (body: Body) => (isBand(body) ? tableOf(body).total : half * (body.rx + body.ry))

const extremes = ({ cx, cy, rx, ry }: Body): readonly Point[] => [
  [cx - rx, cy],
  [cx + rx, cy],
  [cx, cy - ry],
  [cx, cy + ry],
]
export const minus = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1]]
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

function around(body: Body, from: number, to: number): readonly Command[] {
  const table = tableOf(body)
  const cuts = [-1, 0, 1, 2]
    .flatMap((lap) => table.starts.slice(0, -1).map((mark) => mark + lap * turn))
    .filter((mark) => mark > from && mark < to)
  return [...cuts, to].map((end, index): Command => {
    const start = index === 0 ? from : cuts[index - 1]!
    const lap = Math.floor((start + end) / 2 / turn) * turn
    const { index: which } = placeOf(table, (start + end) / 2)
    const [, c1, c2, last] = piece(table.curves[which]!, tOn(table, which, start - lap), tOn(table, which, end - lap))
    return ["C", c1, c2, last]
  })
}

export const ellipse = (body: Body): Outline => ({
  commands: isBand(body)
    ? [["M", at(body, 0)], ...around(body, 0, turn), ["Z"]]
    : [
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

const angleToward = (body: Body, [x, y]: Point) =>
  isBand(body) ? nearestOn(body, [x, y]).angle : Math.atan2((y - body.cy) / body.ry, (x - body.cx) / body.rx)

export const edgeToward = (body: Body, point: Point, scale = 1) => at(body, angleToward(body, point), scale)

export type Tail = { readonly angle: number; readonly half: number; readonly tip: Point }

export function tailOf(body: Body, tip: Point, size: number, look: Look): Tail {
  const angle = angleToward(body, tip)
  const step = isBand(body) ? turn / perimeterOf(body) : 0
  const speed = isBand(body)
    ? Math.hypot(...minus(at(body, angle + step), at(body, angle - step))) / (2 * step)
    : Math.hypot(body.rx * Math.sin(angle), body.ry * Math.cos(angle))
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
    commands: [
      ["M", start],
      ...(isBand(body) ? around(body, angle + gap, angle - gap + turn) : [["A", body.rx, body.ry, 1, 1, end] as const]),
      ["Q", bent[0], tip],
      ["Q", bent[1], start],
      ["Z"],
    ],
    reach: [...extremes(body), ...bent],
  }
}

const countOf = (body: Body, every: number, size: number, least: number, most: number) => {
  return Math.max(least, Math.min(most, Math.round(perimeterOf(body) / (size * every))))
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
  const band = isBand(body)
  const spikes = countOf(body, look.spikeEvery, size, look.spikesLeast, look.spikesMost)
  const quarters = turn / (half / 2)
  const count = band ? Math.max(quarters, Math.round(spikes / quarters) * quarters) : spikes
  const step = turn / count
  const peaks = Array.from({ length: count }, (_, index) => index * step + (band ? 0 : step / 2))
  const pointed = tail === undefined ? -1 : nearest(peaks, tail.angle)
  const reach = (index: number) => 1 + (look.shoutReach - 1) * (index % 2 === 0 ? 1 : look.spikeShort)
  return polygon(
    peaks.flatMap((peak, index): readonly Point[] => [
      at(body, index * step - (band ? step / 2 : 0)),
      index === pointed ? tail!.tip : at(body, peak, reach(index)),
    ]),
  )
}

export function radio(body: Body, tail: Tail | undefined, size: number, look: Look): Outline {
  const pairs = countOf(body, look.jagEvery * 2, size, look.jagsLeast, look.jagsMost)
  const count = 2 * (isBand(body) ? Math.round(pairs / 2) * 2 : pairs)
  const from = tail === undefined ? (isBand(body) ? -turn / count : 0) : tail.angle + tail.half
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

const bandBumps = (body: Body, look: Look) => {
  const sag = look.bumpRound - Math.sqrt((look.bumpRound - 1 / 2) * (look.bumpRound + 1 / 2))
  const chord = ((look.cloudReach - 1) * body.swell!) / sag
  return Math.max(look.bumpsLeast, Math.round(perimeterOf(body) / chord))
}

export function cloud(body: Body, size: number, look: Look): Outline {
  const count = isBand(body)
    ? bandBumps(body, look)
    : countOf(body, look.bumpEvery, size, look.bumpsLeast, look.bumpsMost)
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

const clear = (body: Body, cx: number, cy: number, radius: number, size: number, look: Look) => {
  const outer = grown(body, look.cloudReach)
  const below = Math.abs(cy - body.cy) > body.ry - size * look.padY + radius
  return below && (Math.abs(cx - body.cx) > outer.rx + radius || Math.abs(cy - body.cy) > outer.ry + radius)
}

export function bubbles(body: Body, tip: Point, size: number, look: Look): readonly Body[] {
  const start = edgeToward(body, tip, look.cloudReach)
  const distance = Math.hypot(...minus(tip, start))
  const count = isBand(body)
    ? Math.max(1, Math.min(look.bubbles, Math.floor(distance / (2 * size * look.bubble))))
    : look.bubbles
  return Array.from({ length: count }, (_, index) => {
    const radius = Math.min(size * look.bubble * look.bubbleShrink ** index, distance * look.bubbleRoom)
    const share = (index + 1) / count - (index === count - 1 ? radius / Math.max(distance, 1) : 0)
    const [cx, cy] = along(start, tip, share)
    return { cx, cy, rx: radius, ry: radius }
  }).filter(({ cx, cy, rx }) => !isBand(body) || (rx >= size * look.heavy && clear(body, cx, cy, rx, size, look)))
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
