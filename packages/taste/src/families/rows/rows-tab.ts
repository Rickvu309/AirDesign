import type { Kit } from "../../parts/index.js"
import { tabSize } from "../flows/index.js"
import type { Zone, ZonePart } from "../zones/index.js"

type Grid = { readonly inset: number; readonly pad: number; readonly inner: number; readonly column: number }

export function tabRooms(
  enclosed: readonly { readonly zone: Zone; readonly members: readonly ZonePart[] }[],
  {
    entered,
    plain,
    wanted,
    firstLine,
    grid,
    label,
  }: {
    readonly entered: (part: ZonePart | undefined) => boolean
    readonly plain: boolean
    readonly wanted: boolean
    readonly firstLine: number
    readonly grid: Grid
    readonly label: (name: string) => string
  },
  kit: Kit,
) {
  return enclosed.map(({ zone, members }) => {
    const kind = zone.kind?.trim() ?? ""
    const first = entered(members[0])
    const w = tabSize(label(zone.name), plain ? "" : kind, kit).w
    const room = Math.ceil(w + kit.number("{space.300}") - grid.inset - grid.pad - firstLine)
    return { kind, entered: first, room: first && wanted ? Math.max(0, room) : 0 }
  })
}

export function clearSlot(
  { count, outerWidth, busy, grid }: { count: number; outerWidth: number; busy: readonly number[]; grid: Grid },
  w: number,
) {
  const { inset, pad, inner, column } = grid
  return [
    0,
    ...Array.from({ length: count - 1 }, (_, at) =>
      Math.max(0, inset + pad + (at + 1) * inner + (at + 1 / 2) * column - w / 2),
    ),
    outerWidth - w,
  ].find((at) => at >= 0 && at + w <= outerWidth && busy.every((x) => at + w <= x || at >= x + inner))
}
