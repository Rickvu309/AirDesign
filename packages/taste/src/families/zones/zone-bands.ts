import { solidZone } from "./zone-dashes.js"
import { type Child, drawBlock, noPadding, type Place, quote, type TemplateNode } from "../../tree/index.js"
import type { Kit } from "../../parts/index.js"
import { textLayer } from "../../parts/index.js"
import { statusMark } from "./service-card.js"
import type { Refuse, Zone, ZonePart } from "./zone-layout.js"
import type { Cable, Gutter } from "./zone-links.js"

export type Band = {
  readonly name: string
  readonly icon: string
  readonly within: string
  readonly low: number
  readonly high: number
}

export type ColumnZone = {
  readonly name: string
  readonly low: number
  readonly high: number
  readonly bottomInset: number
}

type BandAncestors = ReadonlyMap<string, ReadonlySet<string>>

export function beyond(at: number, edges: readonly number[], inset: number): number {
  return edges
    .toSorted((a, b) => a - b)
    .reduce((edge, other) => (other - inset <= edge && edge < other + inset ? other + inset : edge), at)
}

type BandFrame = Band & { readonly y: number; readonly h: number }
type LinkLabel = Cable & {
  readonly down: boolean
  readonly y: number
  readonly w: number
  readonly h: number
}

export type StackRows = {
  readonly height: number
  readonly cards: ReadonlyMap<string, number>
  readonly bands: readonly BandFrame[]
  readonly links: readonly LinkLabel[]
}

function bandName({ zone }: ZonePart) {
  return zone?.trim() ?? ""
}

export function bandsOf(
  parts: readonly ZonePart[],
  zones: readonly Zone[],
  layers: readonly string[],
  rankOf: ReadonlyMap<string, number>,
  refuse: Refuse,
): readonly Band[] {
  const ranksByBand = new Map<string, Set<number>>()
  const named = zones.map(({ name }) => name.trim())
  for (const part of parts) {
    const name = bandName(part)
    if (name === "") continue
    if (!named.includes(name))
      refuse(
        "elements",
        `${quote(part.name)} names an unknown zone ${quote(name)}: add it to zones, or fix its spelling`,
      )
    const ranks = ranksByBand.get(name) ?? new Set()
    ranks.add(rankOf.get(part.name)!)
    ranksByBand.set(name, ranks)
  }
  return zones.flatMap(({ name: raw, icon, within: parent }, index) => {
    const name = raw.trim()
    const ranks = ranksByBand.get(name)
    if (ranks === undefined) return []
    if (named.indexOf(name) !== index) refuse("zones", `two zones are named ${quote(name)}; give each its own name`)
    if (parts.some((part) => part.name.trim() === name))
      refuse("zones", `${quote(name)} names a part and a zone; name the zone apart from its parts`)
    if (layers.includes(name)) refuse("zones", `${name} is a band and a layer: give the band its own name`)
    if (zones.some(({ within }) => within?.trim() === name))
      refuse("zones", `${name} is a band: move its child zones within a column zone, or leave their within empty`)
    const low = Math.min(...ranks)
    const high = Math.max(...ranks)
    if (ranks.size !== high - low + 1)
      refuse(
        "zones",
        `${name} needs contiguous columns: put a part in the band in each intervening column, or reorder the layers`,
      )
    for (const [other, held] of ranksByBand) {
      const first = Math.min(...held)
      const last = Math.max(...held)
      if (named.indexOf(other) > index && low <= last && first <= high && (low !== first || high !== last))
        refuse("zones", `${name} and ${other} overlap: give them the same columns, or make their ranges disjoint`)
    }
    return [{ name, icon: icon.trim(), within: parent?.trim() ?? "", low, high }]
  })
}

export function columnOrder(parts: readonly ZonePart[], layers: readonly string[], bands: readonly Band[]) {
  const order = new Map([...bands.map(({ name }, index) => [name, index] as const), ["", bands.length]])
  return layers.map((layer) =>
    parts
      .filter((part) => part.layer.trim() === layer)
      .toSorted((a, b) => order.get(bandName(a))! - order.get(bandName(b))!)
      .map(({ name }) => name),
  )
}

type StackInput = {
  readonly parts: readonly ZonePart[]
  readonly bands: readonly Band[]
  readonly columnZones: readonly ColumnZone[]
  readonly ancestors: BandAncestors
  readonly ordered: readonly (readonly string[])[]
  readonly next: ReadonlyMap<string, string>
  readonly vertical: readonly Cable[]
  readonly headRoom: number
  readonly card: number
  readonly height: number
  readonly fields?: boolean
}

