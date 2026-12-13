import { BlockPropertyError, choice, counts, items, names, text, quote } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { posterFills } from "../../../families/zones/index.js"
import { type FailoverSizes } from "./failover-marks.js"
import { failoverRows } from "./failover-rows.js"
import { checkLinks, layersOf, ranksOf, type ZonePart } from "../../../families/zones/index.js"
import { checkPath } from "../../../families/zones/index.js"
import type { ZoneLink } from "../../../families/zones/index.js"

const limits = counts({ layers: 3, across: 2, parts: 6, links: 8, path: 3 })
const poster = counts({ layers: 4, across: 4, parts: 10, links: 14, path: 4 })
const sizes = ["auto", "slide", "poster"] as const
const flat = { t: 0, r: 0, b: 0, l: 0 }
const duration = /^\s*(?:<\s*)?\d+(?:\.\d+)?\s*(?:ms|s|sec|seconds?|min|minutes?|h|hours?)\s*$/i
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
  { from: "Front Door", to: "Shop West", says: "Routes to West", over: "HTTPS" },
  { from: "Shop East", to: "Azure SQL East", over: "SQL" },
  { from: "Shop West", to: "Azure SQL West", over: "SQL" },
  { from: "Azure SQL East", to: "Azure SQL West", says: "Copies writes with a delay", over: "Before failover" },
]

const zoneOf = ({ zone }: Part) => zone?.trim() ?? ""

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
    refuse(
      "elements",
      `${quote(stray.name)} sits in ${quote(zoneOf(stray))}: put each regional part in ${quote(primary)} or ${quote(standby)}`,
    )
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

type Counts = {
  readonly size: (typeof sizes)[number]
  readonly elements: readonly Part[]
  readonly links: readonly unknown[]
  readonly path: readonly string[]
}

const fitsSlide = ({ elements, links, path }: Counts) =>
  elements.length <= limits.parts &&
  new Set(elements.map(({ layer }) => layer.trim())).size <= limits.layers &&
  links.length <= limits.links &&
  path.length <= limits.path

function formOf(input: Counts) {
  if (input.size === "poster") return "poster"
  return input.size === "auto" && !fitsSlide(input) ? "poster" : undefined
}

function sizesOf(kit: Kit): FailoverSizes {
  return {
    tile: kit.number("{sizing.multiRegionFailover.tile}"),
    tileMost: kit.number("{sizing.multiRegionFailover.tile.most}"),
    tileMid: kit.number("{sizing.multiRegionFailover.tile.mid}"),
    tileLeast: kit.number("{sizing.multiRegionFailover.tile.least}"),
    posterTile: kit.number("{sizing.multiRegionFailover.poster.tile}"),
    textGap: kit.number("{sizing.multiRegionFailover.textGap}"),
    textMost: kit.number("{sizing.multiRegionFailover.textMost}"),
    textSteps: [
      kit.number("{sizing.multiRegionFailover.textStep.1}"),
      kit.number("{sizing.multiRegionFailover.textStep.2}"),
      kit.number("{sizing.multiRegionFailover.textStep.3}"),
      kit.number("{sizing.multiRegionFailover.textStep.4}"),
    ],
    slack: kit.number("{sizing.multiRegionFailover.slack}"),
    share: kit.number("{sizing.multiRegionFailover.share}"),
    head: kit.number("{sizing.multiRegionFailover.head}"),
    symbol: kit.number("{sizing.multiRegionFailover.symbol}"),
    symbolWeight: kit.number("{stroke.icon}"),
    outline: kit.number("{sizing.multiRegionFailover.outline}"),
    lostOutline: kit.number("{sizing.multiRegionFailover.outline.lost}"),
    outlineWeight: kit.number("{stroke.thin}"),
    failed: kit.number("{sizing.multiRegionFailover.failed}"),
    statusInset: kit.number("{sizing.multiRegionFailover.status.inset}"),
    statusGap: kit.number("{sizing.multiRegionFailover.status.gap}"),
    clear: kit.number("{sizing.multiRegionFailover.clear}"),
    pad: kit.number("{sizing.multiRegionFailover.pad}"),
    tab: kit.number("{sizing.multiRegionFailover.tab}"),
    status: kit.number("{sizing.multiRegionFailover.status}"),
    regionGap: kit.number("{sizing.multiRegionFailover.regionGap}"),
    ordinary: kit.number("{stroke.regular}"),
    lit: kit.number("{sizing.multiRegionFailover.lit}"),
    end: kit.number("{sizing.multiRegionFailover.end}"),
  }
}

