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
  readonly above?: boolean
  readonly snake?: boolean
  readonly upright?: boolean
  readonly plainTab?: boolean
  readonly roomy?: boolean
  readonly spines?: { readonly top?: string; readonly bottom?: string; readonly middle?: string }
  readonly refuse: (field: string, note: string) => never
}

const person = ({ type }: ZonePart) => type.trim().toLowerCase() === "person"

function bands(parts: readonly ZonePart[], zones: readonly Zone[], refuse: RowsInput["refuse"], above = false) {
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
  return above
    ? { enclosed, people: outside, side: [] }
    : { enclosed, people: outside.filter(person), side: outside.filter((part) => !person(part)) }
}

function wordsOf({ name, does, technology }: ZonePart, kit: Kit): ServiceWords {
  const role = does.split("\n")[0]?.trim() ?? ""
  const told = [...does.split("\n").slice(1), technology]
    .map((line) => line.trim())
    .filter(Boolean)
    .join(", ")
  const level = kit.number("{sizing.rows.level}")
  return kit.number("{sizing.rows.short}") > 0
    ? { name, role: [role, told].filter(Boolean).join(", "), technology: "", short: true }
    : { name, role, technology: told, level }
}

const besideTile = (kit: Kit) => {
  const { tile, gap } = serviceSizes(kit)
  return tile > 0 ? tile + gap : 0
}

