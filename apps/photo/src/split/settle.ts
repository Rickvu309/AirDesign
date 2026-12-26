import { draw } from "./drawn.ts"
import { apart, type Bitmap, type Box, type Plate, type Shade } from "./kinds.ts"

const worst = 40
const halo = 6
const strip = 14
const mostHalo = 48
const mustGain = 0.8
const samples = 60
const roundMost = 80
const mustDiffer = 0.6

type Trial = { readonly picture: Bitmap; readonly under: Bitmap; readonly paper: Bitmap }

const clipped = ({ x, y, w, h }: Box, { width, height }: Bitmap): Box => {
  const [left, top] = [Math.max(0, Math.floor(x)), Math.max(0, Math.floor(y))]
  const [right, bottom] = [Math.min(width, Math.ceil(x + w)), Math.min(height, Math.ceil(y + h))]
  return { x: left, y: top, w: Math.max(0, right - left), h: Math.max(0, bottom - top) }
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
  const corners = cornersOf(plate.box, Math.min(half, Math.max(...plate.radius) + 8))
  const sizes = (own: number) => {
    const near = Array.from({ length: 21 }, (_, at) => Math.round(2 * own) / 2 - 4 + at / 2)
    return [...near.filter((each) => each >= 1 && each < half), 0, half]
  }
  const mean = plate.radius.reduce((sum, each) => sum + each, 0) / 4
  const same = least(
    sizes(mean).map((each) => [each, each, each, each] as const),
    (radius) => wrong(trial, { ...plate, radius }, corners),
  )
  const radius = same.map((own, corner) => {
    const one = (size: number) =>
      wrong(trial, { ...plate, radius: same.map((each, at) => (at === corner ? size : each)) as never }, [
        corners[corner]!,
      ])
    const other = least(sizes(plate.radius[corner]!), one)
    return one(other) < mustDiffer * one(own) ? other : own
  })
  return { ...plate, radius: (plate.edge?.dashed === true ? same : radius) as never }
}

function fitted(trial: Trial, plate: Plate): Plate {
  const { x, y, w, h } = plate.box
  if (Math.min(w, h) > roundMost || plate.edge !== null) return rounded(trial, plate)
  const around = [{ x: x - 3, y: y - 3, w: w + 6, h: h + 6 }]
  const wider = [0, 0.5, 1, 1.5, 2].map((by): Plate => {
    const half = Math.min(w, h) / 2 + by
    const box = { x: x - by, y: y - by, w: w + 2 * by, h: h + 2 * by }
    return { ...plate, box, radius: [half, half, half, half] }
  })
  return least([rounded(trial, plate), ...wider], (each) => wrong(trial, each, around))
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

function gain({ picture, under, paper }: Trial, plate: Plate): number {
  const { x, y, w, h } = clipped(plate.box, picture)
  const [across, down] = [Math.max(1, Math.floor(w / samples)), Math.max(1, Math.floor(h / samples))]
  let [before, after] = [0, 0]
  for (let row = y; row < y + h; row += down) {
    const from = (row * picture.width + x) * 3
    paper.rgb.set(under.rgb.subarray(from, from + w * 3), from)
    draw(paper, plate, { x, y: row, w, h: 1 })
    for (let at = from; at < from + w * 3; at += across * 3) {
      before += Math.min(worst, apart(picture.rgb, at, under.rgb, at))
      after += Math.min(worst, apart(picture.rgb, at, paper.rgb, at))
    }
  }
  return after / Math.max(1, before)
}

export function settled(trial: Trial, guess: Plate): Plate | null {
  const windows = sidesOf(guess.box, halo)
  const plain = { ...guess, edge: null }
  const edged =
    guess.edge === null || guess.edge.dashed ? guess : least([guess, plain], (plate) => wrong(trial, plate, windows))
  const plate = shaded(trial, fitted(trial, edged))
  return gain(trial, plate) < mustGain ? plate : null
}
