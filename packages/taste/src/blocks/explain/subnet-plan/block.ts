import { grownKits } from "../../../families/services/index.js"
import { filled, items, keysOf, names, text } from "../../../tree/index.js"
import type { Child, LayoutFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { type RouteTable, vpcName, vpcRange, vpcSubnets, vpcSubtitle, vpcTiers, vpcTitle, vpcZones } from "./sample.js"
import {
  type Box,
  type CellLook,
  cellsFrame,
  gridCell,
  heading,
  placed,
  roomOf,
} from "../../../families/services/index.js"
import { drawBlock } from "../../../tree/index.js"
import { chartHeader, subtitleMeaning, titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { rowBox } from "../../../families/services/index.js"
import { alignedPlan } from "./subnet-plan-aligned.js"
import { type Plan, cellKey, checkInput, most, planOf, refuse, routeTables } from "./subnet-plan-model.js"

const flat = { t: 0, r: 0, b: 0, l: 0 } as const

function sizesOf(kit: Kit, zones: number, room: number) {
  const inset = kit.number("{space.200}")
  const headingH = Math.ceil(Math.max(kit.number("{sizing.icon.zone}"), kit.labelSize("Ag", "label").h))
  const gapX = kit.number("{sizing.subnetPlan.gutter}")
  const tierW = kit.number("{sizing.subnetPlan.tier}")
  const tableW = kit.number("{sizing.subnetPlan.table}")
  const holdsW = room - 2 * inset
  const zoneWith = (room: number) =>
    Math.min(kit.number("{sizing.subnetPlan.zone.most}"), Math.floor((room - tierW - zones * gapX) / zones))
  const beside = zoneWith(holdsW - tableW - gapX) >= kit.number("{sizing.subnetPlan.zone.least}")
  return {
    inset,
    top: inset + headingH + kit.number("{space.150}"),
    headingH,
    gapX,
    gapY: kit.number("{sizing.subnetPlan.gap}"),
    tierW,
    tableW,
    holdsW,
    beside,
    extra: kit.number("{sizing.subnetPlan.inset}"),
    marker: kit.number("{sizing.subnetPlan.marker}"),
    markerGap: kit.number("{space.100}"),
    pad: kit.number("{sizing.subnetPlan.pad}"),
    zoneW: zoneWith(beside ? holdsW - tableW - gapX : holdsW),
    style: room >= kit.number("{sizing.serviceTile.roomy}") ? ("body2" as const) : ("caption" as const),
  }
}
type Sizes = ReturnType<typeof sizesOf>

const opens = (table: RouteTable) => table.routes.some((route) => /internet gateway/iu.test(route))

function litTables(tables: readonly RouteTable[], focus: string): ReadonlySet<string> {
  const named = focus.trim()
  if (named === "") return new Set(tables.filter(opens).map(({ name }) => name.trim()))
  if (named.toLowerCase() === "none") return new Set()
  const found = tables.find(({ name }) => name.trim() === named)
  return found === undefined
    ? refuse(
        "focus",
        `light one route table by its name: ${tables.map(({ name }) => `"${name.trim()}"`).join(", ")}, or none`,
      )
    : new Set([named])
}

const cellWords = (name: string, cidr: string) => `**${name.trim()}**\n${cidr.trim()}`
const tableWords = (table: RouteTable) =>
  [
    `**${table.name.trim()}${table.main === true ? " (main)" : ""}**`,
    ...table.routes.map((route) => route.trim()),
  ].join("\n")

function heightOf(words: string, width: number, kit: Kit, sizes: Sizes) {
  return Math.ceil(Math.max(kit.labelSize(words, sizes.style, width - 2 * sizes.pad).h + 2 * sizes.pad, sizes.marker))
}

function marked(
  kit: Kit,
  name: string,
  words: string,
  number: number,
  box: Box,
  sizes: Sizes,
  look: CellLook,
): readonly Child[] {
  const textX = box.x + sizes.marker + sizes.markerGap
  const textBox = { x: textX, y: box.y, w: box.w - (textX - box.x), h: box.h }
  return [
    placed(
      kit,
      "marker-number",
      { name: `${name} route table`, number },
      { x: box.x, y: box.y + (box.h - sizes.marker) / 2, w: sizes.marker, h: sizes.marker },
    ),
    gridCell(name, words, textBox, look, {
      style: sizes.style,
      align: name.startsWith("Subnet: ") ? "center" : "left",
    }),
  ]
}

function drawing(
  props: {
    readonly vpc: string
    readonly range: string
    readonly zones: readonly string[]
    readonly room: number
    readonly lit: ReadonlySet<string>
  },
  tiers: readonly string[],
  plan: Plan,
  kit: Kit,
): Child {
  const { zones } = props
  const sizes = sizesOf(kit, zones.length, props.room)
  if (sizes.zoneW < kit.number("{sizing.subnetPlan.zone.narrowest}"))
    refuse("zones", "the zones need a wider box: give fewer zones or a wider slide")
  const cellW = sizes.zoneW - 2 * sizes.extra
  const cellText = cellW - sizes.marker - sizes.markerGap
  const cellH = Math.max(
    ...[...plan.cells.values()].map(({ subnet }) =>
      heightOf(cellWords(subnet.name, subnet.cidr), cellText, kit, sizes),
    ),
  )
  const rowsH = tiers.length * cellH + (tiers.length - 1) * sizes.gapY
  const zoneH = sizes.top + rowsH + sizes.inset
  const zoneKeys = keysOf(zones)
  const tierKeys = keysOf(tiers)
  const zoneX = (at: number) => sizes.tierW + sizes.gapX + at * (sizes.zoneW + sizes.gapX)
  const rowY = (at: number) => sizes.top + at * (cellH + sizes.gapY)
  const zoneBoxes = zones.map((zone, at) => {
    const cells = tiers.flatMap((_, row) => {
      const cell = plan.cells.get(cellKey(at, row))
      if (cell === undefined) return []
      const box = { x: sizes.extra, y: row * (cellH + sizes.gapY), w: cellW, h: cellH }
      return marked(
        kit,
        `Subnet: ${cell.subnet.name.trim()}`,
        cellWords(cell.subnet.name, cell.subnet.cidr),
        cell.table + 1,
        box,
        sizes,
        props.lit.has(plan.tables[cell.table]!.name.trim()) ? "focus" : "quiet",
      )
    })
    return [
      heading(
        kit,
        zone.trim(),
        zone.trim(),
        { x: zoneX(at) + sizes.extra, y: 0, w: cellW, h: sizes.headingH },
        {
          align: "center",
        },
      ),
      {
        ...cellsFrame(`Zone cells: ${zoneKeys[at]!}`, sizes.zoneW, rowsH, cells),
        props: {
          ...cellsFrame("", sizes.zoneW, rowsH, []).props,
          box: rowBox(sizes.zoneW, rowsH, zoneX(at), sizes.top),
        },
      } as Child,
    ]
  })
  const zonesW = zoneX(zones.length) - sizes.gapX
  const across = sizes.beside ? 1 : plan.tables.length
  const tableX = sizes.beside ? zonesW + sizes.gapX : 0
  const tableW = sizes.beside ? sizes.tableW : (zonesW - (across - 1) * sizes.gapX) / across
  const tableTop = sizes.beside ? sizes.top : zoneH + sizes.gapY
  const textW = tableW - sizes.marker - sizes.markerGap
  const heights = plan.tables.map((table) => heightOf(tableWords(table), textW, kit, sizes))
  const rowH = Math.max(...heights)
  const tables = plan.tables.flatMap((table, at) => {
    const box = sizes.beside
      ? {
          x: tableX,
          y: tableTop + heights.slice(0, at).reduce((sum, h) => sum + h + sizes.gapY, 0),
          w: tableW,
          h: heights[at]!,
        }
      : { x: tableX + at * (tableW + sizes.gapX), y: tableTop, w: tableW, h: rowH }
    return marked(
      kit,
      `Route table: ${table.name.trim()}`,
      tableWords(table),
      at + 1,
      box,
      sizes,
      props.lit.has(table.name.trim()) ? "focus" : "plain",
    )
  })
  const tablesEnd = sizes.beside
    ? tableTop + heights.reduce((sum, h) => sum + h, 0) + (heights.length - 1) * sizes.gapY
    : tableTop + rowH
  const holdsW = sizes.beside ? tableX + sizes.tableW : zonesW
  const holdsH = Math.max(zoneH, tablesEnd)
  const children: Child[] = [
    ...tiers.map((tier, at) =>
      heading(kit, `Tier: ${tierKeys[at]!}`, tier.trim(), { x: 0, y: rowY(at), w: sizes.tierW, h: cellH }),
    ),
    ...zoneBoxes.flat(),
    ...(sizes.beside
      ? [
          heading(kit, "Route tables heading", "Route tables, by number", {
            x: tableX,
            y: 0,
            w: sizes.tableW,
            h: sizes.headingH,
          }),
        ]
      : []),
    ...tables,
  ]
  const w = holdsW + 2 * sizes.inset
  const label = `Amazon virtual private cloud ${props.vpc.trim()}, ${props.range.trim()}`
  const labelH = sizes.headingH
  const innerY = labelH + sizes.inset
  const h = innerY + holdsH + sizes.inset
  const labelW = Math.min(w - 2 * sizes.inset, Math.ceil(kit.labelSize(`**${label}**`, "label").w) + 2 * sizes.pad)
  return cellsFrame("VPC", w, h, [
    placed(
      kit,
      "label",
      { name: "VPC name", text: label, size: "small", align: "left", alignV: "center" },
      { x: 0, y: 0, w: labelW, h: labelH },
    ),
    drawBlock({
      type: "shape",
      name: label,
      props: {
        geometry: { kind: "rect" },
        box: rowBox(w, h - labelH, 0, labelH),
        sizing: { w: "fixed", h: "fixed" },
        absolute: true,
        radius: "{radius.card}",
        fills: [],
        strokes: [{ kind: "solid", color: { var: "text2" }, opacity: "{opacity.650}" }],
        stroke: { weight: "{stroke.thin}", align: "inside", dash: "solid" },
      },
    }),
    {
      ...cellsFrame("VPC cells", holdsW, holdsH, children),
      props: { ...cellsFrame("", holdsW, holdsH, []).props, box: rowBox(holdsW, holdsH, sizes.inset, innerY) },
    } as Child,
  ])
}

const guidance = [
  "Use `treemap` for sized areas with no CIDR and `hub-and-spoke-network` for paths between networks.",
  `Name the VPC and its IPv4 range, then list up to ${String(most.zones)} availability zones and ${String(most.tiers)} tiers. Give each subnet its name, zone, tier, CIDR and routeTable; every cell is drawn the same size, so the prefix shows only in its CIDR. List up to ${String(most.tables)} route tables, each with its routes as "destination to target", such as "0.0.0.0/0 to internet gateway igw-1"; a public tier's table needs that default route. Mark one table main: true for subnets that leave routeTable empty.`,
  "Write out NAT gateway and similar terms in the subtitle before the routes use them. Split a larger plan by tier or by VPC.",
].join("\n\n")

export const subnetPlan = defineBlock({
  name: "subnet-plan",
  evidence: ["Components and the calls between them"],
  family: "architecture-diagrams",
  layout: "grid",
  purpose: "Place subnets by zone and tier, with their CIDRs and route tables.",
  guidance,
  checkLines: true,
  checkInput,
  minimum: { w: "{sizing.subnetPlan.minimum.w}" },
  props: {
    title: text(vpcTitle, titleMeaning),
    subtitle: text(vpcSubtitle, subtitleMeaning),
    vpc: filled(vpcName, "the network's name"),
    range: filled(vpcRange, "the network's IPv4 range, such as 10.0.0.0/16"),
    zones: names(vpcZones, { min: 1, max: most.zones, deferMax: true }, "availability zones from left to right"),
    tiers: names(vpcTiers, { min: 1, max: most.tiers, deferMax: true }, "tiers from top to bottom"),
    subnets: items(["name", "zone", "tier", "cidr", "routeTable"], vpcSubnets, {
      min: 0,
      max: most.subnets,
      deferMax: true,
    }),
    routeTables,
    focus: text(
      "",
      "the route table to light with the subnets it serves, by name; empty lights each table with an internet gateway route, none lights nothing",
    ),
  },
  variants: [],
  fill: (_props, kit) =>
    grownKits(kit, ["{sizing.subnetPlan.cell}", "{sizing.subnetPlan.cell.compact}", "{sizing.subnetPlan.gap}"]),
  advice: "Split the plan by tier or by VPC over two slides.",
  fitWidth: true,
  build: (
    { title, subtitle, vpc, range, zones, tiers, subnets, routeTables: tables, focus },
    kit,
    _form,
    width,
  ): LayoutFrame => {
    const room = roomOf(kit, width, "{sizing.subnetPlan.minimum.w}")
    return {
      type: "frame",
      name: "Subnet plan",
      props: {
        box: rowBox(room, 0),
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: "{space.200}", padding: flat, align: "top-center" },
      },
      children: [
        chartHeader({ title: title.trim(), subtitle: subtitle.trim() }, kit),
        ((plan) => {
          const lit = litTables(plan.tables, focus)
          return (
            alignedPlan({ vpc, range, zones, room, lit }, tiers, plan, kit) ??
            drawing({ vpc, range, zones, room, lit }, tiers, plan, kit)
          )
        })(planOf(range, zones, tiers, subnets, tables)),
      ],
    }
  },
})
