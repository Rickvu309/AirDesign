import { fixedFacts } from "../fixed-facts.js"
import type { Kit } from "../parts/define-part.js"
import type { Child, LayoutFrame, LayoutProps } from "../block-tree.js"

export const calendar = { year: fixedFacts.monthsPerYear, quarter: fixedFacts.monthsPerQuarter }
const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
const monthPattern = /^(\d{4})-(0[1-9]|1[0-2])$/
const quarterPattern = /^(\d{4})-Q([1-4])$/
const none = { t: 0, r: 0, b: 0, l: 0 } as const
const gutter = "{space.150}" as const

export type Dated = { readonly at: number; readonly words: string }
export type Span = { readonly from: number; readonly to: number }
export type Cell = (span: Span) => NonNullable<LayoutProps["cell"]>
export type Room = { readonly room: Span; readonly align: "left" | "center" | "right" }

export function monthOrQuarter(given: string): Dated | undefined {
  const month = monthPattern.exec(given)
  if (month !== null) {
    const index = Number(month[2]) - 1
    return { at: Number(month[1]) * calendar.year + index, words: `${monthNames[index]!} ${month[1]!}` }
  }
  const quarter = quarterPattern.exec(given)
  if (quarter !== null) {
    const middle = (Number(quarter[2]) - 1) * calendar.quarter + 1
    return { at: Number(quarter[1]) * calendar.year + middle, words: `Q${quarter[2]!} ${quarter[1]!}` }
  }
  return undefined
}

export function roomsOf(marks: readonly { readonly point: number }[], span: number): readonly Room[] {
  return marks.map((mark, index) => {
    const before = marks[index - 1]
    const after = marks[index + 1]
    const left = before === undefined ? mark.point : (mark.point - before.point) / 2
    const right = after === undefined ? span - mark.point : (after.point - mark.point) / 2
    if (left === 0) return { room: { from: mark.point, to: mark.point + right }, align: "left" }
    if (right === 0) return { room: { from: mark.point - left, to: mark.point }, align: "right" }
    const reach = Math.min(left, right)
    return { room: { from: mark.point - reach, to: mark.point + reach }, align: "center" }
  })
}

export function roomGrid(
  name: string,
  rooms: readonly Room[],
  span: number,
  kit: Kit,
  fill: (cell: Cell) => readonly Child[],
): LayoutFrame {
  const leastColumn = kit.number("{layout.region.timeRooms.leastColumnShare}")
  const edges = [...new Set([0, span, ...rooms.flatMap(({ room }) => [room.from, room.to])])].toSorted((a, b) => a - b)
  const cell: Cell = ({ from, to }) => ({
    row: 0,
    col: edges.indexOf(from),
    colSpan: edges.indexOf(to) - edges.indexOf(from),
  })
  return {
    type: "frame",
    name,
    props: {
      sizing: { w: "fill", h: "hug" },
      layout: {
        mode: "grid",
        columns: edges.slice(1).map((edge, at) => ({
          fr: Math.max(leastColumn, ((edge - edges[at]!) / span) * fixedFacts.percentPerWhole),
        })),
        rows: ["hug"],
        gap: 0,
        padding: none,
      },
    },
    children: fill(cell),
  }
}

export const insetOf = ({ align }: Room) => ({
  t: 0,
  r: align === "right" ? 0 : gutter,
  b: 0,
  l: align === "left" ? 0 : gutter,
})
