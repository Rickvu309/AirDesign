import type { Box, Point } from "@airdesign/doom"
import { type Child, type LayoutFrame, type Place } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { markPlate } from "./dark-marks.js"
import { type Channel, type Gutter, rowsLanes } from "./rows-lanes.js"
import {
  besideHeight,
  cardRoom,
  type CardText,
  iconBeside,
  labelled,
  labelledCaption,
  labelledWords,
  marked,
} from "./card-labels.js"
import { checkLinks, keysFor, type Zone, type ZonePart } from "./zone-layout.js"
import type { ZoneLink } from "./zone-links.js"

type Rect = Pick<Box, "x" | "y" | "w" | "h">

const fixed = { w: "fixed", h: "fixed" } as const
const origin = { x: 0, y: 0 }
const place = (box: Rect): Place => ({ box: { ...box, rotation: 0, flipH: false, flipV: false }, sizing: fixed })

export type RowsLink = ZoneLink & { readonly dashed?: boolean }

export type RowsInput = {
  readonly parts: readonly ZonePart[]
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
    readonly threeLineLabels?: boolean
    readonly wideLabel?: number
    readonly spine?: number
  }
  readonly sideTop?: boolean
  readonly spines?: { readonly top?: string; readonly bottom?: string }
  readonly cards?: CardText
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
    if (!type.trim() || !does.trim()) refuse("elements", `give "${key}" a type and a short description`)
    names.add(key)
  }
  const enclosed = zones.map((zone) => {
    const members = parts.filter(({ layer }) => layer.trim() === zone.name.trim())
    if (members.length === 0) refuse("zones", `"${zone.name}" is empty. Put its parts in that boundary`)
    return { zone, members }
  })
  const outside = parts.filter(({ layer }) => !enclosed.some(({ zone }) => zone.name.trim() === layer.trim()))
  return { enclosed, people: outside.filter(person), side: outside.filter((part) => !person(part)) }
}

function lowered(child: Child, down: number): Child {
  if (!("props" in child) || typeof child.props?.box !== "object") return child
  const box = child.props.box
  return { ...child, props: { ...child.props, box: { ...box, y: Number(box.y) + down } } } as Child
}

function cardHeight(part: ZonePart, width: number, kit: Kit, cards: CardText) {
  const { name, type, technology, does, icon } = part
  const inset = kit.number("{part.node.inset.compact}")
  if (labelled(cards) && !person(part))
    return Math.ceil(
      besideHeight(
        labelledCaption(
          part,
          cardRoom(
            kit,
            width,
            marked(icon) ? kit.number("{part.node.icon}") + kit.number("{part.node.icon.gap}") : 0,
            inset,
          ),
        ),
        width,
        {
          inset: inset,
          icon: marked(icon) ? kit.number("{part.node.icon}") : 0,
          gap: marked(icon) ? kit.number("{part.node.icon.gap}") : 0,
        },
        kit,
      ),
    )
  const kind = [type.trim(), technology.trim()].filter(Boolean).join(": ")
  const words = kit.labelSize(`**${name.trim()}**\n[${kind}]\n${does.trim()}`, "caption", width - 2 * inset).h
  const mark = icon?.trim() && !person(part) ? kit.number("{part.node.icon}") + kit.number("{part.node.icon.gap}") : 0
  return Math.ceil(words + 2 * inset + mark)
}

