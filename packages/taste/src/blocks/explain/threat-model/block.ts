import { filled, items, keysOf } from "../../../tree/index.js"
import type { Child, LayoutFrame } from "../../../tree/index.js"
import { fixedFacts } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import {
  dfdBox,
  dfdLinkName,
  drawDfd,
  type DfdCell,
  type DfdLink,
  type DfdPart,
  type DfdWire,
} from "../../../families/flows/index.js"
import {
  advice,
  checkInput,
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

const centerOf = ({ x, y, w, h }: Rect): Point => ({ x: x + w / 2, y: y + h / 2 })

export const threatModel = defineBlock({
  name: "threat-model",
  evidence: ["Security threats where data crosses a trust boundary"],
  family: "architecture-diagrams",
  checkLines: true,
  checkInput,
  layout: "graph",
  purpose: "Pin numbered STRIDE threats and responses to a data-flow diagram with trust boundaries.",
  guidance:
    "List two or three trust zones in order, outermost first. Give elements a name, a type (entity, process or store) and a zone; number each process, such as 1.0. Give links from, to and says (the data); a link joins elements in the same or a neighbouring zone, and a store links only to a process. Give up to four threats, each pinned with on to an element name or a flow's says, a STRIDE kind, says (what goes wrong) and a response that starts with Mitigate:, Eliminate:, Transfer: or Accept:. Leave the response empty when none is known: the threat then shows no response. Show up to six elements.",
  advice,
  minimum: { w: "{sizing.threatModel.minimum.w}", h: "{sizing.threatModel.minimum.h}" },
  props: {
    heading: filled("Only the threat to Order records still lacks a mitigation"),
    zones: items(["name"], paymentZones, { min: 0, max: limits.zones }, [], advice),
    elements: items(["name", "type", "zone"], paymentElements, { min: 0, max: limits.parts }, ["number"], advice),
    links: items(["from", "to", "says"], paymentLinks, { min: 0, max: limits.links }, [], advice),
    threats: items(["on", "kind", "says"], paymentThreats, { min: 0, max: limits.threats }, ["response"], advice),
  },
  variants: [],
  build: ({ heading, zones: rawZones, elements, links: rawLinks, threats: rawThreats }, kit) => {
    const zones = zonesOf(rawZones)
    const parts = partsOf(elements, zones)
    const links = linksOf(rawLinks, parts)
    const threats = threatsOf(rawThreats, parts, links)
    const keys = keysOf(threats.map(({ pin: { says } }) => says))
    const all = [...parts.values()]
    const cellW = kit.number("{sizing.threatModel.cell.w}")
    const pin = kit.number("{part.marker-number.size}")
    const pinGap = kit.number("{sizing.threatModel.pinGap}")
    const pinOffset = kit.number("{sizing.threatModel.pinOffset}")
    const wideGrid = kit.number("{sizing.threatModel.gridColumns}")
    const keyBelow = kit.number("{sizing.threatModel.keyBelow}") > 0
    const bodyW = kit.number("{layout.region.body.w}")
    const keyGap = kit.number("{sizing.threatModel.keyGap}")
    const keyW = kit.number("{sizing.threatModel.keyWidth}")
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
    const drawingWidth = keyBelow ? bodyW : bodyW - keyGap - keyW
    const { drawing, nodes, flows } = drawDfd(kit, {
      name: "Data flows",
      parts: all,
      links,
      width: drawingWidth,
      grids: [
        { columns: 2, rows: 1 },
        { columns: wideGrid, rows: 1 },
        { columns: 2, rows: 2 },
        { columns: wideGrid, rows: 2 },
      ],
      spacing: {
        cellW,
        minimumCellH: kit.number("{sizing.threatModel.cell.h}"),
        top: kit.number("{sizing.threatModel.diagramTop}"),
        entityHeight: kit.number("{sizing.threatModel.entityHeight}"),
        gapX: kit.number("{sizing.threatModel.gap.x}"),
        gapY: kit.number("{sizing.threatModel.gap.y}"),
        labelHeight: kit.number("{sizing.threatModel.labelHeight}"),
        labelInset: kit.number("{sizing.threatModel.labelInset}"),
        labelWidth,
        parallelGap: kit.number("{sizing.threatModel.parallel}"),
        stub: 0,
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
    const lineW = kit.number("{sizing.threatModel.boundaryWidth}")
    const zoneLabelH = kit.number("{sizing.threatModel.zoneLabel}")
    const zoneLabels = zones.map((zone, index) => {
      const { left, right } = spans[index]!
      return kit.part(
        "label",
        { name: `Zone: ${zone}`, text: zone, size: "caption", align: "center", emphasis: "muted" },
        { box: dfdBox(left, 0, right - left, zoneLabelH), sizing: fixed },
      )
    })
    const pinAt = (target: Target): Point => {
      if (target.kind === "element") {
        const rect = nodes.get(target.name)!
        if (parts.get(target.name)!.type !== "process") return { x: rect.x + rect.w + pinOffset, y: rect.y - pinOffset }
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
        const x = crossing ? crossingX(link, nodes) : middle.x
        return { x, y: middle.y + (above ? -offset : offset) }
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
        { name: `Pin: ${keys[index]!}`, number },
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
        kit.part(
          "line",
          {
            name: `Trust boundary: ${zones[index]!} | ${zones[index + 1]!}${piece === 0 ? "" : ` (${String(piece + 1)})`}`,
            points: [
              [fixedFacts.half, 0],
              [fixedFacts.half, 1],
            ],
            dash: "dash",
          },
          { box: dfdBox(x - lineW / 2, top!, lineW, bottom! - top!), sizing: fixed },
        ),
      )
    })
    const diagram: LayoutFrame = {
      type: "frame",
      name: "Threat model drawing",
      props: { box: dfdBox(0, 0, drawingWidth, height), sizing: fixed, layout: { mode: "none" } },
      children: [
        {
          ...drawing,
          props: { ...drawing.props, box: dfdBox(0, 0, drawingWidth, height) },
          children: [...boundaryLines, ...zoneLabels, ...drawing.children, ...pins],
        },
      ],
    }
    const entry = ({ number, kind, says, response }: Pinned, key: string): Child => ({
      type: "frame",
      name: `Threat: ${key}`,
      props: {
        sizing: { w: "fill", h: "hug" },
        layout: { mode: "row", padding: flat, gap: kit.number("{sizing.threatModel.entryGap}"), align: "top-left" },
      },
      children: [
        kit.part("marker-number", { name: "Pin", number }),
        kit.part(
          "label",
          {
            name: "Words",
            text: [keyBelow ? `**${kind}:** ${says}` : `**${kind}**\n${says}`, response].filter(Boolean).join("\n"),
            size: "caption",
          },
          { sizing: { w: "fill", h: "hug" } },
        ),
      ],
    })
    const rowGap = kit.number("{sizing.threatModel.keyRowGap}")
    const threatKey: LayoutFrame = keyBelow
      ? {
          type: "frame",
          name: "Threat key",
          props: {
            sizing: { w: "fill", h: "hug" },
            layout: {
              mode: "grid",
              columns: [{ fr: 1 }, { fr: 1 }],
              rows: threats.filter((_, index) => index % 2 === 0).map(() => "hug" as const),
              gap: rowGap,
              padding: flat,
            },
          },
          children: threats.map(({ pin: pinned }, index) => entry(pinned, keys[index]!)),
        }
      : {
          type: "frame",
          name: "Threat key",
          props: {
            box: dfdBox(0, 0, keyW, 0),
            sizing: { w: "fixed", h: "hug" },
            layout: { mode: "column", padding: flat, gap: rowGap, align: "top-left" },
          },
          children: threats.map(({ pin: pinned }, index) => entry(pinned, keys[index]!)),
        }
    const kinds = new Set(all.map(({ type }) => type))
    const shapes = [
      ...(kinds.has("entity") ? ["Rectangle: external entity"] : []),
      "Oval: numbered process",
      ...(kinds.has("store") ? ["Parallel lines: data store"] : []),
    ]
    const marks = ["Arrow: data flow", "Dashed line: trust boundary", "Filled disc: threat number"]
    const notation = kit.part(
      "label",
      {
        name: "Notation key",
        text: [shapes, marks].map((line) => line.join("    ")).join("\n"),
        size: "caption",
        emphasis: "muted",
      },
      { box: dfdBox(0, 0, drawingWidth, 0), sizing: { w: "fixed", h: "hug" } },
    )
    const drawingColumn: LayoutFrame = {
      type: "frame",
      name: "Drawing and notation",
      props: {
        box: dfdBox(0, 0, drawingWidth, 0),
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", padding: flat, gap: kit.number("{sizing.threatModel.rowGap}"), align: "top-left" },
      },
      children: [diagram, notation],
    }
    return {
      type: "frame",
      name: "Threat model",
      props: {
        box: { ...dfdBox(0, 0, 0, 0), w: "{layout.region.body.w}", h: "{sizing.threatModel.minimum.h}" },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", padding: flat, gap: kit.number("{sizing.threatModel.rowGap}"), align: "top-left" },
      },
      children: [
        kit.part("header", { name: "Heading", text: heading, size: "small" }),
        {
          type: "frame",
          name: "Threat model body",
          props: {
            sizing: { w: "fill", h: "hug" },
            layout: { mode: keyBelow ? "column" : "row", padding: flat, gap: keyGap, align: "top-left" },
          },
          children: [drawingColumn, threatKey],
        },
      ],
    }
  },
})
