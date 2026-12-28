import { rewordedIn } from "./split-says.js"
import { hasLetters } from "./split-units.js"
import type { Split } from "./split-layers.js"

export const snap = 0.03
const leastShared = 0.2
const plenty = 0.5
const leastRead = 5
const samePlace = 0.02
const sameColumn = 0.004
const leastMenu = 3
const larger = 1.3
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

function headingsOf(lines: readonly Line[], { width, height }: Split): string {
  const usual = middleOf(lines.map(({ size }) => size))
  const left = (height > width ? edges.tall : edges.wide).left * width
  const found = lines.filter(({ size, box }) => size > larger * usual && box.x + box.w > left)
  return found
    .map(({ text }) => text)
    .toSorted()
    .join("\n")
}

function sideMenu(still: readonly Line[], { width, layers }: Split): ReadonlySet<string> {
  const words = layers.filter(({ kind }) => kind === "words")
  const columnOf = ({ box, size }: Line) =>
    still.filter((each) => Math.abs(each.box.x - box.x) < sameColumn * width && Math.abs(each.size - size) < 1)
  const isAlone = ({ box }: Line) =>
    !words.some((each) => each.box !== box && Math.abs(each.box.y + each.box.h / 2 - box.y - box.h / 2) < box.h / 2)
  const isEdge = ({ box }: Line) =>
    [-1, 1].some((side) => words.every((each) => (each.box.x - box.x) * side <= sameColumn * width))
  const found = still.flatMap((each) => {
    const own = columnOf(each)
    return own.length >= leastMenu && isEdge(each) && own.filter(isAlone).length > own.length / 2 ? own : []
  })
  return new Set(found.map(({ text }) => text))
}

export function isSamePage(before: Split, after: Split): boolean {
  const [was, now] = [saidOnce(before, true), saidOnce(after, true)]
  const inPlace = (one: Line, other: Line) => {
    const [[x, y], [left, top]] = [placeIn(one, before), placeIn(other, after)]
    return Math.abs(x - left) < samePlace && Math.abs(y - top) < samePlace
  }
  const still = [...was.values()].filter((each) => now.has(each.text) && inPlace(each, now.get(each.text)!))
  const aside = sideMenu(still, before)
  const isMenu = (text: string) => aside.has(text) || still.some((each) => each.text === text && onMenu(each, before))
  const [old, fresh] = [was, now].map((lines) => [...lines.values()].filter(({ text }) => !isMenu(text))) as [
    Line[],
    Line[],
  ]
  const least = Math.min(old.length, fresh.length)
  if (least === 0) return true
  const shared = fresh.filter(({ text }) => was.has(text)).length
  const [heading, title] = [headingsOf([...was.values()], before), headingsOf([...now.values()], after)]
  if ((heading !== "" && heading === title) || shared >= leastShared * least) return true
  const reworded = rewordedIn(old.map(({ text }) => text))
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
