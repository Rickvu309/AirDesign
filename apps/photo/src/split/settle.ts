import { draw } from "./drawn.ts"
import { apart, type Bitmap, type Box, type Plate, type Shade } from "./kinds.ts"

const worst = 40
const halo = 6
const strip = 14
const mostHalo = 48
const covered = 24
const mustGain = 0.8
const samples = 60
const roundMost = 80
const nearlyHalf = 0.47
const perhapsRound = 0.2
const mustDiffer = 0.6
const roundWays = [
  ...[0, 0.5, 1, 1.5, 2].map((by) => [by, by, by, by] as const),
  ...([1, 2] as const).flatMap((by) => [
    [by, 0, 0, 0] as const,
    [0, by, 0, 0] as const,
    [0, 0, by, 0] as const,
    [0, 0, 0, by] as const,
    [by, 0, by, 0] as const,
    [0, by, 0, by] as const,
  ]),
]

type Four = [number, number, number, number]
type Trial = { readonly picture: Bitmap; readonly under: Bitmap; readonly paper: Bitmap }

const clipped = ({ x, y, w, h }: Box, { width, height }: Bitmap): Box => {
  const [left, top] = [Math.max(0, Math.floor(x)), Math.max(0, Math.floor(y))]
  const [right, bottom] = [Math.min(width, Math.ceil(x + w)), Math.min(height, Math.ceil(y + h))]
  if (right <= left || bottom <= top) return { x: 0, y: 0, w: 0, h: 0 }
  return { x: left, y: top, w: right - left, h: bottom - top }
}

function wrong({ picture, under, paper }: Trial, plate: Plate, windows: readonly Box[]): number {
  let sum = 0
  for (const window of windows) {
    const { x, y, w, h } = clipped(window, picture)
    for (let row = y; row < y + h; row += 1) {
      const from = (row * picture.width + x) * 3
      paper.rgb.set(under.rgb.subarray(from, from + w * 3), from)
    }
    draw(paper, plate, { x, y, w, h })
    for (let row = y; row < y + h; row += 1)
      for (let at = (row * picture.width + x) * 3, end = at + w * 3; at < end; at += 3)
        sum += Math.min(worst, apart(picture.rgb, at, paper.rgb, at))
  }
  return sum
}

function sidesOf({ x, y, w, h }: Box, out: number): Box[] {
  const [wide, high] = [Math.min(strip, w / 3), Math.min(strip, h / 3)]
  const deep = 4
  const [middle, centre] = [x + w * 0.3, y + h * 0.3]
  return [
    { x: middle, y: y - out, w: wide, h: out + deep },
    { x: middle, y: y + h - deep, w: wide, h: out + deep },
    { x: x - out, y: centre, w: out + deep, h: high },
    { x: x + w - deep, y: centre, w: out + deep, h: high },
  ]
}

function cornersOf({ x, y, w, h }: Box, side: number): readonly Box[] {
  const size = side + 2
  return [
    { x: x - 2, y: y - 2, w: size, h: size },
    { x: x + w - side, y: y - 2, w: size, h: size },
    { x: x + w - side, y: y + h - side, w: size, h: size },
    { x: x - 2, y: y + h - side, w: size, h: size },
  ]
}

function least<T>(choices: readonly T[], cost: (choice: T) => number): T {
  let best = choices[0] as T
  let low = cost(best)
  for (const choice of choices.slice(1)) {
    const own = cost(choice)
    if (own < low - 0.5) [best, low] = [choice, own]
  }
  return best
}

function rounded(trial: Trial, plate: Plate): Plate {
  const half = Math.min(plate.box.w, plate.box.h) / 2
  const reach = Math.max(...plate.radius) + 8
  const corners = cornersOf(plate.box, Math.min(half, reach))
  const sizes = (own: number) => {
    const near = Array.from({ length: 21 }, (_, at) => Math.round(2 * own) / 2 - 4 + at / 2)
    return [own, 0, ...near.filter((each) => each >= 1 && each < half), ...(half <= reach ? [half] : [])]
  }
  const mean = plate.radius.reduce((sum, each) => sum + each, 0) / 4
  const same = least(
    sizes(mean).map((each) => [each, each, each, each] as const),
    (radius) => wrong(trial, { ...plate, radius }, corners),
  )
  const radius = same.map((shared, corner) => {
    const one = (size: number) =>
      wrong(trial, { ...plate, radius: same.map((each, at) => (at === corner ? size : each)) as never }, [
        corners[corner]!,
      ])
    const guess = plate.radius[corner]!
    const own = least([guess, shared], one)
    const other = least(sizes(guess), one)
    return one(other) < mustDiffer * one(own) ? other : own
  })
  return { ...plate, radius: (plate.edge?.dashed === true ? same : radius) as never }
}

