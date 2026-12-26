import { Color, SRGBColorSpace } from "three"
import { type Film, framesIn } from "../film.js"
import { clamp, dice, radians } from "../pose/numbers.js"
import type { Circle } from "./edges.js"
import { apart, type Known, rich, seenAs } from "./known.js"

export const acts = ["alone", "grid", "fan", "burst", "piece", "echo", "world"] as const
type RoundAct = (typeof acts)[number]
type Tempo = Pick<Film, "bpm" | "fps">

const shortest = 0.2
const changes = 0.45
const flickers = 2
const papers = [
  "rgb(134, 190, 232)",
  "rgb(255, 194, 26)",
  "rgb(245, 138, 31)",
  "rgb(34, 184, 204)",
  "rgb(255, 127, 168)",
  "rgb(154, 218, 76)",
  "rgb(239, 74, 52)",
  "rgb(123, 108, 240)",
  "rgb(243, 236, 224)",
  "rgb(31, 79, 216)",
]

const countsFor = function* (count: number): Generator<readonly [number, number, number]> {
  for (let long = 0; long <= count; long++)
    for (let middle = 0; middle <= count - long; middle++) yield [long, middle, count - long - middle]
}

export function cutsAt(pace: readonly number[], tempo: Tempo): number[] {
  let beat = 0
  const cuts = [0, ...pace.map((beats) => Math.round(framesIn(tempo, (beat += beats))))]
  return [...cuts.slice(0, -1), Math.max(1, cuts.at(-1)!)]
}

function runsFor(count: number, beats: number): number[][] {
  const runs: number[][] = []
  for (let top = 0.25; top < beats; top *= 2)
    for (const counts of countsFor(count - 1)) {
      const run = counts.flatMap((many, half) => Array.from({ length: many }, () => top / 2 ** half))
      const last = beats - run.reduce((sum, part) => sum + part, 0)
      if (last > 0 && last <= 2 * run[0]!) runs.push([...run, last])
    }
  return runs
}

function unevenness(run: readonly number[], beats: number): number {
  const last = run.at(-1)!
  const sizes = [...new Set(run.slice(0, -1))]
  const parts = sizes.map((size) => (run.slice(0, -1).filter((part) => part === size).length * size) / (beats - last))
  const uneven = parts.reduce((sum, part) => sum + (part - 1 / parts.length) ** 2, 0)
  const wanted = Math.max(run[0]!, Math.min(1.5, beats / run.length))
  return uneven + Math.abs(Math.log2(last / wanted)) + (3 - parts.length) * 0.15
}

export function paceOf(count: number, beats: number, tempo: Tempo): number[] {
  const least = Math.ceil(shortest * tempo.fps - 1e-6)
  const fits = (run: readonly number[]) => {
    const cuts = cutsAt(run, tempo)
    return cuts.every((cut, at) => at === 0 || cut - cuts[at - 1]! >= least)
  }
  for (let shown = count; shown > 1; shown--) {
    const even = Array.from({ length: shown }, () => beats / shown)
    const runs = runsFor(shown, beats).filter(fits)
    if (runs.length === 0 && fits(even)) return even
    if (runs.length > 0)
      return runs.reduce((best, run) => (unevenness(run, beats) < unevenness(best, beats) ? run : best))
  }
  return [beats]
}

export function spinOf(
  cuts: readonly number[],
  spokes: readonly number[],
  turn: number,
  tempo: Tempo,
): (frame: number) => number {
  const beat = framesIn(tempo, 1)
  const last = cuts.at(-1)!
  const turned = [0]
  for (let frame = 0, at = 0; frame < last; frame++) {
    while (frame >= cuts[at + 1]!) at++
    const long = cuts[at + 1]! - cuts[at]!
    const rush = Math.min(1, beat / long / 4)
    const ends = at === cuts.length - 2 && cuts.length > 4
    const slow = ends ? (1 - (frame - cuts[at]!) / long) ** 1.6 : 1
    const wanted = (190 + 240 * rush) * slow * turn
    const most = (360 * flickers) / Math.max(1, spokes[at]!)
    turned.push(turned[frame]! + (clamp(wanted, -most, most) * radians) / tempo.fps)
  }
  return (frame) => {
    const held = clamp(frame, 0, last - 1e-3)
    const from = Math.floor(held)
    return turned[from]! + (turned[from + 1]! - turned[from]!) * (held - from)
  }
}

export type Round = Circle & { readonly known: Known; readonly tall: number }
export type Chosen = { readonly act: RoundAct; readonly paper: string }
type Asked = { readonly act: RoundAct | null; readonly paper: string | null }

const seenIn = (paper: string) => {
  const { r, g, b } = new Color(paper).getRGB({ r: 0, g: 0, b: 0 }, SRGBColorSpace)
  return seenAs([r * 255, g * 255, b * 255])
}

function fills({ x, y, r, tall, known }: Round, half: readonly [number, number]): boolean {
  const reach = Math.min(x, 1 - x, y, tall - y) / r
  return 2 * reach - 1 > 0.7 * Math.hypot(...half) && known.busy > 26
}

function actsFor(seconds: number, photos: number): readonly RoundAct[] {
  if (seconds < changes) return ["alone", "piece", "echo"]
  return photos < 4 ? ["grid", "fan", "piece", "echo"] : ["grid", "fan", "burst", "piece", "echo"]
}

export function chosenFor(
  photos: readonly Round[],
  asked: readonly Asked[],
  cuts: readonly number[],
  half: readonly [number, number],
  { fps }: Pick<Film, "fps">,
  seed: number,
  ground: string,
): Chosen[] {
  const sheets = [ground, ...papers]
  const chosen: Chosen[] = []
  for (const [at, photo] of photos.entries()) {
    const { mean, rim } = photo.known
    const before = chosen.slice(-3).reverse()
    const wanted = asked[at]!
    const seconds = (cuts[at + 1]! - cuts[at]!) / fps
    const actCost = (act: RoundAct) => {
      const back = before.findIndex((other) => other.act === act)
      const used = chosen.filter((other) => other.act === act).length
      const flat = act === "echo" ? 12 * Math.max(0, 0.16 - apart(mean, rim)) + 6 * Math.max(0, 0.1 - rich(mean)) : 0
      const world = act === "world" ? -1.5 : 0
      return (back < 0 ? 0 : 3 - back) + used + flat + world + dice(seed + at, acts.indexOf(act) + 31)
    }
    const paperCost = (paper: string) => {
      const seen = seenIn(paper)
      const near = before.reduce((sum, other, back) => {
        return sum + (3 - back) * Math.max(0, 0.2 - apart(seen, seenIn(other.paper)))
      }, 0)
      const used = chosen.filter((other) => other.paper === paper).length
      const own = paper === ground ? -1.5 : 0
      return (
        24 * Math.max(0, 0.28 - apart(rim, seen)) + 6 * near + used + own + dice(seed + at, sheets.indexOf(paper) + 57)
      )
    }
    const least = <Kind>(kinds: readonly Kind[], cost: (kind: Kind) => number): Kind =>
      kinds.reduce((best, kind) => (cost(kind) < cost(best) ? kind : best))
    const able = [
      ...actsFor(seconds, photos.length),
      ...(seconds >= changes && fills(photo, half) ? (["world"] as const) : []),
    ]
    chosen.push({ act: wanted.act ?? least(able, actCost), paper: wanted.paper ?? least(sheets, paperCost) })
  }
  return chosen
}