export function stackRows(
  { parts, bands, columnZones, ancestors, ordered, next, vertical, card, height, headRoom, fields = false }: StackInput,
  kit: Kit,
): StackRows {
  const inset = kit.number("{part.boundary.zone.inset}")
  const icon = kit.number("{part.boundary.zone.icon}")
  const headingGap = kit.number("{part.boundary.zone.gap}")
  const groupGap = kit.number("{gap.group}")
  const bandGap = kit.number("{space.500}")
  const pad = kit.number("{space.100}")
  const labelWidth = card / 2 - Math.max(pad, headRoom / 2)
  const zoneOf = new Map(parts.map((part) => [part.name, bandName(part)]))
  const inBand = (column: readonly string[], band: string) => column.filter((name) => zoneOf.get(name) === band)
  const links = new Map(
    vertical.map((cable) => {
      const down = next.get(cable.from) === cable.to
      return [
        down ? cable.from : cable.to,
        { ...cable, down, w: labelWidth, h: Math.ceil(kit.labelSize(cable.label, "caption", labelWidth).h) },
      ] as const
    }),
  )
  const cards = new Map<string, number>()
  const labels: LinkLabel[] = []
  const placed: BandFrame[] = []
  const stack = (columns: readonly (readonly string[])[], top: number) => {
    let y = top
    for (let row = 0; columns.some((column) => row < column.length); row += 1) {
      const cells = columns.flatMap((column) => column[row] ?? [])
      cells.forEach((name) => cards.set(name, y))
      y += height
      if (!columns.some((column) => row + 1 < column.length)) break
      const joined = columns.flatMap((column) => {
        const link = links.get(column[row] ?? "")
        return link !== undefined && row + 1 < column.length ? [link] : []
      })
      const gap = Math.max(groupGap, ...joined.map(({ h }) => h + 2 * pad))
      labels.push(...joined.map((link) => ({ ...link, y: y + (gap - link.h) / 2 })))
      y += gap
    }
    return y
  }
  const after = (names: readonly string[], end: number) => {
    const joined = names.flatMap((name) => {
      const link = links.get(name)
      return link === undefined ? [] : [link]
    })
    const gap = Math.max(bandGap, ...joined.map(({ h }) => h + 2 * pad))
    labels.push(...joined.map((link) => ({ ...link, y: end + (gap - link.h) / 2 })))
    return end + gap
  }
  const ends = new Map<number, number>()
  for (const [index, band] of bands.entries()) {
    const y = ends.get(band.low) ?? 0
    const columns = ordered.slice(band.low, band.high + 1).map((column) => inBand(column, band.name))
    const heading = Math.max(icon, kit.labelSize(band.name, "label").h)
    const field = kit.number("{space.300}")
    const end = fields
      ? stack(columns, y + kit.number("{sizing.zoneService.tab}") + field) + kit.number("{space.200}")
      : stack(columns, y + inset + heading + headingGap) + inset
    placed.push({ ...band, y, h: end - y })
    const last = columns.flatMap((column) => column.at(-1) ?? [])
    const moreBands = bands.slice(index + 1).some(({ low }) => low === band.low)
    const hasLink = last.some((name) => links.has(name))
    const nextTop = moreBands || hasLink ? after(last, end) : end + groupGap
    for (let rank = band.low; rank <= band.high; rank += 1) ends.set(rank, nextTop)
  }
  const bandHeight = Math.max(0, ...placed.map(({ y, h }) => y + h))
  const columnEnds = ordered.map((column, rank) => {
    const unbanded = inBand(column, "")
    if (unbanded.length === 0) return 0
    return stack([unbanded], ends.get(rank) ?? 0)
  })
  const middle = Math.max(bandHeight, ...columnEnds.filter((_, rank) => !ends.has(rank))) / 2
  const bandOffset = bands.length === 0 ? 0 : middle - bandHeight / 2
  const shift = columnEnds.map((end, rank) => (bands.length === 0 ? 0 : ends.has(rank) ? bandOffset : middle - end / 2))
  const frameHeight = Math.max(bandHeight + bandOffset, ...columnEnds.map((end, rank) => end + shift[rank]!))
  const frames = placed.map((band) => {
    const y = band.y + bandOffset
    const bottom = y + band.h
    const around = ancestors.get(band.name)
    const bottoms = columnZones.flatMap(({ name, low, high, bottomInset }) =>
      low <= band.high && band.low <= high && !around?.has(name) ? [frameHeight + bottomInset] : [],
    )
    return { ...band, y, h: beyond(bottom, bottoms, inset) - y }
  })
  const extension = Math.max(0, ...frames.map(({ y, h }) => y + h - bandHeight - bandOffset))
  const offsets = shift.map((y, rank) =>
    ends.has(rank) ? y : y + Math.min(extension / 2, frameHeight - (columnEnds[rank]! + y)),
  )
  return {
    height: frameHeight,
    cards: new Map(
      ordered.flatMap((column, rank) => column.map((name) => [name, cards.get(name)! + offsets[rank]!] as const)),
    ),
    bands: frames,
    links: labels.map((link) => ({ ...link, y: link.y + offsets[link.start]! })),
  }
}

