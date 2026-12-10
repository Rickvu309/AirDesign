import { BlockPropertyError, choice, counts, items, names, text, quote } from "../../../tree/index.js"
import type { Child } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import type { LegendEntry } from "../../../parts/index.js"
import { linkKey } from "../../../families/labels/index.js"
import { titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { posterFills } from "../../../families/zones/index.js"
import { failoverPoster } from "./failover-poster.js"
import { zoneLayout, type ZonePart } from "../../../families/zones/index.js"
import type { ZoneLink } from "../../../families/zones/index.js"

const limits = counts({ zones: 2, layers: 3, parts: 6, links: 8, path: 3 })
const poster = counts({ zones: 3, layers: 4, across: 3, parts: 10, links: 14, path: 4 })
const sizes = ["auto", "slide", "poster"] as const
const flat = { t: 0, r: 0, b: 0, l: 0 }
const regional = /\bregions?\b/i
const cellular = /\bcells?\b/i

type Part = ZonePart

function refuse(field: string, note: string): never {
  throw new BlockPropertyError(field, `high-availability: ${note}`)
}

const part = (name: string, layer: string, zone: string, type: string, icon: string, technology = ""): Part => ({
  name,
  layer,
  icon,
  ...(zone === "" ? {} : { zone }),
  type,
  technology,
  does: "",
})

const elements: readonly Part[] = [
  part("Checkout ALB", "Load balancing", "", "Load balancer", "aws/elb"),
  part("EC2 1a", "Auto Scaling group", "eu-west-1a", "Web server", "aws/ec2"),
  part("EC2 1b", "Auto Scaling group", "eu-west-1b", "Web server", "aws/ec2"),
  part("Old primary", "RDS Multi-AZ", "eu-west-1a", "Database", "aws/rds", "RDS"),
  part("New primary", "RDS Multi-AZ", "eu-west-1b", "Database", "aws/rds", "RDS"),
]

const links: readonly ZoneLink[] = [
  { from: "Checkout ALB", to: "EC2 1a", says: "If alive", over: "HTTP" },
  { from: "Checkout ALB", to: "EC2 1b", says: "If alive", over: "HTTP" },
  { from: "EC2 1a", to: "Old primary", over: "SQL" },
  { from: "EC2 1b", to: "New primary", over: "SQL" },
]

const zoneOf = ({ zone }: Part) => zone?.trim() ?? ""

export const lostName = (zone: string) => `${zone} (lost)`

function availability(
  elements: readonly Part[],
  zones: readonly string[],
  links: readonly ZoneLink[],
  path: readonly string[],
  lost: string,
) {
  if (zones.length < 2) refuse("zones", "give two availability zones that mirror the same parts, or use architecture")
  const region = zones.find((name) => regional.test(name))
  if (region !== undefined)
    refuse("zones", `${region} names a region: for regions failing over, use multi-region-failover`)
  const cell = zones.find((name) => cellular.test(name))
  if (cell !== undefined)
    refuse("zones", `${cell} names a cell: for failures contained by routing keys, use cell-architecture`)
  if (!zones.includes(lost))
    refuse("lost", `name the failed zone, one of ${zones.join(", ")}, so the drawing shows what survives`)
  const banded = elements.filter((part) => zoneOf(part) !== "")
  const stray = banded.find((part) => !zones.includes(zoneOf(part)))
  if (stray !== undefined)
    refuse(
      "elements",
      `${quote(stray.name)} sits in ${quote(zoneOf(stray))}, which is no zone: add it to zones, or fix its spelling`,
    )
  const roles = [...new Set(banded.map(({ layer }) => layer.trim()))]
  if (roles.length === 0) refuse("elements", "put the mirrored parts in zones, one per zone for each role")
  for (const role of roles)
    for (const zone of zones) {
      const count = banded.filter((part) => part.layer.trim() === role && zoneOf(part) === zone).length
      if (count !== 1)
        refuse(
          "elements",
          `${role} needs one part in ${zone}, not ${String(count)}: mirror each role once per zone, or use architecture`,
        )
    }
  const entries = new Set(elements.filter((part) => zoneOf(part) === "").map(({ name }) => name))
  const zoneByName = new Map(banded.map((part) => [part.name, zoneOf(part)]))
  const fronts = links.filter(({ from, to }) => entries.has(from) && zoneByName.has(to))
  const unreached = zones.find((zone) => !fronts.some(({ to }) => zoneByName.get(to) === zone))
  if (unreached !== undefined)
    refuse("links", `link a load balancer outside the zones to a replica in ${unreached}, and in every other zone`)
  if (path.length < 2 || !entries.has(path[0]!) || path.some((name) => zoneByName.get(name) === lost))
    refuse("path", `give the surviving route in path, from the load balancer through a zone other than ${lost}`)
}

type Counts = {
  readonly size: (typeof sizes)[number]
  readonly elements: readonly Part[]
  readonly zones: readonly string[]
  readonly links: readonly unknown[]
  readonly path: readonly string[]
}

const fitsSlide = ({ elements, zones, links, path }: Counts) =>
  elements.length <= limits.parts &&
  new Set(elements.map(({ layer }) => layer.trim())).size <= limits.layers &&
  zones.length <= limits.zones &&
  links.length <= limits.links &&
  path.length <= limits.path

function formOf(input: Counts) {
  if (input.size === "poster") return "poster"
  return input.size === "auto" && !fitsSlide(input) ? "poster" : undefined
}

function keyOf(kit: Kit): Child {
  const entries: LegendEntry[] = [
    { part: "arrow", words: linkKey("Link: when", "protocol") },
    { part: "swatch", props: { mark: "path" }, words: "Surviving route" },
    { part: "swatch", props: { mark: "group" }, words: "Region, zone or group" },
  ]
  return kit.part("legend", { name: "Key", entries, sampleSize: "diagram" }, { sizing: { w: "hug", h: "hug" } })
}

export const highAvailability = defineBlock({
  name: "high-availability",
  evidence: ["Components and the calls between them"],
  family: "architecture-diagrams",
  checkLines: true,
  purpose: "Show how one region keeps serving after it loses an availability zone.",
  guidance: [
    "Use `architecture` for fewer than two mirrored zones, `multi-region-failover` when regions fail over, and `cell-architecture` when routing keys contain a failure.",
    `Name the region and two availability zones. Give each tier a layer named after its serving group, such as a web Auto Scaling group, with one part per zone and that zone in \`zone\`; its frame spans the zones. Put the load balancer in the first layer with no zone, linked to a replica in each zone, and say in its links how health checks route traffic. Name the failed zone in \`lost\` and give the surviving route in \`path\`, from the load balancer. Let the title say how health checks move traffic. Up to ${String(limits.layers)} layers and ${String(limits.parts)} parts on a slide. Size auto moves a larger system to a wide-slide poster of up to ${String(poster.zones)} zones, ${String(poster.layers)} layers and ${String(poster.parts)} parts; give each part a does line and write the says of the surviving-route links as verb phrases.`,
  ].join("\n\n"),
  layout: "graph",
  formOf,
  fill: (props, kit) => (formOf(props) === "poster" ? posterFills(kit) : []),
  minimum: (props) =>
    formOf(props) === "poster"
      ? { w: "{sizing.zonePoster.w}", h: "{sizing.zonePoster.h}" }
      : { w: "{sizing.highAvailability.minimum.w}", h: "{sizing.highAvailability.minimum.h}" },
  props: {
    size: choice(sizes, "auto"),
    title: text("Health checks keep checkout serving when eu-west-1a fails", titleMeaning),
    region: text("AWS Region eu-west-1 (Ireland)"),
    elements: items(
      ["name", "layer", "type", "technology", "does"],
      elements,
      { min: 3, max: poster.parts, deferMax: true },
      ["zone", "icon"],
      "Split it across slides if there are more parts.",
    ),
    zones: names(["eu-west-1a", "eu-west-1b"], { min: 2, max: poster.zones, deferMax: true }),
    lost: text("eu-west-1a"),
    links: items(["from", "to", "over"], links, { min: 2, max: poster.links, deferMax: true }, ["says"]),
    path: names(["Checkout ALB", "EC2 1b", "New primary"], { min: 2, max: poster.path, deferMax: true }),
  },
  variants: [],
  spacing: { "gap.group": "{space.100}" },
  advice: "Use shorter link labels, fewer parts, or split it across slides.",
  build: (input, kit) => {
    const { title, region, elements, zones: raw, lost, links, path } = input
    const zones = raw.map((zone) => zone.trim())
    const failed = lost.trim()
    const onPoster = formOf(input) === "poster"
    if (!onPoster && !fitsSlide({ ...input, zones })) refuse("size", "use auto or poster for a larger system")
    availability(elements, zones, links, path, failed)
    const drawn = (zone: string) => (zone === failed ? lostName(zone) : zone)
    if (onPoster) {
      const layers = new Set(elements.map(({ layer }) => layer.trim())).size
      const cut = (field: string, note: string) =>
        refuse(
          field,
          `${note}. To fit it, split it into two diagrams, one per group of tiers, and repeat the load balancer in both`,
        )
      if (zones.length > poster.zones) cut("zones", `the poster takes up to ${String(poster.zones)} zones`)
      if (layers > poster.layers) cut("elements", `the poster takes up to ${String(poster.layers)} layers`)
      if (elements.length > poster.parts) cut("elements", `the poster takes up to ${String(poster.parts)} parts`)
      if (links.length > poster.links) cut("links", `the poster takes up to ${String(poster.links)} links`)
      return failoverPoster(
        {
          name: "High availability poster",
          title,
          note: "",
          region: `${region.trim()}: normally ${zones.length === 2 ? "both" : "all"} zones serve traffic`,
          group: elements.find((part) => zoneOf(part) !== "")!.layer.trim(),
          parts: elements.map((part) => (zoneOf(part) === "" ? part : { ...part, zone: drawn(zoneOf(part)) })),
          bands: zones.map(drawn),
          links,
          path,
          limits: poster,
          frame: "Dashed frame: region or availability zone",
          route: "Numbered step on the surviving route, as in Steps",
          job: "Serves checkout",
          split: "split it into two diagrams, one per group of tiers, and repeat the load balancer in both",
          snug: true,
          traced: {
            route: "Surviving route",
            faded: elements.filter((part) => zoneOf(part) === failed).map(({ name }) => name),
          },
        },
        refuse,
        kit,
      )
    }
    const inset = kit.number("{part.boundary.zone.inset}")
    const inner: Kit = {
      ...kit,
      number: (reference) =>
        reference === "{layout.region.body.w}" ? kit.number(reference) - 2 * inset : kit.number(reference),
    }
    const parts = elements.map((part) => (zoneOf(part) === "" ? part : { ...part, zone: drawn(zoneOf(part)) }))
    const group = elements.find((part) => zoneOf(part) !== "")!.layer.trim()
    const { child } = zoneLayout(
      {
        parts,
        zones: [...zones.map((zone) => ({ name: drawn(zone), icon: "" })), { name: group, icon: "" }],
        links,
        path,
        limits: { most: limits.layers, across: limits.zones },
        growth: kit.number("{sizing.highAvailability.growth}"),
        neighboursOnly: true,
        routing: "lanes",
        refuse,
      },
      inner,
    )
    return {
      type: "frame",
      name: "High availability",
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
        layout: { mode: "column", gap: kit.space("{gap.group}"), padding: flat, align: "center-center" },
      },
      children: [
        ...(title.trim() === "" ? [] : [kit.part("header", { name: "Title", text: title, size: "small" })]),
        kit.part(
          "boundary",
          {
            name: `${region.trim()}: normally ${zones.length === 2 ? "both" : "all"} zones serve traffic`,
            outline: "zone",
            icon: "",
          },
          { sizing: { w: "hug", h: "hug" }, children: [child] },
        ),
        keyOf(kit),
      ],
    }
  },
})
