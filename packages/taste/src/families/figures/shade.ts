import { figureFacts as f } from "./facts.js"
import { type Flat, type Point, type View, dot, hullOf, project, toward } from "./camera.js"
import { type Faces, type Stroke, kept, shadeOf } from "./faces.js"
import { type End, type Station, add, normalOf, pointOf, scaled, sub, unit } from "./round.js"

type Tally = { work: number }
type Arc = { readonly label: number; readonly from: number; readonly to: number }
type Pair = { readonly low: Station; readonly high: Station }
type Level = Pair & { readonly u: number; readonly arcs: readonly Arc[] }
export type Loft = {
  readonly stations: readonly Station[]
  readonly ends: readonly [End, End]
  readonly pipe: boolean
}

const turn = Math.PI * 2
const hidden = -1
const lightest = f.shades

const pointAt = ({ low, high, u }: Pair & { readonly u: number }, angle: number): Point => {
  const [a, b] = [pointOf(low, angle), pointOf(high, angle)]
  return add(a, scaled(sub(b, a), u))
}
const normalAt = ({ low, high, u }: Pair & { readonly u: number }, angle: number): Point => {
  const [a, b] = [normalOf(low, low.above, angle), normalOf(high, high.below, angle)]
  return unit(add(scaled(a, 1 - u), scaled(b, u)))
}

function arcsBy(label: (angle: number) => number, tally: Tally): readonly Arc[] {
  const count = f.samples
  const step = turn / count
  const labels: number[] = []
  for (let at = 0; at < count; at += 1) labels.push(label(at * step))
  tally.work += count * f.labelWork
  if (labels.every((each) => each === labels[0])) return [{ label: labels[0]!, from: 0, to: turn }]
  const cuts: { readonly at: number; readonly after: number }[] = []
  labels.forEach((here, at) => {
    const next = labels[(at + 1) % count]!
    if (next === here) return
    let [low, high] = [at * step, (at + 1) * step]
    for (let round = 0; round < f.bisect; round += 1) {
      const middle = (low + high) / 2
      if (label(middle % turn) === here) low = middle
      else high = middle
    }
    tally.work += f.bisect * f.labelWork
    cuts.push({ at: (low + high) / 2, after: next })
  })
  return cuts.map(({ at, after }, index) => {
    const next = cuts[(index + 1) % cuts.length]!
    return { label: after, from: at, to: next.at > at ? next.at : next.at + turn }
  })
}

function labeller(pair: Pair, u: number, view: View): (angle: number) => number {
  const eye = toward(view)
  const sides = [
    { station: pair.low, side: pair.low.above, weight: 1 - u },
    { station: pair.high, side: pair.high.below, weight: u },
  ].filter(({ weight }) => weight > 0)
  const normal: [number, number, number] = [0, 0, 0]
  return (angle) => {
    const [c, s] = [Math.cos(angle), Math.sin(angle)]
    let [nx, ny, nz] = [0, 0, 0]
    for (let at = 0; at < sides.length; at += 1) {
      const { station, side, weight } = sides[at]!
      const { u: eu, v: ev } = station
      const [wx, wy, wz] = [eu[0] * c + ev[0] * s, eu[1] * c + ev[1] * s, eu[2] * c + ev[2] * s]
      if (side === "bent") {
        const m = station.m
        const along = wx * m[0] + wy * m[1] + wz * m[2]
        const [x, y, z] = [wx - along * m[0], wy - along * m[1], wz - along * m[2]]
        const size = Math.hypot(x, y, z) || 1
        ;[nx, ny, nz] = [nx + (x / size) * weight, ny + (y / size) * weight, nz + (z / size) * weight]
      } else {
        const a = station.a
        nx += (side.nr * wx + side.na * a[0]) * weight
        ny += (side.nr * wy + side.na * a[1]) * weight
        nz += (side.nr * wz + side.na * a[2]) * weight
      }
    }
    const size = Math.hypot(nx, ny, nz) || 1
    if ((nx * eye[0] + ny * eye[1] + nz * eye[2]) / size <= f.level) return hidden
    ;[normal[0], normal[1], normal[2]] = [nx / size, ny / size, nz / size]
    return shadeOf(normal, view) ?? lightest
  }
}

function levelOf(pair: Pair, u: number, view: View, tally: Tally): Level {
  return { ...pair, u, arcs: arcsBy(labeller(pair, u, view), tally) }
}

