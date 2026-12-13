import { drawBlock, type Child } from "../../tree/index.js"
import type { Kit } from "../../parts/index.js"
import { place, posterIcon, posterText, type PosterSizes } from "./poster-marks.js"
import type { Boxed, Rect } from "./poster-routes.js"
import { type Band, beyond, headingStart } from "./zone-bands.js"
import type { Member } from "./zone-column-room.js"
import type { Refuse, ZonePart } from "./zone-layout.js"

export type Layout = { readonly w: number; readonly h: number; readonly nodes: readonly Tile[] }
export type Tile = { readonly at: Rect; readonly node: PosterNode }
export type PosterNode =
  | { readonly kind: "card"; readonly part: ZonePart; readonly words: string }
  | { readonly kind: "zone"; readonly name: string; readonly icon: string; readonly inner: Layout }
type Shaped = (part: ZonePart) => { readonly words: string; readonly height: number }
type Span = { readonly left: number; readonly right: number }
type Framed = { readonly member: Extract<Member, { kind: "zone" }>; readonly x: number; readonly w: number }
type Placed = Band & Rect

const bandOf = (part: ZonePart) => part.zone?.trim() ?? ""

function columnsOf(
  members: readonly Member[],
  gap: number,
  kit: Kit,
  sizes: PosterSizes,
  parents: ReadonlySet<string>,
) {
  const { cardWidth, inset, iconSide, labelInset } = sizes
  const overhang = kit.number("{space.200}")
  const columns = new Map<number, Span>()
  const zones: Framed[] = []
  const walk = (row: readonly Member[], x: number): number =>
    row.reduce((left, member, index) => {
      const at = left + (index === 0 ? 0 : gap)
      if (member.kind === "layer") {
        columns.set(member.low, { left: at, right: at + cardWidth })
        return at + cardWidth
      }
      const pad = inset + (parents.has(member.name) ? overhang + inset : 0)
      const named = kit.labelSize(`**${member.name}**`, "caption").w + (member.icon === "" ? 0 : iconSide + inset / 2)
      const w = Math.max(walk(member.children, at + pad) + pad - at, Math.ceil(named) + 2 * inset + labelInset)
      zones.push({ member, x: at, w })
      return at + w
    }, x)
  return { columns, zones, width: walk(members, 0) }
}

const gapsOf = (members: readonly Member[]): number =>
  members.reduce((sum, member) => sum + (member.kind === "zone" ? gapsOf(member.children) : 0), members.length - 1)

const depthOf = (members: readonly Member[]): number =>
  Math.max(0, ...members.map((member) => (member.kind === "zone" ? 1 + depthOf(member.children) : 0)))

