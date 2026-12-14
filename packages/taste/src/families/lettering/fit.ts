import { widthOf } from "./face.js"
import { type Look, letteringFacts as f } from "./facts.js"
import { insideOf, least } from "./outline.js"

export const balloonStyles = ["speech", "thought", "shout", "whisper", "radio", "narration", "dark", "caption"] as const
export type BalloonStyle = (typeof balloonStyles)[number]

export type Lines = {
  readonly lines: readonly string[]
  readonly widths: readonly number[]
  readonly size: number
  readonly leading: number
  readonly upper: boolean
}
type Shape = {
  readonly rx: number
  readonly ry: number
  readonly run?: number
  readonly shoulder?: number
  readonly full?: number
  readonly swell?: number
}
export type Fitted = Lines & Shape
type Room = { readonly w: number; readonly h: number }
type Broken = { readonly lines: readonly string[]; readonly widths: readonly number[] }

const isUpper = (style: BalloonStyle) => style === "shout" || style === "caption"
export const isBox = (style: BalloonStyle) => style === "narration" || style === "caption"

export const reachOf = (style: BalloonStyle, look: Look) =>
  style === "shout" ? look.shoutReach : style === "thought" ? look.cloudReach : style === "radio" ? look.radioReach : 1

const wordsOf = (text: string) =>
  text
    .trim()
    .split(/\n/)
    .map((para) => para.split(/\s+/).filter((word) => word !== ""))
    .filter((para) => para.length > 0)

function leastWidest(widths: readonly number[], space: number, count: number): readonly number[] {
  const n = widths.length
  const sums = widths.reduce<number[]>((all, width) => [...all, all.at(-1)! + width + space], [0])
  const span = (from: number, to: number) => sums[to]! - sums[from]! - space
  const best: number[][] = Array.from({ length: count + 1 }, () => Array<number>(n + 1).fill(Infinity))
  const cut: number[][] = Array.from({ length: count + 1 }, () => Array<number>(n + 1).fill(0))
  best[0]![0] = 0
  for (let lines = 1; lines <= count; lines++)
    for (let end = lines; end <= n; end++)
      for (let start = lines - 1; start < end; start++) {
        const widest = Math.max(best[lines - 1]![start]!, span(start, end))
        if (widest < best[lines]![end]!) {
          best[lines]![end] = widest
          cut[lines]![end] = start
        }
      }
  const ends: number[] = []
  for (let lines = count, end = n; lines > 0; lines--) {
    ends.unshift(end)
    end = cut[lines]![end]!
  }
  return ends
}

function breaksOf(text: string, size: number, upper: boolean): readonly Broken[] {
  const paras = wordsOf(text)
  const space = widthOf(" ", size, upper)
  const options = paras.map((words) => {
    const widths = words.map((word) => widthOf(word, size, upper))
    return Array.from({ length: Math.min(words.length, f.mostLines) }, (_, at) => {
      const ends = leastWidest(widths, space, at + 1)
      const lines = ends.map((end, line) => words.slice(line === 0 ? 0 : ends[line - 1], end).join(" "))
      const measured = lines.map((line) => widthOf(line, size, upper))
      return { lines, widths: measured, widest: Math.max(...measured) }
    })
  })
  const targets = [...new Set(options.flatMap((each) => each.map(({ widest }) => widest)))]
  return targets.map((target) => {
    const picked = options.map((each) => each.find(({ widest }) => widest <= target) ?? each.at(-1)!)
    return { lines: picked.flatMap(({ lines }) => lines), widths: picked.flatMap(({ widths }) => widths) }
  })
}

const lonely = ({ lines }: Broken) => lines.length > 1 && !lines.at(-1)!.includes(" ") && lines.at(-2)!.includes(" ")

const runOns = ({ lines }: Broken) =>
  lines.reduce(
    (count, line) =>
      count +
      line
        .split(" ")
        .slice(0, -1)
        .filter((word) => /[.?!…]$/u.test(word)).length,
    0,
  )

function ellipseOf({ widths }: Broken, size: number, look: Look, squash: number) {
  const leading = size * look.leading
  const half = (widths.length * leading) / 2
  const [padX, padY] = [size * look.padX, size * look.padY]
  let rx = 0
  widths.forEach((width, at) => {
    const x = width / 2 + padX
    const top = Math.abs(-half + at * leading - (at === 0 ? padY : 0))
    const bottom = Math.abs(-half + (at + 1) * leading + (at === widths.length - 1 ? padY : 0))
    rx = Math.max(rx, Math.hypot(x, Math.max(top, bottom) / squash))
  })
  return { rx, ry: rx * squash }
}