function nestedOf(level: Level, tone: number): Level {
  const mapped = level.arcs.map((arc) => ({
    ...arc,
    label: arc.label < 0 ? hidden : arc.label <= tone ? tone : lightest,
  }))
  const merged: Arc[] = []
  for (const arc of mapped) {
    const last = merged.at(-1)
    if (last !== undefined && last.label === arc.label) merged[merged.length - 1] = { ...last, to: arc.to }
    else merged.push(arc)
  }
  const [first, last] = [merged[0]!, merged.at(-1)!]
  if (merged.length > 1 && first.label === last.label) {
    merged.shift()
    merged[merged.length - 1] = { ...last, to: first.to + turn }
  }
  return { ...level, arcs: merged.length === 1 ? [{ label: merged[0]!.label, from: 0, to: turn }] : merged }
}

const bendOf = (low: Station, high: Station) => low.corner !== undefined && low.corner === high.corner

function evenly(stations: readonly Station[]) {
  if (stations.length < f.triple) return false
  const gaps = stations
    .slice(1)
    .map((station, at) => Math.hypot(station.s - stations[at]!.s, station.r - stations[at]!.r))
  return Math.max(...gaps) <= Math.min(...gaps) * f.evenSpacing
}

const centre = ({ from, to }: Arc) => (from + to) / 2
const wrapped = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))

function matched(a: readonly Arc[], b: readonly Arc[]): number | undefined {
  if (a.length !== b.length) return undefined
  let best: { shift: number; gap: number } | undefined
  for (let shift = 0; shift < b.length; shift += 1) {
    if (!a.every((arc, at) => arc.label === b[(at + shift) % b.length]!.label)) continue
    const gap = Math.abs(wrapped(centre(a[0]!) - centre(b[shift]!)))
    if (best === undefined || gap < best.gap) best = { shift, gap }
  }
  return best?.shift
}

const near = (reference: Arc, arc: Arc): Arc => {
  const shift = Math.round((centre(reference) - centre(arc)) / turn) * turn
  return { label: arc.label, from: arc.from + shift, to: arc.to + shift }
}

function simplified(points: readonly Flat[], tolerance: number): readonly Flat[] {
  if (points.length < f.triple) return points
  const [first, last] = [points[0]!, points.at(-1)!]
  const [dx, dy] = [last[0] - first[0], last[1] - first[1]]
  const length = Math.hypot(dx, dy)
  let [far, worst] = [0, -1]
  points.forEach(([x, y], at) => {
    const gap =
      length < f.level
        ? Math.hypot(x - first[0], y - first[1])
        : Math.abs((x - first[0]) * dy - (y - first[1]) * dx) / length
    if (gap > worst) [far, worst] = [at, gap]
  })
  if (worst <= tolerance) return [first, last]
  return [...simplified(points.slice(0, far + 1), tolerance).slice(0, -1), ...simplified(points.slice(far), tolerance)]
}

const spent = { work: 0 }

function along(level: Level, from: number, to: number, view: View): readonly Flat[] {
  const count = Math.max(2, Math.ceil((Math.abs(to - from) / turn) * f.arcSamples))
  spent.work += count * f.arcWork
  const points = Array.from({ length: count + 1 }, (_, at) =>
    project(pointAt(level, from + ((to - from) * at) / count), view),
  )
  const radius = Math.max(level.low.r, level.high.r)
  return simplified(points, radius / f.coarseness)
}

function sheets(levels: readonly Level[], view: View, shades: Stroke[][], curve: (level: Level) => boolean) {
  const spans: { levels: Level[]; shifts: number[] }[] = []
  for (const level of levels) {
    const span = spans.at(-1)
    const last = span?.levels.at(-1)
    const shift = last === undefined ? undefined : matched(span!.levels[0]!.arcs, level.arcs)
    if (span !== undefined && last !== undefined && shift !== undefined) {
      span.levels.push(level)
      span.shifts.push(shift)
    } else spans.push({ levels: [level], shifts: [0] })
  }
  spans.forEach((span, index) => {
    const first = span.levels[0]!
    if (span.levels.length > 1)
      first.arcs.forEach((arc, at) => {
        if (arc.label < 0 || arc.label >= lightest) return
        const chain = [arc]
        span.levels.slice(1).forEach((level, step) => {
          const own = level.arcs[(at + span.shifts[step + 1]!) % level.arcs.length]!
          chain.push(near(chain.at(-1)!, own))
        })
        const last = span.levels.length - 1
        const head = along(first, chain[0]!.from, chain[0]!.to, view)
        const tail = along(span.levels[last]!, chain[last]!.to, chain[last]!.from, view)
        const toSide = span.levels
          .slice(1, last)
          .map((level, step) => project(pointAt(level, chain[step + 1]!.to), view))
        const fromSide = span.levels
          .slice(1, last)
          .map((level, step) => project(pointAt(level, chain[step + 1]!.from), view))
          .reverse()
        const bends = span.levels.slice(1).map(curve)
        const sideFlags = (length: number, reversed: boolean) =>
          Array.from(
            { length: length + 1 },
            (_, step) => step > 0 && step < length && bends[reversed ? length - step : step]!,
          )
        shades[arc.label]!.push({
          points: [...head, ...toSide, ...tail, ...fromSide],
          closed: true,
          curved: [
            ...head.slice(1).map(() => true),
            ...sideFlags(toSide.length, false),
            ...tail.slice(1).map(() => true),
            ...sideFlags(fromSide.length, true),
          ],
        })
      })
    const next = spans[index + 1]
    if (next !== undefined) strip(span.levels.at(-1)!, next.levels[0]!, view, shades)
  })
}

