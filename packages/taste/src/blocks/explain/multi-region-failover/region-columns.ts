import type { Box } from "@airdesign/doom"
import type { Child, LayoutFrame, Place } from "../../../block-tree.js"
import type { Kit } from "../../../parts/define-part.js"
import { type Gutter, NoGutter, rowsLanes } from "../../../families/rows/rows-lanes.js"
import type { RowsLink } from "../../../families/rows/rows-layout.js"
import { keysFor, type ZonePart } from "../../../families/zones/zone-layout.js"
import type { ZoneLink } from "../../../families/zones/zone-links.js"
import { cardHeightOf, cardsFor } from "../../../families/zones/zone-node-cards.js"

type Rect = Pick<Box, "x" | "y" | "w" | "h">

export type Region = { readonly name: string; readonly role: string }

export type RegionSizes = {
  readonly card: number
  readonly column: number
  readonly between: number
  readonly row: number
  readonly spine: number
  readonly outer: number
  readonly pad: number
}

const fixed = { w: "fixed", h: "fixed" } as const
const place = (box: Rect): Place => ({ box: { ...box, rotation: 0, flipH: false, flipV: false }, sizing: fixed })
const zoneOf = ({ zone }: ZonePart) => zone?.trim() ?? ""

export function regionColumns(
  {
    parts,
    regions,
    links,
    path,
    sizes,
    refuse,
  }: {
    readonly parts: readonly ZonePart[]
    readonly regions: readonly [Region, Region]
    readonly links: readonly ZoneLink[]
    readonly path: readonly string[]
    readonly sizes: RegionSizes
    readonly refuse: (field: string, note: string) => never
  },
  kit: Kit,
): { readonly child: LayoutFrame; readonly width: number; readonly height: number } {
  const { card, column, between, row, spine, outer, pad } = sizes
  const inset = kit.number("{part.boundary.zone.inset}")
  const zoneGap = kit.number("{part.boundary.zone.gap}")
  const zoneIcon = kit.number("{part.boundary.zone.icon}")
  const stroke = kit.number("{part.boundary.weight}")
  const global = parts.filter((part) => zoneOf(part) === "")
  const regional = parts.filter((part) => zoneOf(part) !== "")
  const tiers = [...new Set(regional.map(({ layer }) => layer.trim()))]
  const inTier = (region: string, tier: string) =>
    regional.filter((part) => zoneOf(part) === region && part.layer.trim() === tier)
  const across = Math.max(1, ...regions.flatMap(({ name }) => tiers.map((tier) => inTier(name, tier).length)))
  const span = (count: number) => count * card + Math.max(0, count - 1) * column
  const regionWidth = span(across) + 2 * (inset + pad)
  const width = 2 * outer + 2 * regionWidth + between
  const height = cardHeightOf(parts, card, kit)
  const globalHeight = global.length === 0 ? 0 : height
  const top = globalHeight + spine
  const key = keysFor(
    parts,
    [],
    regions.map(({ name }) => ({ name, icon: "" })),
  )
  const roleHeight = Math.max(
    ...regions.map(({ role }) => Math.ceil(kit.labelSize(role, "caption", span(across) + 2 * pad).h)),
  )
  const headingHeight = Math.max(zoneIcon, ...regions.map(({ name }) => kit.labelSize(name, "label").h))
  const lead = roleHeight + Math.ceil(zoneGap / 2)
  const rows = tiers.reduce((count) => count + 1, 0)
  const contents = rows * height + (rows - 1) * row
  const regionHeight = 2 * inset + headingHeight + zoneGap + lead + contents
  const boxes = new Map<string, Rect>()
  const globalLeft = (width - span(global.length)) / 2
  for (const [at, { name }] of global.entries())
    boxes.set(name, { x: globalLeft + at * (card + column), y: 0, w: card, h: height })
  const obstacles: Rect[] = []
  const borders: Rect[] = []
  const gutters: Gutter[] = [
    { axis: "x", low: 0, high: outer },
    { axis: "x", low: width - outer, high: width },
    { axis: "x", low: outer + regionWidth, high: outer + regionWidth + between },
    ...(global.length === 0 ? [] : [{ axis: "y" as const, low: globalHeight, high: top }]),
  ]
  const origins = regions.map(({ name }, index) => {
    const left = outer + index * (regionWidth + between)
    const content = { x: left + inset, y: top + inset + headingHeight + zoneGap }
    const area = { x: content.x + pad, y: content.y + lead }
    const heading = kit.labelSize(name, "label")
    if (heading.w > regionWidth - 2 * inset)
      refuse("primary", `give ${name} a shorter region name, up to the width of one card`)
    obstacles.push(
      { x: left + inset, y: top + inset, w: heading.w, h: headingHeight },
      { x: content.x, y: content.y, w: span(across) + 2 * pad, h: roleHeight },
    )
    for (const y of [top, top + regionHeight - stroke]) borders.push({ x: left, y, w: regionWidth, h: stroke })
    for (const x of [left, left + regionWidth - stroke]) borders.push({ x, y: top, w: stroke, h: regionHeight })
    for (const [rank, tier] of tiers.entries()) {
      const members = inTier(name, tier)
      const shift = (span(across) - span(members.length)) / 2
      const y = area.y + rank * (height + row)
      for (const [at, part] of members.entries())
        boxes.set(part.name, { x: area.x + shift + at * (card + column), y, w: card, h: height })
      if (index === 0 && rank > 0) gutters.push({ axis: "y", low: y - row, high: y })
    }
    for (let at = 1; at < across; at += 1) {
      const x = area.x + at * (card + column)
      gutters.push({ axis: "x", low: x - column, high: x })
    }
    return { left, content }
  })
  const layersOf = (members: readonly ZonePart[]) => [...new Set(members.map(({ layer }) => layer.trim()))]
  const drawnCards = (members: readonly ZonePart[], origin: { readonly x: number; readonly y: number }) => {
    const shown = cardsFor(
      members,
      [],
      key,
      (name) => {
        const box = boxes.get(name)!
        return place({ ...box, x: box.x - origin.x, y: box.y - origin.y })
      },
      kit,
      card,
    )
    return layersOf(members).flatMap((layer) => shown(layer))
  }
  const frames = regions.map(({ name, role }, index) => {
    const { left, content } = origins[index]!
    return kit.part(
      "boundary",
      { name: key(name), outline: "zone", icon: "" },
      {
        ...place({ x: left, y: top, w: regionWidth, h: regionHeight }),
        children: [
          {
            type: "frame",
            name: `${key(name)} rows`,
            props: {
              ...place({ x: 0, y: 0, w: span(across) + 2 * pad, h: lead + contents }),
              layout: { mode: "none" },
            },
            children: [
              kit.part(
                "label",
                { name: `${key(name)} role`, text: role, size: "caption", emphasis: "muted" },
                place({ x: 0, y: 0, w: span(across) + 2 * pad, h: roleHeight }),
              ),
              ...drawnCards(
                regional.filter((part) => zoneOf(part) === name),
                content,
              ),
            ],
          },
        ],
      },
    )
  })
  const onPath = ({ from, to }: ZoneLink) => path.some((name, at) => name === to && path[at - 1] === from)
  const layerOf = new Map(parts.map(({ name, layer }) => [name, layer.trim()]))
  const level = ({ from, to }: ZoneLink) => layerOf.get(from) === layerOf.get(to)
  const lanes: readonly RowsLink[] = [...links.filter(level), ...links.filter((link) => !level(link))].map((link) => ({
    ...link,
    emphasised: onPath(link),
  }))
  const routed = (): ReturnType<typeof rowsLanes> => {
    try {
      return rowsLanes(
        {
          links: lanes,
          cardBoxes: boxes,
          obstacles,
          borders,
          gutters,
          key,
          labelWidth: between,
          padding: kit.number("{space.150}"),
          refuse,
        },
        kit,
      )
    } catch (error) {
      if (!(error instanceof NoGutter)) throw error
      return refuse(
        "links",
        `${error.from} to ${error.to} finds no clear line: shorten its says, or link parts in neighbouring tiers of one region`,
      )
    }
  }
  const { arrows } = routed()
  const drawn: Child[] = [...frames, ...drawnCards(global, { x: 0, y: 0 })]
  return {
    child: {
      type: "frame",
      name: "System",
      props: { ...place({ x: 0, y: 0, w: width, h: top + regionHeight }), layout: { mode: "none" } },
      children: [...drawn, ...arrows],
    },
    width,
    height: top + regionHeight,
  }
}