function snapped(trial: Trial, plate: Plate): Plate {
  const { x, y, w, h } = plate.box
  if ([x, y, w, h].every(Number.isInteger)) return plate
  const between = (left: number, top: number, right: number, low: number): Plate => ({
    ...plate,
    box: { x: left, y: top, w: right - left, h: low - top },
  })
  const near = between(...([x, y, x + w, y + h].map(Math.round) as Four))
  const out = between(Math.floor(x), Math.floor(y), Math.ceil(x + w), Math.ceil(y + h))
  return least([near, out, plate], (each) => wrong(trial, each, sidesOf(out.box, 2)))
}

function fitted(trial: Trial, plate: Plate): Plate {
  const { x, y, w, h } = plate.box
  const side = Math.min(w, h)
  const share = Math.min(...plate.radius) / side
  if (share <= (side > roundMost ? nearlyHalf : perhapsRound) || plate.edge !== null) return rounded(trial, plate)
  const around = [{ x: x - 5, y: y - 5, w: w + 10, h: h + 10 }]
  const cost = (each: Plate) => wrong(trial, each, around)
  const widerThan = ({ box: own }: Plate) =>
    roundWays.map(([left, top, right, low]): Plate => {
      const box = { x: own.x - left, y: own.y - top, w: own.w + left + right, h: own.h + top + low }
      const half = Math.min(box.w, box.h) / 2
      return { ...plate, box, radius: [half, half, half, half] }
    })
  const first = least(widerThan(plate), cost)
  return least([rounded(trial, plate), first, ...widerThan(first)], cost)
}

function shaded(trial: Trial, plate: Plate): Plate {
  if (plate.shade === null) return plate
  const out = Math.min(mostHalo, Math.ceil(plate.shade.blur + plate.shade.down) + 4)
  const windows = sidesOf(plate.box, out)
  const cost = (shade: Shade | null) => wrong(trial, { ...plate, shade }, windows)
  let shade = plate.shade
  for (let round = 0; round < 2; round += 1) {
    const { strength, blur, down } = shade
    shade = least(
      [1, 0.6, 0.75, 0.88, 1.15, 1.35, 1.7].map((by) => ({ ...shade, strength: Math.min(0.95, strength * by) })),
      cost,
    )
    shade = least(
      [1, 0.6, 0.8, 1.25, 1.6].map((by) => ({ ...shade, blur: blur * by })),
      cost,
    )
    shade = least(
      [0, -4, -2, -1, 1, 2, 4].map((by) => ({ ...shade, down: Math.max(0, down + by) })),
      cost,
    )
  }
  return { ...plate, shade: least([null, shade], cost) }
}

function gain({ picture, under, paper }: Trial, plate: Plate, isLeft?: (cell: number) => boolean): number {
  const { x, y, w, h } = clipped(plate.box, picture)
  const [across, down] = [Math.max(1, Math.floor(w / samples)), Math.max(1, Math.floor(h / samples))]
  let [before, after] = [0, 0]
  for (let row = y; row < y + h; row += down) {
    const from = (row * picture.width + x) * 3
    paper.rgb.set(under.rgb.subarray(from, from + w * 3), from)
    draw(paper, plate, { x, y: row, w, h: 1 })
    for (let at = from; at < from + w * 3; at += across * 3) {
      if (isLeft?.(at / 3) === true) continue
      const [was, is] = [apart(picture.rgb, at, under.rgb, at), apart(picture.rgb, at, paper.rgb, at)]
      if (was > covered && is > covered) continue
      before += was
      after += is
    }
  }
  return after / Math.max(1, before)
}

export function settled(trial: Trial, guess: Plate, isLaidLater?: (cell: number) => boolean): Plate | null {
  const windows = sidesOf(guess.box, halo)
  const plain = { ...guess, edge: null }
  const edged =
    guess.edge === null || guess.edge.dashed ? guess : least([guess, plain], (plate) => wrong(trial, plate, windows))
  const plate = shaded(trial, fitted(trial, snapped(trial, edged)))
  if (gain(trial, plate) < mustGain) return plate
  return isLaidLater !== undefined && gain(trial, plate, isLaidLater) < mustGain ? plate : null
}