function strip(a: Level, b: Level, view: View, shades: Stroke[][]) {
  for (const arc of a.arcs) {
    if (arc.label < 0 || arc.label >= lightest) continue
    const head = along(a, arc.from, arc.to, view)
    const tail = along(b, arc.to, arc.from, view)
    shades[arc.label]!.push({
      points: [...head, ...tail],
      closed: true,
      curved: [...head.slice(1).map(() => true), false, ...tail.slice(1).map(() => true), false],
    })
  }
}

function refined(pair: Pair, view: View, tally: Tally, first: boolean): readonly Level[] {
  const out: Level[] = []
  const length = Math.hypot(...sub(pair.high.c, pair.low.c))
  const radius = Math.max(pair.low.r, pair.high.r, f.smallest)
  const deepest = Math.max(0, Math.min(f.refine, Math.ceil(Math.log2(length / radius / f.fineness))))
  const same = (x: Level, y: Level) => matched(x.arcs, y.arcs) !== undefined
  const walk = (x: Level, y: Level, depth: number) => {
    if (depth < deepest && !same(x, y)) {
      const middle = levelOf(pair, (x.u + y.u) / 2, view, tally)
      walk(x, middle, depth + 1)
      walk(middle, y, depth + 1)
      return
    }
    out.push(y)
  }
  const start = levelOf(pair, 0, view, tally)
  if (first) out.push(start)
  walk(start, levelOf(pair, 1, view, tally), 0)
  return out
}

function visibleArcs(test: (angle: number) => boolean, level: Level, view: View, tally: Tally): readonly Stroke[] {
  return arcsBy((angle) => (test(angle) ? 1 : 0), tally)
    .filter(({ label }) => label === 1)
    .map(({ from, to }) => {
      const points = along(level, from, to, view)
      return { points, closed: false, curved: points.slice(1).map(() => true) }
    })
}

function silhouette(station: Station, eye: Point, view: View): readonly [number, number] {
  const flat = sub(eye, scaled(station.m, dot(eye, station.m)))
  const [x, y] = [dot(station.u, flat), dot(station.v, flat)]
  const angle = Math.hypot(x, y) < f.level ? 0 : Math.atan2(-x, y)
  const tip = project(station.m, view)
  const base = project([0, 0, 0], view)
  const [tx, ty] = [tip[0] - base[0], tip[1] - base[1]]
  const middle = project(station.c, view)
  const side = (theta: number) => {
    const [px, py] = project(pointOf(station, theta), view)
    return (px - middle[0]) * -ty + (py - middle[1]) * tx
  }
  return side(angle) >= side(angle + Math.PI) ? [angle, angle + Math.PI] : [angle + Math.PI, angle]
}

export function roundFaces(loft: Loft, view: View, tally: Tally): Faces {
  spent.work = 0
  const faces = facesOfLoft(loft, view, tally)
  tally.work += spent.work
  return faces
}

