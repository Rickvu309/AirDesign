import { choice, counts, items, names, text, type Item, quote } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import type { LegendEntry } from "../../../parts/index.js"
import { protocolWord } from "../../../families/labels/index.js"
import { titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { hybridPoster, poster } from "./hybrid-connectivity-poster.js"
import { alternative, bandwidth, cloud, gateway, onPremises, refuse } from "./hybrid-rules.js"
import { zoneLayout, type ZonePart } from "../../../families/zones/index.js"
import type { ZoneLink } from "../../../families/zones/index.js"

const limits = counts({ estates: 2, parts: 8, links: 2, path: 2, zones: 4 })
const flat = { t: 0, r: 0, b: 0, l: 0 }
const sizes = ["auto", "slide", "poster"] as const

type Zone = Item<"name" | "icon", "within">

const elements = [
  {
    name: "Core router",
    layer: "On-premises",
    type: "Router",
    technology: "Cisco ASR",
    does: "",
    icon: "router",
  },
  {
    name: "VPN device",
    layer: "On-premises",
    type: "Gateway",
    technology: "FortiGate",
    does: "",
    icon: "shield",
  },
  {
    name: "Transit gateway",
    layer: "AWS Cloud",
    type: "Gateway",
    technology: "AWS",
    does: "",
    icon: "aws/transit-gateway",
  },
  {
    name: "VPN gateway",
    layer: "AWS Cloud",
    type: "Gateway",
    technology: "AWS",
    does: "",
    icon: "aws/site-to-site-vpn",
  },
]

const links = [
  {
    from: "Core router",
    to: "Transit gateway",
    says: "Normal traffic",
    over: "Direct Connect, Equinix DC2, 10 Gbps",
  },
  {
    from: "VPN device",
    to: "VPN gateway",
    says: "Takes over on failure",
    over: "IPsec VPN, 1.25 Gbps/tunnel",
  },
]

const zones = [
  { name: "On-premises", icon: "aws/corporate-data-center" },
  { name: "AWS Cloud", icon: "aws/cloud" },
]

function validateEstates(zones: readonly Zone[]) {
  const outer = zones.filter(({ within }) => !within?.trim())
  const left = outer.find(({ name }) => onPremises.test(name))
  const right = outer.find(({ name }) => !onPremises.test(name) && cloud.test(name))
  if (outer.length > limits.estates)
    refuse(
      "zones",
      `give exactly two top-level estate zones. Name the provider location in the link's over. ${alternative}`,
    )
  if (left === undefined) refuse("zones", `name one top-level On-premises estate. ${alternative}`)
  if (right === undefined) refuse("zones", `name one top-level Cloud estate. ${alternative}`)
  return [left, right]
}

function connections(
  elements: readonly ZonePart[],
  zones: readonly Zone[],
  links: readonly ZoneLink[],
  path: readonly string[],
  kit: Kit,
) {
  const estates = validateEstates(zones)
  const byZone = new Map(zones.map((zone) => [zone.name.trim(), zone]))
  const estateOf = (layer: string) => {
    const seen = new Set<string>()
    for (let at = layer; !seen.has(at);) {
      seen.add(at)
      const zone = byZone.get(at)
      if (zone === undefined) refuse("elements", `name the zone for layer ${quote(layer)} in zones`)
      if (!zone.within?.trim()) return at
      at = zone.within.trim()
    }
    return refuse("zones", `place ${quote(layer)} inside an estate without a cycle in within`)
  }
  const across = kit.number("{sizing.hybridConnectivity.parts}")
  const ordered = estates.flatMap(({ name }) => {
    const parts = elements.filter(({ layer }) => estateOf(layer.trim()) === name.trim())
    if (parts.length === 0) refuse("elements", `give ${quote(name)} a terminating gateway. ${alternative}`)
    if (parts.length > across)
      refuse("elements", `${quote(name)} holds more than ${String(across)} parts on this slide: split it`)
    if (new Set(parts.map(({ layer }) => layer.trim())).size > 1)
      refuse("elements", `give ${quote(name)} one layer so gateways meet across one gutter: split it`)
    return parts
  })
  const byName = new Map(ordered.map((part) => [part.name, part]))
  for (const { from, to, over } of links) {
    const source = byName.get(from)
    const target = byName.get(to)
    if (source === undefined || !gateway.test(source.type))
      refuse("links", `${quote(from)} needs a terminating gateway, router or VPN device in elements. ${alternative}`)
    if (target === undefined || !gateway.test(target.type))
      refuse("links", `${quote(to)} needs a terminating gateway, router or VPN device in elements. ${alternative}`)
    if (estateOf(source.layer.trim()) === estateOf(target.layer.trim()))
      refuse("links", `${quote(from)} to ${quote(to)} needs a gateway in each estate. ${alternative}`)
    if (!bandwidth.test(over))
      refuse("links", `give ${quote(from)} to ${quote(to)} its bandwidth in Mbps or Gbps in over. ${alternative}`)
    if (!/\p{L}/u.test(over.replace(bandwidth, "")))
      refuse("links", `name the circuit or tunnel for ${quote(from)} to ${quote(to)} in over. ${alternative}`)
  }
  if (path.length === 1 || (links.length > 1 && path.length !== limits.path))
    refuse("path", "give both gateways on the normal route. A single link can leave path empty")
  if (links.length > 1) {
    for (const { from, to, says } of links) {
      if (says?.trim()) continue
      const normal = from === path[0] && to === path[1]
      refuse(
        "links",
        `use says to ${normal ? "name the traffic on" : "say when traffic uses"} ${quote(from)} to ${quote(to)}`,
      )
    }
  }
  return ordered
}

type Counts = {
  readonly size: (typeof sizes)[number]
  readonly elements: readonly unknown[]
  readonly zones: readonly unknown[]
  readonly links: readonly unknown[]
  readonly path: readonly string[]
}

const fitsSlide = ({ elements, zones, links, path }: Counts) =>
  elements.length <= limits.parts &&
  zones.length <= limits.zones &&
  links.length <= limits.links &&
  path.length <= limits.path

function formOf(input: Counts) {
  if (input.size === "poster") return "poster"
  return input.size === "auto" && !fitsSlide(input) ? "poster" : undefined
}

function isSingle({
  elements,
  zones,
  links,
}: {
  readonly elements: readonly ZonePart[]
  readonly zones: readonly Zone[]
  readonly links: readonly ZoneLink[]
}): boolean {
  return elements.length === limits.estates && zones.length === limits.estates && links.length === 1
}

function keyOf(kit: Kit, highlighted: boolean) {
  const routes: LegendEntry[] = [
    { part: "swatch", props: { mark: "path" }, words: "Normal route" },
    { part: "swatch", props: { mark: "part" }, words: "Backup" },
  ]
  const entries: LegendEntry[] = [
    { part: "arrow", words: protocolWord("Transport, capacity") },
    ...(highlighted ? routes : []),
    { part: "swatch", props: { mark: "group" }, words: "Estate edge" },
  ]
  return kit.part("legend", { name: "Key", entries, sampleSize: "diagram" }, { sizing: { w: "hug", h: "hug" } })
}

export const hybridConnectivity = defineBlock({
  name: "hybrid-connectivity",
  evidence: ["Components and the calls between them"],
  family: "architecture-diagrams",
  checkLines: true,
  purpose: "Show the circuits and gateways between on-premises and cloud estates.",
  guidance: `Name two top-level zones, one On-premises and one Cloud. Give each estate one layer with up to two parts. Give up to two transport links. Set each endpoint’s type to Gateway, Router or VPN device. Put the circuit or tunnel, provider location if known, and bandwidth in Mbps or Gbps in over. With several links, give the two normal-route gateways in path and use says to name the traffic on the normal link and the condition on the backup. Size auto turns a larger estate into a wide-slide poster of up to ${String(poster.parts)} parts, ${String(poster.frames)} frames and ${String(poster.links)} links, with one provider-location frame between the estates. Give each part a does line, give the normal route as up to ${String(poster.path)} hops in path, and write each hop's says as a verb phrase.`,
  layout: "graph",
  formOf,
  minimum: (props) =>
    formOf(props) === "poster"
      ? { w: "{sizing.zonePoster.w}", h: "{sizing.zonePoster.h}" }
      : isSingle(props)
        ? { w: "{sizing.hybridConnectivity.single.w}", h: "{sizing.hybridConnectivity.single.h}" }
        : { w: "{sizing.hybridConnectivity.minimum.w}", h: "{sizing.hybridConnectivity.minimum.h}" },
  props: {
    size: choice(sizes, "auto"),
    title: text("VPN takes over if Direct Connect fails", titleMeaning),
    elements: items(
      ["name", "layer", "type", "technology", "does"],
      elements,
      { min: 2, max: poster.parts, deferMax: true },
      ["icon"],
      "Split it across slides if there are more parts.",
    ),
    zones: items(
      ["name", "icon"],
      zones,
      { min: 0, max: poster.frames, deferMax: true },
      ["within"],
      "Name the provider location in the link's over.",
    ),
    links: items(
      ["from", "to", "over"],
      links,
      { min: 1, max: poster.links, deferMax: true },
      ["says"],
      "Split it across slides if there are more transport paths.",
    ),
    path: names(["Core router", "Transit gateway"], { min: 0, max: poster.path, deferMax: true }),
  },
  variants: [],
  advice: "Use a shorter transport label or split it across slides.",
  build: (input, kit) => {
    const { title, elements, zones, links, path } = input
    if (formOf(input) === "poster") return hybridPoster({ title, elements, zones, links, path }, kit)
    if (!fitsSlide(input)) refuse("size", "use auto or poster for a larger estate")
    const parts = connections(elements, zones, links, path, kit)
    const showIcons = kit.number("{sizing.hybridConnectivity.icons}") > 0
    const { child } = zoneLayout(
      {
        parts: showIcons ? parts : parts.map((part) => ({ ...part, icon: "" })),
        zones: showIcons ? zones : zones.map((zone) => ({ ...zone, icon: "" })),
        links,
        path,
        limits: { most: limits.estates, across: kit.number("{sizing.hybridConnectivity.parts}") },
        growth: isSingle({ elements, zones, links }) ? 1 : kit.number("{sizing.hybridConnectivity.growth}"),
        neighboursOnly: true,
        routing: "lanes",
        refuse,
      },
      kit,
    )
    return {
      type: "frame",
      name: "Hybrid connectivity",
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
        ...(title.trim() === "" ? [] : [kit.part("header", { name: "Title", text: title, size: "small" })]),
        child,
        keyOf(kit, path.length === limits.path),
      ],
    }
  },
})