const at = (x: number, y: number, w: number, h: number): Place => ({
  box: { x, y, w, h, rotation: 0, flipH: false, flipV: false },
  sizing: { w: "fixed", h: "fixed" },
  absolute: true,
})

type BandRect = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

function crossedSides(name: string, zoneSides: ReadonlyMap<string, Gutter>, ancestors: BandAncestors) {
  const around = ancestors.get(name)
  return [...zoneSides].flatMap(([zone, { left, right }]) => (around?.has(zone) ? [] : [left, right]))
}

export function headingStart(start: number, width: number, sides: readonly number[], inset: number): number {
  return sides
    .toSorted((a, b) => a - b)
    .reduce((at, edge) => (edge > at - inset && edge < at + width + inset ? edge + inset : at), start)
}

export function bandRects(
  bands: readonly BandFrame[],
  columns: ReadonlyMap<number, Gutter>,
  zoneSides: ReadonlyMap<string, Gutter>,
  ancestors: BandAncestors,
  kit: Kit,
): readonly BandRect[] {
  const inset = kit.number("{part.boundary.zone.inset}")
  return bands.map(({ name, low, high, y, h }) => {
    const sides = crossedSides(name, zoneSides, ancestors)
    const x = -beyond(
      -columns.get(low)!.left + inset,
      sides.map((edge) => -edge),
      inset,
    )
    return { x, y, w: beyond(columns.get(high)!.right + inset, sides, inset) - x, h }
  })
}

export function bandFrames(
  bands: readonly BandFrame[],
  columns: ReadonlyMap<number, Gutter>,
  zoneSides: ReadonlyMap<string, Gutter>,
  ancestors: BandAncestors,
  top: number,
  keyFor: (name: string) => string,
  kit: Kit,
  cardsOf?: BandCards,
): readonly Child[] {
  const rects = bandRects(bands, columns, zoneSides, ancestors, kit)
  const inset = kit.number("{part.boundary.zone.inset}")
  return bands.flatMap(({ name, icon, y, h }, index) => {
    const key = keyFor(name)
    const { x, w } = rects[index]!
    if (cardsOf !== undefined)
      return [
        bandField(
          kit,
          key,
          icon,
          { x, y: y + top, w, h },
          cardsOf(name, { x, y: y + kit.number("{sizing.zoneService.tab}") }),
        ),
      ]
    const frame = solidZone(kit.part("boundary", { name: key, outline: "zone", icon }, at(x, y + top, w, h)))
    const { strokes, stroke, ...drawn } = frame.props ?? {}
    const heading =
      Math.ceil(kit.labelSize(key, "label").w) +
      (icon.trim() === "" ? 0 : kit.number("{part.boundary.zone.icon}") + kit.number("{part.boundary.zone.iconGap}"))
    const start = headingStart(x + inset, heading, crossedSides(name, zoneSides, ancestors), inset)
    const props =
      start === x + inset || typeof drawn.layout !== "object" || !("padding" in drawn.layout)
        ? drawn
        : { ...drawn, layout: { ...drawn.layout, padding: { ...drawn.layout.padding, l: start - x } } }
    const edges = [
      { name: "top", d: "M0 0 H1", box: at(x, y + top, w, 0) },
      { name: "bottom", d: "M0 0 H1", box: at(x, y + top + h, w, 0) },
      { name: "left", d: "M0 0 V1", box: at(x, y + top, 0, h) },
      { name: "right", d: "M0 0 V1", box: at(x + w, y + top, 0, h) },
    ]
    return [
      ...edges.map((edge) =>
        drawBlock({
          type: "shape",
          name: `${key} ${edge.name}`,
          props: {
            ...edge.box,
            geometry: { kind: "path", d: edge.d },
            ...(strokes === undefined ? {} : { strokes }),
            ...(stroke === undefined ? {} : { stroke }),
          },
        }),
      ),
      drawBlock({ type: frame.type, name: key, props, children: frame.children ?? [] }),
    ]
  })
}