function facesOfLoft({ stations, ends, pipe }: Loft, view: View, tally: Tally): Faces {
  const eye = toward(view)
  const shades: Stroke[][] = Array.from({ length: f.shades }, () => [])
  const creases: Stroke[] = []
  const pairs = stations.slice(1).map((high, at): Pair => ({ low: stations[at]!, high }))
  const runs: Pair[][] = []
  pairs.forEach((pair, at) => {
    if (at > 0 && !pair.low.sharp) runs.at(-1)!.push(pair)
    else runs.push([pair])
  })
  const edgeLevels: Level[] = []
  let previous: Level | undefined
  const even = evenly(stations)
  const curve = pipe ? (level: Level) => bendOf(level.low, level.high) : () => even
  runs.forEach((run, index) => {
    const levels = run.flatMap((pair, at) => refined(pair, view, tally, at === 0))
    for (let tone = 0; tone < lightest; tone += 1)
      sheets(
        levels.map((level) => nestedOf(level, tone)),
        view,
        shades,
        curve,
      )
    edgeLevels.push(levels[0]!, levels.at(-1)!)
    const before = previous
    previous = levels.at(-1)
    if (index > 0 && before !== undefined) {
      const [x, y] = [before, levels[0]!]
      const both = (angle: number) => dot(normalAt(x, angle), eye) > f.level && dot(normalAt(y, angle), eye) > f.level
      creases.push(...visibleArcs(both, y, view, tally))
    }
  })
  const [startLevel, endLevel] = [edgeLevels[0]!, edgeLevels.at(-1)!]
  const capFacing = ends.map((end, at) => {
    const station = at === 0 ? stations[0]! : stations.at(-1)!
    const outward = scaled(station.m, at === 0 ? -1 : 1)
    const facing = dot(outward, eye) > f.level
    if (end === "cut" || station.r < f.smallest) return false
    const level = at === 0 ? startLevel : endLevel
    const shown = (angle: number) => dot(normalAt(level, angle), eye) > f.level
    if (end === "crease" || facing) creases.push(...visibleArcs(shown, level, view, tally))
    if (end === "cap" && facing) {
      const tone = shadeOf(outward, view)
      const ring = along(level, 0, turn, view).slice(0, -1)
      if (tone !== undefined)
        for (let layer = tone; layer < lightest; layer += 1)
          shades[layer]!.push({ points: ring, closed: true, curved: ring.map(() => true) })
    }
    return facing
  })
  if (!pipe) {
    const count = f.samples
    const points = stations.flatMap((station) =>
      Array.from({ length: count }, (_, at) => project(pointOf(station, (at / count) * turn), view)),
    )
    tally.work += points.length * f.arcWork
    const hull = hullOf(points)
    const curvy = even
    const curved = hull.map((at, step) => {
      const next = hull[(step + 1) % hull.length]!
      const sameRing = Math.floor(at / count) === Math.floor(next / count)
      return sameRing
        ? Math.abs((at % count) - (next % count)) <= 1 || Math.abs((at % count) - (next % count)) === count - 1
        : curvy
    })
    const cut = hull.map((at) => {
      const ring = Math.floor(at / count)
      return (ring === 0 && ends[0] === "cut") || (ring === stations.length - 1 && ends[1] === "cut")
    })
    const outline = hull.map((at) => points[at]!)
    return {
      hull: { points: outline, closed: true, curved },
      outline: kept(outline, cut, true, curved),
      shades,
      creases,
      nested: true,
    }
  }
  const sides = stations.map((station) => silhouette(station, eye, view))
  const left = stations.map((station, at) => project(pointOf(station, sides[at]![0]), view))
  const right = stations.map((station, at) => project(pointOf(station, sides[at]![1]), view))
  const endArc = (at: 0 | 1) => {
    const station = at === 0 ? stations[0]! : stations.at(-1)!
    const [l, r] = sides[at === 0 ? 0 : stations.length - 1]!
    const flat = sub(eye, scaled(station.m, dot(eye, station.m)))
    const front = Math.atan2(dot(station.v, flat), dot(station.u, flat))
    const back = ends[at] === "cap" && capFacing[at]
    const through = back ? front + Math.PI : front
    const [from, to] = at === 1 ? [l, r] : [r, l]
    let sweep = to - from
    sweep = ((sweep % turn) + turn) % turn
    const middle = (((through - from) % turn) + turn) % turn < sweep
    const span = middle ? sweep : sweep - turn
    const level = at === 0 ? startLevel : endLevel
    return along(level, from, from + span, view)
  }
  const tail = endArc(1)
  const head = endArc(0)
  const ribbon = [...left, ...tail.slice(1, -1), ...[...right].reverse(), ...head.slice(1, -1)]
  const curvedRun = (length: number) => Array.from({ length }, () => true)
  const chain = stations.slice(1).map((station, at) => bendOf(stations[at]!, station))
  const body: Stroke = {
    points: ribbon,
    closed: true,
    curved: [...chain, ...tail.slice(1).map(() => true), ...[...chain].reverse(), ...head.slice(1).map(() => true)],
  }
  const outline: Stroke[] = [
    { points: left, closed: false, curved: chain },
    { points: right, closed: false, curved: [...chain] },
    ...([0, 1] as const).flatMap((at) => {
      if (ends[at] === "cut") return []
      const arc = at === 0 ? head : tail
      return [{ points: arc, closed: false, curved: curvedRun(arc.length - 1) }]
    }),
  ]
  return { hull: body, outline, shades, creases, nested: true }
}
