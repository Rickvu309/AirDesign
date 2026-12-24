export type Row<Item> = { readonly items: readonly Item[]; readonly height: number }
type Room = { readonly width: number; readonly height: number; readonly narrow: boolean }

export const gapOf = (narrow: boolean) => (narrow ? 10 : 16)
export const belowRow = 54

const browsing = { wide: [236, 186, 160, 148], narrow: [140, 132, 128] } as const
const found = { wide: 380, narrow: 210, least: 125, step: 14 } as const
const labelHeight = 36

function packed<Item>(
  items: readonly Item[],
  ratioOf: (item: Item) => number,
  { width, narrow }: Room,
  heightOf: (row: number) => number,
): Row<Item>[] {
  const gap = gapOf(narrow)
  const rows: Row<Item>[] = []
  let from = 0
  while (from < items.length) {
    const goal = heightOf(rows.length)
    let ratios = 0
    let best = { end: from + 1, height: goal, miss: Number.POSITIVE_INFINITY }
    for (const [index, item] of items.slice(from).entries()) {
      ratios += ratioOf(item)
      const height = (width - gap * index) / ratios
      const miss = Math.abs(Math.log(Math.max(1, height) / goal))
      if (miss < best.miss) best = { end: from + index + 1, height, miss }
      if (height < goal * 0.6) break
    }
    const last = best.end === items.length
    rows.push({ items: items.slice(from, best.end), height: last ? Math.min(best.height, goal) : best.height })
    from = best.end
  }
  return rows
}

export function rowsOf<Item>(
  items: readonly Item[],
  ratioOf: (item: Item) => number,
  room: Room,
  searching: boolean,
): Row<Item>[] {
  const size = room.narrow ? "narrow" : "wide"
  if (!searching) {
    const heights = browsing[size]
    return packed(items, ratioOf, room, (row) => heights[Math.min(row, heights.length - 1)] ?? found.least)
  }
  for (let goal: number = found[size]; ; goal -= found.step) {
    const rows = packed(items, ratioOf, room, () => goal)
    const tall = rows.reduce((sum, { height }) => sum + height + belowRow + labelHeight, 0)
    if (goal - found.step < found.least || tall < room.height) return rows
  }
}

type LabelSize = "tiny" | "slim" | "wide"
export const labelSize = (width: number): LabelSize => (width < 92 ? "tiny" : width < 170 ? "slim" : "wide")
