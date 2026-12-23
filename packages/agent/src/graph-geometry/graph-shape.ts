export type Point = { readonly x: number; readonly y: number }
export type Size = { readonly w: number; readonly h: number }
export type Rect = Point & Size

export type GraphBox = Size & { readonly id: string; readonly at?: Point }
export type GraphGroup = { readonly id: string; readonly holds: readonly string[]; readonly title?: Size }
export type GraphLine = { readonly from: string; readonly to: string; readonly label?: Size; readonly path: boolean }

export type Graph = {
  readonly box: Rect
  readonly boxes: readonly GraphBox[]
  readonly groups: readonly GraphGroup[]
  readonly lines: readonly GraphLine[]
  readonly direction?: "right" | "down"
}

export type Places = ReadonlyMap<string, Rect>

export const room = {
  boxes: 40,
  ranks: 64,
  group: 24,
  title: 12,
  turn: 24,
  line: 12,
  lanes: 16,
  label: 8,
  head: 20,
} as const

export const flipped = <T extends Rect>({ x, y, w, h }: T): Rect => ({ x: y, y: x, w: h, h: w })

export const overlaps = (a: Rect, b: Rect, by = 0) =>
  a.x < b.x + b.w + by && b.x < a.x + a.w + by && a.y < b.y + b.h + by && b.y < a.y + a.h + by

export const inside = (a: Rect, b: Rect) => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h

export const holdersOf = (graph: Pick<Graph, "groups">, id: string): readonly string[] => {
  const holder = graph.groups.find(({ holds }) => holds.includes(id))
  return holder === undefined ? [] : [holder.id, ...holdersOf(graph, holder.id)]
}

export function hullOf(rects: readonly Rect[], title: Size | undefined): Rect {
  const x = Math.min(...rects.map((rect) => rect.x)) - room.group
  const top = Math.min(...rects.map((rect) => rect.y)) - room.group
  const y = title === undefined ? top : top - title.h - room.title
  const right = Math.max(...rects.map((rect) => rect.x + rect.w)) + room.group
  const bottom = Math.max(...rects.map((rect) => rect.y + rect.h)) + room.group
  return { x, y, w: Math.max(right - x, (title?.w ?? 0) + 2 * room.group), h: bottom - y }
}

export const titleIn = (group: Rect, title: Size): Rect => ({
  x: group.x + room.group,
  y: group.y + room.group,
  w: title.w,
  h: title.h,
})