export const multiRegionFailover = defineBlock({
  name: "multi-region-failover",
  evidence: ["Components and the calls between them"],
  family: "architecture-diagrams",
  checkLines: true,
  fitWidth: true,
  fitHeight: true,
  purpose: "Show how traffic fails over from a primary region to a standby region.",
  guidance: [
    "Use `high-availability` for zones in one region and `architecture` for regions with no failover case.",
    `Name the active region in \`primary\` and the passive one in \`standby\`. Give each tier a layer, with one part per region and that region in \`zone\`. Put the global traffic switch, such as Front Door, Route 53 or Cloud DNS, in the first layer with no zone, linked to both regions. Link the primary store to the standby store to show replication. Give the failover route in \`path\`, the \`trigger\` that starts it as a short noun phrase, and \`rto\` and \`rpo\` as durations with units. Up to ${String(limits.layers)} layers and ${String(limits.parts)} parts on a slide. Size auto moves a larger system to a wide-slide poster of up to ${String(poster.layers)} layers and ${String(poster.parts)} parts; give each part a does line and write the says of the failover-route links as verb phrases.`,
  ].join("\n\n"),
  layout: "graph",
  formOf,
  fill: (props, kit) => (formOf(props) === "poster" ? posterFills(kit) : []),
  minimum: (props) =>
    formOf(props) === "poster"
      ? { w: "{sizing.zonePoster.w}", h: "{sizing.rowsPoster.h}" }
      : { w: "{sizing.multiRegionFailover.minimum.w}", h: "{sizing.multiRegionFailover.minimum.h}" },
  props: {
    size: choice(sizes, "auto"),
    title: text("Shop traffic moves to West US 2 when East US 2 fails", titleMeaning),
    primary: text("East US 2"),
    standby: text("West US 2"),
    elements: items(
      ["name", "layer", "type", "technology", "does"],
      elements,
      { min: 3, max: poster.parts, deferMax: true },
      ["zone", "icon"],
      "Split it across slides if there are more parts.",
    ),
    links: items(["from", "to", "over"], links, { min: 3, max: poster.links, deferMax: true }, ["says"]),
    path: names(["Front Door", "Shop West", "Azure SQL West"], { min: 2, max: poster.path, deferMax: true }),
    trigger: text("3 failed probes"),
    rto: text("5 min"),
    rpo: text("5 s"),
  },
  variants: [],
  advice: "Use shorter link labels, fewer parts, or split it across slides.",
  build: (input, kit, _form, roomW, roomH) => {
    const { title, primary, standby, elements, links, path, trigger, rto, rpo } = input
    const regions = [primary.trim(), standby.trim()] as const
    const onPoster = formOf(input) === "poster"
    if (!onPoster && !fitsSlide(input)) refuse("size", "use auto or poster for a larger system")
    failover(elements, regions, links, path, { trigger, rto, rpo })
    if (onPoster) {
      if (kit.number("{layout.slide.w}") < kit.number("{sizing.zonePoster.w}"))
        refuse("size", "the poster needs a wide slide (16:9). Switch the deck to wide, or use size slide and split it")
      const layers = new Set(elements.map(({ layer }) => layer.trim())).size
      const cut = (field: string, note: string) =>
        refuse(
          field,
          `${note}. To fit it, split it into two diagrams, one per group of tiers, and repeat the traffic switch in both`,
        )
      if (layers > poster.layers) cut("elements", `the poster takes up to ${String(poster.layers)} layers`)
      if (elements.length > poster.parts) cut("elements", `the poster takes up to ${String(poster.parts)} parts`)
      if (links.length > poster.links) cut("links", `the poster takes up to ${String(poster.links)} links`)
      const empty = elements.find(({ does }) => does.trim() === "")
      if (empty !== undefined)
        refuse("elements", `give ${quote(empty.name)} a does line, such as "Serves shop traffic": poster cards show it`)
      const unsaid = links.find(
        ({ from, to, says = "" }) =>
          path.some((name, at) => name === to && path[at - 1] === from) && says.trim() === "",
      )
      if (unsaid !== undefined)
        refuse(
          "links",
          `use says to name what ${unsaid.from} to ${unsaid.to} does, as a verb phrase such as "Sends traffic to the healthy side"`,
        )
    }
    const layers = layersOf(
      elements,
      { most: onPoster ? poster.layers : limits.layers, across: onPoster ? poster.across : limits.across },
      refuse,
    )
    const across = (region: string, layer: string) =>
      elements.filter((part) => zoneOf(part) === region && part.layer.trim() === layer).map(({ name }) => name)
    const next = new Map(
      layers.flatMap((layer) =>
        across(regions[0], layer).flatMap((name, at) => {
          const twin = across(regions[1], layer)[at]
          return twin === undefined ? [] : [[name, twin] as const]
        }),
      ),
    )
    checkLinks(links, ranksOf(elements, layers), { zoned: true, neighboursOnly: true, next, refuse })
    checkPath(path, links, refuse)
    const objectives = `Recovery time objective (RTO) ${rto.trim()}, recovery point objective (RPO) ${rpo.trim()}`
    const w = onPoster
      ? kit.number("{sizing.zonePoster.w}")
      : Math.max(roomW ?? kit.number("{layout.region.body.w}"), kit.number("{sizing.multiRegionFailover.minimum.w}"))
    const h = onPoster
      ? kit.number("{sizing.rowsPoster.h}")
      : Math.max(roomH ?? kit.number("{layout.region.body.h}"), kit.number("{sizing.multiRegionFailover.minimum.h}"))
    const heading =
      (title.trim() === "" ? 0 : kit.labelSize(`**${title.trim()}**`, "body", w).h + kit.number("{gap.related}")) +
      kit.labelSize(objectives, "caption", w).h
    const child = failoverRows(
      {
        parts: elements,
        regions,
        status: [
          [`${regions[0]} primary offline after ${trigger.trim()}`, `${regions[0]} primary offline`],
          [
            `${regions[1]} passive standby now serving traffic`,
            `${regions[1]} passive standby now serving`,
            `${regions[1]} passive standby`,
          ],
        ],
        links,
        path,
        room: { w, h: Math.floor(h - heading - kit.number("{gap.group}")) },
        prefer: onPoster ? ["below", "beside"] : ["beside", "below"],
        sizes: sizesOf(kit),
        refuse,
      },
      kit,
    )
    return {
      type: "frame",
      name: "Multi-region failover",
      props: {
        box: {
          x: 0,
          y: 0,
          w,
          h,
          rotation: 0,
          flipH: false,
          flipV: false,
        },
        sizing: { w: "fixed", h: "fixed" },
        layout: { mode: "column", gap: "{gap.group}", padding: flat, align: "center-left" },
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
      ],
    }
  },
})
