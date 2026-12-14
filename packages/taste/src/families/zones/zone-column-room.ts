import type { Kit } from "../../parts/index.js"
import type { ColumnZone } from "./zone-bands.js"

export type Sides = { readonly l: number; readonly r: number }

export type Member =
  | { readonly kind: "layer"; readonly name: string; readonly low: number; readonly high: number }
  | {
      readonly kind: "zone"
      readonly name: string
      readonly icon: string
      readonly low: number
      readonly high: number
      readonly children: readonly Member[]
    }
type Sized = { readonly member: Member; readonly width: number; readonly inner: Row; readonly bandInset: number }
export type Row = {
  readonly members: readonly Sized[]
  readonly gaps: readonly number[]
  readonly width: number
  readonly bottomInset: number
}

export function roomFor(
  members: readonly Member[],
  labels: ReadonlyMap<number, number>,
  growth: number,
  keyFor: (name: string) => string,
  kit: Kit,
  options: {
    readonly bands: boolean
    readonly side: Sides
    readonly bandParents: ReadonlySet<string>
    readonly inset: number
    readonly icon: number
    readonly tab?: number
  },
) {
  const { bands, side, bandParents, inset, icon, tab = 0 } = options
  const minimumCard = kit.number("{sizing.serviceCard.w}")
  const minimumGap = kit.number(bands ? "{space.600}" : "{space.1600}")
  const heading = (name: string) => Math.ceil(kit.labelSize(keyFor(name), "label").w) + tab
  const size = (scale: number) => {
    const card = Math.floor(minimumCard * scale)
    const lay = (members: readonly Member[], outer: boolean): Row => {
      const sized = members.map((member): Sized => {
        if (member.kind === "layer") {
          const width = outer ? Math.max(card, heading(member.name)) : card
          return { member, width, inner: { members: [], gaps: [], width: card, bottomInset: 0 }, bandInset: 0 }
        }
        const inner = lay(member.children, false)
        const named = heading(member.name) + (member.icon === "" ? 0 : icon)
        const bandInset = bandParents.has(member.name) ? inset : 0
        return { member, width: 2 * (inset + bandInset) + Math.max(inner.width, named), inner, bandInset }
      })
      const zoneWidth = Math.max(0, ...sized.flatMap(({ member, width }) => (member.kind === "zone" ? [width] : [])))
      const even = sized.map((entry) => (entry.member.kind === "zone" ? { ...entry, width: zoneWidth } : entry))
      const gaps = even
        .slice(0, -1)
        .map(({ member }) =>
          tab > 0 && !labels.has(member.high)
            ? kit.number("{space.600}")
            : Math.max(minimumGap, labels.get(member.high) ?? 0),
        )
      const bottomInset = Math.max(
        0,
        ...even.map(({ member, inner, bandInset }) =>
          member.kind === "zone" ? inset + bandInset + inner.bottomInset : 0,
        ),
      )
      return {
        members: even,
        gaps,
        bottomInset,
        width: [...even.map(({ width }) => width), ...gaps].reduce((a, b) => a + b, 0),
      }
    }
    return { card, row: lay(members, true) }
  }
  const room = kit.number("{layout.region.body.w}") - side.l - side.r
  const compact = kit.number(bands ? "{space.600}" : "{space.200}") / minimumCard
  let low = size(1).row.width <= room ? 1 : 1 - compact
  let high = growth
  if (size(high).row.width <= room) return size(high)
  while ((high - low) * minimumCard > 1) {
    const middle = (low + high) / 2
    if (size(middle).row.width <= room) low = middle
    else high = middle
  }
  return size(low)
}

export function zoneBottoms({ members }: Row, inset: number): readonly ColumnZone[] {
  return members.flatMap(({ member, inner, bandInset }) =>
    member.kind !== "zone"
      ? []
      : [
          { name: member.name, low: member.low, high: member.high, bottomInset: inset + bandInset + inner.bottomInset },
          ...zoneBottoms(inner, inset),
        ],
  )
}
