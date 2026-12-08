import { BlockPropertyError, choice, counts, items, names, text } from "../../../block-props.js"
import type { Child } from "../../../block-tree.js"
import type { Kit } from "../../../parts/define-part.js"
import type { LegendEntry } from "../../../parts/legend.js"
import { titleMeaning } from "../../../families/charts/chart.js"
import { defineBlock } from "../../../families/kit/define-block.js"
import { hubPoster, poster } from "./hub-and-spoke-network-poster.js"
import { zoneLayout, type ZonePart } from "../../../families/zones/zone-layout.js"
import type { ZoneLink } from "../../../families/zones/zone-links.js"

const limits = counts({ layers: 3, parts: 6, across: 2, spokes: 4, links: 6, path: 3 })
const flat = { t: 0, r: 0, b: 0, l: 0 }
const forwarding = /\b(?:firewall|transit gateway|network virtual appliance|virtual appliance|router)\b/i
const onPremises = /\b(?:on[-\s‐‑–]prem(?:ises)?|data[-\s‐‑–]cent(?:er|re)|branch office)\b/i
const cidr = /\b\d{1,3}(?:\.\d{1,3}){3}\/\d{1,2}\b/
const sizes = ["auto", "slide", "poster"] as const

type Part = ZonePart

function refuse(field: string, note: string): never {
  throw new BlockPropertyError(field, `hub-and-spoke-network: ${note}`)
}

const part = (name: string, layer: string, zone: string, type: string, icon: string): Part => ({
  name,
  layer,
  icon,
  ...(zone === "" ? {} : { zone }),
  type,
  technology: "",
  does: "",
})

const elements: readonly Part[] = [
  part("Web app", "Front end", "Web 10.1.0.0/16", "App service", "azure/app-service"),
  part("Admin portal", "Front end", "Admin 10.3.0.0/16", "App service", "azure/app-service"),
  part("Azure Firewall", "Hub", "Hub 10.0.0.0/16", "Firewall", "azure/firewall"),
  part("Shop API", "Back end", "Shop 10.2.0.0/16", "Kubernetes", "azure/aks"),
  part("Azure SQL", "Back end", "Data 10.4.0.0/16", "Database", "azure/sql-database"),
]

const links: readonly ZoneLink[] = [
  { from: "Web app", to: "Azure Firewall", over: "VNet peering" },
  { from: "Admin portal", to: "Azure Firewall", over: "VNet peering" },
  { from: "Azure Firewall", to: "Shop API", over: "VNet peering" },
  { from: "Azure Firewall", to: "Azure SQL", over: "VNet peering" },
]

const zoneOf = ({ zone }: Part) => zone?.trim() ?? ""

type Counts = {
  readonly size: (typeof sizes)[number]
  readonly elements: readonly Part[]
  readonly links: readonly unknown[]
}

const fitsSlide = ({ elements, links }: Counts) =>
  elements.length <= limits.parts &&
  links.length <= limits.links &&
  new Set(elements.map(zoneOf)).size <= limits.spokes + 1

function formOf(input: Counts) {
  if (input.size === "poster") return "poster"
  return input.size === "auto" && !fitsSlide(input) ? "poster" : undefined
}

