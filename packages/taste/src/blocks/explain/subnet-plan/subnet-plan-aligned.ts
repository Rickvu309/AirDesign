import { fixedFacts, keysOf, type Child, type Point } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { type Box, cellsFrame, gridCell, placed } from "../../../families/services/index.js"
import type { RouteTable } from "./sample.js"
import type { Plan } from "./subnet-plan-model.js"

type Shape = { readonly table: number; readonly tiers: readonly number[]; readonly zones: readonly number[] }

const opens = (table: RouteTable) => table.routes.some((route) => /internet gateway/iu.test(route))

const across: Point[] = [
  [0, fixedFacts.half],
  [1, fixedFacts.half],
]
const down: Point[] = [
  [fixedFacts.half, 0],
  [fixedFacts.half, 1],
]

function shapesOf(plan: Plan, zones: number, tiers: number) {
  const shapes: Shape[] = plan.tables.map((_, table) => {
    const cells = [...plan.cells.entries()].filter(([, cell]) => cell.table === table).map(([key]) => key.split(":"))
    return {
      table,
      zones: [...new Set(cells.map(([zone]) => Number(zone)))].toSorted((a, b) => a - b),
      tiers: [...new Set(cells.map(([, tier]) => Number(tier)))].toSorted((a, b) => a - b),
    }
  })
  const rowWise = (shape: Shape) =>
    shape.tiers.length === 1 && (shape.zones.length > 1 || opens(plan.tables[shape.table]!))
  const rows = shapes.filter(rowWise)
  const columns = shapes.filter((shape) => !rowWise(shape) && shape.zones.length === 1)
  if (rows.length + columns.length !== shapes.length) return undefined
  if (new Set(rows.map(({ tiers: [tier] }) => tier)).size !== rows.length) return undefined
  if (new Set(columns.map(({ zones: [zone] }) => zone)).size !== columns.length) return undefined
  if (zones === 0 || tiers === 0) return undefined
  return { rows, columns }
}

