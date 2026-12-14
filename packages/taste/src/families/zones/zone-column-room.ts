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
    readonly columnTab?: number
  },
) {
  const { bands, side, bandParents, inset, icon, tab = 0, columnTab = tab } = options
  const minimumCard = kit.number("{sizing.serviceCard.w}")
  const minimumGap = kit.number(bands ? "{space.600}" : "{space.1600}")
  const heading = (name: string, padding: number) => Math.ceil(kit.labelSize(keyFor(name), "label").w) + padding
  const depth = ({ members }: Row): number =>
    Math.max(0, ...members.map(({ member, inner }) => (member.kind === "zone" ? 1 + depth(inner) : 0)))
  const room = kit.number("{layout.region.body.w}") - side.l - side.r
  const size = (scale: number, evenly = true, tabbed = tab) => {
    const card = Math.floor(minimumCard * scale)
    const lay = (members: readonly Member[], outer: boolean): Row => {
      const sized = members.map((member): Sized => {
        if (member.kind === "layer") {
          const width = outer ? Math.max(card, heading(member.name, Math.min(columnTab, tabbed))) : card
          return { member, width, inner: { members: [], gaps: [], width: card, bottomInset: 0 }, bandInset: 0 }
        }
        const inner = lay(member.children, false)
        const named =
          heading(member.name, depth(inner) < 2 && !bandParents.has(member.name) ? tabbed : 0) +
          (member.icon === "" ? 0 : icon)
        const bandInset = bandParents.has(member.name) ? inset : 0
        const edges = tab > 0 && depth(inner) >= 2 ? 0 : 2 * (inset + bandInset)
        return { member, width: Math.max(edges + inner.width, tab > 0 ? named : edges + named), inner, bandInset }
      })
      const zoneWidth = Math.max(0, ...sized.flatMap(({ member, width }) => (member.kind === "zone" ? [width] : [])))
      const gaps = sized
        .slice(0, -1)
        .map(({ member }) =>
          tab > 0 && !labels.has(member.high)
            ? kit.number("{space.600}")
            : Math.max(minimumGap, labels.get(member.high) ?? 0),
        )
      const even =
        evenly || !outer
          ? sized.map((entry) => (entry.member.kind === "zone" ? { ...entry, width: zoneWidth } : entry))
          : sized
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
  const compact = kit.number(bands ? "{space.600}" : "{space.200}") / minimumCard
  const fit = (evenly: boolean, tabbed = tab) => {
    let low = size(1, evenly, tabbed).row.width <= room ? 1 : 1 - compact
    let high = growth
    if (size(high, evenly, tabbed).row.width <= room) return size(high, evenly, tabbed)
    while ((high - low) * minimumCard > 1) {
      const middle = (low + high) / 2
      if (size(middle, evenly, tabbed).row.width <= room) low = middle
      else high = middle
    }
    return size(low, evenly, tabbed)
  }
  const tries = [() => fit(true), () => fit(false), () => fit(false, Math.min(tab, 2 * kit.number("{space.100}")))]
  const floor = Math.floor(minimumCard * (1 - compact))
  const fits = (laid: ReturnType<typeof fit>) => laid.row.width <= room && laid.card > floor
  const first = tries[0]!()
  if (tab === 0 || fits(first)) return first
  return tries.slice(1).reduce((laid, next) => (fits(laid) ? laid : next()), first)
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
