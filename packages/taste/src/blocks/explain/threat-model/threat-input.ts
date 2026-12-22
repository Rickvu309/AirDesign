import { pastMost, BlockPropertyError, counts, quote, advise } from "../../../tree/index.js"
import { dfdRoles, type DfdLink, type DfdPart } from "../../../families/flows/index.js"
import type { ZonePart } from "../../../families/zones/index.js"
import type { ZoneLink } from "../../../families/zones/index.js"

const strideKinds = [
  "Spoofing",
  "Tampering",
  "Repudiation",
  "Information disclosure",
  "Denial of service",
  "Elevation of privilege",
] as const
const threatResponses = ["Mitigate", "Eliminate", "Transfer", "Accept"] as const

export const advice =
  "Use data-flow when there are no threats, trust-zones for a boundary and its gates alone, or risk-matrix for threat scores in a grid."
export function refuse(field: string, message: string): never {
  throw new BlockPropertyError(field, `threat-model: ${message}. ${advice}`)
}
export const limits = counts({ zones: 3, parts: 6, links: 8, threats: 4 })
export function countsRead(given: Record<keyof typeof limits, number>) {
  const told = { reads: "one threat model", fix: "Split it by trust boundary, one diagram each." }
  pastMost("zones", given.zones, limits.zones, { things: "trust zones", ...told })
  pastMost("elements", given.parts, limits.parts, { things: "elements", ...told })
  pastMost("links", given.links, limits.links, { things: "flows", ...told })
  pastMost("threats", given.threats, limits.threats, { things: "threats", ...told })
}

type Element = Pick<ZonePart, "name" | "type" | "number"> & { readonly zone: string }
type Link = Pick<ZoneLink, "from" | "to"> & { readonly says: string }
type Threat = { readonly on: string; readonly kind: string; readonly says: string; readonly response?: string }
type Part = DfdPart & { readonly zone: number }
export type Pinned = {
  readonly number: number
  readonly kind: string
  readonly says: string
  readonly response: string
}
export type Target =
  | { readonly kind: "element"; readonly name: string }
  | { readonly kind: "flow"; readonly link: DfdLink; readonly crossing: boolean }

export const paymentZones = [{ name: "Public internet" }, { name: "Payments network" }]
export const paymentElements: readonly Element[] = [
  { name: "Mobile app", type: "entity", zone: "Public internet" },
  { name: "Payment provider", type: "entity", zone: "Public internet" },
  { name: "Checkout", type: "process", zone: "Payments network", number: "1.0" },
  { name: "Payments", type: "process", zone: "Payments network", number: "2.0" },
  { name: "Fulfilment", type: "process", zone: "Payments network", number: "3.0" },
  { name: "Order records", type: "store", zone: "Payments network" },
]
export const paymentLinks: readonly Link[] = [
  { from: "Mobile app", to: "Checkout", says: "Checkout request" },
  { from: "Checkout", to: "Payments", says: "Charge order" },
  { from: "Payments", to: "Payment provider", says: "Charge request" },
  { from: "Payment provider", to: "Payments", says: "Payment webhook" },
  { from: "Payments", to: "Fulfilment", says: "Paid order" },
  { from: "Fulfilment", to: "Order records", says: "Order row" },
]
export const paymentThreats: readonly Threat[] = [
  {
    on: "Checkout request",
    kind: "Information disclosure",
    says: "Card data exposed",
    response: "Mitigate: encrypt in transit",
  },
  {
    on: "Payment webhook",
    kind: "Spoofing",
    says: "Forged webhook marks order paid",
    response: "Mitigate: verify its signature",
  },
  {
    on: "Checkout",
    kind: "Denial of service",
    says: "Bots flood checkout",
    response: "Mitigate: rate limit per device",
  },
  { on: "Order records", kind: "Repudiation", says: "Edits leave no audit trail" },
]

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

export function checkInput(raw: unknown) {
  if (!isRecord(raw) || Object.keys(raw).length === 0) return
  const { threats } = raw
  if (
    Array.isArray(threats) &&
    threats.some(
      (threat) =>
        isRecord(threat) && Object.keys(threat).some((key) => /score|likelihood|impact|severity|risk/iu.test(key)),
    )
  )
    refuse("threats", "threat scores belong in risk-matrix")
  if (!Object.hasOwn(raw, "threats") || (Array.isArray(threats) && threats.length === 0))
    refuse(
      "threats",
      Object.hasOwn(raw, "elements") || Object.hasOwn(raw, "links")
        ? "no threats: draw the flows with data-flow"
        : "no threats: a boundary and its gates alone belong in trust-zones",
    )
}