function network(
  elements: readonly Part[],
  links: readonly ZoneLink[],
  path: readonly string[],
  route: string,
  most: number,
) {
  const layers = [...new Set(elements.map(({ layer }) => layer.trim()))]
  const close = [...layers, ...elements.map(zoneOf)].find((name) => onPremises.test(name))
  if (close !== undefined)
    refuse("elements", `${close} is on premises: for links to on-premises sites, use hybrid-connectivity`)
  if (layers.length !== limits.layers)
    refuse(
      "elements",
      "give three layers in order: the spokes on the left, the hub network in the middle, the spokes on the right",
    )
  const [, middle] = layers as [string, string, string]
  const loose = elements.find((each) => zoneOf(each) === "")
  if (loose !== undefined) refuse("elements", `${loose.name} needs its network, with its address range, in zone`)
  const inHub = elements.filter((each) => each.layer.trim() === middle)
  const hubs = [...new Set(inHub.map(zoneOf))]
  if (hubs.length !== 1) refuse("elements", `put every part in ${middle} in one hub network, not ${hubs.join(" and ")}`)
  const [hub] = hubs as [string]
  const controls = new Set(inHub.filter(({ type }) => forwarding.test(type)).map(({ name }) => name))
  if (controls.size === 0)
    refuse(
      "elements",
      `put the firewall or transit gateway that forwards spoke traffic in the hub, ${middle}, with its type set to Firewall or Transit gateway; for a generic hub with no network content, use hub-and-spoke`,
    )
  const spokeParts = elements.filter((each) => each.layer.trim() !== middle)
  const shared = spokeParts.find((each) => zoneOf(each) === hub)
  if (shared !== undefined)
    refuse("elements", `${shared.name} sits in the hub network ${hub}: move it to the hub layer, ${middle}`)
  const spokes = [...new Set(spokeParts.map(zoneOf))]
  if (spokes.length < 2)
    refuse("elements", "name at least two spoke networks; for a generic hub with no network content, use hub-and-spoke")
  if (spokes.length > most)
    refuse(
      "elements",
      `a ${most === limits.spokes ? "slide" : "poster"} takes up to ${String(most)} spokes, not ${String(spokes.length)}: split it`,
    )
  const spokeOf = new Map(spokeParts.map((each) => [each.name, zoneOf(each)]))
  for (const spoke of spokes)
    if (
      !links.some(
        ({ from, to }) =>
          (spokeOf.get(from) === spoke && controls.has(to)) || (controls.has(from) && spokeOf.get(to) === spoke),
      )
    )
      refuse("links", `attach ${spoke} to the hub's firewall or gateway, with the peering or attachment type in over`)
  const [source, control, target] = path
  if (
    path.length !== limits.path ||
    spokeOf.get(source!) === undefined ||
    !controls.has(control!) ||
    spokeOf.get(target!) === undefined ||
    spokeOf.get(source!) === spokeOf.get(target!)
  )
    refuse(
      "path",
      "give the spoke-to-spoke route in path: a part in one spoke, the hub's firewall or gateway, a part in another spoke",
    )
  const destination = spokeOf.get(target!)!
  const range = destination.match(cidr)?.[0]
  const named = range === undefined ? route.includes(destination) : route.includes(range)
  if (!/\b(?:via|next hop)\b/i.test(route) || !route.includes(control!) || !named)
    refuse(
      "route",
      `say the route policy for the path, naming the destination and the next hop, such as "${range ?? destination} via ${control!}"`,
    )
  return { hub, spokes, source: spokeOf.get(source!)! }
}

function keyOf(kit: Kit): Child {
  const entries: LegendEntry[] = [
    { part: "arrow", words: "Hub link" },
    { part: "arrow", props: { emphasis: "emphasised" }, words: "Thick line: the route" },
    { part: "swatch", props: { mark: "path" }, words: "Part on the route" },
    { part: "swatch", props: { mark: "group" }, words: "Virtual network (VNet)" },
  ]
  return kit.part("legend", { name: "Key", entries, sampleSize: "diagram" }, { sizing: { w: "hug", h: "hug" } })
}

