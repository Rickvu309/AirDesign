import { slideHeight } from "@/daydream/lettering"
import type { Look } from "@/daydream/looks"
import { breakLines, clamp, readsLeftward, widthOf } from "@/daydream/measure"
import { runsOn } from "@/daydream/words"

export type Spot = { readonly x: number; readonly y: number; readonly size: number }

export type Shape = {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
  readonly round?: true
  readonly soft?: true
}

type TitleSet = { readonly spots: readonly Spot[]; readonly shape: Shape }

const edge = 36
const right = 592
const wordGap = 26

const gapBetween = (before: string | undefined, after: string): number =>
  before === undefined || runsOn(before, after) ? 0 : wordGap

const lineWidth = (line: readonly number[], words: readonly string[], look: Look): number =>
  line.reduce(
    (sum, word, index) => sum + widthOf(words[word]!, look) + gapBetween(words[line[index - 1]!], words[word]!),
    0,
  ) / 100

function evenLines(words: readonly string[], look: Look, count: number): number[][] {
  const widths = words.map((word) => widthOf(word, look) + 24)
  const total = widths.reduce((sum, width) => sum + width, 0)
  const lines: number[][] = [[]]
  let x = 0
  widths.forEach((width, index) => {
    if (lines.length < count && x > 0 && x + width / 2 > (total / count) * lines.length) lines.push([])
    lines.at(-1)!.push(index)
    x += width
  })
  return lines
}

function leftToRight(line: readonly number[], words: readonly string[]): readonly number[] {
  const order: number[] = []
  let run = 0
  for (const word of line) {
    run = readsLeftward(words[word]!) ? run + 1 : 0
    order.splice(order.length - Math.max(0, run - 1), 0, word)
  }
  return order
}

function setLine(line: readonly number[], words: readonly string[], look: Look, { x, y, size }: Spot): Spot[] {
  const lefts = new Map<number, number>()
  let left = x
  let before: string | undefined
  for (const index of leftToRight(line, words)) {
    const word = words[index]!
    left += (gapBetween(before, word) * size) / 100
    lefts.set(index, left)
    left += (widthOf(word, look) * size) / 100
    before = word
  }
  return line.map((word) => ({ x: lefts.get(word)!, y, size }))
}

type Setting = (words: readonly string[], look: Look, top: number) => TitleSet

const fullMeasure: Setting = (words, look, top) => {
  const leading = words.some((word) => runsOn(word, word)) ? 1.05 : 0.92
  const breaks = Array.from({ length: Math.min(6, words.length) }, (_, index) => {
    const lines = evenLines(words, look, index + 1)
    const sizes = lines.map((line) => Math.min(560 / lineWidth(line, words, look), 190))
    const tall = sizes.reduce((sum, size) => sum + size * leading, 0)
    const shrink = Math.min(1, (280 - top) / tall)
    return { lines, sizes: sizes.map((size) => size * shrink), filled: tall * shrink * shrink }
  })
  const best = breaks.reduce((most, each) => (each.filled > most.filled ? each : most))
  let y = 30 + top
  const spots = best.lines.flatMap((line, index) => {
    const size = best.sizes[index]!
    const row = setLine(line, words, look, { x: edge, y, size })
    y += size * leading
    return row
  })
  return { spots, shape: { x: edge, y: 334, width: 568, height: 6 } }
}

const stairs: Setting = (words, look, top) => {
  const lines = evenLines(words, look, Math.min(words.length, 4))
  const fits = lines.map((line, index) => (560 - index * 44) / lineWidth(line, words, look))
  const size = Math.min(96, (278 - top) / lines.length, ...fits)
  return {
    spots: lines.flatMap((line, index) =>
      setLine(line, words, look, { x: edge + index * 44, y: 34 + top + index * size * 1.02, size }),
    ),
    shape: { x: -90, y: 230, width: 230, height: 230, round: true },
  }
}

const newestLargest: Setting = (words, look, top) => {
  const last = words.length - 1
  const size = Math.min(566 / lineWidth([last], words, look), 200)
  const others = words.slice(0, -1)
  const height = 284 - top - size
  let small = 46
  const lines = () => breakLines(others, look, small, 440)
  while (small > 14 && lines().length * small * 1.04 > height) small -= 1
  const spots =
    others.length === 0
      ? []
      : lines().flatMap((line, index) =>
          setLine(line, others, look, { x: 38, y: 32 + top + index * small * 1.04, size: small }),
        )
  return {
    spots: [...spots, { x: edge - size * 0.04, y: 342 - size, size }],
    shape: { x: 540, y: 32 + top, width: 64, height: 64, round: true },
  }
}

const halves: Setting = (words, look, top) => {
  const lines = evenLines(words, look, words.length > 6 ? 4 : 2)
  const half = Math.ceil(lines.length / 2)
  const size = Math.min(92, (236 - top) / lines.length, ...lines.map((line) => 520 / lineWidth(line, words, look)))
  return {
    spots: lines.flatMap((line, index) =>
      setLine(line, words, look, {
        x: index < half ? edge : right - lineWidth(line, words, look) * size,
        y: index < half ? 32 + top + index * size : 328 - (lines.length - index) * size,
        size,
      }),
    ),
    shape: { x: 0, y: 177, width: 640, height: 6 },
  }
}

const linesFor = (words: readonly string[], perLine: number): number =>
  clamp(Math.round(Math.sqrt(words.join(" ").length / perLine)), 1, 5)

const onSun: Setting = (words, look, top) => {
  const lines = evenLines(words, look, linesFor(words, 7))
  const size = Math.min(84, (250 - top) / lines.length, ...lines.map((line) => 540 / lineWidth(line, words, look)))
  const start = (slideHeight + top) / 2 - (lines.length * size) / 2
  return {
    spots: lines.flatMap((line, index) =>
      setLine(line, words, look, {
        x: 320 - (lineWidth(line, words, look) * size) / 2,
        y: start + index * size,
        size,
      }),
    ),
    shape: { x: 165, y: 25, width: 310, height: 310, round: true, soft: true },
  }
}

const lowRight: Setting = (words, look) => {
  const lines = evenLines(words, look, linesFor(words, 6))
  const size = Math.min(88, 220 / lines.length, ...lines.map((line) => 556 / lineWidth(line, words, look)))
  return {
    spots: lines.flatMap((line, index) =>
      setLine(line, words, look, {
        x: right - lineWidth(line, words, look) * size,
        y: 330 - (lines.length - index) * size,
        size,
      }),
    ),
    shape: { x: edge, y: 0, width: 74, height: 104 },
  }
}

const settings = [fullMeasure, stairs, newestLargest, halves, onSun, lowRight]

export function setTitle(words: readonly string[], look: Look, turn: number, top: number): TitleSet {
  const setting = words.length === 1 ? newestLargest : settings[turn % settings.length]!
  return setting(words, look, top)
}
