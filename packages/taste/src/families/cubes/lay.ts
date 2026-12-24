import { fixedFacts } from "../../tree/index.js"
import { cubeFacts as f } from "./facts.js"
import { type Dot, clustersOf, letterDots } from "./letters.js"

export type Tone = "lit" | "quiet" | "ink" | "paper" | `accent${1 | 2 | 3 | 4 | 5 | 6}`
export type Spot = readonly [across: number, up: number, near: number]
export type Cube = { readonly at: Spot; readonly tone: Tone }
export type Item = { readonly name: string; readonly value: number; readonly tone: Tone }
export type Laid = {
  readonly cubes: readonly Cube[]
  readonly tilt: number
  readonly spots: readonly Spot[]
}

const across = (count: number) => Array.from({ length: count }, (_, at) => at)
const half = 1 / 2

function box([x0, y0, z0]: Spot, [w, h, d]: Spot, tone: Tone) {
  return across(w * h * d).map((at): Cube => ({
    at: [x0 + (at % w), y0 + (Math.floor(at / w) % h), z0 + Math.floor(at / (w * h))],
    tone,
  }))
}

export const barSteps = (values: readonly number[]): readonly number[] => {
  const most = Math.max(...values)
  return values.map((value) => (value === 0 ? 0 : Math.max(1, Math.round((value / most) * f.barTall))))
}

export function ringSteps(values: readonly number[]): readonly number[] {
  const whole = values.reduce((sum, value) => sum + value, 0)
  const steps = values.map((value) =>
    value === 0 ? 0 : Math.max(1, Math.floor((value / whole) * fixedFacts.percentPerWhole)),
  )
  const short = values.map((value, at) => ({ at, owed: (value / whole) * fixedFacts.percentPerWhole - steps[at]! }))
  for (
    let spare = fixedFacts.percentPerWhole - steps.reduce((sum, step) => sum + step, 0);
    spare !== 0;
    spare -= Math.sign(spare)
  ) {
    const [next] = short
      .filter(({ at }) => steps[at]! > (spare < 0 ? 1 : 0))
      .toSorted((one, two) => Math.sign(spare) * (two.owed - one.owed))
    if (next === undefined) break
    steps[next.at]! += Math.sign(spare)
    next.owed -= Math.sign(spare)
  }
  return steps
}

export function layBars(items: readonly Item[], aspect: number): Laid {
  const room = Math.round((f.barTall * aspect * f.barFill) / items.length) - f.barWide
  const gap = Math.min(f.mostApart, Math.max(f.barApart, room))
  const steps = barSteps(items.map(({ value }) => value))
  const placed = items.map((item, at) => ({
    item,
    from: at * (f.barWide + gap),
    tall: steps[at]!,
  }))
  return {
    tilt: f.tilt,
    cubes: placed.flatMap(({ item, from, tall }) => box([from, 0, 0], [f.barWide, tall, f.barDeep], item.tone)),
    spots: placed.map(({ from }) => [from + f.barWide * half, 0, f.barDeep * half]),
  }
}

export function layRing(items: readonly Item[]): Laid {
  const steps = ringSteps(items.map(({ value }) => value))
  const ends = steps.map(
    (_, at) => steps.slice(0, at + 1).reduce((sum, step) => sum + step, 0) / fixedFacts.percentPerWhole,
  )
  const span = f.ringOuter * 2
  const cubes = across(span * span).flatMap((at) => {
    const [x, z] = [at % span, Math.floor(at / span)]
    const [dx, dz] = [x + half - f.ringOuter, z + half - f.ringOuter]
    const reach = Math.hypot(dx, dz)
    if (reach > f.ringOuter || reach < f.ringInner) return []
    const share = (Math.atan2(dx, -dz) / (Math.PI * 2) + 1) % 1
    const part =
      items[
        Math.max(
          0,
          ends.findIndex((end) => share < end),
        )
      ]!
    return across(f.ringTall).map((y): Cube => ({ at: [x, y, z], tone: part.tone }))
  })
  return { tilt: f.ringTilt, cubes, spots: [] }
}

export function layPart(count: number, total: number, aspect: number): Laid {
  const unit = total <= f.fewUnits ? f.bigUnit : f.smallUnit
  const wanted = Math.round(Math.sqrt(total * aspect) / f.countBy) * f.countBy
  const columns = Math.min(total, Math.max(f.countBy, wanted))
  const rows = Math.ceil(total / columns)
  return {
    tilt: f.tilt,
    spots: [],
    cubes: across(total).flatMap((at) =>
      box(
        [(at % columns) * (unit + 1), (rows - 1 - Math.floor(at / columns)) * (unit + 1), 0],
        [unit, unit, unit],
        at < count ? "lit" : "quiet",
      ),
    ),
  }
}

const accents = ["accent1", "accent2", "accent3", "accent4", "accent5", "accent6"] as const

export const pictureTones: Readonly<Record<string, Tone>> = {
  ...Object.fromEntries(accents.map((tone, at) => [at + 1, tone])),
  k: "ink",
  w: "paper",
  g: "quiet",
}

export function layPicture(rows: readonly string[]): Laid {
  const drawn = rows.flatMap((row, at) =>
    [...row].flatMap((cell, x) => {
      const tone = pictureTones[cell]
      return tone === undefined ? [] : [{ x, up: rows.length - 1 - at, tone }]
    }),
  )
  const floor = Math.min(...drawn.map(({ up }) => up))
  return {
    tilt: f.tilt,
    spots: [],
    cubes: drawn.flatMap(({ x, up, tone }) => box([x, up - floor, 0], [1, 1, f.pictureDeep], tone)),
  }
}

export function layWord(word: string): Laid | undefined {
  let x = 0
  const dots: Dot[] = []
  for (const cluster of clustersOf(word)) {
    if (cluster === " ") {
      x += f.spaceWide
      continue
    }
    const letter = letterDots(cluster)
    if (letter === undefined) return undefined
    dots.push(...letter.dots.map(([across, up]) => [x + across, up] as const))
    x += letter.wide + f.letterApart
  }
  if (dots.length === 0) return undefined
  const floor = Math.min(...dots.map(([, up]) => up))
  return {
    tilt: f.tilt,
    spots: [],
    cubes: dots.flatMap(([across, up]) => box([across, up - floor, 0], [1, 1, f.wordDeep], "lit")),
  }
}