function cardHeight(part: ZonePart, width: number, kit: Kit, stacked = false) {
  const room = Math.max(1, (stacked ? width : width - besideTile(kit)) - kit.number("{space.050}"))
  return serviceFootprint(wordsOf(part, kit), kit, room, stacked).h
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

export function cardWidthOf(parts: readonly ZonePart[], kit: Kit, stacked = false) {
  if (parts.length === 0) return 0
  const text = Math.max(kit.number("{sizing.rows.text.w}"), longestWord(parts, kit))
  const most = stacked ? Math.max(text, serviceSizes(kit).tile) : besideTile(kit) + text
  return Math.min(
    most,
    Math.max(...parts.map((part) => serviceFootprint(wordsOf(part, kit), kit, undefined, stacked).w)),
  )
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

const leveled = (kit: Kit, values: Readonly<Record<string, number>>): Kit =>
  Object.assign(Object.create(kit) as Kit, {
    number: (reference: `{${string}}`) => values[reference] ?? kit.number(reference),
  })

function fitted(given: RowsInput, plain: Kit): Rows {
  const limit = given.fill || 0
  const kit = limit === 0 ? leveled(plain, { "{sizing.rows.level}": 0 }) : plain
  const input = limit === 0 && given.fillHeight === undefined ? { ...given, fillHeight: 0 } : given
  let last: Rows | undefined
  let failure: unknown
  for (const each of tiers(input, kit)) {
    try {
      const laid = filled(input, each)
      if (limit > 0 && laid.width <= limit) {
        last = laid
        break
      }
      last = last === undefined || laid.width < last.width ? laid : last
    } catch (error) {
      failure = error
    }
  }
  if (last === undefined) {
    if (given.roomy === true && kit.number("{sizing.rows.level}") > 0)
      return fitted(given, leveled(plain, { "{sizing.rows.level}": 0 }))
    if (failure instanceof NoGutter && given.above === true && !given.plainTab)
      return fitted({ ...given, plainTab: true }, plain)
    throw failure
  }
  if (limit > 0 && last.width > limit && kit.number("{sizing.rows.level}") > 0)
    return fitted(given, leveled(plain, { "{sizing.rows.level}": 0 }))
  const tall = input.fillHeight
  if (tall === undefined || last.height <= tall) return last
  const best = last
  const smaller = [
    ...(kit.number("{sizing.rows.level}") > 0 ? [leveled(kit, { "{sizing.rows.level}": 0 })] : []),
    leveled(kit, { "{sizing.rows.level}": 0, "{sizing.rows.short}": 1 }),
  ]
  let least = best
  for (const each of smaller)
    for (const tier of tiers(input, each)) {
      const laid = attempt(() => filled(input, tier))
      if (laid === undefined || laid.width > limit) continue
      if (laid.height <= tall) return laid
      if (laid.height < least.height) least = laid
      break
    }
  return least
}

function attempt(lay: () => Rows): Rows | undefined {
  try {
    return lay()
  } catch {
    return undefined
  }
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
  if (fillHeight === undefined || laid.height === fillHeight || laid.rise <= 0) return laid
  if (laid.height > fillHeight) {
    let best = laid
    for (const keep of fillHeight === 0 ? [0.45, 0.55, 0.7, 0.85] : [0.85, 0.7, 0.55, 0.45]) {
      const lower = (at: number) => Math.floor(at * keep)
      try {
        const short = rowsOnce(
          {
            ...input,
            gap: {
              ...gap,
              row: lower(gap.row),
              people: lower(gap.people),
              ...(gap.spine === undefined ? {} : { spine: lower(gap.spine) }),
            },
          },
          kit,
        )
        if (short.height < best.height) best = short
        if (short.height <= fillHeight) return short
        if (fillHeight === 0) return best
      } catch {
        if (fillHeight !== 0) return best
      }
    }
    return best
  }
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

const measured = new WeakMap<Kit, Map<string, ReturnType<Kit["labelSize"]>>>()

function remembered(kit: Kit): Kit {
  const known = measured.get(kit) ?? new Map<string, ReturnType<Kit["labelSize"]>>()
  measured.set(kit, known)
  return Object.assign(Object.create(kit) as Kit, {
    labelSize: (text: string, style?: Parameters<Kit["labelSize"]>[1], width?: number) => {
      const key = `${style ?? ""}\u0000${String(width ?? "")}\u0000${text}`
      const seen = known.get(key)
      if (seen !== undefined) return seen
      const size = kit.labelSize(text, style, width)
      known.set(key, size)
      return size
    },
  })
}

export function rowsLayout(input: RowsInput, plain: Kit): Rows {
  const row = input.above === true
  const given = input.roomy === true ? remembered(plain) : leveled(remembered(plain), { "{sizing.rows.level}": 0 })
  const kit: Kit = row
    ? Object.assign(Object.create(given) as Kit, {
        number: (reference: `{${string}}`) =>
          given.number(
            reference === "{sizing.rows.text.w}"
              ? "{sizing.rows.row.text.w}"
              : reference === "{sizing.rows.short}"
                ? "{sizing.rows.row.short}"
                : reference,
          ),
      })
    : given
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
  {
    parts,
    zones,
    links,
    limits,
    gap,
    sideTop = false,
    above = false,
    snake = false,
    upright = true,
    spines = {},
    lit = new Set(),
    plainTab = false,
    refuse,
  }: RowsInput,
  kit: Kit,
): Rows {
  const { enclosed, people: outsiders, side: outside } = bands(parts, zones, refuse, above)
  const spineOf = (name = "") => outside.find((part) => name.trim() !== "" && part.name.trim() === name.trim())
  const topSpine = spineOf(spines.top)
  const bottomSpine = spineOf(spines.bottom)
  const middleSpine = enclosed.length > 1 ? spineOf(spines.middle) : undefined
  const side = outside.filter((part) => part !== topSpine && part !== bottomSpine && part !== middleSpine)
  const pad = gap.pad ?? 0
  const between = gap.between ?? gap.column
  const stacked = upright && serviceSizes(kit).tile > 0
  const members = enclosed.flatMap(({ members }) => members)
  const inner = Math.max(limits.cardWidth ?? kit.number("{sizing.serviceCard.w}"), cardWidthOf(members, kit, stacked))
  const width = Math.max(
    stacked ? 0 : inner,
    limits.cardWidth ?? kit.number("{sizing.serviceCard.w}"),
    cardWidthOf(side.concat(outsiders), kit),
  )
  const sideWidth = Math.max(
    width,
    Math.min(
      width + kit.number("{space.1200}"),
      ...side.map((part) => serviceFootprint(wordsOf(part, kit), kit).w + kit.number("{space.050}")),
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
  const inside = new Set(enclosed.flatMap(({ members: held }) => held.map(({ name }) => name.trim())))
  const firstRow = new Set(
    enclosed.flatMap(({ members: held }) => held.slice(0, limits.across).map(({ name }) => name.trim())),
  )
  const partnersOf = (part: ZonePart) =>
    keyedLinks.flatMap(({ from, to }) => (from === part.name.trim() ? [to] : to === part.name.trim() ? [from] : []))
  const called = (part: ZonePart) =>
    keyedLinks.every(({ from }) => from !== part.name.trim()) && keyedLinks.some(({ to }) => to === part.name.trim())
  const crowds = (part: ZonePart) =>
    called(part) &&
    outsiders.some(
      (other) => other !== part && !called(other) && partnersOf(other).some((at) => partnersOf(part).includes(at)),
    )
  const sinks = above
    ? outsiders.filter((part) => {
        const partners = partnersOf(part)
        return (
          partners.length > 0 &&
          partners.every((other) => inside.has(other)) &&
          (partners.every((other) => !firstRow.has(other)) || crowds(part))
        )
      })
    : []
  const people = outsiders.filter((part) => !sinks.includes(part))
  const natural = (part: ZonePart) => serviceFootprint(wordsOf(part, kit), kit).w + kit.number("{space.100}")
  const ownWidth = (part: ZonePart) =>
    above ? Math.min(Math.max(width, cardWidthOf([part], kit)) + kit.number("{space.1200}"), natural(part)) : width
  const peopleHeight = Math.max(0, ...people.map((part) => cardHeight(part, ownWidth(part), kit)))
  const peopleBand = people.length === 0 ? 0 : peopleHeight + gap.people
  const space = (count: number) => count * inner + Math.max(0, count - 1) * gap.column
  const outsideRow = (count: number) => count * width + Math.max(0, count - 1) * gap.column
  const columns = enclosed.map(({ members }) => Math.min(members.length, limits.across))
  const span = (count: number) => space(count) + 2 * (inset + pad)
  const middleWidth = middleSpine === undefined ? 0 : cardWidthOf([middleSpine], kit, true) + between
  const boundariesWidth =
    columns.reduce((total, count) => total + span(count), 0) + between * (zones.length - 1) + middleWidth
  const spineHeight = (part?: ZonePart) =>
    part === undefined ? 0 : cardHeight(part, boundariesWidth, kit) + 2 * kit.number("{space.300}")
  const spineGap = gap.spine ?? gap.row
  const over = middleSpine === undefined ? 0 : spineGap
  const top = over + peopleBand + (topSpine === undefined ? 0 : spineHeight(topSpine) + spineGap)
  if (over > 0) gutters.push({ axis: "y", low: 0, high: over })
  const peopleWidth = above ? 0 : outsideRow(people.length)
  const zoneX = Math.max(0, (peopleWidth - boundariesWidth) / 2)
  const externalColumn = gap.externalColumn ?? gap.column
  const graphWidth = Math.max(peopleWidth, zoneX + boundariesWidth + (side.length ? externalColumn + sideWidth : 0))
  const child: Child[] = []

  const tileSide = serviceSizes(kit).tile
  const tileGap = serviceSizes(kit).gap
  const card = (part: ZonePart, local: Rect, origin: Point, ground = false, upright = false, flip = false): Child[] => {
    const { name, icon = "", type, technology } = part
    const rect = { ...local, x: local.x + origin.x, y: local.y + origin.y }
    if (ground || tileSide === 0) cardBoxes.set(name.trim(), rect)
    else if (upright) {
      borders.push(rect)
      cardBoxes.set(name.trim(), { x: rect.x + (rect.w - tileSide) / 2, y: rect.y, w: tileSide, h: tileSide })
      obstacles.push({ x: rect.x, y: rect.y + tileSide + tileGap, w: rect.w, h: rect.h - tileSide - tileGap })
    } else {
      borders.push(rect)
      const tileX = flip ? rect.x + rect.w - tileSide : rect.x
      cardBoxes.set(name.trim(), { x: tileX, y: rect.y + (rect.h - tileSide) / 2, w: tileSide, h: tileSide })
      obstacles.push({
        x: flip ? rect.x : rect.x + tileSide + tileGap,
        y: rect.y,
        w: rect.w - tileSide - tileGap,
        h: rect.h,
      })
    }
    return [
      serviceMark(
        {
          name: key(name),
          words: wordsOf(part, kit),
          icon: functionalSymbol(icon, type, name, part.does, technology),
          look: lit.has(name.trim()) ? "path" : "plain",
          rect: local,
          ground,
          stacked: upright,
          flip,
        },
        kit,
      ),
    ]
  }
  const rowHeights: number[] = []
  for (const [index, { members: held }] of enclosed.entries())
    for (let at = 0; at < held.length; at += columns[index]!) {
      const row = at / columns[index]!
      const h = Math.max(...held.slice(at, at + columns[index]!).map((part) => cardHeight(part, inner, kit, stacked)))
      rowHeights[row] = Math.max(rowHeights[row] ?? 0, h)
    }

  const rowCentres: number[] = []
  const rowTops: number[] = []
  const firstRowParts = new Set<string>()
  let left = zoneX
  let bottom = top
  for (const [index, { zone, members }] of enclosed.entries()) {
    const count = columns[index]!
    const kind = zone.kind?.trim() ?? ""
    const outerWidth = span(count)
    const targeted = new Set(
      people.flatMap(({ name }) =>
        keyedLinks.flatMap(({ from, to }) => (from === name.trim() ? [to] : to === name.trim() ? [from] : [])),
      ),
    )
    const busy = members
      .slice(0, count)
      .flatMap((part, column) => (targeted.has(part.name.trim()) ? [inset + pad + column * (inner + gap.column)] : []))
    const spotFor = (w: number) =>
      !above
        ? middleSpine !== undefined && index > 0
          ? outerWidth - w
          : 0
        : [
            0,
            ...Array.from({ length: count - 1 }, (_, at) =>
              Math.max(0, inset + pad + (at + 1) * inner + (at + 1 / 2) * gap.column - w / 2),
            ),
            outerWidth - w,
          ].find((at) => at >= 0 && at + w <= outerWidth && busy.every((x) => at + w <= x || at >= x + inner))
    const fits =
      !plainTab &&
      tabSize(key(zone.name), kind, kit).w <= outerWidth - (middleSpine === undefined ? 0 : tileSide + 2 * inset)
    const technology = fits ? kind : ""
    const tab = tabSize(key(zone.name), technology, kit)
    if (tab.w > outerWidth) refuse("zones", `give ${quote(zone.name)} a shorter display name for the boundary`)
    const job = [fits ? "" : kind, zone.does?.trim() ?? ""].filter(Boolean).join(", ")
    const jobSize = kit.labelSize(job, "caption", space(count))
    const jobHeight = job ? Math.ceil(jobSize.h) : 0
    const lead = 0
    const trail = job ? jobHeight + zoneGap : 0
    const local = { x: inset + pad, y: inset + lead }
    const area = { x: left + local.x, y: top + tab.h + local.y }
    const tabAt = spotFor(tab.w) ?? 0
    obstacles.push({ x: left + tabAt, y: top, w: tab.w, h: tab.h })
    const jobWidth = Math.min(space(count), Math.ceil(kit.labelSize(job, "caption").w))
    for (let column = 1; column < count; column += 1) {
      const next = area.x + column * (inner + gap.column)
      gutters.push({ axis: "x", low: next - gap.column, high: next })
    }
    const cards: Child[] = []
    let y = 0
    for (let at = 0; at < members.length; at += count) {
      const row = members.slice(at, at + count)
      const h = rowHeights[at / count]!
      if (at === 0) for (const { name } of row) firstRowParts.add(name.trim())
      if (index === enclosed.length - 1) {
        rowCentres.push(area.y + y + (stacked ? tileSide / 2 : h / 2))
        rowTops.push(area.y + y)
      }
      if (at > 0) gutters.push({ axis: "y", low: area.y + y - gap.row, high: area.y + y })
      const back = snake && (at / count) % 2 === 1
      const zoneIndex = index
      const columnOf = new Map(row.map((part, index) => [part.name.trim(), back ? count - 1 - index : index]))
      const linked = (one: string, two: string) =>
        keyedLinks.some(({ from, to }) => (from === one && to === two) || (from === two && to === one))
      for (const [index, part] of row.entries()) {
        const column = back ? count - 1 - index : index
        const own = part.name.trim()
        const beside = (step: number) => [...columnOf].some(([other, at]) => at === column + step && linked(own, other))
        const flip = !stacked && ((middleSpine !== undefined && zoneIndex === 0) || (beside(1) && !beside(-1)))
        const spot = { x: local.x + column * (inner + gap.column), y: local.y + y, w: inner, h }
        cards.push(...card(part, spot, { x: left, y: top + tab.h }, false, stacked, flip))
      }
      y += h + gap.row
    }
    const contents = y - gap.row
    const outerHeight = tab.h + local.y + contents + trail + inset
    if (job) obstacles.push({ x: left + inset + pad, y: area.y + contents + zoneGap, w: jobWidth, h: jobHeight })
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
          at: tabAt,
          children: [
            ...(job
              ? [
                  kit.part(
                    "label",
                    { name: `${key(zone.name)} job`, text: job, size: "caption", emphasis: "muted" },
                    place({
                      x: inset + pad,
                      y: local.y + contents + zoneGap,
                      w: space(count),
                      h: jobHeight,
                    }),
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
    if (index === 0 && middleSpine !== undefined) {
      const w = middleWidth - between
      const y = area.y
      const h = cardHeight(middleSpine, w, kit, tileSide > 0)
      const lift = stacked || tileSide === 0 ? 0 : (rowHeights[0]! - tileSide) / 2
      child.push(...card(middleSpine, { x: left, y: y + lift, w, h }, origin, false, tileSide > 0))
      left += w
      gutters.push({ axis: "x", low: left, high: left + between })
      left += between
      bottom = Math.max(bottom, y + h)
    }
  }

  const peopleX = Math.max(0, (boundariesWidth - peopleWidth) / 2)
  const personTargets = people.map(({ name }) => {
    const own = name.trim()
    const linked = keyedLinks.flatMap(({ from, to }) => (from === own ? [to] : to === own ? [from] : []))
    const target = linked.find((other) => firstRowParts.has(other))
    return target === undefined ? undefined : cardBoxes.get(target)?.x
  })
  const apart = above ? kit.number("{space.400}") : gap.column
  const spaced = people.map((_, index) => peopleX + index * (width + apart))
  const reach = Math.max(graphWidth, zoneX + boundariesWidth)
  const shared = new Map<number, number>()
  const wanted = people
    .map((part, index) => {
      const target = personTargets[index]
      const twin = target === undefined ? 0 : (shared.get(target) ?? 0)
      if (target !== undefined) shared.set(target, twin + 1)
      const pair = target !== undefined && people.some((_, at) => at !== index && personTargets[at] === target)
      const x =
        target === undefined ? spaced[index]! : pair ? target + (twin === 0 ? -1 : 1) * (tileSide + apart) : target
      const crowded = target !== undefined && people.some((_, at) => at > index && personTargets[at] === target)
      const own = ownWidth(part)
      const flip = tileSide > 0 && target !== undefined && (crowded || x + own > reach)
      return { part, flip, w: own, x: flip ? x + tileSide - own : x }
    })
    .sort((one, two) => one.x - two.x)
  const packed: { part: ZonePart; x: number; w: number; flip: boolean }[] = []
  for (const each of wanted) {
    const prior = packed.at(-1)
    packed.push({ ...each, x: prior === undefined ? each.x : Math.max(each.x, prior.x + prior.w + apart) })
  }
  const last = packed.at(-1)
  const overflow = last === undefined ? 0 : last.x + last.w - reach
  const personSlots = overflow <= 0 ? packed : packed.map((each) => ({ ...each, x: Math.max(0, each.x - overflow) }))
  if (people.length > 0) gutters.push({ axis: "y", low: peopleHeight, high: peopleBand })
  for (const [index, { part, x, w, flip }] of personSlots.entries()) {
    child.push(...card(part, { x, y: 0, w, h: peopleHeight }, origin, false, false, flip))
    const prior = personSlots[index - 1]
    if (prior !== undefined) gutters.push({ axis: "x", low: prior.x + prior.w, high: x })
  }

  const zonesBottom = bottom
  if (sinks.length > 0) {
    const y = zonesBottom + gap.people
    const h = Math.max(...sinks.map((part) => cardHeight(part, ownWidth(part), kit)))
    let next = 0
    const placed = sinks
      .map((part) => {
        const target = cardBoxes.get(partnersOf(part)[0]!)!
        const own = ownWidth(part)
        const flip = tileSide > 0 && target.x + own > reach
        return { part, own, flip, x: flip ? target.x + tileSide - own : target.x }
      })
      .sort((one, two) => one.x - two.x)
    gutters.push({ axis: "y", low: zonesBottom, high: y })
    for (const { part, own, flip, x } of placed) {
      const at = Math.max(x, next)
      child.push(...card(part, { x: at, y, w: own, h }, origin, false, false, flip))
      next = at + own + apart
    }
    bottom = Math.max(bottom, y + h)
  }
  let sideY = top
  for (const [index, part] of side.entries()) {
    const h = cardHeight(part, sideWidth, kit)
    const aligned = side.length <= rowCentres.length
    const centre = aligned ? rowCentres[index] : undefined
    const rowTop = aligned ? rowTops[index] : undefined
    const y = Math.max(
      sideY,
      sideTop && rowTop !== undefined ? rowTop : centre === undefined ? sideY : Math.min(centre - h / 2, bottom - h),
    )
    child.push(...card(part, { x: left, y, w: sideWidth, h }, origin))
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
      padding: gap.label ?? kit.number("{sizing.rows.labelPad}"),
      reach: graphWidth,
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
