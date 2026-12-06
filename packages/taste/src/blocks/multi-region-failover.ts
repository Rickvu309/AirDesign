import { BlockPropertyError, counts, items, names, text } from "../block-props.js"
import type { Child } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import type { LegendEntry } from "../parts/legend.js"
import { linkKey, type CardText } from "./card-labels.js"
import { titleMeaning } from "./chart.js"
import { defineBlock } from "./define-block.js"
import { zoneLayout, type ZonePart } from "./zone-layout.js"
import type { ZoneLink } from "./zone-links.js"

const limits = counts({ layers: 3, parts: 6, links: 8, path: 3 })
const flat = { t: 0, r: 0, b: 0, l: 0 }
const duration = /^\s*(?:<\s*)?\d+(?:\.\d+)?\s*(?:ms|s|sec|seconds?|min|minutes?|h|hours?)\s*$/i
const cards: CardText = "labelled"
const availabilityZone = /\b(?:availability zones?|AZs?)\b|\d[a-f]$/i

type Part = ZonePart

function refuse(field: string, note: string): never {
  throw new BlockPropertyError(field, `multi-region-failover: ${note}`)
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
  part("Front Door", "Global routing", "", "Load balancer", "azure/front-door"),
  part("Shop East", "Web tier", "East US 2", "Kubernetes", "azure/aks"),
  part("Shop West", "Web tier", "West US 2", "Kubernetes", "azure/aks"),
  part("Azure SQL East", "Data tier", "East US 2", "Database", "azure/sql-database"),
  part("Azure SQL West", "Data tier", "West US 2", "Database", "azure/sql-database"),
]

const links: readonly ZoneLink[] = [
  { from: "Front Door", to: "Shop East", says: "Shop traffic", over: "HTTPS" },
  { from: "Front Door", to: "Shop West", says: "On failover", over: "HTTPS" },
  { from: "Shop East", to: "Azure SQL East", over: "SQL" },
  { from: "Shop West", to: "Azure SQL West", over: "SQL" },
  { from: "Azure SQL East", to: "Azure SQL West", says: "Copies writes", over: "delayed" },
]

const zoneOf = ({ zone }: Part) => zone?.trim() ?? ""

export const regionName = (region: string, trigger: string | undefined) =>
  trigger === undefined ? `${region} · passive standby` : `${region} · active until ${trigger}`

function failover(
  elements: readonly Part[],
  regions: readonly [string, string],
  links: readonly ZoneLink[],
  path: readonly string[],
  { trigger, rto, rpo }: { readonly trigger: string; readonly rto: string; readonly rpo: string },
) {
  const [primary, standby] = regions
  if (primary === "" || standby === "" || primary === standby)
    refuse("primary", "name two different regions in primary and standby")
  const zonal = regions.find((name) => availabilityZone.test(name))
  if (zonal !== undefined)
    refuse("primary", `${zonal} names an availability zone: for zones in one region, use high-availability`)
  const stray = elements.find((part) => zoneOf(part) !== "" && !regions.includes(zoneOf(part)))
  if (stray !== undefined)
    refuse("elements", `${stray.name} sits in ${zoneOf(stray)}: put each regional part in ${primary} or ${standby}`)
  const regionOf = new Map(
    elements.flatMap((part) => (zoneOf(part) === "" ? [] : [[part.name, zoneOf(part)] as const])),
  )
  const switches = new Set(elements.filter((part) => zoneOf(part) === "").map(({ name }) => name))
  for (const region of regions)
    if (!links.some(({ from, to }) => switches.has(from) && regionOf.get(to) === region))
      refuse("links", `link a global traffic switch outside the regions to a part in ${region}`)
  const copy = links.find(({ from, to }) => regionOf.get(from) === primary && regionOf.get(to) === standby)
  if (copy === undefined)
    refuse("links", `add the replication link from the primary store in ${primary} to the standby store in ${standby}`)
  if (links.some(({ from, to }) => regionOf.get(from) === standby && regionOf.get(to) === primary))
    refuse("links", `replicate from ${primary} to ${standby} only, so the direction is clear`)
  if (path.length < 2 || !switches.has(path[0]!) || path.some((name) => regionOf.get(name) === primary))
    refuse("path", `give the failover route in path, from the traffic switch through ${standby}`)
  if (trigger.trim() === "")
    refuse("trigger", "say what starts the failover as a short noun phrase, such as 3 failed health probes")
  if (!duration.test(rto)) refuse("rto", "give the recovery time objective as a duration with units, such as 5 min")
  if (!duration.test(rpo)) refuse("rpo", "give the recovery point objective as a duration with units, such as 5 s")
}