export function bandedLayout(
  {
    members,
    parts,
    bands,
    within,
    room,
    shaped,
    columnGap,
    refuse,
  }: {
    readonly columnGap?: number
    readonly members: readonly Member[]
    readonly parts: readonly ZonePart[]
    readonly bands: readonly Band[]
    readonly within: ReadonlyMap<string, string>
    readonly room: { readonly w: number; readonly h: number }
    readonly shaped: Shaped
    readonly refuse: Refuse
  },
  kit: Kit,
  sizes: PosterSizes,
): {
  readonly layout: Layout
  readonly placed: readonly Placed[]
  readonly sides: (band: Band) => readonly number[]
  readonly crossed: ReadonlySet<string>
} {
  const { gap, inset, heading, cardWidth } = sizes
  const overhang = kit.number("{space.200}")
  const parents = new Set(bands.flatMap(({ within: at }) => (at === "" ? [] : [at])))
  const clear = bands.length === 0 ? 0 : 2 * (inset + overhang)
  const least = (columnGap ?? gap) + clear
  const trial = columnsOf(members, least, kit, sizes, parents)
  const gaps = Math.max(1, gapsOf(members))
  const spread = Math.min(cardWidth, least + Math.max(0, room.w - trial.width - 2 * clear) / gaps)
  const { columns, zones } = columnsOf(members, spread, kit, sizes, parents)
  const ancestors = (band: Band) => {
    const found = new Set<string>()
    for (let at = band.within; at !== ""; at = within.get(at) ?? "") found.add(at)
    return found
  }
  const sides = (band: Band) => {
    const around = ancestors(band)
    return zones.flatMap(({ member, x, w }) => (around.has(member.name) ? [] : [x, x + w]))
  }
  const rankOf = new Map<string, number>()
  const visit = (row: readonly Member[]): void =>
    row.forEach((member) => (member.kind === "layer" ? rankOf.set(member.name, member.low) : visit(member.children)))
  visit(members)
  const top = depthOf(members) * (heading + inset)
  const cardY = new Map<string, number>()
  const ends = new Map<number, number>()
  const stack = (names: readonly ZonePart[], y: number) =>
    names.reduce((at, part) => {
      cardY.set(part.name, at)
      return at + shaped(part).height + gap
    }, y) - gap
  const placed = bands.map((band): Placed => {
    const y = Math.max(
      ...[...columns.keys()]
        .filter((rank) => rank >= band.low && rank <= band.high)
        .map((rank) => ends.get(rank) ?? top),
    )
    const held = [...columns.keys()].map((rank) =>
      parts.filter((part) => bandOf(part) === band.name && rankOf.get(part.layer.trim()) === rank),
    )
    let row = y + heading + inset
    for (let index = 0; held.some((cards) => index < cards.length); index += 1) {
      const cells = held.flatMap((cards) => cards[index] ?? [])
      cells.forEach((part) => cardY.set(part.name, row))
      row += Math.max(...cells.map((part) => shaped(part).height)) + gap
    }
    const h = row - gap + overhang - y
    for (let rank = band.low; rank <= band.high; rank += 1) ends.set(rank, y + h + gap)
    const around = sides(band)
    const x = -beyond(
      -(columns.get(band.low)!.left - overhang),
      around.map((edge) => -edge),
      overhang,
    )
    return { ...band, x, y, w: beyond(columns.get(band.high)!.right + overhang, around, overhang) - x, h }
  })
  const loose = new Map(
    [...columns.keys()].map((rank) => {
      const cards = parts.filter((part) => bandOf(part) === "" && rankOf.get(part.layer.trim()) === rank)
      return [
        rank,
        { cards, end: cards.length === 0 ? (ends.get(rank) ?? top) - gap : stack(cards, ends.get(rank) ?? top) },
      ]
    }),
  )
  const bottom = Math.max(top, ...[...loose.values()].map(({ end }) => end), ...placed.map(({ y, h }) => y + h))
  for (const [rank, { cards, end }] of loose)
    if (!ends.has(rank)) cards.forEach((part) => cardY.set(part.name, cardY.get(part.name)! + (bottom - end) / 2))
  const shift = Math.max(0, ...placed.map(({ x }) => -x))
  const right = Math.max(
    ...[...columns.values(), ...zones.map(({ x, w }) => ({ right: x + w }))].map((each) => each.right),
    ...placed.map(({ x, w }) => x + w),
  )
  if (right + shift > room.w)
    refuse(
      "elements",
      `these columns and bands need ${String(Math.ceil(right + shift))} px of width and the poster has ${String(room.w)}`,
    )
  const height = bottom + overhang + Math.max(0, depthOf(members) - 1) * inset
  if (height > room.h)
    refuse(
      "elements",
      `these zones and bands need ${String(Math.ceil(height))} px of height and the poster has ${String(room.h)}`,
    )
  const tiles = (row: readonly Member[], ox: number, oy: number, depth: number): readonly Tile[] =>
    row.flatMap((member): readonly Tile[] => {
      if (member.kind === "layer") {
        const left = columns.get(member.low)!.left + shift - ox
        return parts
          .filter((part) => part.layer.trim() === member.name)
          .map((part) => {
            const { words, height: h } = shaped(part)
            return {
              at: { x: left, y: cardY.get(part.name)! - oy, w: cardWidth, h },
              node: { kind: "card", part, words },
            }
          })
      }
      const { x, w } = zones.find((zone) => zone.member === member)!
      const y = depth * (heading + inset)
      const at = { x: x + shift - ox, y: y - oy, w, h: bottom + overhang + depthOf(member.children) * inset - y }
      const inner = tiles(member.children, x + shift + inset, y + heading + inset, depth + 1)
      return [{ at, node: { kind: "zone", name: member.name, icon: member.icon, inner: { w: 0, h: 0, nodes: inner } } }]
    })
  return {
    layout: { w: right + shift, h: height, nodes: tiles(members, 0, 0, 0) },
    placed: placed.map((band) => ({ ...band, x: band.x + shift })),
    sides: (band) => sides(band).map((edge) => edge + shift),
    crossed: new Set(
      zones
        .filter(({ x, w }) => placed.some((band) => band.x < x + w && x < band.x + band.w))
        .map(({ member }) => member.name),
    ),
  }
}

