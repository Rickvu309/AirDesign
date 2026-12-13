import type { Box, Point } from "@airdesign/doom"
import { type Child, counts, type LayoutFrame, type Place, quote } from "../../tree/index.js"
import type { Kit } from "../../parts/index.js"
import { type Channel, type Gutter, NoGutter, rowsLanes } from "./rows-lanes.js"
import { gutterLead, reorderable } from "./rows-order.js"
import {
  functionalSymbol,
  type ServiceWords,
  serviceFootprint,
  serviceMark,
  serviceSizes,
  tabSize,
  tabbedField,
} from "../flows/index.js"
import { checkLinks, keysFor, type Zone, type ZonePart } from "../zones/index.js"
import type { ZoneLink } from "../zones/index.js"

type Rect = Pick<Box, "x" | "y" | "w" | "h">

const fixed = { w: "fixed", h: "fixed" } as const
const origin = { x: 0, y: 0 }
const place = (box: Rect): Place => ({ box: { ...box, rotation: 0, flipH: false, flipV: false }, sizing: fixed })

export type RowsLink = ZoneLink & { readonly dashed?: boolean; readonly emphasised?: boolean }

export type RowsInput = {
  readonly parts: readonly ZonePart[]
  readonly lit?: ReadonlySet<string>
  readonly fill?: number
  readonly fillHeight?: number | undefined
  readonly zones: readonly Zone[]
  readonly links: readonly RowsLink[]
  readonly limits: { readonly across: number; readonly cardWidth?: number }
  readonly gap: {
    readonly column: number
    readonly externalColumn?: number
    readonly row: number
    readonly people: number
    readonly side: number
    readonly label?: number
    readonly pad?: number
    readonly between?: number
    readonly labelRoom?: number
    readonly wideLabel?: number
    readonly spine?: number
  }
  readonly sideTop?: boolean
  readonly spines?: { readonly top?: string; readonly bottom?: string }
  readonly refuse: (field: string, note: string) => never
}

const person = ({ type }: ZonePart) => type.trim().toLowerCase() === "person"

function bands(parts: readonly ZonePart[], zones: readonly Zone[], refuse: RowsInput["refuse"]) {
  const names = new Set<string>()
  for (const { name, within } of zones) {
    const key = name.trim()
    if (key === "" || names.has(key)) refuse("zones", "give each boundary its own name")
    if (within?.trim()) refuse("zones", "put boundaries side by side and leave within empty")
    names.add(key)
  }
  for (const { name, type, does } of parts) {
    const key = name.trim()
    if (key === "" || names.has(key))
      refuse("elements", "give each part a name distinct from the other parts and boundaries")
    if (!type.trim() || !does.trim()) refuse("elements", `give ${quote(key)} a type and a short description`)
    names.add(key)
  }
  const enclosed = zones.map((zone) => {
    const members = parts.filter(({ layer }) => layer.trim() === zone.name.trim())
    if (members.length === 0) refuse("zones", `${quote(zone.name)} is empty. Put its parts in that boundary`)
    return { zone, members }
  })
  const outside = parts.filter(({ layer }) => !enclosed.some(({ zone }) => zone.name.trim() === layer.trim()))
  return { enclosed, people: outside.filter(person), side: outside.filter((part) => !person(part)) }
}

function wordsOf({ name, does, technology }: ZonePart, kit: Kit): ServiceWords {
  const role = does.split("\n")[0]?.trim() ?? ""
  const told = [...does.split("\n").slice(1), technology]
    .map((line) => line.trim())
    .filter(Boolean)
    .join(", ")
  return kit.number("{sizing.rows.short}") > 0
    ? { name, role: [role, told].filter(Boolean).join(", "), technology: "", short: true }
    : { name, role, technology: told }
}

const besideTile = (kit: Kit) => {
  const { tile, gap } = serviceSizes(kit)
  return tile > 0 ? tile + gap : 0
}

function cardHeight(part: ZonePart, width: number, kit: Kit) {
  return serviceFootprint(wordsOf(part, kit), kit, Math.max(1, width - besideTile(kit) - kit.number("{space.050}"))).h
}

