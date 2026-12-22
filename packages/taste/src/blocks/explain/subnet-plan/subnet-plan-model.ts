import { pastMost, counts, type Property, quote } from "../../../tree/index.js"
import { type RouteTable, type Subnet, vpcRouteTables } from "./sample.js"
import { distinct, isRecord, isWords, refuser } from "../../../families/services/index.js"

export const most = counts({ zones: 3, tiers: 4, subnets: 12, tables: 4, routes: 2 })
export const refuse = refuser("subnet-plan")
const ipv4 = counts({ octet: 255, bits: 32, base: 256 })

const isTable = (value: unknown): value is RouteTable =>
  isRecord(value) &&
  isWords(value.name) &&
  Array.isArray(value.routes) &&
  value.routes.every(isWords) &&
  (value.main === undefined || typeof value.main === "boolean") &&
  Object.keys(value).every((field) => ["name", "routes", "main"].includes(field))

export const routeTables: Property<readonly RouteTable[]> = {
  type: `up to ${String(most.tables)} route tables, each { name, routes: ["0.0.0.0/0 to internet gateway igw-1", ...], main? }`,
  default: vpcRouteTables,
  accepts: (value): value is readonly RouteTable[] => Array.isArray(value) && value.every(isTable),
}

const treemap = "sized areas with no CIDR: use treemap"
const topology = "network topology: use hub-and-spoke-network"

export function checkInput(raw: unknown) {
  if (!isRecord(raw)) return
  if (["links", "hub", "spokes", "peerings", "connections", "paths"].some((field) => Object.hasOwn(raw, field)))
    refuse("subnets", topology)
  if (["areas", "values", "sizes", "weights"].some((field) => Object.hasOwn(raw, field))) refuse("subnets", treemap)
  if (!Array.isArray(raw.subnets)) return
  const tables = Array.isArray(raw.routeTables) ? raw.routeTables : vpcRouteTables
  const main = tables.some((table) => isRecord(table) && table.main === true)
  for (const subnet of raw.subnets) {
    if (isWords(subnet)) refuse("subnets", `${subnet} has no CIDR: ${treemap}, or give each subnet its CIDR`)
    if (!isRecord(subnet)) continue
    const said = (field: string) => (isWords(subnet[field]) ? subnet[field].trim() : "")
    const name = said("name") === "" ? "a subnet" : said("name")
    if (said("cidr") === "") refuse("subnets", `${name} has no CIDR: ${treemap}, or give each subnet its CIDR`)
    if (said("zone") === "" || said("tier") === "")
      refuse("subnets", `place ${name} in one availability zone and one tier`)
    if (said("routeTable") === "" && !main)
      refuse("subnets", `give ${name} its route table, or mark one table main: true for subnets without one`)
  }
}

type Range = { readonly start: number; readonly count: number }

function rangeOf(cidr: string, field: string, owner: string): Range {
  const found = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\/(\d{1,2})$/u.exec(cidr.trim())
  const [, ...fields] = found ?? []
  const parts = fields.slice(0, -1).map(Number)
  const prefix = Number(fields.at(-1) ?? NaN)
  if (found === null || parts.some((part) => part > ipv4.octet) || prefix > ipv4.bits)
    refuse(field, `${owner} has CIDR ${cidr}: write an IPv4 range such as 10.0.1.0/24`)
  const start = parts.reduce((sum, part) => sum * ipv4.base + part, 0)
  const count = 2 ** (ipv4.bits - prefix)
  if (start % count !== 0) refuse(field, `${cidr} for ${owner} starts inside its block: write its network address`)
  return { start, count }
}

export type Plan = {
  readonly cells: ReadonlyMap<string, { readonly subnet: Subnet; readonly table: number }>
  readonly tables: readonly RouteTable[]
}

export const cellKey = (zone: number, tier: number) => `${String(zone)}:${String(tier)}`

export function planOf(
  range: string,
  zones: readonly string[],
  tiers: readonly string[],
  subnets: readonly Subnet[],
  tables: readonly RouteTable[],
): Plan {
  const vpc = rangeOf(range, "range", "the VPC")
  const told = { reads: "a slide", fix: "Split the plan by tier or by VPC." }
  pastMost("zones", zones.length, most.zones, { things: "zones", ...told })
  pastMost("tiers", tiers.length, most.tiers, { things: "tiers", ...told })
  pastMost("routeTables", tables.length, most.tables, { things: "route tables", ...told })
  distinct(zones, "availability zone", (note) => refuse("zones", note))
  distinct(tiers, "tier", (note) => refuse("tiers", note))
  distinct(
    subnets.map(({ name }) => name),
    "subnet",
    (note) => refuse("subnets", note),
  )
  distinct(
    tables.map(({ name }) => name),
    "route table",
    (note) => refuse("routeTables", note),
  )
  if (subnets.length === 0) refuse("subnets", "give at least one subnet")
  if (tables.filter(({ main }) => main === true).length > 1) refuse("routeTables", "mark one table as main")
  const mainAt = tables.findIndex(({ main }) => main === true)
  const placed: Range[] = []
  const cells = new Map<string, { readonly subnet: Subnet; readonly table: number }>()
  for (const subnet of subnets) {
    const name = subnet.name.trim()
    const zone = zones.findIndex((each) => each.trim() === subnet.zone.trim())
    const tier = tiers.findIndex((each) => each.trim() === subnet.tier.trim())
    if (zone === -1) refuse("subnets", `${name} is in zone ${subnet.zone}: list it in zones`)
    if (tier === -1) refuse("subnets", `${name} is in tier ${subnet.tier}: list it in tiers`)
    if (cells.has(cellKey(zone, tier)))
      refuse("subnets", `${name} shares ${subnet.zone} ${subnet.tier} with another subnet: give one subnet per cell`)
    const own = rangeOf(subnet.cidr, "subnets", name)
    if (own.start < vpc.start || own.start + own.count > vpc.start + vpc.count)
      refuse("subnets", `${name} (${subnet.cidr}) lies outside the VPC range ${range}`)
    if (placed.some((other) => own.start < other.start + other.count && other.start < own.start + own.count))
      refuse("subnets", `${name} (${subnet.cidr}) overlaps another subnet`)
    placed.push(own)
    const table =
      subnet.routeTable.trim() === ""
        ? mainAt
        : tables.findIndex(({ name: tableName }) => tableName.trim() === subnet.routeTable.trim())
    if (table === -1) refuse("subnets", `${name} uses route table ${subnet.routeTable}: list it in routeTables`)
    cells.set(cellKey(zone, tier), { subnet, table })
  }
  tables.forEach((table, at) => {
    if (table.routes.length === 0) refuse("routeTables", `give ${table.name} its routes`)
    pastMost("routeTables", table.routes.length, most.routes, {
      things: `routes in ${quote(table.name.trim())}`,
      reads: "a table card",
      fix: "Keep the routes the point needs.",
    })
    if (![...cells.values()].some((cell) => cell.table === at))
      refuse("routeTables", `no subnet uses ${table.name}: drop it or associate a subnet`)
  })
  for (const { subnet, table } of cells.values())
    if (/public/iu.test(subnet.tier) && !tables[table]!.routes.some((route) => /internet gateway/iu.test(route)))
      refuse(
        "routeTables",
        `${subnet.name} is in a public tier, so ${tables[table]!.name} needs its default route to an internet gateway`,
      )
  return { cells, tables }
}