export function zonesOf(zones: readonly { readonly name: string }[]) {
  const names = zones.map(({ name }) => name.trim())
  if (names.length === 0) refuse("zones", "name the trust zones, such as Public internet and Payments network")
  if (names.length === 1)
    advise(
      "zones",
      "block-count",
      "1 trust zone shows no boundary to cross. Name at least two, such as Public internet and Payments network.",
    )
  if (names.includes("") || new Set(names).size !== names.length) refuse("zones", "give every zone a unique name")
  return names
}

export function partsOf(elements: readonly Element[], zones: readonly string[]) {
  const parts = new Map<string, Part>()
  for (const { name: raw, type: given, zone: rawZone, number: rawNumber } of elements) {
    const name = raw.trim()
    const type = dfdRoles.find((role) => role === given.trim())
    if (type === undefined) refuse("elements", `set the type of ${quote(name)} to entity, process or store`)
    if (name === "" || parts.has(name)) refuse("elements", "give every element a unique name")
    const zone = zones.indexOf(rawZone.trim())
    if (zone < 0) refuse("elements", `put ${quote(name)} in one of the zones: ${zones.join(", ")}`)
    const number = rawNumber?.trim() ?? ""
    if (type === "process" && number === "") refuse("elements", `number the process ${quote(name)}, such as 1.0`)
    if (type !== "process" && number !== "") refuse("elements", `give a number only to a process, not ${quote(name)}`)
    parts.set(name, { name, type, zone, ...(number === "" ? {} : { number }) })
  }
  const all = [...parts.values()]
  for (const [index, zone] of zones.entries())
    if (!all.some((part) => part.zone === index)) refuse("elements", `put at least one element in ${zone}`)
  if (!all.some(({ type }) => type === "process")) refuse("elements", "include at least one process")
  return parts
}

export function linksOf(raw: readonly Link[], parts: ReadonlyMap<string, Part>) {
  const seen = new Set<string>()
  const links = raw.map(({ from: rawFrom, to: rawTo, says: rawSays }): DfdLink => {
    const from = rawFrom.trim()
    const to = rawTo.trim()
    const says = rawSays.trim().replace(/\s+/gu, " ")
    const a = parts.get(from)
    const b = parts.get(to)
    if (a === undefined || b === undefined || from === to)
      return refuse("links", `join two different named elements on ${quote(`${from} → ${to}`)}`)
    if (says === "") refuse("links", `name the data in says on ${quote(`${from} → ${to}`)}`)
    if (a.type !== "process" && b.type !== "process") refuse("links", `route ${quote(says)} through a process`)
    if (Math.abs(a.zone - b.zone) > 1) refuse("links", `${quote(says)} may cross only one trust boundary`)
    if (seen.has(says)) refuse("links", `name each flow apart; ${quote(says)} appears twice`)
    seen.add(says)
    return { from, to, says }
  })
  const used = new Set(links.flatMap(({ from, to }) => [from, to]))
  for (const name of parts.keys()) if (!used.has(name)) refuse("links", `connect ${quote(name)} with a named flow`)
  return links
}

function targetOf(on: string, parts: ReadonlyMap<string, Part>, links: readonly DfdLink[]): Target {
  const name = on.trim()
  const link = links.find(({ says }) => says === name)
  if (link !== undefined)
    return { kind: "flow", link, crossing: parts.get(link.from)!.zone !== parts.get(link.to)!.zone }
  if (parts.has(name)) return { kind: "element", name }
  return refuse("threats", `pin ${quote(on)} to an element name or a flow's says`)
}

export function threatsOf(raw: readonly Threat[], parts: ReadonlyMap<string, Part>, links: readonly DfdLink[]) {
  if (raw.length === 0) refuse("threats", "no threats: draw the flows with data-flow")
  return raw.map(({ on, kind: rawKind, says: rawSays, response: rawResponse }, index) => {
    const kind = strideKinds.find((stride) => stride.toLowerCase() === rawKind.trim().toLowerCase())
    if (kind === undefined)
      refuse("threats", `give threat ${String(index + 1)} a STRIDE kind: ${strideKinds.join(", ")}`)
    const says = rawSays.trim()
    if (says === "") refuse("threats", `say what goes wrong in threat ${String(index + 1)}`)
    const response = rawResponse?.trim() ?? ""
    if (response !== "" && !threatResponses.some((word) => response.startsWith(`${word}: `)))
      advise(
        "threats",
        "block-words",
        `the response to threat ${String(index + 1)} does not say how the threat is handled. Start it with ${threatResponses.map((word) => `"${word}: "`).join(", ")}, or leave it empty while none is known.`,
      )
    return { target: targetOf(on, parts, links), pin: { number: index + 1, kind, says, response } }
  })
}
