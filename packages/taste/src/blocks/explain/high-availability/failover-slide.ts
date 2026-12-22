import {
  BlockPropertyError,
  type Child,
  drawBlock,
  fixedFacts,
  noPadding,
  originBox,
  type TemplateNode,
} from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { textLayer } from "../../../parts/index.js"
import {
  keysFor,
  laneArrow,
  routeLook,
  serviceCard,
  serviceHeight,
  serviceLook,
  type ZoneLink,
  type ZonePart,
} from "../../../families/zones/index.js"

type Slide = {
  readonly parts: readonly ZonePart[]
  readonly zones: readonly string[]
  readonly lost: string
  readonly links: readonly ZoneLink[]
  readonly path: readonly string[]
  readonly region: string
  readonly width: number
  readonly height: number
}

const at = (x: number, y: number, w: number, h: number) => ({
  box: { ...originBox(w, h), x, y },
  sizing: { w: "fixed", h: "fixed" } as const,
  absolute: true,
})

const zoneOf = ({ zone }: ZonePart) => zone?.trim() ?? ""
const roleOf = ({ does, type }: ZonePart) => (does.trim() === "" ? type.trim() : does.trim())
const and = (words: readonly string[]) =>
  words.length < 2 ? (words[0] ?? "") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)!}`

function wordsOf(part: ZonePart) {
  return {
    name: part.name.trim(),
    does: roleOf(part),
    technology: part.technology.trim(),
    icon: part.icon?.trim() ?? "",
  }
}

const tabHeight = (kit: Kit) =>
  Math.max(
    kit.number("{sizing.zoneService.tab}"),
    Math.ceil(kit.labelSize("Zone", "label").h) + kit.number("{space.300}"),
  )

function statusTab(kit: Kit, name: string, words: string, offline: boolean, lit: boolean, x: number, y: number) {
  const pad = kit.number("{space.300}")
  const icon = kit.number("{space.400}")
  const gap = kit.number("{space.150}")
  const tab = tabHeight(kit)
  const ink = lit ? "accent1" : "text2"
  const width = Math.ceil(pad + icon + gap + kit.labelSize(words, "label").w + pad)
  const label = textLayer(
    { name: `${name} status`, text: words, emphasis: "default" },
    {
      style: "label",
      alignV: "center",
      hug: true,
      color: { var: ink },
    },
  )
  return drawBlock({
    type: "frame",
    name: `${name} tab`,
    props: {
      ...at(x, y, width, tab),
      sizing: { w: "hug", h: "fixed", minW: width },
      radius: ["{radius.card}", "{radius.card}", 0, 0],
      fills: [{ kind: "solid", color: { var: "background2" } }],
      layout: { mode: "row", gap, padding: { ...noPadding, l: pad, r: pad }, align: "center-left" },
    },
    children: [
      {
        type: "shape",
        name: `${name} status icon`,
        props: {
          geometry: { kind: "icon", name: offline ? "lucide/circle-x" : "lucide/circle-check" },
          box: originBox(icon, icon),
          sizing: { w: "fixed", h: "fixed" },
          strokes: [{ kind: "solid", color: { var: ink } }],
          stroke: { weight: "{stroke.icon}", align: "center", dash: "solid" },
        },
      },
      label,
    ],
  })
}

export function failoverSlide(
  { parts, zones, lost, links, path, region, width, height }: Slide,
  kit: Kit,
): TemplateNode & Child {
  const layers = [...new Set(parts.map(({ layer }) => layer.trim()))]
  const keyFor = keysFor(parts, layers)
  const entries = parts.filter((part) => zoneOf(part) === "")
  const roles = [...new Set(parts.filter((part) => zoneOf(part) !== "").map(({ layer }) => layer.trim()))]
  const pad = kit.number("{space.300}")
  const tab = tabHeight(kit)
  const span = and(roles)
  const spans = `${span} span ${zones.length === 2 ? "both" : "all"} zones`
  const regionW = Math.ceil(kit.labelSize(`**${region}**`, "body").w)
  const headH = Math.ceil(
    Math.max(
      kit.number("{space.600}"),
      kit.labelSize(`**${region}**`, "body").h,
      kit.labelSize(spans, "body2", Math.max(1, width - regionW - kit.number("{space.1200}"))).h,
    ),
  )
  const ruleY = headH + kit.number("{space.200}")
  const top = ruleY + kit.number("{space.500}")
  const needH =
    tab +
    kit.number("{space.300}") +
    kit.number("{sizing.zoneService.besideTile}") +
    Math.max(
      0,
      ...parts
        .filter((part) => zoneOf(part) !== "")
        .map((part) => serviceHeight(kit, wordsOf(part), "compact", width) - serviceLook(kit, "compact").tile),
    )
  const zoneGap = Math.max(
    kit.number("{space.200}"),
    Math.min(
      kit.number("{space.600}"),
      Math.floor((height - top - needH * zones.length) / Math.max(1, zones.length - 1)),
    ),
  )
  const zoneH = Math.floor((height - top - zoneGap * (zones.length - 1)) / zones.length)
  const entryTile = kit.number("{sizing.zoneService.compactHub}")
  const entryW = Math.max(
    entryTile,
    ...entries.map((part) =>
      Math.ceil(
        kit.number("{sizing.zoneService.slack}") *
          Math.max(
            kit.labelSize(part.name.trim(), "heading").w,
            kit.labelSize(roleOf(part), "body2").w,
            kit.labelSize(part.technology.trim(), "caption").w,
          ),
      ),
    ),
  )
  const fronts = links.filter(({ from }) => entries.some((part) => part.name.trim() === from.trim()))
  const clear = kit.number("{space.600}")
  const lane = Math.round(entryW + kit.number("{space.300}"))
  const said = Math.max(
    0,
    ...fronts
      .flatMap((link) => [link.says?.trim() ?? "", link.over.trim()])
      .map((words) => kit.labelSize(words, "label").w),
  )
  const fieldX = Math.max(
    Math.round(width * kit.number("{layout.zonePoster.badge.quarter}")),
    Math.ceil(lane + said * kit.number("{sizing.zoneService.slack}") + clear + clear - pad),
  )
  const onPath = ({ from, to }: ZoneLink) => path.slice(1).some((next, index) => path[index] === from && next === to)
  const zoneTop = (zone: string) => top + zones.indexOf(zone) * (zoneH + zoneGap)
  const lostZone = (part: ZonePart | undefined) => part !== undefined && zoneOf(part) === lost
  const byName = new Map(parts.map((part) => [part.name.trim(), part]))
  const roleCount = new Set(roles).size
  const zoned = parts.filter((part) => zoneOf(part) !== "")
  const slack = kit.number("{sizing.zoneService.slack}")
  const look = serviceLook(kit, "compact")
  const textOf = (part: ZonePart) => serviceHeight(kit, wordsOf(part), "compact", width) - look.tile
  const textH = Math.max(...zoned.map(textOf))
  const inset = kit.number("{space.150}")
  const stackedTile = Math.min(look.tile, zoneH - tab - inset - inset - textH)
  const besides =
    kit.number("{sizing.zoneService.fields}") > 0 &&
    stackedTile < kit.number("{sizing.zoneService.rowTile}") + kit.number("{space.250}")
  const form = besides ? "row" : "compact"
  const memberTile = besides
    ? kit.number("{sizing.zoneService.rowTile}")
    : Math.max(kit.number("{sizing.zoneService.besideTile}"), stackedTile)
  const textWide = (part: ZonePart) => {
    const words = wordsOf(part)
    return Math.max(
      kit.labelSize(`**${words.name}**`, serviceLook(kit, form).name).w,
      kit.labelSize(words.does, "caption").w,
      kit.labelSize(words.technology, "caption").w,
    )
  }
  const wideOf = (part: ZonePart) =>
    Math.ceil(
      slack *
        (besides ? memberTile + serviceLook(kit, form).gap + textWide(part) : Math.max(memberTile, textWide(part))),
    )
  const column = (width - fieldX) / roleCount
  const inside = links.filter(({ from, to }) =>
    [from, to].every((name) => zoned.some((part) => part.name.trim() === name.trim())),
  )
  const between = Math.max(
    pad,
    ...inside.map(
      ({ says = "", over }) =>
        Math.ceil(slack * Math.max(kit.labelSize(says.trim(), "label").w, kit.labelSize(over.trim(), "caption").w)) +
        2 * pad,
    ),
  )
  const most = Math.floor(column) - between
  if (most < memberTile)
    throw new BlockPropertyError(
      "box",
      `high-availability: ${String(roleCount)} tiers and their link labels need ${String(fieldX + roleCount * (between + memberTile))} px of width and the slide has ${String(Math.floor(width))} px. Shorten the labels, or use size auto or poster`,
    )
  const widthOf = (part: ZonePart) =>
    Math.min(most, Math.max(wideOf(part), Math.floor(column) - kit.number("{sizing.highAvailability.gap}")))
  const cardH = besides
    ? Math.max(...zoned.map((part) => serviceHeight(kit, wordsOf(part), form, widthOf(part))))
    : memberTile + textH
  const cards: Child[] = []
  const held = new Map<string, Child[]>()
  const boxes = new Map<string, { x: number; y: number; w: number; h: number }>()
  const tiles = new Map<string, { x: number; y: number; w: number; h: number }>()
  for (const part of zoned) {
    const w = widthOf(part)
    const y = zoneTop(zoneOf(part)) + tab + Math.round((zoneH - tab - cardH) / 2)
    const center = fieldX + Math.round(column * roles.indexOf(part.layer.trim()) + column / 2)
    const left = center - Math.round(w / 2)
    boxes.set(part.name.trim(), { x: left, y, w, h: cardH })
    tiles.set(
      part.name.trim(),
      besides ? { x: left, y, w, h: cardH } : { x: center - memberTile / 2, y, w: memberTile, h: memberTile },
    )
    const inZone = held.get(zoneOf(part)) ?? []
    inZone.push(
      serviceCard(kit, {
        key: keyFor(part.name),
        words: wordsOf(part),
        state: lostZone(part) ? "offline" : path.includes(part.name.trim()) ? "path" : "plain",
        form,
        place: at(left - fieldX, y - zoneTop(zoneOf(part)) - tab, w, cardH),
        attach: besides ? "card" : "tile",
        tile: memberTile,
      }),
    )
    held.set(zoneOf(part), inZone)
  }
  const entryHeights = entries.map(
    (part) => serviceHeight(kit, wordsOf(part), "spacious", entryW) - serviceLook(kit, "spacious").tile + entryTile,
  )
  const normal = `Normally ${zones.length === 2 ? "both" : "all"} zones serve traffic`
  const noteH = Math.ceil(kit.labelSize(normal, "caption", entryW).h)
  const entryTotal = entryHeights.reduce((sum, h) => sum + h, 0) + zoneGap * (entries.length - 1)
  let entryY = top + Math.round((height - top - entryTotal) / 2)
  entries.forEach((part, index) => {
    const h = entryHeights[index]!
    boxes.set(part.name.trim(), { x: 0, y: entryY, w: entryW, h })
    cards.push(
      serviceCard(kit, {
        key: keyFor(part.name),
        words: wordsOf(part),
        state: path.includes(part.name.trim()) ? "path" : "plain",
        form: "spacious",
        place: at(0, entryY, entryW, h),
        attach: "tile",
        tile: entryTile,
      }),
    )
    entryY += h + zoneGap
  })
  const note = textLayer(
    { name: "Normal state", text: normal, emphasis: "muted", align: "center" },
    { style: "caption" },
  )
  const noteY = entryY - zoneGap + kit.number("{space.300}")
  cards.push(drawBlock({ ...note, props: { ...note.props, ...at(0, noteY, entryW, noteH) } }))
  const lines = links.map((link) => {
    const from = byName.get(link.from.trim())
    const to = byName.get(link.to.trim())
    const lit = onPath(link)
    const failed = lostZone(from) || lostZone(to)
    const says = link.says?.trim() ?? ""
    const label = [says, link.over.trim()].filter(Boolean).join("\n")
    const arrow = kit.part("arrow", {
      name: `${keyFor(link.from)} to ${keyFor(link.to)}`,
      from: keyFor(link.from),
      to: keyFor(link.to),
      label,
      direction: "right",
      treatment: "path",
      ...(lit ? { emphasis: "emphasised" } : {}),
    })
    const front = fronts.indexOf(link)
    if (front < 0 || from === undefined || to === undefined) return routeLook(arrow, lit, failed)
    const siblings = fronts.filter((each) => each.from.trim() === link.from.trim())
    const slot = siblings.indexOf(link)
    const quarter = kit.number("{layout.zonePoster.badge.quarter}")
    const along = siblings.length === 1 ? fixedFacts.half : quarter + (fixedFacts.half * slot) / (siblings.length - 1)
    const start = boxes.get(link.from.trim())!
    const target = tiles.get(link.to.trim())!
    const startY = start.y + along * entryTile
    const endY = target.y + target.h * fixedFacts.half
    const first = lane - (start.x + (entryW + entryTile) * fixedFacts.half)
    const last = target.x - lane
    const total = first + Math.abs(endY - startY) + last
    const labelAt = (first + Math.abs(endY - startY) + last * fixedFacts.half) / total
    return routeLook(
      laneArrow(arrow, [{ axis: "x", at: lane }], { from: along, to: fixedFacts.half, labelAt }),
      lit,
      failed,
    )
  })
  const fields = zones.flatMap((zone) => {
    const offline = zone === lost
    const lit = !offline && parts.some((part) => zoneOf(part) === zone && path.includes(part.name.trim()))
    const name = `${zone} zone`
    return [
      statusTab(
        kit,
        name,
        offline ? `${zone} is offline` : `${zone} serves traffic`,
        offline,
        lit,
        fieldX,
        zoneTop(zone),
      ),
      drawBlock({
        type: "frame",
        name: `${name} field`,
        props: {
          ...at(fieldX, zoneTop(zone) + tab, width - fieldX, zoneH - tab),
          radius: [0, "{radius.card}", "{radius.card}", "{radius.card}"],
          fills: [{ kind: "solid", color: { var: "background2" } }],
        },
        children: (held.get(zone) ?? []) as TemplateNode[],
      }),
    ]
  })
  const heading: Child[] = [
    drawBlock({
      type: "frame",
      name: "Region",
      props: {
        ...at(0, 0, width, headH),
        layout: { mode: "row", gap: kit.number("{space.200}"), padding: noPadding, align: "center-left" },
      },
      children: [
        {
          type: "shape",
          name: "Region icon",
          props: {
            geometry: { kind: "icon", name: "lucide/cloud" },
            box: originBox(kit.number("{space.500}"), kit.number("{space.500}")),
            sizing: { w: "fixed", h: "fixed" },
            strokes: [{ kind: "solid", color: { var: "text" } }],
            stroke: { weight: "{stroke.icon}", align: "center", dash: "solid" },
          },
        },
        textLayer({ name: "Region name", text: region, emphasis: "default" }, { style: "body", bold: true, hug: true }),
        textLayer(
          {
            name: "Region spans",
            text: spans,
            emphasis: "muted",
            align: "right",
          },
          { style: "body2" },
        ),
      ],
    }),
    drawBlock({
      type: "shape",
      name: "Region rule",
      props: {
        geometry: { kind: "rect" },
        ...at(0, ruleY, width, kit.number("{stroke.thin}")),
        fills: [{ kind: "solid", color: { var: "text2" }, opacity: "{opacity.zoneService.rule}" }],
      },
    }),
  ]
  return drawBlock({
    type: "frame",
    name: "Region map",
    props: { box: originBox(width, height), sizing: { w: "fixed", h: "fixed" } },
    children: [...heading, ...fields, ...cards, ...lines] as TemplateNode[],
  }) as TemplateNode & Child
}