function longestWord(parts: readonly ZonePart[], kit: Kit) {
  return Math.ceil(
    Math.max(
      ...parts.flatMap(({ name, does, technology }) => [
        ...name.split(/\s+/u).map((each) => kit.labelSize(`**${each}**`, "body").w),
        ...`${does} ${technology}`.split(/\s+/u).map((each) => kit.labelSize(each, "caption").w),
      ]),
    ),
  )
}

export function cardWidthOf(parts: readonly ZonePart[], kit: Kit) {
  const most = besideTile(kit) + Math.max(kit.number("{sizing.rows.text.w}"), longestWord(parts, kit))
  const slack = 0
  return Math.min(most, slack + Math.max(...parts.map((part) => serviceFootprint(wordsOf(part, kit), kit).w)))
}

type Rows = {
  readonly child: LayoutFrame
  readonly lanes: ReadonlyMap<string, readonly Channel[]>
  readonly width: number
  readonly height: number
  readonly icons: boolean
  readonly spread: number
  readonly rise: number
}

const spread = counts({ most: 3 })

function tiers(input: RowsInput, kit: Kit): readonly Kit[] {
  const given = input.limits.cardWidth ?? kit.number("{sizing.serviceCard.w}")
  const tile = kit.number("{sizing.rows.tile}")
  const beside = tile > 0 ? tile + kit.number("{space.200}") : 0
  const narrowed = (values: Readonly<Record<string, number>>): Kit => {
    const number: Kit["number"] = (reference) => values[reference] ?? kit.number(reference)
    return Object.assign(Object.create(kit) as Kit, { number })
  }
  const word = longestWord(input.parts, kit)
  const roomy = given - beside >= kit.number("{space.1600}") + kit.number("{space.1200}")
  return [
    kit,
    ...(roomy ? [narrowed({ "{sizing.rows.text.w}": Math.max(given - beside, word) })] : []),
    narrowed({ "{sizing.rows.tile}": 0, "{sizing.rows.text.w}": Math.max(given, word) }),
  ]
}

function fitted(input: RowsInput, kit: Kit): Rows {
  const limit = input.fill ?? kit.number("{layout.region.body.w}")
  let last: Rows | undefined
  let failure: unknown
  for (const each of tiers(input, kit)) {
    try {
      last = filled(input, each)
      if (last.width <= limit) return last
    } catch (error) {
      failure = error
    }
  }
  if (last === undefined) throw failure
  const tall = input.fillHeight
  if (tall === undefined || last.height <= tall) return last
  try {
    const short = Object.assign(Object.create(kit) as Kit, {
      number: (reference: `{${string}}`) => (reference === "{sizing.rows.short}" ? 1 : kit.number(reference)),
    })
    for (const each of tiers(input, short)) {
      const laid = filled(input, each)
      if (laid.width <= limit) return laid.height < last.height ? laid : last
    }
  } catch {
    return last
  }
  return last
}

function filled(input: RowsInput, kit: Kit): Rows {
  const natural = rowsOnce(input, kit)
  const { fill, gap } = input
  if (fill === undefined || natural.width >= fill) return taller(input, natural, kit)
  const grow = Math.min(spread.most, 1 + (fill - natural.width) / Math.max(1, natural.spread))
  const wider = (at: number) => Math.floor(at * grow)
  const stretched: RowsInput = {
    ...input,
    gap: {
      ...gap,
      column: wider(gap.column),
      ...(gap.externalColumn === undefined ? {} : { externalColumn: wider(gap.externalColumn) }),
      ...(gap.between === undefined ? {} : { between: wider(gap.between) }),
      ...(gap.labelRoom === undefined ? {} : { labelRoom: wider(gap.labelRoom) }),
    },
  }
  try {
    const wide = rowsOnce(stretched, kit)
    return wide.width <= fill ? taller(stretched, wide, kit) : taller(input, natural, kit)
  } catch {
    return taller(input, natural, kit)
  }
}