type BandCards = (band: string, field: { readonly x: number; readonly y: number }) => readonly Child[]

function bandField(kit: Kit, name: string, icon: string, { x, y, w, h }: BandRect, held: readonly Child[]): Child {
  const tab = kit.number("{sizing.zoneService.tab}")
  const status = kit.number("{sizing.zoneService.status}")
  const lead = icon === "" ? 0 : status + kit.number("{sizing.zoneService.statusGap}")
  const pad = Math.max(
    0,
    Math.min(kit.number("{space.300}"), Math.floor((w - lead - Math.ceil(kit.labelSize(name, "label").w)) / 2)),
  )
  const mark: readonly TemplateNode[] = icon === "" ? [] : [statusMark(`${name} icon`, icon, status)]
  const paper = [{ kind: "solid", color: { var: "background2" } }] as const
  return drawBlock({
    type: "frame",
    name,
    props: at(x, y, w, h),
    children: [
      {
        type: "frame",
        name: `${name} tab`,
        props: {
          ...at(0, 0, 0, tab),
          sizing: { w: "hug", h: "fixed" },
          radius: ["{radius.card}", "{radius.card}", 0, 0],
          fills: paper,
          layout: {
            mode: "row",
            gap: kit.number("{sizing.zoneService.statusGap}"),
            padding: {
              ...noPadding,
              l: icon === "" ? pad : Math.min(pad, kit.number("{sizing.zoneService.statusInset}")),
              r: pad,
            },
            align: "center-left",
          },
        },
        children: [
          ...mark,
          textLayer(
            { name: `${name} name`, text: name, emphasis: "muted" },
            { style: "label", alignV: "center", hug: true },
          ),
        ],
      },
      {
        type: "frame",
        name: `${name} field`,
        props: {
          ...at(0, tab, w, h - tab),
          radius: [0, "{radius.card}", "{radius.card}", "{radius.card}"],
          fills: paper,
        },
        children: held as readonly TemplateNode[],
      },
    ],
  })
}

export function verticalLinks(
  links: readonly LinkLabel[],
  columns: ReadonlyMap<number, Gutter>,
  top: number,
  keyFor: (name: string) => string,
  kit: Kit,
  plain = false,
  emphasised: readonly string[] = [],
  visual = false,
): readonly Child[] {
  return links.flatMap(({ from, to, down, label, start, y, w, h }) => {
    const name = `${keyFor(from)} to ${keyFor(to)}`
    const { left, right } = columns.get(start)!
    const beside = Math.round((left + right) / 2 + kit.number("{space.200}"))
    const fits = beside + Math.ceil(kit.labelSize(label, "caption").w) + 1 <= right
    return [
      kit.part("arrow", {
        name,
        from: keyFor(from),
        to: keyFor(to),
        route: "straight",
        ...(visual ? { treatment: "path" } : {}),
        direction: down ? "down" : "up",
        ...(emphasised.some((each, at) => each === to && emphasised[at - 1] === from)
          ? { emphasis: "emphasised" }
          : {}),
      }),
      kit.part(
        "label",
        { name: `${name} label`, text: label, size: "caption", emphasis: plain ? "default" : "muted" },
        fits ? at(beside, top + y, right - beside, h) : at(right - w, top + y, w, h),
      ),
    ]
  })
}

export function bandGutters(gutters: ReadonlyMap<number, Gutter>, inset: number): ReadonlyMap<number, Gutter> {
  return new Map([...gutters].map(([rank, { left, right }]) => [rank, { left: left + inset, right: right - inset }]))
}

export function widerRoom(
  room: ReadonlyMap<number, number>,
  short: ReadonlyMap<number, number>,
): ReadonlyMap<number, number> {
  const wider = new Map(room)
  for (const [rank, missing] of short) wider.set(rank, (wider.get(rank) ?? 0) + Math.ceil(missing))
  return wider
}
