import { reworded } from "./split-hidden.js"
import { hasLetters } from "./split-lines.js"
import type { Split } from "./split-layers.js"

export const snap = 0.03
const leastShared = 0.2
const plenty = 0.5
const leastRead = 5
const samePlace = 0.02
const edges = {
  wide: { left: 0.2, top: 0.07, bottom: 0.07 },
  tall: { left: 0, top: 0.12, bottom: 0.22 },
} as const

type Line = { readonly text: string; readonly size: number; readonly box: Split["layers"][number]["box"] }

const middleOf = (values: readonly number[]) => values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)]!

function saidOnce(split: Split, all = false): ReadonlyMap<string, Line> {
  const found = new Map<string, Line | null>()
  for (const layer of split.layers) {
    const line =
      layer.kind === "words" ? layer : all && layer.kind === "picture" ? { ...layer, size: layer.box.h } : undefined
    const { text = "", size = 0, box } = line ?? {}
    if (box !== undefined && hasLetters({ text })) found.set(text, found.has(text) ? null : { text, size, box })
  }
  return new Map([...found].flatMap(([text, line]) => (line === null ? [] : [[text, line] as const])))
}

const placeIn = ({ box }: Line, { width }: Split) => [box.x / width, box.y / width] as const

function onMenu({ box }: Line, { width, height }: Split): boolean {
  const { left, top, bottom } = height > width ? edges.tall : edges.wide
  return box.x + box.w <= left * width || box.y + box.h <= top * width || box.y >= height - bottom * width
}

const largestOf = (lines: readonly Line[]) => lines.toSorted((a, b) => b.size - a.size || a.box.y - b.box.y)[0]

export function isSamePage(before: Split, after: Split): boolean {
  const [was, now] = [saidOnce(before, true), saidOnce(after, true)]
  const inPlace = (one: Line, other: Line) => {
    const [[x, y], [left, top]] = [placeIn(one, before), placeIn(other, after)]
    return Math.abs(x - left) < samePlace && Math.abs(y - top) < samePlace
  }
  const isMenu = (text: string) => {
    const [old, fresh] = [was.get(text), now.get(text)]
    return old !== undefined && fresh !== undefined && onMenu(old, before) && inPlace(old, fresh)
  }
  const [old, fresh] = [was, now].map((lines) => [...lines.values()].filter(({ text }) => !isMenu(text))) as [
    Line[],
    Line[],
  ]
  const least = Math.min(old.length, fresh.length)
  if (least === 0) return true
  const shared = fresh.filter(({ text }) => was.has(text)).length
  const title = largestOf(old)!.text === largestOf(fresh)!.text
  if (title || shared >= leastShared * least) return shared > 0
  const placed = fresh.filter((line) =>
    old.some((each) => inPlace(each, line) || reworded(each.text, line.text)),
  ).length
  return least < leastRead && placed >= plenty * least
}

export function scaleFor(before: Split, after: Split, scale: number, wide: number): number {
  const [old, fresh] = [saidOnce(before), saidOnce(after)]
  const ratios = [...fresh].flatMap(([text, { size }]) => (old.has(text) ? [old.get(text)!.size / size] : []))
  const byWidth = wide / after.width
  if (ratios.length === 0) return byWidth
  const own = scale * middleOf(ratios)
  return [byWidth, scale].find((each) => Math.abs(own / each - 1) < snap) ?? own
}
