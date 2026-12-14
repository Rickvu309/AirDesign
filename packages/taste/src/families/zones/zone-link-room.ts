import { fixedFacts } from "../../tree/index.js"
import { type CardText, protocolWord } from "../labels/index.js"
import type { Kit } from "../../parts/index.js"
import type { Cable } from "./zone-links.js"

export function linkLabel(says: string | undefined, over: string, cards: CardText) {
  const action = says?.trim()
  const protocol = over.trim()
  if (!action) return protocol
  if (!protocol) return action
  if (cards === "symbol") return `${action}\n${protocol}`
  if (cards === "service") return `${action} via ${protocol}`
  return `${action} ${protocolWord(protocol, cards)}`
}

const strong = (label: string) => {
  const [action = "", ...rest] = label.split("\n")
  return [action.trim() === "" ? "" : `**${action}**`, ...rest].join("\n")
}

export function linkRoom(cables: readonly Cable[], step: number, kit: Kit, headRoom = 0, bold = false) {
  let long = 0
  const labels = new Map<number, number>()
  for (const { start, end, label } of cables) {
    if (Math.abs(start - end) !== 1) {
      long += 1
      continue
    }
    const rank = Math.min(start, end)
    const width = Math.ceil(kit.labelSize(bold ? strong(label) : label, "caption").w) + step + headRoom
    labels.set(rank, Math.max(width, labels.get(rank) ?? 0))
  }
  return { labels, top: long === 0 ? 0 : step * (long + 1) }
}

type Rect = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

export function clearOfBands({
  lane,
  from,
  to,
  plate,
  bands,
  inset,
  step,
}: {
  readonly lane: number
  readonly from: number
  readonly to: number
  readonly plate: { readonly w: number; readonly h: number }
  readonly bands: readonly Rect[]
  readonly inset: number
  readonly step: number
}): number | undefined {
  if (bands.length === 0) return undefined
  const low = Math.min(from, to) + plate.h / 2 + step
  const high = Math.max(from, to) - plate.h / 2 - step
  if (low > high) return undefined
  const blocked = bands
    .filter(({ x, w }) => x - inset < lane + plate.w / 2 && lane - plate.w / 2 < x + w + inset)
    .map(
      ({ y, h }) => [y - inset - plate.h / 2 - fixedFacts.half, y + h + inset + plate.h / 2 + fixedFacts.half] as const,
    )
  const free = (y: number) => blocked.every(([top, bottom]) => y <= top || y >= bottom)
  const middle = (low + high) / 2
  const spots = [middle, ...blocked.flat()].filter((y) => y >= low && y <= high && free(y))
  if (spots.length === 0) return undefined
  const best = spots.reduce((a, b) => (Math.abs(b - middle) < Math.abs(a - middle) ? b : a))
  return Math.abs(best - from)
}

export function bandShortfall({
  lane,
  at,
  plate,
  bands,
  inset,
}: {
  readonly lane: number
  readonly at: number
  readonly plate: { readonly w: number; readonly h: number }
  readonly bands: readonly Rect[]
  readonly inset: number
}): number {
  const top = at - plate.h / 2
  const bottom = at + plate.h / 2
  return Math.max(
    0,
    ...bands
      .filter(({ y, h }) => y - inset < bottom && top < y + h + inset)
      .map(({ x, w }) => inset - Math.max(x - (lane + plate.w / 2), lane - plate.w / 2 - (x + w))),
  )
}

export function turnNear({
  start,
  end,
  fromX,
  toX,
  gutter,
  rise,
  step,
  turns,
  into,
}: {
  readonly start: number
  readonly end: number
  readonly fromX: number
  readonly toX: number
  readonly gutter: { readonly left: number; readonly right: number }
  readonly rise: number
  readonly step: number
  readonly turns: Map<string, number>
  readonly into: boolean
}): { readonly lane: number; readonly labelAt: number } {
  const sign = Math.sign(toX - fromX)
  const key = `${String(Math.min(start, end))} ${String(sign)}`
  const turned = turns.get(key) ?? 0
  turns.set(key, turned + 1)
  const lane = into
    ? (sign > 0 ? gutter.right : gutter.left) - sign * 2 * step * (turned + 1)
    : (sign > 0 ? gutter.left : gutter.right) + sign * 2 * step * (turned + 1)
  const first = Math.abs(lane - fromX)
  const last = Math.abs(toX - lane)
  const total = first + rise + last
  return { lane, labelAt: into ? (first * fixedFacts.half) / total : (first + rise + last * fixedFacts.half) / total }
}