export const hubAndSpokeNetwork = defineBlock({
  name: "hub-and-spoke-network",
  evidence: ["Components and the calls between them"],
  family: "architecture-diagrams",
  checkLines: true,
  purpose: "Show spokes that reach each other through a hub firewall or gateway.",
  guidance: [
    "Use `hub-and-spoke` for a generic hub with no network content and `hybrid-connectivity` for links to on-premises sites.",
    `Give three layers in order: spokes on the left, the hub network in the middle, spokes on the right. Put the hub's firewall or transit gateway in the middle layer with type Firewall or Transit gateway. Give every part its network with its address range in \`zone\`, such as Hub 10.0.0.0/16 or Web 10.1.0.0/16; up to two spokes a side. Attach each spoke to the hub's control with the peering or attachment type in \`over\`, such as VNet peering or Transit Gateway attachment. Give the spoke-to-spoke route in \`path\`: source part, hub control, destination part. Say the route policy for that path in \`route\`, with the destination and next hop, such as "10.2.0.0/16 via Azure Firewall". Up to ${String(limits.parts)} parts on a slide. Size auto moves a larger network to a wide-slide poster of up to ${String(poster.parts)} parts and ${String(poster.spokes)} spokes; give each spoke a short name with its range, give each part a does line and write the says of the path links as verb phrases.`,
  ].join("\n\n"),
  layout: "graph",
  formOf,
  minimum: (props) =>
    formOf(props) === "poster"
      ? { w: "{sizing.zonePoster.w}", h: "{sizing.zonePoster.h}" }
      : { w: "{sizing.hubAndSpokeNetwork.minimum.w}", h: "{sizing.hubAndSpokeNetwork.minimum.h}" },
  props: {
    size: choice(sizes, "auto"),
    title: text("Web reaches Shop only through Azure Firewall in the hub", titleMeaning),
    elements: items(
      ["name", "layer", "type", "technology", "does"],
      elements,
      { min: 3, max: poster.parts, deferMax: true },
      ["zone", "icon"],
      "Split it across slides if there are more parts.",
    ),
    links: items(["from", "to", "over"], links, { min: 2, max: poster.links, deferMax: true }, ["says"]),
    path: names(["Web app", "Azure Firewall", "Shop API"], { min: limits.path, max: limits.path }),
    route: text("10.2.0.0/16 via Azure Firewall"),
  },
  variants: [],
  advice: "Use shorter link labels, fewer spokes, or split it across slides.",
  build: (input, kit) => {
    const { title, elements, links, path, route } = input
    const onPoster = formOf(input) === "poster"
    if (!onPoster && !fitsSlide(input)) refuse("size", "use auto or poster for a larger network")
    const { hub, spokes, source } = network(
      elements,
      links,
      path,
      route.trim(),
      onPoster ? poster.spokes : limits.spokes,
    )
    if (onPoster)
      return hubPoster({ title, elements, links, path, route: route.trim(), hub, spokes, source }, refuse, kit)
    const { child } = zoneLayout(
      {
        parts: elements,
        zones: [{ name: hub, icon: "" }, ...spokes.map((name) => ({ name, icon: "" }))],
        links,
        path,
        limits: { most: limits.layers, across: limits.across },
        growth: kit.number("{sizing.hubAndSpokeNetwork.growth}"),
        neighboursOnly: true,
        routing: "lanes",
        emphasisePath: true,
        refuse,
      },
      kit,
    )
    return {
      type: "frame",
      name: "Hub and spoke network",
      props: {
        box: {
          x: 0,
          y: 0,
          w: "{layout.region.body.w}",
          h: "{layout.region.body.h}",
          rotation: 0,
          flipH: false,
          flipV: false,
        },
        sizing: { w: "fixed", h: "fixed" },
        layout: { mode: "column", gap: "{gap.group}", padding: flat, align: "center-center" },
      },
      children: [
        {
          type: "frame",
          name: "Heading",
          props: {
            sizing: { w: "fill", h: "hug" },
            layout: { mode: "column", gap: "{gap.related}", padding: flat, align: "top-left" },
          },
          children: [
            ...(title.trim() === "" ? [] : [kit.part("header", { name: "Title", text: title, size: "small" })]),
            kit.part(
              "label",
              { name: "Route policy", text: `Route table of ${source}: ${route.trim()}`, size: "caption" },
              { sizing: { w: "fill", h: "hug" } },
            ),
          ],
        },
        child,
        keyOf(kit),
      ],
    }
  },
})
