import { drawBlock, filled, items, keysOf, names } from "../../../tree/index.js"
import type { LayoutFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import {
  dfdBox,
  dfdLinkName,
  drawDfd,
  type DfdCell,
  type DfdLink,
  type DfdPart,
  type DfdWire,
  onPath,
  resolvedPath,
} from "../../../families/flows/index.js"
import {
  advice,
  checkInput,
  countsRead,
  limits,
  linksOf,
  partsOf,
  paymentElements,
  paymentLinks,
  paymentThreats,
  paymentZones,
  refuse,
  threatsOf,
  zonesOf,
  type Pinned,
  type Target,
} from "./threat-input.js"

const flat = { t: 0, r: 0, b: 0, l: 0 }
const fixed = { w: "fixed", h: "fixed" } as const
type Point = DfdWire["from"]
type Rect = Point & { readonly w: number; readonly h: number }

const tierNames = ["body", "body2", "caption", "caption"] as const
type Tier = { readonly scale: number; readonly names: (typeof tierNames)[number] }
const tiersOf = (kit: Kit): readonly Tier[] =>
  [
    1,
    kit.number("{sizing.threatModel.tier.2}"),
    kit.number("{sizing.threatModel.tier.3}"),
    kit.number("{sizing.threatModel.tier.4}"),
  ].map((scale, at) => ({ names: tierNames[at]!, scale }))

const centerOf = ({ x, y, w, h }: Rect): Point => ({ x: x + w / 2, y: y + h / 2 })

const rule = (name: string, { x, y, h }: Rect, dash: "solid" | "dash") =>
  drawBlock({
    type: "shape",
    name,
    props: {
      box: dfdBox(x, y, 0, h),
      sizing: fixed,
      geometry: { kind: "path", d: "M0 0V1" },
      fills: [],
      strokes: [{ kind: "solid", color: { var: "text2" } }],
      stroke: { weight: "{stroke.thin}", align: "center", dash },
    },
  })

export const threatModel = defineBlock({
  name: "threat-model",
  evidence: ["Security threats where data crosses a trust boundary"],
  family: "architecture-diagrams",
  checkLines: true,
  checkInput,
  layout: "graph",
  purpose: "Pin numbered STRIDE threats and responses to a data-flow diagram with trust boundaries.",
  guidance:
    "List two or three trust zones in order, outermost first. Give elements a name, a type (entity, process or store) and a zone; number each process, such as 1.0. Give links from, to and says (the data); a link joins elements in the same or a neighbouring zone, and a store links only to a process. Give up to four threats, each pinned with on to an element name or a flow's says, a STRIDE kind, says (what goes wrong) and a response that starts with Mitigate:, Eliminate:, Transfer: or Accept:. Leave the response empty when none is known: the threat then shows no response. Show up to six elements. List the parts of the one flow the heading is about in path, in flow order, to light it and the threats pinned to it or to those parts. Without a matching path the threats with no response are lit; an empty path lights nothing.",
  advice,
  minimum: { w: "{sizing.threatModel.minimum.w}", h: "{sizing.threatModel.minimum.h}" },
  props: {
    heading: filled("Only the threat to Order records still lacks a mitigation"),
    zones: items(["name"], paymentZones, { min: 0, max: limits.zones, deferMax: true }, [], advice),
    elements: items(
      ["name", "type", "zone"],
      paymentElements,
      { min: 0, max: limits.parts, deferMax: true },
      ["number"],
      advice,
    ),
    links: items(["from", "to", "says"], paymentLinks, { min: 0, max: limits.links, deferMax: true }, [], advice),
    threats: items(
      ["on", "kind", "says"],
      paymentThreats,
      { min: 0, max: limits.threats, deferMax: true },
      ["response"],
      advice,
    ),
    path: names(["Fulfilment", "Order records"], { min: 0, max: limits.parts, deferMax: true }),
  },
  variants: [],
  build: ({ heading, zones: rawZones, elements, links: rawLinks, threats: rawThreats, path }, kit) => {
    countsRead({ zones: rawZones.length, parts: elements.length, links: rawLinks.length, threats: rawThreats.length })
    const zones = zonesOf(rawZones)
    const parts = partsOf(elements, zones)
    const links = linksOf(rawLinks, parts)
    const threats = threatsOf(rawThreats, parts, links)
    const keys = keysOf(threats.map(({ pin: { says } }) => says))
    const all = [...parts.values()]
    const pin = kit.number("{part.marker-number.size}")
    const pinGap = kit.number("{sizing.threatModel.pinGap}")
    const pinOffset = kit.number("{sizing.threatModel.pinOffset}")
    const wideGrid = kit.number("{sizing.threatModel.gridColumns}")
    const bodyW = kit.number("{layout.region.body.w}")
    const labelInset = kit.number("{sizing.threatModel.labelInset}")
    const labelWidth = kit.number("{sizing.threatModel.labelWidth}")
    const zoneOf = (name: string) => parts.get(name)!.zone
    const crossingX = (link: DfdLink, nodes: ReadonlyMap<string, Rect>) =>
      (centerOf(nodes.get(link.from)!).x + centerOf(nodes.get(link.to)!).x) / 2
    const placeable = (part: DfdPart, cell: DfdCell, placed: ReadonlyMap<string, DfdCell>) =>
      [...placed].every(([other, at]) => {
        const mine = zoneOf(part.name)
        const theirs = zoneOf(other)
        return mine === theirs || (mine < theirs ? cell.column < at.column : cell.column > at.column)
      })
    const labelAt = (link: DfdLink, line: DfdWire, nodes: ReadonlyMap<string, Rect>) => {
      if (zoneOf(link.from) === zoneOf(link.to)) return undefined
      const boundary = crossingX(link, nodes)
      const sign = Math.sign(boundary - line.from.x)
      const paired = links.some((other) => other.from === link.to && other.to === link.from)
      const near = boundary - sign * (paired ? pin / 2 + labelInset / 2 : labelInset)
      const start = line.from.x + sign * labelInset
      return { x: (start + near) / 2, y: (line.from.y + line.to.y) / 2, w: Math.abs(near - start) }
    }
    const drawingWidth = bodyW
    const named = resolvedPath(path, links)
    const matched = named.some((name) => parts.has(name))
    const open = threats.flatMap(({ pin: { response } }, index) => (response?.trim() ? [] : [index]))
    const traced = path.length === 0 ? [] : matched ? links.filter(onPath(named)) : []
    const lit = new Set(
      path.length === 0
        ? []
        : matched
          ? threats.flatMap(({ target }, index) =>
              (target.kind === "flow" && traced.includes(target.link)) ||
              (target.kind === "element" && named.includes(target.name))
                ? [index]
                : [],
            )
          : open.length > 0
            ? open
            : [0],
    )
    const litLinks = new Set([
      ...traced,
      ...[...lit].flatMap((index) => {
        const { target } = threats[index]!
        return target.kind === "flow" ? [target.link] : []
      }),
    ])
    const room =
      kit.number("{layout.region.body.h}") -
      kit.labelSize(`**${heading}**`, "body", drawingWidth).h -
      kit.number("{sizing.threatModel.rowGap}") -
      kit.number("{space.200}")
    const sketch = ({ scale, names }: Tier) => {
      const sized = (reference: `{${string}}`) => Math.round(kit.number(reference) * scale)
      const cellW = kit.number("{sizing.threatModel.cell.w}")
      const { drawing, nodes, flows } = drawDfd(kit, {
        name: "Data flows",
        parts: all,
        links,
        lit: (link: DfdLink) => litLinks.has(link),
        width: drawingWidth,
        grids: [
          { columns: 2, rows: 1 },
          { columns: wideGrid, rows: 1 },
          { columns: 2, rows: 2 },
          { columns: wideGrid, rows: 2 },
        ],
        spacing: {
          cellW,
          minimumCellH: sized("{sizing.threatModel.cell.h}"),
          top: kit.number("{sizing.threatModel.diagramTop}"),
          entityHeight: Math.round(
            kit.number("{sizing.threatModel.entityHeight}") * Math.max(scale, kit.number("{sizing.threatModel.floor}")),
          ),
          gapX: kit.number("{sizing.threatModel.gap.x}"),
          gapY: sized("{sizing.threatModel.gap.y}"),
          labelHeight: kit.number("{sizing.threatModel.labelHeight}"),
          labelInset: kit.number("{sizing.threatModel.labelInset}"),
          labelWidth,
          parallelGap: kit.number("{sizing.threatModel.parallel}"),
          stub: 0,
          names,
        },
        placeable,
        labelAt,
        refuse,
      })
      const drawn = typeof drawing.props?.box === "object" ? Number(drawing.props.box.h) : 0
      const spans = zones.map((_, index) => {
        const members = all.filter(({ zone }) => zone === index).map(({ name }) => centerOf(nodes.get(name)!).x)
        return { left: Math.min(...members) - cellW / 2, right: Math.max(...members) + cellW / 2 }
      })
      const boundaries = spans.slice(1).map((span, index) => (spans[index]!.right + span.left) / 2)
      const zoneLabelH = kit.number("{sizing.threatModel.zoneLabel}")
      const zoneLabels = zones.map((zone, index) => {
        const { left, right } = spans[index]!
        return kit.part(
          "label",
          { name: `Zone: ${zone}`, text: zone, size: "small", align: "left", emphasis: "muted" },
          { box: dfdBox(left, 0, right - left, zoneLabelH), sizing: fixed },
        )
      })
      const pinAt = (target: Target): Point => {
        if (target.kind === "element") {
          const rect = nodes.get(target.name)!
          if (parts.get(target.name)!.type !== "process")
            return { x: rect.x + rect.w + pinOffset, y: rect.y - pinOffset }
          const { x, y } = centerOf(rect)
          return { x: x + (rect.w / 2) * Math.SQRT1_2, y: y - (rect.h / 2) * Math.SQRT1_2 }
        }
        const { link, crossing } = target
        const line = flows.get(dfdLinkName(link))!
        const horizontal = line.from.y === line.to.y
        const middle = { x: (line.from.x + line.to.x) / 2, y: (line.from.y + line.to.y) / 2 }
        const partner = links.find((other) => other.from === link.to && other.to === link.from)
        const above = partner !== undefined && horizontal && line.from.y < flows.get(dfdLinkName(partner))!.from.y
        const offset = pin / 2 + pinGap
        if (horizontal) {
          const x = crossing
            ? crossingX(link, nodes) + Math.sign(line.to.x - line.from.x) * (offset + pinGap)
            : middle.x
          const y = crossing && partner === undefined ? middle.y : middle.y + (above ? -offset : offset)
          return { x, y }
        }
        const left = partner !== undefined && line.from.x < flows.get(dfdLinkName(partner))!.from.x
        const side = partner === undefined ? (line.labelLeft ? 1 : -1) : left ? -1 : 1
        return { x: middle.x + side * offset, y: middle.y }
      }
      const centres = threats.map(({ target }) => pinAt(target))
      const pins = threats.map(({ pin: { number } }, index) => {
        const { x, y } = centres[index]!
        return kit.part(
          "marker-number",
          { name: `Pin: ${keys[index]!}`, number, emphasis: lit.has(index) ? "emphasised" : "default" },
          { box: dfdBox(x - pin / 2, y - pin / 2, pin, pin), sizing: fixed },
        )
      })
      const below = links.flatMap((link) => {
        const line = flows.get(dfdLinkName(link))!
        const partner = links.find((other) => other.from === link.to && other.to === link.from)
        if (line.from.y !== line.to.y || partner === undefined || line.from.y < flows.get(dfdLinkName(partner))!.from.y)
          return []
        const width =
          labelAt(link, line, nodes)?.w ?? Math.min(labelWidth, Math.abs(line.to.x - line.from.x) - labelInset)
        return [line.from.y + labelInset + kit.labelSize(link.says, "caption", width).h]
      })
      const height = Math.max(drawn, ...below, ...centres.map(({ y }) => y + pin / 2))
      const boundaryLines = boundaries.flatMap((x, index) => {
        const cuts = centres
          .filter((centre) => Math.abs(centre.x - x) < pin / 2)
          .map(({ y }) => [y - pin / 2 - pinGap, y + pin / 2 + pinGap] as const)
          .toSorted(([a], [b]) => a - b)
        const stops = [0, ...cuts.flat(), height]
        const pieces = stops.flatMap((top, at) => (at % 2 === 0 && stops[at + 1]! > top ? [[top, stops[at + 1]!]] : []))
        return pieces.map(([top, bottom], piece) =>
          rule(
            `Trust boundary: ${zones[index]!} | ${zones[index + 1]!}${piece === 0 ? "" : ` (${String(piece + 1)})`}`,
            { x, y: top!, w: 0, h: bottom! - top! },
            "dash",
          ),
        )
      })
      const words = ({ number, kind, says, response }: Pinned) =>
        [`**${String(number)}. ${kind}:** ${says}`, response].filter(Boolean).join("\n")
      const calloutW = kit.number("{sizing.threatModel.calloutWidth}")
      const reach = sized("{space.300}")
      const middle = drawn / 2
      const above = threats.map((_, index) => centres[index]!.y < middle)
      const space = kit.number("{space.300}")
      const widths = new Map<number, number>()
      const lefts = new Map<number, number>()
      for (const top of [true, false]) {
        const order = threats
          .map((_, index) => index)
          .filter((index) => above[index] === top)
          .toSorted((a, b) => centres[a]!.x - centres[b]!.x)
        const w = Math.min(calloutW, (drawingWidth - (order.length - 1) * space) / Math.max(1, order.length))
        let next = 0
        for (const index of order) {
          const left = Math.max(next, Math.min(centres[index]!.x - pin / 2, drawingWidth - w))
          lefts.set(index, left)
          widths.set(index, w)
          next = left + w + space
        }
        let limit = drawingWidth
        for (const index of order.toReversed()) {
          const left = Math.max(0, Math.min(lefts.get(index)!, limit - w))
          lefts.set(index, left)
          limit = left - space
        }
      }
      const tallest = (top: boolean) =>
        Math.max(
          0,
          ...threats.flatMap(({ pin: pinned }, index) =>
            above[index] === top ? [kit.labelSize(words(pinned), "caption", widths.get(index)).h] : [],
          ),
        )
      const topBand = tallest(true) === 0 ? 0 : tallest(true) + reach
      const bottomBand = tallest(false) === 0 ? 0 : tallest(false) + reach
      const callouts = threats.flatMap(({ pin: pinned }, index) => {
        const top = above[index]!
        const left = lefts.get(index)!
        const calloutW = widths.get(index)!
        const said = words(pinned)
        const h = kit.labelSize(said, "caption", calloutW).h
        const centre = centres[index]!
        const pinEdge = topBand + centre.y + (top ? -pin / 2 : pin / 2)
        const textTop = top ? topBand - reach - h : topBand + height + reach
        const leaderX = Math.max(left, Math.min(centre.x, left + calloutW))
        const from = top ? textTop + h : pinEdge
        const to = top ? pinEdge : textTop
        return [
          kit.part(
            "label",
            { name: `Threat: ${keys[index]!}`, text: said, size: "caption" },
            { box: dfdBox(left, textTop, calloutW, h), sizing: fixed },
          ),
          rule(`Threat: ${keys[index]!} leader`, { x: leaderX, y: from, w: 0, h: Math.max(0, to - from) }, "solid"),
        ]
      })
      const diagram: LayoutFrame = {
        type: "frame",
        name: "Threat model drawing",
        props: {
          box: dfdBox(0, 0, drawingWidth, topBand + height + bottomBand),
          sizing: fixed,
          layout: { mode: "none" },
        },
        children: [
          {
            ...drawing,
            props: { ...drawing.props, box: dfdBox(0, topBand, drawingWidth, height) },
            children: [...boundaryLines, ...zoneLabels, ...drawing.children, ...pins],
          },
          ...callouts,
        ],
      }
      return { diagram, fits: topBand + height + bottomBand <= room }
    }
    let chosen: ReturnType<typeof sketch> | undefined
    let failure: unknown
    for (const tier of tiersOf(kit)) {
      try {
        chosen = sketch(tier)
        if (chosen.fits) break
      } catch (error) {
        failure = error
      }
    }
    if (chosen === undefined) throw failure
    const { diagram } = chosen
    return {
      type: "frame",
      name: "Threat model",
      props: {
        box: { ...dfdBox(0, 0, 0, 0), w: "{layout.region.body.w}", h: "{sizing.threatModel.minimum.h}" },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", padding: flat, gap: kit.number("{sizing.threatModel.rowGap}"), align: "top-left" },
      },
      children: [kit.part("header", { name: "Heading", text: heading, size: "small" }), diagram],
    }
  },
})
