import { BlockPropertyError, counts, quote } from "../../../tree/index.js"
import type { MeshElement, MeshLink, MeshOwner, MeshProduct, MeshZone } from "./sample.js"

export const partTypes = ["source", "product", "consumer", "catalogue", "governance", "platform"] as const
export const slide = counts({ domains: 2, consumers: 2, platform: 3 })
export const poster = counts({ domains: 4, parts: 14, zones: 8, consumers: 2, platform: 4 })
export const hubAndSpoke = "a bare hub and spokes: use hub-and-spoke"
export const pipeline = "a flow of datasets through stages: use data-pipeline"

export function refuse(field: string, note: string): never {
  throw new BlockPropertyError(field, `data-mesh: ${note}`)
}

export type Domain = {
  readonly name: string
  readonly icon: string
  readonly source: MeshElement
  readonly product: MeshElement
  readonly owner: string
  readonly port: string
}
export type Group = { readonly name: string; readonly icon: string; readonly parts: readonly MeshElement[] }
export type Read = { readonly product: string; readonly consumer: string }
export type Mesh = {
  readonly domains: readonly Domain[]
  readonly hub: Group & { readonly catalogue: MeshElement; readonly governance: MeshElement }
  readonly platform: Group
  readonly consumers: readonly Group[]
  readonly reads: readonly Read[]
}

const said = (value: string) => value.trim().toLowerCase()
const twice = (list: readonly string[]) => list.find((each, at) => list.indexOf(each) !== at)

function groupsOf(elements: readonly MeshElement[], zones: readonly MeshZone[]) {
  const zoneNames = zones.map(({ name }) => name.trim())
  if (zoneNames.includes("")) refuse("zones", "name every zone")
  const sameZone = twice(zoneNames.map(said))
  if (sameZone !== undefined) refuse("zones", `two zones are named ${quote(sameZone)}; give each its own name`)
  if (zones.some(({ within }) => (within ?? "").trim() !== ""))
    refuse("zones", "draws domains, the catalogue and the platform side by side: leave within empty")
  const partNames = elements.map(({ name }) => name.trim())
  if (partNames.includes("")) refuse("elements", "name every part")
  const samePart = twice(partNames.map(said))
  if (samePart !== undefined) refuse("elements", `two parts are named ${quote(samePart)}; give each its own name`)
  const clash = partNames.find((name) => zoneNames.some((zone) => said(zone) === said(name)))
  if (clash !== undefined)
    refuse("elements", `${quote(clash)} names a part and a zone; name the part apart from its zone`)
  for (const { name, type, layer } of elements) {
    if (!partTypes.some((each) => each === type.trim()))
      refuse("elements", `${name.trim()} has type ${quote(type)}; use ${partTypes.join(", ")}`)
    if (!zoneNames.some((zone) => said(zone) === said(layer)))
      refuse("elements", `${name.trim()} is in ${layer.trim() || "no zone"}: set its layer to a zone name`)
  }
  return zones.map((zone) => ({
    name: zone.name.trim(),
    icon: zone.icon.trim(),
    parts: elements.filter(({ layer }) => said(layer) === said(zone.name)),
  }))
}

const typed = (parts: readonly MeshElement[], type: (typeof partTypes)[number]) =>
  parts.filter((part) => part.type.trim() === type)

export function meshOf(
  elements: readonly MeshElement[],
  zones: readonly MeshZone[],
  links: readonly MeshLink[],
  products: readonly MeshProduct[],
  owners: readonly MeshOwner[] = [],
): Mesh {
  const groups = groupsOf(elements, zones)
  const domains: Domain[] = []
  const consumers: Group[] = []
  const hubs: Mesh["hub"][] = []
  const planes: Group[] = []
  for (const group of groups) {
    const { name, parts } = group
    const kinds = new Set(parts.map(({ type }) => type.trim()))
    if (parts.length === 0) refuse("zones", `${name} holds no part: give it parts, or leave it out`)
    if (kinds.has("catalogue") || kinds.has("governance")) {
      const [catalogue, ...extraCatalogues] = typed(parts, "catalogue")
      const [governance, ...extraPolicies] = typed(parts, "governance")
      if (catalogue === undefined || governance === undefined || parts.length !== 2)
        refuse("elements", `${name} holds one catalogue and one governance part, and nothing else`)
      if (extraCatalogues.length + extraPolicies.length > 0) refuse("elements", `${name} holds one catalogue`)
      hubs.push({ ...group, catalogue, governance })
    } else if (kinds.has("platform")) {
      if (kinds.size > 1) refuse("elements", `${name} is the platform plane: give it platform parts only`)
      planes.push(group)
    } else if (kinds.has("source") || kinds.has("product")) {
      const [source] = typed(parts, "source")
      const [product] = typed(parts, "product")
      if (source === undefined || product === undefined || parts.length !== 2)
        refuse("elements", `${name} holds one source and the one data product built from it`)
      const entry = products.find((each) => said(each.name) === said(product.name))
      if (entry === undefined || entry.owner.trim() === "" || entry.port.trim() === "")
        refuse(
          "products",
          `give ${quote(product.name)} its owner and port in products, such as { name, owner: "Order team", port: "Athena table: orders" }. Without owners and ports it is ${hubAndSpoke}`,
        )
      domains.push({ name, icon: group.icon, source, product, owner: entry.owner.trim(), port: entry.port.trim() })
    } else
      consumers.push({
        ...group,
        parts: parts.map((part) => {
          const owner = owners.find((each) => said(each.name) === said(part.name))?.owner.trim() ?? ""
          if (owner === "")
            refuse(
              "consumers",
              `give ${quote(part.name)} its owner team in consumers, such as { name, owner: "Marketing team" }`,
            )
          return { ...part, does: [`Owner: ${owner}`, part.does.trim()].filter((line) => line !== "").join("\n") }
        }),
      })
  }
  if (domains.length < 2)
    refuse(
      "elements",
      `give at least two peer domains, each with a source and a data product. Otherwise it is ${hubAndSpoke}`,
    )
  if (hubs.length !== 1)
    refuse("zones", "give one catalogue and governance zone with a catalogue and a governance part")
  if (planes.length !== 1) refuse("zones", "give one platform zone beneath the domains with its platform parts")
  const strayOwner = owners.find(
    ({ name }) => !consumers.some(({ parts }) => parts.some((part) => said(part.name) === said(name))),
  )
  if (strayOwner !== undefined) refuse("consumers", `${strayOwner.name.trim()} names no consumer part`)
  const stray = products.find(({ name }) => !domains.some(({ product }) => said(product.name) === said(name)))
  if (stray !== undefined) refuse("products", `${quote(stray.name)} names no data product part`)
  const hub = hubs[0]!
  const reads = readsOf(links, domains, consumers, hub.catalogue)
  return { domains, hub, platform: planes[0]!, consumers, reads }
}