function keyOf(kit: Kit): Child {
  const entries: LegendEntry[] = [
    { part: "arrow", words: linkKey("Link: when", "protocol or delay", cards) },
    { part: "text", key: "Normal route", words: "Plain card: normal route" },
    { part: "swatch", props: { mark: "path" }, words: "Failover route" },
    { part: "swatch", props: { mark: "group" }, words: "Region" },
  ]
  return kit.part("legend", { name: "Key", entries, sampleSize: "diagram" }, { sizing: { w: "hug", h: "hug" } })
}

export const multiRegionFailover = defineBlock({
  name: "multi-region-failover",
  need: "explain",
  family: "architecture-diagrams",
  checkLines: true,
  cards,
  purpose: "Show how traffic fails over from a primary region to a standby region.",
  guidance: [
    "Use `high-availability` for zones in one region and `architecture` for regions with no failover case.",
    `Name the active region in \`primary\` and the passive one in \`standby\`. Give each tier a layer, with one part per region and that region in \`zone\`. Put the global traffic switch, such as Front Door, Route 53 or Cloud DNS, in the first layer with no zone, linked to both regions. Link the primary store to the standby store to show replication. Give the failover route in \`path\`, the \`trigger\` that starts it as a short noun phrase, and \`rto\` and \`rpo\` as durations with units. Up to ${String(limits.layers)} layers and ${String(limits.parts)} parts; split it beyond that.`,
  ].join("\n\n"),
  layout: "graph",
  minimum: { w: "{sizing.multiRegionFailover.minimum.w}", h: "{sizing.multiRegionFailover.minimum.h}" },
  props: {
    title: text("Shop traffic moves to West US 2 when East US 2 fails", titleMeaning),
    primary: text("East US 2"),
    standby: text("West US 2"),
    elements: items(
      ["name", "layer", "type", "technology", "does"],
      elements,
      { min: 3, max: limits.parts },
      ["zone", "icon"],
      "Split it across slides if there are more parts.",
    ),
    links: items(["from", "to", "over"], links, { min: 3, max: limits.links }, ["says"]),
    path: names(["Front Door", "Shop West", "Azure SQL West"], { min: 2, max: limits.path }),
    trigger: text("3 failed probes"),
    rto: text("5 min"),
    rpo: text("5 s"),
  },
  variants: [],
  advice: "Use shorter link labels, fewer parts, or split it across slides.",
  build: ({ title, primary, standby, elements, links, path, trigger, rto, rpo }, kit) => {
    const regions = [primary.trim(), standby.trim()] as const
    failover(elements, regions, links, path, { trigger, rto, rpo })
    const drawn = (zone: string) => regionName(zone, zone === regions[0] ? trigger.trim() : undefined)
    const { child } = zoneLayout(
      {
        parts: elements.map((part) => (zoneOf(part) === "" ? part : { ...part, zone: drawn(zoneOf(part)) })),
        zones: regions.map((region) => ({ name: drawn(region), icon: "" })),
        links,
        path,
        limits: { most: limits.layers, across: 2 },
        growth: kit.number("{sizing.multiRegionFailover.growth}"),
        neighboursOnly: true,
        routing: "lanes",
        cards,
        refuse,
      },
      kit,
    )
    const objectives = `Recovery time objective (RTO) ${rto.trim()} · Recovery point objective (RPO) ${rpo.trim()}`
    return {
      type: "frame",
      name: "Multi-region failover",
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
              { name: "Objectives", text: objectives, size: "caption" },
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