function taller(input: RowsInput, laid: Rows, kit: Kit): Rows {
  const { fillHeight, gap } = input
  if (fillHeight === undefined || laid.height >= fillHeight || laid.rise <= 0) return laid
  const grow = Math.min(spread.most, 1 + (fillHeight - laid.height) / laid.rise)
  const higher = (at: number) => Math.floor(at * grow)
  try {
    const tall = rowsOnce(
      {
        ...input,
        gap: {
          ...gap,
          row: higher(gap.row),
          people: higher(gap.people),
          ...(gap.spine === undefined ? {} : { spine: higher(gap.spine) }),
        },
      },
      kit,
    )
    return tall.height <= fillHeight && tall.width <= laid.width ? tall : laid
  } catch {
    return laid
  }
}

export function rowsLayout(input: RowsInput, kit: Kit): Rows {
  try {
    return fitted(input, kit)
  } catch (error) {
    if (!(error instanceof NoGutter)) throw error
    try {
      return input.refuse("links", gutterLead(error, input.links))
    } catch (refusal) {
      if (refusal instanceof Error) reorderable.set(refusal, "gutter")
      throw refusal
    }
  }
}

function rowsOnce(
  { parts, zones, links, limits, gap, sideTop = false, spines = {}, lit = new Set(), refuse }: RowsInput,
  kit: Kit,
): Rows {
  const { enclosed, people, side: outside } = bands(parts, zones, refuse)
  const spineOf = (name = "") => outside.find((part) => name.trim() !== "" && part.name.trim() === name.trim())
  const topSpine = spineOf(spines.top)
  const bottomSpine = spineOf(spines.bottom)
  const side = outside.filter((part) => part !== topSpine && part !== bottomSpine)
  const pad = gap.pad ?? 0
  const between = gap.between ?? gap.column
  const width = Math.max(
    limits.cardWidth ?? kit.number("{sizing.serviceCard.w}"),
    cardWidthOf(
      side.concat(
        people,
        enclosed.flatMap(({ members }) => members),
      ),
      kit,
    ),
  )
  const inset = kit.number("{part.boundary.zone.inset}")
  const boundaryStroke = kit.number("{part.boundary.weight}")
  const zoneGap = kit.number("{space.200}")
  const ranks = new Map(parts.map(({ name }, index) => [name.trim(), index]))
  const keyedLinks = links.map((link) => ({ ...link, from: link.from.trim(), to: link.to.trim() }))
  checkLinks(keyedLinks, ranks, { zoned: false, neighboursOnly: false, refuse })
  const key = keysFor(parts, [], zones)
  const cardBoxes = new Map<string, Rect>()
  const obstacles: Rect[] = []
  const borders: Rect[] = []
  const gutters: Gutter[] = []
  const peopleHeight = Math.max(0, ...people.map((part) => cardHeight(part, width, kit)))
  const peopleBand = people.length === 0 ? 0 : peopleHeight + gap.people
  const space = (count: number) => count * width + Math.max(0, count - 1) * gap.column
  const columns = enclosed.map(({ members }) => Math.min(members.length, limits.across))
  const span = (count: number) => space(count) + 2 * (inset + pad)
  const boundariesWidth = columns.reduce((total, count) => total + span(count), 0) + between * (zones.length - 1)
  const spineHeight = (part?: ZonePart) =>
    part === undefined ? 0 : cardHeight(part, boundariesWidth, kit) + 2 * kit.number("{space.300}")
  const spineGap = gap.spine ?? gap.row
  const top = peopleBand + (topSpine === undefined ? 0 : spineHeight(topSpine) + spineGap)
  const peopleWidth = space(people.length)
  const zoneX = Math.max(0, (peopleWidth - boundariesWidth) / 2)
  const externalColumn = gap.externalColumn ?? gap.column
  const graphWidth = Math.max(peopleWidth, zoneX + boundariesWidth + (side.length ? externalColumn + width : 0))
  const child: Child[] = []

  const card = (part: ZonePart, local: Rect, origin: Point, ground = false): Child[] => {
    const { name, icon = "", type, technology } = part
    const rect = { ...local, x: local.x + origin.x, y: local.y + origin.y }
    cardBoxes.set(name.trim(), rect)
    return [
      serviceMark(
        {
          name: key(name),
          words: wordsOf(part, kit),
          icon: functionalSymbol(icon, type, name, part.does, technology),
          look: lit.has(name.trim()) ? "path" : "plain",
          rect: local,
          ground,
        },
        kit,
      ),
    ]
  }

  const rowCentres: number[] = []
  const rowTops: number[] = []
  const firstRowParts = new Set<string>()
  let left = zoneX
  let bottom = top
  for (const [index, { zone, members }] of enclosed.entries()) {
    const count = columns[index]!
    const technology = zone.kind?.trim() ?? ""
    const tab = tabSize(key(zone.name), technology, kit)
    const outerWidth = span(count)
    if (tab.w > outerWidth) refuse("zones", `give ${quote(zone.name)} a shorter display name for the boundary`)
    const job = zone.does?.trim() ?? ""
    const jobSize = kit.labelSize(job, "caption", space(count))
    const jobHeight = job ? Math.ceil(jobSize.h) : 0
    const lead = job ? jobHeight + zoneGap : 0
    const local = { x: inset + pad, y: inset + lead }
    const area = { x: left + local.x, y: top + tab.h + local.y }
    obstacles.push({ x: left, y: top, w: tab.w, h: tab.h })
    const jobWidth = Math.min(space(count), Math.ceil(kit.labelSize(job, "caption").w))
    if (job) obstacles.push({ x: left + inset + pad, y: area.y - lead, w: jobWidth, h: jobHeight })
    for (let column = 1; column < count; column += 1) {
      const next = area.x + column * (width + gap.column)
      gutters.push({ axis: "x", low: next - gap.column, high: next })
    }
    const cards: Child[] = []
    let y = 0
    for (let at = 0; at < members.length; at += count) {
      const row = members.slice(at, at + count)
      const h = Math.max(...row.map((part) => cardHeight(part, width, kit)))
      if (at === 0) for (const { name } of row) firstRowParts.add(name.trim())
      if (index === enclosed.length - 1) {
        rowCentres.push(area.y + y + h / 2)
        rowTops.push(area.y + y)
      }
      if (at > 0) gutters.push({ axis: "y", low: area.y + y - gap.row, high: area.y + y })
      for (const [column, part] of row.entries()) {
        const spot = { x: local.x + column * (width + gap.column), y: local.y + y, w: width, h }
        cards.push(...card(part, spot, { x: left, y: top + tab.h }))
      }
      y += h + gap.row
    }
    const contents = y - gap.row
    const outerHeight = tab.h + local.y + contents + inset
    for (const y of [top + tab.h, top + outerHeight - boundaryStroke])
      borders.push({ x: left, y, w: outerWidth, h: boundaryStroke })
    for (const x of [left, left + outerWidth - boundaryStroke])
      borders.push({ x, y: top + tab.h, w: boundaryStroke, h: outerHeight - tab.h })
    child.push(
      tabbedField(
        {
          name: key(zone.name),
          label: key(zone.name),
          detail: technology,
          rect: { x: left, y: top, w: outerWidth, h: outerHeight },
          children: [
            ...(job
              ? [
                  kit.part(
                    "label",
                    { name: `${key(zone.name)} job`, text: job, size: "caption", emphasis: "muted" },
                    place({ x: inset + pad, y: inset, w: space(count), h: jobHeight }),
                  ),
                ]
              : []),
            ...cards,
          ],
        },
        kit,
      ),
    )
    left += outerWidth
    bottom = Math.max(bottom, top + outerHeight)
    const hasNextZone = index + 1 < enclosed.length
    if (hasNextZone || side.length > 0) {
      const columnGap = hasNextZone ? between : externalColumn
      gutters.push({ axis: "x", low: left, high: left + columnGap })
      left += columnGap
    }
  }

  const peopleX = Math.max(0, (boundariesWidth - peopleWidth) / 2)
  const personTargets = people.map(({ name }) => {
    const own = name.trim()
    const linked = keyedLinks.flatMap(({ from, to }) => (from === own ? [to] : to === own ? [from] : []))
    const target = linked.find((other) => firstRowParts.has(other))
    return target === undefined ? undefined : cardBoxes.get(target)?.x
  })
  const alignPeople =
    personTargets.every((x) => x !== undefined) && new Set(personTargets).size === personTargets.length
  const personSlots = people
    .map((part, index) => ({
      part,
      x: (alignPeople ? personTargets[index] : undefined) ?? peopleX + index * (width + gap.column),
    }))
    .sort((one, two) => one.x - two.x)
  if (people.length > 0) gutters.push({ axis: "y", low: peopleHeight, high: peopleBand })
  for (const [index, { part, x }] of personSlots.entries()) {
    child.push(...card(part, { x, y: 0, w: width, h: peopleHeight }, origin))
    const prior = personSlots[index - 1]
    if (prior !== undefined) gutters.push({ axis: "x", low: prior.x + width, high: x })
  }

  const zonesBottom = bottom
  let sideY = top
  for (const [index, part] of side.entries()) {
    const h = cardHeight(part, width, kit)
    const aligned = side.length <= rowCentres.length
    const centre = aligned ? rowCentres[index] : undefined
    const rowTop = aligned ? rowTops[index] : undefined
    const y = Math.max(
      sideY,
      sideTop && rowTop !== undefined ? rowTop : centre === undefined ? sideY : Math.min(centre - h / 2, bottom - h),
    )
    child.push(...card(part, { x: left, y, w: width, h }, origin))
    if (index > 0) gutters.push({ axis: "y", low: sideY - gap.side, high: y })
    bottom = Math.max(bottom, y + h)
    sideY = y + h + gap.side
  }

  if (topSpine !== undefined) {
    const h = spineHeight(topSpine)
    child.push(...card(topSpine, { x: zoneX, y: peopleBand, w: boundariesWidth, h }, origin, true))
    gutters.push({ axis: "y", low: peopleBand + h, high: top })
  }
  if (bottomSpine !== undefined) {
    const y = zonesBottom + spineGap
    const h = spineHeight(bottomSpine)
    child.push(...card(bottomSpine, { x: zoneX, y, w: boundariesWidth, h }, origin, true))
    gutters.push({ axis: "y", low: zonesBottom, high: y })
    bottom = Math.max(bottom, y + h)
  }

  const { arrows, lanes } = rowsLanes(
    {
      links: keyedLinks,
      cardBoxes,
      obstacles,
      borders,
      gutters,
      key,
      labelWidth: gap.labelRoom ?? gap.column,
      wideLabel: gap.wideLabel,
      padding: gap.label ?? kit.number("{space.150}"),
      refuse,
    },
    kit,
  )
  const frame: LayoutFrame = {
    type: "frame",
    name: "System",
    props: { ...place({ x: 0, y: 0, w: graphWidth, h: bottom }), layout: { mode: "none" } },
    children: [...child, ...arrows],
  }
  const icons =
    parts.some((part) => !person(part) && Boolean(part.icon?.trim())) || zones.some(({ icon }) => Boolean(icon.trim()))
  const columnGaps = columns.reduce((total, count) => total + Math.max(0, count - 1), 0)
  const spread =
    columnGaps * gap.column + between * Math.max(0, zones.length - 1) + (side.length > 0 ? externalColumn : 0)
  const rows = Math.max(0, ...enclosed.map(({ members }, index) => Math.ceil(members.length / columns[index]!) - 1))
  const rise =
    rows * gap.row +
    (people.length > 0 ? gap.people : 0) +
    (topSpine === undefined ? 0 : spineGap) +
    (bottomSpine === undefined ? 0 : spineGap)
  return { child: frame, lanes, width: graphWidth, height: bottom, icons, spread, rise }
}