function readsOf(
  links: readonly MeshLink[],
  domains: readonly Domain[],
  consumers: readonly Group[],
  catalogue: MeshElement,
): readonly Read[] {
  const joined = links.map(({ from, to }) => `${said(from)} to ${said(to)}`)
  const repeated = twice(joined)
  if (repeated !== undefined) refuse("links", `${repeated} is linked twice`)
  const reads: Read[] = []
  const registered = new Set<string>()
  const readers = consumers.flatMap(({ parts }) => parts)
  for (const { from, to, over, says = "" } of links) {
    const domain = domains.find(({ product }) => said(product.name) === said(from))
    if (domain === undefined)
      refuse("links", `${from.trim()} is no data product: links start at a product. Otherwise it is ${pipeline}`)
    if (says.trim() !== "")
      refuse("links", `${from.trim()} to ${to.trim()}: leave says empty; the port names what is read`)
    if (said(to) === said(catalogue.name)) {
      if (said(over) !== "registers") refuse("links", `${from.trim()} to ${to.trim()}: set over to "registers"`)
      registered.add(said(from))
      continue
    }
    const reader = readers.find(({ name }) => said(name) === said(to))
    if (reader === undefined)
      refuse("links", `${to.trim()} is no consumer: a product links to the catalogue or to a consumer`)
    if (said(over) !== said(domain.port))
      refuse("links", `${from.trim()} to ${to.trim()}: set over to its port, ${quote(domain.port)}`)
    reads.push({ product: domain.product.name.trim(), consumer: reader.name.trim() })
  }
  const missing = domains.find(({ product }) => !registered.has(said(product.name)))
  if (missing !== undefined)
    refuse(
      "links",
      `register ${quote(missing.product.name)} in the catalogue: link it to ${quote(catalogue.name)} over "registers"`,
    )
  if (reads.length === 0)
    refuse("links", "give at least one consumer reading a product through its port, apart from catalogue registration")
  const idle = readers.find(({ name }) => !reads.some(({ consumer }) => said(consumer) === said(name)))
  if (idle !== undefined)
    refuse("links", `${idle.name.trim()} reads nothing: link a product to it over the product's port`)
  return reads
}

export type Side = "left" | "right"
export const sideOf = (index: number): Side => (index % 2 === 0 ? "left" : "right")
export const rowOf = (index: number) => Math.floor(index / 2)

export function readersOf(mesh: Mesh, group: Group) {
  return mesh.reads
    .filter(({ consumer }) => group.parts.some(({ name }) => name.trim() === consumer))
    .map(({ product }) => mesh.domains.findIndex((domain) => domain.product.name.trim() === product))
}

export function fitsSlide(mesh: Mesh) {
  if (mesh.domains.length > slide.domains || mesh.platform.parts.length > slide.platform) return false
  const sides = mesh.consumers.map((group) => new Set(readersOf(mesh, group).map(sideOf)))
  return (
    sides.every((each) => each.size === 1) &&
    mesh.consumers.every(({ parts }) => parts.length <= slide.consumers) &&
    new Set(sides.map((each) => [...each][0])).size === sides.length
  )
}

export function posterProblem(mesh: Mesh): string | undefined {
  const parts = mesh.domains.length * 2 + 2 + mesh.platform.parts.length + mesh.consumers.flatMap((g) => g.parts).length
  const zones = mesh.domains.length + 2 + mesh.consumers.length
  if (mesh.domains.length > poster.domains) return `the poster draws up to ${String(poster.domains)} domains`
  if (parts > poster.parts || zones > poster.zones)
    return `the poster draws up to ${String(poster.parts)} parts in ${String(poster.zones)} zones`
  if (mesh.platform.parts.length > poster.platform)
    return `the poster draws up to ${String(poster.platform)} platform parts`
  if (mesh.consumers.length > 1) return "the poster draws one consuming domain"
  const group = mesh.consumers[0]!
  if (group.parts.length > poster.consumers) return `the poster draws up to ${String(poster.consumers)} consumers`
  if (new Set(readersOf(mesh, group).map(rowOf)).size > 1) return "the poster's consumers read one row of domains"
  return undefined
}