export function rowsLayout(
  { parts, zones, links, limits, gap, sideTop = false, spines = {}, cards: cardText = "bracketed", refuse }: RowsInput,
  kit: Kit,
): {
  readonly child: LayoutFrame
  readonly lanes: ReadonlyMap<string, readonly Channel[]>
  readonly width: number
  readonly height: number
  readonly icons: boolean
} {
  const showIcons = kit.number("{sizing.rows.icons}") > 0 || cardText === "labelled"
  const drawnParts = showIcons ? parts : parts.map((part) => ({ ...part, icon: "" }))
  const drawnZones = showIcons ? zones : zones.map((zone) => ({ ...zone, icon: "" }))
  const { enclosed, people, side: outside } = bands(drawnParts, drawnZones, refuse)
  const spineOf = (name = "") => outside.find((part) => name.trim() !== "" && part.name.trim() === name.trim())
  const topSpine = spineOf(spines.top)
  const bottomSpine = spineOf(spines.bottom)
  const side = outside.filter((part) => part !== topSpine && part !== bottomSpine)
  const pad = gap.pad ?? 0
  const between = gap.between ?? gap.column
  const width = limits.cardWidth ?? kit.number("{sizing.serviceCard.w}")
  const inset = kit.number("{part.boundary.zone.inset}")
  const boundaryStroke = kit.number("{part.boundary.weight}")
  const zoneGap = kit.number("{part.boundary.zone.gap}")
  const zoneIcon = kit.number("{part.boundary.zone.icon}")
  const iconGap = kit.number("{part.boundary.zone.iconGap}")
  const badge = kit.number("{part.avatar.size.badge}")
  const cardInset = kit.number("{part.node.inset.compact}")
  const nodeIcon = kit.number("{part.node.icon}")
  const nodeIconGap = kit.number("{part.node.icon.gap}")
  const ranks = new Map(parts.map(({ name }, index) => [name.trim(), index]))
  const keyedLinks = links.map((link) => ({ ...link, from: link.from.trim(), to: link.to.trim() }))
  checkLinks(keyedLinks, ranks, { zoned: false, neighboursOnly: false, refuse })
  const key = keysFor(parts, [], zones)
  const cardBoxes = new Map<string, Rect>()
  const obstacles: Rect[] = []
  const borders: Rect[] = []
  const gutters: Gutter[] = []
  const personWords = width - badge - iconGap - cardInset
  const peopleHeight = Math.max(
    badge + 2 * cardInset,
    ...people.map((part) => cardHeight(part, personWords, kit, cardText)),
  )
  const peopleBand = people.length === 0 ? 0 : peopleHeight + gap.people
  const space = (count: number) => count * width + Math.max(0, count - 1) * gap.column
  const columns = enclosed.map(({ members }) => Math.min(members.length, limits.across))
  const span = (count: number) => space(count) + 2 * (inset + pad)
  const boundariesWidth = columns.reduce((total, count) => total + span(count), 0) + between * (zones.length - 1)
  const spineHeight = (part?: ZonePart) => (part === undefined ? 0 : cardHeight(part, boundariesWidth, kit, cardText))
  const spineGap = gap.spine ?? gap.row
  const top = peopleBand + (topSpine === undefined ? 0 : spineHeight(topSpine) + spineGap)
  const peopleWidth = space(people.length)
  const zoneX = Math.max(0, (peopleWidth - boundariesWidth) / 2)
  const externalColumn = gap.externalColumn ?? gap.column
  const graphWidth = Math.max(peopleWidth, zoneX + boundariesWidth + (side.length ? externalColumn + width : 0))
  const child: Child[] = []

  const card = (part: ZonePart, local: Rect, origin: Point, inside: boolean): Child[] => {
    const { name, type, technology, does, icon = "" } = part
    const layer = key(name)
    const rect = { ...local, x: local.x + origin.x, y: local.y + origin.y }
    cardBoxes.set(name.trim(), rect)
    const beside = labelled(cardText) && !person(part)
    const node = kit.part(
      "node",
      {
        name: layer,
        text: name.trim(),
        ...(beside
          ? labelledWords(
              part,
              cardRoom(
                kit,
                local.w,
                marked(icon) ? kit.number("{part.node.icon}") + kit.number("{part.node.icon.gap}") : 0,
                cardInset,
              ),
            )
          : { type: type.trim(), technology: technology.trim(), does: does.trim() }),
        icon: icon.trim(),
        tone: inside ? "soft" : "quiet",
        size: "detail",
        inset: "compact",
        align: beside ? "left" : "center",
      },
      place(local),
    )
    const mark = { icon: nodeIcon, inset: cardInset, gap: nodeIconGap }
    if (!beside) return [node, ...markPlate(layer, icon.trim(), local, mark, kit)]
    if (!marked(icon)) return [node]
    const plates = markPlate(layer, icon.trim(), { ...local, w: 2 * cardInset + nodeIcon }, mark, kit)
    return [iconBeside(node), ...plates.map((plate) => lowered(plate, (local.h - nodeIcon) / 2 - cardInset))]
  }

  const personCard = (part: ZonePart, rect: Rect): Child[] => {
    const layer = key(part.name)
    cardBoxes.set(part.name.trim(), rect)
    const words = rect.w - badge - iconGap - cardInset
    return [
      kit.part("card", { name: layer, emphasis: "default" }, place(rect)),
      kit.part(
        "avatar",
        { name: `${layer} mark`, person: part.name, appearance: "person", size: "badge" },
        place({ x: rect.x + cardInset, y: rect.y + (rect.h - badge) / 2, w: badge, h: badge }),
      ),
      kit.part(
        "label",
        {
          name: `${layer} words`,
          text:
            cardText === "labelled"
              ? labelledCaption(part, { kit, width: words - cardInset })
              : `**${part.name.trim()}**\n[${part.type.trim()}]\n${part.does.trim()}`,
          size: "caption",
          align: cardText === "labelled" ? "left" : "center",
          alignV: "center",
        },
        place({ x: rect.x + rect.w - words, y: rect.y, w: words - cardInset, h: rect.h }),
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
    const heading = kit.labelSize(key(zone.name), "label")
    const headingWidth = heading.w + (zone.icon.trim() ? zoneIcon + iconGap : 0)
    const headingHeight = Math.max(zoneIcon, heading.h)
    const outerWidth = span(count)
    if (headingWidth > outerWidth - 2 * inset)
      refuse("zones", `give "${zone.name}" a shorter display name for the boundary`)
    const kind = cardText === "labelled" ? (zone.kind?.trim().toUpperCase() ?? "") : ""
    const job = [kind, zone.does?.trim() ?? ""].filter(Boolean).join("\n")
    const jobSize = kit.labelSize(job, "caption", space(count))
    const jobHeight = job ? Math.ceil(jobSize.h) : 0
    const lead = job ? jobHeight + Math.ceil(zoneGap / 2) : 0
    const area = { x: left + inset + pad, y: top + inset + headingHeight + zoneGap + lead }
    obstacles.push({ x: area.x, y: top + inset, w: headingWidth, h: headingHeight })
    const jobWidth = Math.min(space(count), Math.ceil(kit.labelSize(job, "caption").w))
    if (job) obstacles.push({ x: area.x, y: area.y - lead, w: jobWidth, h: jobHeight })
    for (let column = 1; column < count; column += 1) {
      const next = area.x + column * (width + gap.column)
      gutters.push({ axis: "x", low: next - gap.column, high: next })
    }
    const cards: Child[] = []
    let y = 0
    for (let at = 0; at < members.length; at += count) {
      const row = members.slice(at, at + count)
      const h = Math.max(...row.map((part) => cardHeight(part, width, kit, cardText)))
      if (at === 0) for (const { name } of row) firstRowParts.add(name.trim())
      if (index === enclosed.length - 1) {
        rowCentres.push(area.y + y + h / 2)
        rowTops.push(area.y + y)
      }
      if (at > 0) gutters.push({ axis: "y", low: area.y + y - gap.row, high: area.y + y })
      for (const [column, part] of row.entries())
        cards.push(
          ...card(part, { x: pad + column * (width + gap.column), y, w: width, h }, { ...area, x: area.x - pad }, true),
        )
      y += h + gap.row
    }
    const contents = y - gap.row
    const outerHeight = area.y - top + contents + inset
    for (const y of [top, top + outerHeight - boundaryStroke])
      borders.push({ x: left, y, w: outerWidth, h: boundaryStroke })
    for (const x of [left, left + outerWidth - boundaryStroke])
      borders.push({ x, y: top, w: boundaryStroke, h: outerHeight })
    child.push(
      kit.part(
        "boundary",
        { name: key(zone.name), outline: "zone", icon: zone.icon.trim() },
        {
          ...place({ x: left, y: top, w: outerWidth, h: outerHeight }),
          children: [
            {
              type: "frame",
              name: `${key(zone.name)} rows`,
              props: {
                ...place({ x: 0, y: 0, w: space(count) + 2 * pad, h: lead + contents }),
                layout: { mode: "none" },
              },
              children: job
                ? [
                    kit.part(
                      "label",
                      { name: `${key(zone.name)} job`, text: job, size: "caption", emphasis: "muted" },
                      place({ x: pad, y: 0, w: space(count), h: jobHeight }),
                    ),
                    {
                      type: "frame",
                      name: `${key(zone.name)} cards`,
                      props: {
                        ...place({ x: 0, y: lead, w: space(count) + 2 * pad, h: contents }),
                        layout: { mode: "none" },
                      },
                      children: cards,
                    },
                  ]
                : cards,
            },
          ],
        },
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
    child.push(...personCard(part, { x, y: 0, w: width, h: peopleHeight }))
    const prior = personSlots[index - 1]
    if (prior !== undefined) gutters.push({ axis: "x", low: prior.x + width, high: x })
  }

  const zonesBottom = bottom
  let sideY = top
  for (const [index, part] of side.entries()) {
    const h = cardHeight(part, width, kit, cardText)
    const aligned = side.length <= rowCentres.length
    const centre = aligned ? rowCentres[index] : undefined
    const rowTop = aligned ? rowTops[index] : undefined
    const y = Math.max(
      sideY,
      sideTop && rowTop !== undefined ? rowTop : centre === undefined ? sideY : Math.min(centre - h / 2, bottom - h),
    )
    child.push(...card(part, { x: left, y, w: width, h }, origin, false))
    if (index > 0) gutters.push({ axis: "y", low: sideY - gap.side, high: y })
    bottom = Math.max(bottom, y + h)
    sideY = y + h + gap.side
  }

  if (topSpine !== undefined) {
    const h = spineHeight(topSpine)
    child.push(...card(topSpine, { x: zoneX, y: peopleBand, w: boundariesWidth, h }, origin, false))
    gutters.push({ axis: "y", low: peopleBand + h, high: top })
  }
  if (bottomSpine !== undefined) {
    const y = zonesBottom + spineGap
    const h = spineHeight(bottomSpine)
    child.push(...card(bottomSpine, { x: zoneX, y, w: boundariesWidth, h }, origin, false))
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
      threeLines: gap.threeLineLabels === true,
      wideLabel: gap.wideLabel,
      padding: gap.label ?? kit.number("{space.150}"),
      cards: cardText,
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
    drawnParts.some((part) => !person(part) && Boolean(part.icon?.trim())) ||
    drawnZones.some(({ icon }) => Boolean(icon.trim()))
  return { child: frame, lanes, width: graphWidth, height: bottom, icons }
}