function bandOf({ widths }: Broken, size: number, look: Look): Shape {
  const leading = size * look.leading
  const half = (widths.length * leading) / 2
  const ry = half + size * look.padY
  const ends = (pad: number) =>
    widths.map(
      (width, at) =>
        [width / 2 + size * pad, Math.max(Math.abs(at * leading - half), Math.abs((at + 1) * leading - half))] as const,
    )
  const pill = ry + Math.max(0, ...ends(look.padX).map(([x, y]) => x - ry * Math.sqrt(1 - (y / ry) ** 2)))
  const shape = (rx: number, square: number) => ({
    rx,
    ry,
    run: rx - ry,
    swell: size * look.swell,
    shoulder: ry * look.shoulder * (1 - square),
    full: look.full + (1 - look.full) * square,
  })
  const holds = (rx: number, square: number) =>
    ends(look.padX * look.hug).every((corner) => insideOf({ cx: 0, cy: 0, ...shape(rx, square) }, corner))
  const oval = least((rx) => holds(rx, 0), ry, 2 * pill)
  return oval <= pill
    ? shape(oval, 0)
    : shape(
        pill,
        least((square) => holds(pill, square), 0, 1),
      )
}

const outer = ({ rx, ry, swell }: Shape, reach: number, edge: number) =>
  swell === undefined
    ? { w: 2 * (rx * reach + edge), h: 2 * (ry * reach + edge) }
    : { w: 2 * (rx + (reach - 1) * swell + edge), h: 2 * (ry + (reach - 1) * swell + edge) }

const boxOf = ({ widths }: Broken, size: number, look: Look) => ({
  rx: Math.max(...widths) / 2 + size * look.boxPadX,
  ry: (widths.length * size * look.leading) / 2 + size * look.boxPadY,
})

const squashesOf = (look: Look) =>
  Array.from(
    { length: look.squashSteps },
    (_, at) => look.squashLeast + ((look.squashMost - look.squashLeast) * at) / (look.squashSteps - 1),
  )

const scoreOf = (style: BalloonStyle, broken: Broken, { rx, ry }: { rx: number; ry: number }, look: Look) => {
  const aspect = Math.log(rx / ry / (isBox(style) ? look.boxAspect : look.aspect))
  return (
    rx *
    ry *
    (1 + look.aspectWeight * aspect * aspect) *
    (lonely(broken) ? look.lonelyCost : 1) *
    look.runOnCost ** runOns(broken)
  )
}

function breakingsOf(text: string, size: number, upper: boolean) {
  const sentences = text.replace(/([.?!…])\s+/gu, "$1\n")
  return sentences === text
    ? breaksOf(text, size, upper)
    : [...breaksOf(text, size, upper), ...breaksOf(sentences, size, upper)]
}

function shapesOf(style: BalloonStyle, broken: Broken, size: number, look: Look, flat: boolean): readonly Shape[] {
  if (flat) return isBox(style) ? [] : [bandOf(broken, size, look)]
  return isBox(style)
    ? [boxOf(broken, size, look)]
    : squashesOf(look).map((squash) => ellipseOf(broken, size, look, squash))
}

export function fitLines(
  text: string,
  size: number,
  style: BalloonStyle,
  room: Room,
  look: Look,
  flat = false,
  caps = false,
): Fitted | undefined {
  const upper = caps || isUpper(style)
  const reach = reachOf(style, look)
  const edge = size * look.edge
  const options = breakingsOf(text, size, upper)
  let found: { fitted: Fitted; score: number } | undefined
  for (const broken of options) {
    for (const shape of shapesOf(style, broken, size, look, flat)) {
      const { w, h } = outer(shape, reach, edge)
      if (w > room.w || h > room.h) continue
      const score = flat ? shape.ry * room.w + shape.rx : scoreOf(style, broken, shape, look)
      if (found === undefined || score < found.score)
        found = { fitted: { ...broken, ...shape, size, leading: size * look.leading, upper }, score }
    }
  }
  return found?.fitted
}

export function shapeSizes(text: string, size: number, style: BalloonStyle, look: Look, flat = false, caps = false) {
  const reach = reachOf(style, look)
  const edge = size * look.edge
  return breakingsOf(text, size, caps || isUpper(style)).flatMap((broken) =>
    shapesOf(style, broken, size, look, flat).map((shape) => outer(shape, reach, edge)),
  )
}
