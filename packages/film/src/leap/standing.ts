import { clamp, mix, radians } from "../pose/numbers.js"

type Pixels = Pick<ImageData, "data" | "width" | "height">
type Point = readonly [number, number]
type Edges = { left: number; right: number; low: number; high: number }

export type Standing = {
  readonly box: { readonly x: number; readonly y: number; readonly half: number }
  readonly print: { readonly x: number; readonly y: number; readonly width: number; readonly height: number }
  readonly lean: number
  readonly body: Readonly<Edges>
  readonly base: readonly number[]
  readonly thick: number
  readonly rolls: boolean
  readonly shine: number
  readonly pale: boolean
}

const opaque = 127
const spare = 1.08
const steepest = 50
const leansFrom = 12
const baseSteps = 32
const footSteps = 64
const deepestFoot = 0.13

function hullOf(points: readonly Point[]): Point[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const turns = (o: Point, a: Point, b: Point) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const half = (list: readonly Point[]) => {
    const hull: Point[] = []
    for (const point of list) {
      while (hull.length > 1 && turns(hull.at(-2)!, hull.at(-1)!, point) <= 0) hull.pop()
      hull.push(point)
    }
    return hull.slice(0, -1)
  }
  return [...half(sorted), ...half(sorted.toReversed())]
}

const turned = ([x, y]: Point, angle: number): Point => [
  x * Math.cos(angle) - y * Math.sin(angle),
  x * Math.sin(angle) + y * Math.cos(angle),
]

function restingLean(hull: readonly Point[], middle: Point, size: number): number {
  let best = 0
  let most = 0
  for (let degrees = -steepest; degrees <= steepest; degrees++) {
    const angle = -degrees * radians
    const at = hull.map((point) => turned(point, angle))
    const low = Math.min(...at.map(([, y]) => y))
    const base = at.filter(([, y]) => y < low + size * 0.035).map(([x]) => x)
    const left = Math.min(...base)
    const wide = Math.max(...base) - left
    const share = (turned(middle, angle)[0] - left) / wide
    if (wide < size * 0.2 || share < 0.08 || share > 0.92) continue
    const score = wide / size - Math.abs(degrees) / 150
    if (score <= most) continue
    most = score
    best = degrees
  }
  return Math.abs(best) > leansFrom ? -best * radians : 0
}

function edgesOf(points: readonly Point[]): Edges {
  const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)]
  return { left: Math.min(...xs), right: Math.max(...xs), low: Math.min(...ys), high: Math.max(...ys) }
}

function gentle(line: number[], most: number) {
  for (let at = 1; at < line.length; at++) line[at] = Math.min(line[at]!, line[at - 1]! + most)
  for (let at = line.length - 2; at >= 0; at--) line[at] = Math.min(line[at]!, line[at + 1]! + most)
}

function underside(spots: readonly Point[], { left, right, low }: Edges): number[] {
  const line = Array.from({ length: baseSteps + 1 }, (_, step) => {
    const x = mix(left, right, step / baseSteps)
    let under = Infinity
    for (const [index, spot] of spots.entries()) {
      const next = spots[(index + 1) % spots.length]!
      const [a, b] = spot[0] < next[0] ? [spot, next] : [next, spot]
      if (x < a[0] - 1e-6 || x > b[0] + 1e-6) continue
      const wide = b[0] - a[0]
      under = Math.min(under, wide < 1e-6 ? Math.min(a[1], b[1]) : mix(a[1], b[1], (x - a[0]) / wide))
    }
    return Number.isFinite(under) ? clamp(under - low, 0, deepestFoot) : 0
  })
  gentle(line, ((right - left) / baseSteps) * 0.6)
  return line
}

type Foot = { readonly x: number; readonly low: number; readonly more: number }

function feetOf(edge: Float32Array, base: readonly number[], wide: number): Foot[] {
  const hangs = (at: number, way: 1 | -1) => {
    let top = edge[at]!
    for (let next = at + way; next >= 0 && next < edge.length; next += way) {
      if (edge[next]! < edge[at]! || (way > 0 && edge[next] === edge[at])) return top > edge[at]! + 0.1
      top = Math.max(top, edge[next]!)
    }
    return true
  }
  const feet: Foot[] = []
  const found = [...edge.keys()].filter((at) => edge[at]! < 0.3 && hangs(at, -1) && hangs(at, 1))
  for (const at of found.sort((a, b) => edge[a]! - edge[b]!)) {
    const x = (at / footSteps) * wide
    const low = edge[at]!
    const [nearest] = feet.toSorted((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))
    if (nearest !== undefined && low - nearest.low >= Math.abs(nearest.x - x)) continue
    feet.push({ x, low, more: Math.max(0, low - base[Math.round(at / 2)]!) })
  }
  return feet.sort((a, b) => a.x - b.x)
}

function reachBack(base: readonly number[], feet: readonly Foot[], wide: number): number[] {
  if (feet.length < 2) return [...base]
  return base.map((under, step) => {
    const x = (step / baseSteps) * wide
    const next = feet.findIndex((foot) => foot.x >= x)
    const right = feet.at(next)!
    const left = feet[Math.max(0, (next < 0 ? feet.length : next) - 1)]!
    const share = right.x > left.x ? clamp((x - left.x) / (right.x - left.x)) : 1
    return under + mix(left.more, right.more, share)
  })
}