export function bandMarks(
  placed: readonly Placed[],
  sides: (band: Band) => readonly number[],
  keyFor: (name: string) => string,
  kit: Kit,
  sizes: PosterSizes,
  refuse: Refuse,
): { readonly marks: readonly Child[]; readonly boundaries: readonly Boxed[]; readonly headings: readonly Rect[] } {
  const { inset, heading, iconSide, clearance, labelInset, text } = sizes
  const overhang = kit.number("{space.200}")
  const strokes = [
    {
      kind: "solid",
      color: { var: "text2" },
      ...(sizes.flat ? { opacity: "{opacity.zoneService.boundary}" as const } : {}),
    },
  ] as const
  const stroke = sizes.flat
    ? ({ weight: "{stroke.thin}", dash: "solid", align: "center" } as const)
    : ({ weight: "{stroke.hairline}", dash: "dash", align: "center" } as const)
  const headings: Rect[] = []
  const marks = placed.flatMap((band) => {
    const { name, icon, x, y, w, h } = band
    const key = keyFor(name)
    const iconSpace = icon === "" ? 0 : iconSide + inset / 2
    const ink = Math.ceil(kit.labelSize(`**${name}**`, "caption").w) + iconSpace + labelInset
    const start = headingStart(x + overhang, ink, sides(band), overhang)
    if (start + ink > x + w - overhang)
      refuse(
        "zones",
        `${name} needs a shorter name: its heading must fit across its columns, clear of their zone borders`,
      )
    headings.push({ x: start, y: y + inset / 2, w: ink, h: heading + clearance })
    const room = Math.min(x + w, ...sides(band).filter((edge) => edge >= start + ink)) - overhang - start
    const edges = [
      { side: "top", d: "M0 0 H1", at: { x, y, w, h: 0 } },
      { side: "bottom", d: "M0 0 H1", at: { x, y: y + h, w, h: 0 } },
      { side: "left", d: "M0 0 V1", at: { x, y, w: 0, h } },
      { side: "right", d: "M0 0 V1", at: { x: x + w, y, w: 0, h } },
    ]
    return [
      ...edges.map(({ side, d, at }) =>
        drawBlock({
          type: "shape",
          name: `${key} ${side}`,
          props: { ...place(at), geometry: { kind: "path", d }, strokes, stroke },
        }),
      ),
      drawBlock({
        type: "frame",
        name: key,
        props: { ...place({ x, y, w, h }), layout: { mode: "none" } },
        children: [
          ...(icon === ""
            ? []
            : [posterIcon(`${key} icon`, icon, { x: start - x, y: inset, w: iconSide, h: iconSide })]),
          posterText(
            `${key} heading`,
            `**${name}**`,
            { x: start - x + iconSpace, y: inset / 2, w: Math.max(ink, room) - iconSpace, h: heading },
            { size: text },
          ),
        ],
      }),
    ]
  })
  return {
    marks,
    boundaries: placed.map(({ name, x, y, w, h }) => ({ at: { x, y, w, h }, inside: [keyFor(name)] })),
    headings,
  }
}
