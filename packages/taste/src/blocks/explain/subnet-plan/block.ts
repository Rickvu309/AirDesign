import { filled, items, keysOf, names, text } from "../../../block-props.js"
import type { Child, LayoutFrame } from "../../../block-tree.js"
import type { Kit } from "../../../parts/define-part.js"
import { type RouteTable, vpcName, vpcRange, vpcSubnets, vpcSubtitle, vpcTiers, vpcTitle, vpcZones } from "./sample.js"
import { type Box, cellsFrame, heading, placed, roomOf } from "../../../families/services/axis-cells.js"
import { chartHeader, subtitleMeaning, titleMeaning } from "../../../families/charts/chart.js"
import { defineBlock } from "../../../families/kit/define-block.js"
import { rowBox, rowPlace } from "../../../families/services/service-row.js"
import { type Plan, cellKey, checkInput, most, planOf, refuse, routeTables } from "./subnet-plan-model.js"

const flat = { t: 0, r: 0, b: 0, l: 0 } as const

function sizesOf(kit: Kit, zones: number, room: number) {
  const inset = kit.number("{part.boundary.zone.inset}")
  const headingH = Math.ceil(Math.max(kit.number("{part.boundary.zone.icon}"), kit.labelSize("Ag", "label").h))
  const gapX = kit.number("{sizing.subnetPlan.gutter}")
  const tierW = kit.number("{sizing.subnetPlan.tier}")
  const tableW = kit.number("{sizing.subnetPlan.table}")
  const holdsW = room - 2 * inset
  const zoneWith = (room: number) =>
    Math.min(kit.number("{sizing.subnetPlan.zone.most}"), Math.floor((room - tierW - zones * gapX) / zones))
  const beside = zoneWith(holdsW - tableW - gapX) >= kit.number("{sizing.subnetPlan.zone.least}")
  return {
    inset,
    top: inset + headingH + kit.number("{part.boundary.zone.gap}"),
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
  }
}
type Sizes = ReturnType<typeof sizesOf>

const cellWords = (name: string, cidr: string) => `**${name.trim()}**\n${cidr.trim()}`
const tableWords = (table: RouteTable) =>
  [
    `**${table.name.trim()}${table.main === true ? " (main)" : ""}**`,
    ...table.routes.map((route) => route.trim()),
  ].join("\n")

function heightOf(words: string, width: number, kit: Kit, sizes: Sizes) {
  return Math.ceil(Math.max(kit.labelSize(words, "caption", width - 2 * sizes.pad).h + 2 * sizes.pad, sizes.marker))
}

function marked(
  kit: Kit,
  name: string,
  words: string,
  number: number,
  box: Box,
  sizes: Sizes,
  cell: boolean,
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
    placed(
      kit,
      "node",
      {
        name,
        text: words,
        tone: cell ? "quiet" : "plain",
        size: "detail",
        inset: "compact",
        weight: "regular",
        align: cell ? "center" : "left",
      },
      textBox,
    ),
  ]
}

function drawing(
  props: { readonly vpc: string; readonly range: string; readonly zones: readonly string[]; readonly room: number },
  tiers: readonly string[],
  plan: Plan,
  kit: Kit,
): Child {
  const { zones } = props
  const sizes = sizesOf(kit, zones.length, props.room)
  if (sizes.zoneW < kit.number("{sizing.subnetPlan.zone.narrowest}"))
    refuse("zones", "the zones need a wider box: give fewer zones or a wider slide")
  const cellW = sizes.zoneW - 2 * sizes.inset - 2 * sizes.extra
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
        true,
      )
    })
    return kit.part(
      "boundary",
      { name: zone.trim(), outline: "zone", icon: "" },
      {
        ...rowPlace(sizes.zoneW, zoneH, zoneX(at), 0),
        children: [cellsFrame(`Zone cells: ${zoneKeys[at]!}`, sizes.zoneW - 2 * sizes.inset, rowsH, cells)],
      },
    )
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
    return marked(kit, `Route table: ${table.name.trim()}`, tableWords(table), at + 1, box, sizes, false)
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
    ...zoneBoxes,
    ...(sizes.beside
      ? [
          heading(kit, "Route tables heading", "Route tables, by number", {
            x: tableX,
            y: sizes.inset,
            w: sizes.tableW,
            h: sizes.headingH,
          }),
        ]
      : []),
    ...tables,
  ]
  const w = holdsW + 2 * sizes.inset
  const h = sizes.top + holdsH + sizes.inset
  return kit.part(
    "boundary",
    { name: `Amazon virtual private cloud ${props.vpc.trim()}, ${props.range.trim()}`, outline: "zone", icon: "" },
    {
      box: rowBox(w, h),
      sizing: { w: "fixed", h: "fixed" },
      children: [cellsFrame("VPC cells", holdsW, holdsH, children)],
    },
  )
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
    zones: names(vpcZones, { min: 1, max: most.zones }, "availability zones from left to right"),
    tiers: names(vpcTiers, { min: 1, max: most.tiers }, "tiers from top to bottom"),
    subnets: items(["name", "zone", "tier", "cidr", "routeTable"], vpcSubnets, { min: 0, max: most.subnets }),
    routeTables,
  },
  variants: [],
  advice: "Split the plan by tier or by VPC over two slides.",
  fitWidth: true,
  build: (
    { title, subtitle, vpc, range, zones, tiers, subnets, routeTables: tables },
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
        drawing({ vpc, range, zones, room }, tiers, planOf(range, zones, tiers, subnets, tables), kit),
      ],
    }
  },
})