export function alignedPlan(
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
): Child | undefined {
  const { zones, room } = props
  const shapes = shapesOf(plan, zones.length, tiers.length)
  if (shapes === undefined) return undefined
  const pad = kit.number("{space.300}")
  const side = kit.number("{space.400}")
  const roomy = room >= kit.number("{sizing.serviceTile.roomy}")
  const gap = kit.number(roomy ? "{sizing.subnetPlan.gap}" : "{space.100}")
  const rowGap = kit.number("{sizing.subnetPlan.gap}")
  const stubW = kit.number("{sizing.subnetPlan.stub}")
  const weight = kit.number("{stroke.regular}")
  const labelH = Math.ceil(kit.labelSize("Ag", "label").h)
  const headingH = Math.ceil(kit.labelSize("**Ag**", "body2").h)
  const lineH = Math.ceil(kit.labelSize("**Ag**", "body2").h) + 2 * kit.number("{space.100}")
  const cellH = kit.number(roomy ? "{sizing.subnetPlan.cell}" : "{sizing.subnetPlan.cell.compact}")
  const x0 = side + stubW + gap
  const colW = (room - x0 - side - (zones.length - 1) * gap) / zones.length
  const colX = (zone: number) => x0 + zone * (colW + gap)
  const zoneKeys = keysOf(zones)
  const tierKeys = keysOf(tiers)
  const children: Child[] = []
  const stub = (name: string, words: string, y: number, h: number, lit = false) =>
    placed(
      kit,
      "label",
      { name, text: words, size: "subheading", alignV: "center", ...(lit ? { emphasis: "emphasised" } : {}) },
      { x: side, y, w: stubW, h },
    )
  let y = labelH + pad
  zones.forEach((zone, at) =>
    children.push(
      placed(
        kit,
        "label",
        { name: `Zone: ${zoneKeys[at]!}`, text: zone.trim(), size: "subheading", align: "center", alignV: "center" },
        { x: colX(at), y, w: colW, h: headingH },
      ),
    ),
  )
  y += headingH + gap
  tiers.forEach((tier, row) => {
    const table = shapes.rows.find(({ tiers: [only] }) => only === row)
    const lit = table !== undefined && props.lit.has(plan.tables[table.table]!.name.trim())
    const start = y
    if (table !== undefined) {
      const given = plan.tables[table.table]!
      const first = table.zones[0]!
      const last = table.zones.at(-1)!
      children.push(
        stub(`Route stub: ${tierKeys[row]!}`, `${tier.trim()} route table`, y, lineH, lit),
        gridCell(
          `Route table: ${given.name.trim()}`,
          `**${given.name.trim()}${given.main === true ? " (main)" : ""}**  ${given.routes.map((route) => route.trim()).join(", ")}`,
          { x: colX(first), y, w: colX(last) + colW - colX(first), h: lineH },
          lit ? "lit" : "bare",
          { style: "body2", align: "left" },
        ),
      )
      y += lineH + gap
    }
    children.push(stub(`Tier: ${tierKeys[row]!}`, tier.trim(), y, cellH))
    zones.forEach((_, zone) => {
      const cell = [...plan.cells.entries()].find(([key]) => key === `${String(zone)}:${String(row)}`)?.[1]
      if (cell === undefined) return
      children.push(
        gridCell(
          `Subnet: ${cell.subnet.name.trim()}`,
          `**${cell.subnet.name.trim()}**\n${cell.subnet.cidr.trim()}`,
          { x: colX(zone), y, w: colW, h: cellH },
          lit ? "bare" : "quiet",
          { lead: "{size.28}" },
        ),
      )
    })
    y += cellH
    if (lit && table !== undefined) {
      const left = colX(table.zones[0]!) - gap / 2
      const right = colX(table.zones.at(-1)!) + colW + gap / 2
      const top = start - gap / 2
      const bottom = y + gap / 2
      const edge = (name: string, points: readonly Point[], box: Box) =>
        placed(kit, "line", { name, points, emphasis: "emphasised" }, box)
      children.push(
        edge(`Range top: ${tierKeys[row]!}`, across, { x: left, y: top - weight / 2, w: right - left, h: weight }),
        edge(`Range bottom: ${tierKeys[row]!}`, across, {
          x: left,
          y: bottom - weight / 2,
          w: right - left,
          h: weight,
        }),
        edge(`Range left: ${tierKeys[row]!}`, down, { x: left - weight / 2, y: top, w: weight, h: bottom - top }),
        edge(`Range right: ${tierKeys[row]!}`, down, { x: right - weight / 2, y: top, w: weight, h: bottom - top }),
      )
    }
    y += rowGap
  })
  if (shapes.columns.length > 0) {
    const footH = Math.max(
      cellH,
      ...shapes.columns.map(({ table }) =>
        Math.ceil(kit.labelSize(plan.tables[table]!.routes.join("\n"), "caption", colW).h + lineH),
      ),
    )
    children.push(
      stub("Route stub: columns", "Route table per zone", y, footH),
      ...shapes.columns.map(({ table, zones: [zone] }) => {
        const given = plan.tables[table]!
        return gridCell(
          `Route table: ${given.name.trim()}`,
          `**${given.name.trim()}${given.main === true ? " (main)" : ""}**\n${given.routes.map((route) => route.trim()).join("\n")}`,
          { x: colX(zone!), y, w: colW, h: footH },
          "bare",
          { lead: "{size.28}" },
        )
      }),
    )
    y += footH + gap
  }
  const h = y - gap + pad
  const label = `Amazon virtual private cloud ${props.vpc.trim()}, ${props.range.trim()}`
  const labelW = Math.min(room - 2 * pad, Math.ceil(kit.labelSize(`**${label}**`, "label").w) + gap)
  const edgeY = labelH / 2
  const outline = (name: string, points: readonly Point[], box: Box) =>
    placed(kit, "line", { name, points, emphasis: "muted", on: "comparison" }, box)
  return cellsFrame("VPC", room, h, [
    placed(
      kit,
      "label",
      { name: label, text: label, size: "small", align: "center", alignV: "center" },
      { x: pad, y: 0, w: labelW, h: labelH },
    ),
    outline("VPC edge top left", across, { x: 0, y: edgeY - weight / 2, w: pad - gap / 2, h: weight }),
    outline("VPC edge top", across, {
      x: pad + labelW + gap / 2,
      y: edgeY - weight / 2,
      w: room - pad - labelW - gap / 2,
      h: weight,
    }),
    outline("VPC edge bottom", across, { x: 0, y: h - weight, w: room, h: weight }),
    outline("VPC edge left", down, { x: 0, y: edgeY, w: weight, h: h - edgeY }),
    outline("VPC edge right", down, { x: room - weight, y: edgeY, w: weight, h: h - edgeY }),
    ...children,
  ])
}