function deepestIn(inside: Uint8Array, width: number, height: number): number {
  const far = new Float32Array(inside.length)
  const nearer = (at: number, ways: readonly (readonly [number, number])[]) =>
    Math.min(...ways.map(([step, cost]) => far[at + step]! + cost))
  const before = [
    [-1, 1],
    [-width, 1],
    [-width - 1, 1.4],
    [1 - width, 1.4],
  ] as const
  const after = before.map(([step, cost]) => [-step, cost] as const)
  const inner = (x: number, y: number) => x > 0 && y > 0 && x < width - 1 && y < height - 1
  for (let at = 0; at < far.length; at++)
    if (inside[at] && inner(at % width, Math.floor(at / width))) far[at] = nearer(at, before)
  let deepest = 0
  for (let at = far.length - 1; at >= 0; at--) {
    if (!inside[at] || !inner(at % width, Math.floor(at / width))) continue
    far[at] = Math.min(far[at]!, nearer(at, after))
    deepest = Math.max(deepest, far[at]!)
  }
  return deepest
}

const brightest = 175
const paper = [247, 245, 240] as const

function tonesOf(photo: Pixels, cut: Pixels): Pick<Standing, "shine" | "pale"> {
  const light: number[] = []
  const behind = [0, 0, 0]
  let count = 0
  for (let at = 0; at < photo.data.length; at += 12) {
    const colour = [photo.data[at]!, photo.data[at + 1]!, photo.data[at + 2]!] as const
    const cover = cut.data[at + 3]!
    if (cover > opaque) light.push(0.3 * colour[0] + 0.6 * colour[1] + 0.1 * colour[2])
    if (cover >= 20) continue
    count++
    for (const side of [0, 1, 2] as const) behind[side]! += colour[side]
  }
  const high = light.sort((a, b) => a - b)[Math.floor(light.length * 0.9)] ?? brightest
  const off = paper.map((value, side) => value - behind[side]! / Math.max(1, count))
  return { shine: clamp(brightest / Math.max(40, high), 1, 2.2), pale: count > 0 && Math.hypot(...off) < 60 }
}

const placed = (middle: number, long: number, all: number) => clamp(middle - long / 2, 0, all - long)

export function standingOf(photo: Pixels, cut: Pixels, lean?: number): Standing {
  const { width, height } = cut
  const inside = new Uint8Array(width * height)
  const rim: Point[] = []
  const sum = [0, 0]
  let count = 0
  for (let y = 0; y < height; y++) {
    let [first, last] = [-1, -1]
    for (let x = 0; x < width; x++) {
      if (cut.data[(y * width + x) * 4 + 3]! <= opaque) continue
      inside[y * width + x] = 1
      if (first < 0) first = x
      last = x
      sum[0]! += x
      sum[1]! -= y
      count++
    }
    if (first >= 0) rim.push([first, -y], [last, -y])
  }
  if (count === 0) throw new Error("empty picture")
  const hull = hullOf(rim)
  const { left, right, low, high } = edgesOf(rim)
  const [x, y] = [(left + right) / 2, (low + high) / 2]
  const [across, rise] = [right - left + 1, high - low + 1]
  const size = Math.max(across, rise)
  const half = (size / 2) * spare
  const angle = lean ?? restingLean(hull, [sum[0]! / count, sum[1]! / count], size)
  const stood = (point: Point) => turned([(point[0] - x) / half, (point[1] - y) / half], angle)
  const spots = hull.map(stood)
  const body = edgesOf(spots)
  const wide = body.right - body.left
  const edge = new Float32Array(footSteps + 1).fill(Infinity)
  for (let at = 0; at < inside.length; at++) {
    if (!inside[at]) continue
    const [u, v] = stood([at % width, -Math.floor(at / width)])
    const step = clamp(Math.round(((u - body.left) / wide) * footSteps), 0, footSteps)
    edge[step] = Math.min(edge[step]!, v - body.low)
  }
  const flat = underside(spots, body)
  const round = Math.max(...hull.map((point) => Math.abs(Math.hypot(point[0] - x, point[1] - y) / (size / 2) - 1)))
  const rolls = round < 0.045 && count > 0.9 * Math.PI * (size / 2) ** 2
  const want = size / 0.6
  const tall = rise > across * 1.15
  const print = {
    width: Math.min(width, want * (tall ? 0.86 : 1.08)),
    height: Math.min(height, want * (tall ? 1.08 : 0.86)),
  }
  return {
    box: { x: x / width, y: -y / width, half: half / width },
    print: {
      x: placed(x, print.width, width) / width,
      y: placed(-y, print.height, height) / width,
      width: print.width / width,
      height: print.height / width,
    },
    lean: angle,
    body,
    base: rolls ? flat.map(() => 0) : reachBack(flat, feetOf(edge, flat, wide), wide),
    thick: clamp((deepestIn(inside, width, height) / half) * 0.85, 0.1, 0.42),
    rolls,
    ...tonesOf(photo, cut),
  }
}
