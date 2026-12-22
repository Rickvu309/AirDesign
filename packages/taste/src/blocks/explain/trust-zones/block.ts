import { pastMost, BlockPropertyError, counts, items, text, quote, names, advise } from "../../../tree/index.js"
import { titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { zoneLayout, zoneFills } from "../../../families/zones/index.js"
import type { ZoneLink } from "../../../families/zones/index.js"

const limits = counts({ zones: 4, standardZones: 3, across: 2, parts: 8, links: 8 })
const flat = { t: 0, r: 0, b: 0, l: 0 }
const gate =
  /\b(?:firewall|web application firewall|WAF|gateway|private endpoint|proxy|bastion|load balancer|front door)\b/i
const threats =
  /\b(?:STRIDE|threats?|spoofing|tampering|repudiation|information disclosure|denial of service|elevation of privilege)\b/i

type Element = {
  readonly name: string
  readonly zone: string
  readonly type: string
  readonly technology: string
  readonly does: string
  readonly icon?: string
}
type Ranked = { readonly name: string; readonly rank: string }

function refuse(field: string, note: string): never {
  throw new BlockPropertyError(field, `trust-zones: ${note}`)
}

const element = (name: string, zone: string, type: string, icon: string, does = ""): Element => ({
  name,
  zone,
  type,
  technology: "",
  does,
  icon,
})

const zones: readonly Ranked[] = [
  { name: "Internet", rank: "untrusted" },
  { name: "Edge", rank: "low trust" },
  { name: "Data", rank: "high trust" },
]

const elements: readonly Element[] = [
  element("Customers", "Internet", "Web browser", "users"),
  element("Application Gateway", "Edge", "Firewall", "azure/application-gateway", "Allows HTTPS in"),
  element("Azure Virtual Machines", "Edge", "Web servers", "azure/virtual-machines"),
  element("Azure Private Link", "Data", "Private endpoint", "plug", "Allows SQL in"),
  element("Azure SQL", "Data", "Database", "azure/sql-database"),
]

const links: readonly ZoneLink[] = [
  { from: "Customers", to: "Application Gateway", over: "HTTPS" },
  { from: "Application Gateway", to: "Azure Virtual Machines", over: "HTTPS" },
  { from: "Azure Virtual Machines", to: "Azure Private Link", over: "SQL" },
  { from: "Azure Private Link", to: "Azure SQL", over: "SQL" },
]

const sampleRoute = ["Customers", "Application Gateway", "Azure Virtual Machines", "Azure Private Link", "Azure SQL"]

export const zoneName = ({ name, rank }: Ranked) => `${name.trim()} (${rank.trim()})`

function policy(
  ranked: readonly Ranked[],
  elements: readonly Element[],
  links: readonly ZoneLink[],
  denied: string,
): void {
  const words = [
    ...ranked.flatMap(({ name, rank }) => [name, rank]),
    ...elements.flatMap(({ name, type, technology, does }) => [name, type, technology, does]),
    ...links.flatMap(({ says = "", over }) => [says, over]),
  ]
  if (words.some((each) => threats.test(each)))
    advise(
      "elements",
      "block-form",
      "threats and mitigations read better in a threat-model block. Keep this one to zones, gates and policy.",
    )
  const named = ranked.map(({ name }) => name.trim())
  const unranked = ranked.find(({ name, rank }) => name.trim() === "" || rank.trim() === "")
  if (unranked !== undefined)
    refuse(
      "zones",
      "give every zone a name and a trust rank, such as untrusted for Internet; for zones without a rank, use architecture",
    )
  const zoneOf = new Map(elements.map(({ name, zone }) => [name.trim(), zone.trim()]))
  const stray = elements.find(({ zone }) => !named.includes(zone.trim()))
  if (stray !== undefined)
    refuse(
      "elements",
      `${quote(stray.name)} sits in ${quote(stray.zone)}, which is no zone: add it to zones, or fix its spelling`,
    )
  const empty = named.find((zone) => !elements.some((each) => each.zone.trim() === zone))
  if (empty !== undefined)
    refuse("zones", `${quote(empty)} holds no part: put its gate or a part in it, or drop the zone`)
  const byName = new Map(elements.map((each) => [each.name.trim(), each]))
  const crossings = links.filter(({ from, to }) => zoneOf.get(from) !== zoneOf.get(to))
  if (crossings.length === 0) refuse("links", "link parts across at least one zone boundary, through a gate")
  for (const { from, to } of crossings) {
    const ends = [byName.get(to), byName.get(from)]
    const control = ends.find((each) => each !== undefined && gate.test(each.type))
    if (control === undefined)
      refuse(
        "links",
        `${from} to ${to} crosses into ${zoneOf.get(to) ?? to} with no gate: set the type of the part at the boundary to its control, such as Firewall, Web application firewall or Private endpoint; for zones without controls, use architecture`,
      )
    if (control.does.trim() === "")
      refuse(
        "elements",
        `${quote(control.name)} guards a crossing: say in its does what it allows, such as "Allows HTTPS from the internet"`,
      )
    if (control.does.trim().split(/\s+/).length < 2)
      advise(
        "elements",
        "block-form",
        `${quote(control.name)} guards a crossing in one word. Say what it allows, such as "Allows HTTPS from the internet".`,
      )
  }
  if (denied.trim() === "")
    refuse(
      "denied",
      'say once what happens to all other traffic, such as "Everything else is denied in both directions"',
    )
  if (denied.trim().split(/\s+/).length < 2)
    advise(
      "denied",
      "block-form",
      'one word leaves the rule unclear. Say what happens to all other traffic, such as "Everything else is denied in both directions".',
    )
}

export const trustZones = defineBlock({
  name: "trust-zones",
  evidence: ["Zones ranked by trust and the control at each boundary"],
  family: "architecture-diagrams",
  checkLines: true,
  purpose: "Show zones ranked by trust and the gate and policy at each crossing.",
  guidance: [
    "Use `threat-model` for STRIDE threats and mitigations and `architecture` for zones without a trust rank or controls.",
    `List the zones in \`zones\` from least to most trusted, each with its \`rank\`, such as untrusted for Internet, low trust for Edge and high trust for Data. Put each part in its zone, the gate first. Set each gate's type to its control, such as Web application firewall, Firewall or Private endpoint, and say in its \`does\` what it allows, such as "Allows HTTPS from the internet". Link each crossing to the gate, with the protocol in \`over\`. Say once in \`denied\` what happens to all other traffic. Up to ${String(limits.zones)} zones on a wide slide and ${String(limits.standardZones)} on a 4:3 slide, with up to ${String(limits.across)} parts each; split it beyond that. Name the parts of a route to light in \`path\`, in calling order; without it the block lights each link that crosses into a more trusted zone and the gate it reaches, and \`path: []\` lights none.`,
  ].join("\n\n"),
  layout: "graph",
  fill: (props, kit) => zoneFills(kit, props),
  minimum: (props) =>
    props.zones.length > limits.standardZones
      ? { w: "{sizing.trustZones.four.w}", h: "{sizing.trustZones.minimum.h}" }
      : { w: "{sizing.trustZones.minimum.w}", h: "{sizing.trustZones.minimum.h}" },
  props: {
    path: names(sampleRoute, { min: 0, max: limits.parts, deferMax: true }),
    title: text("Only HTTPS and SQL cross into more trusted zones", titleMeaning),
    zones: items(
      ["name", "rank"],
      zones,
      { min: 2, max: limits.zones, deferMax: true },
      [],
      "Split it across slides if there are more zones.",
    ),
    elements: items(
      ["name", "zone", "type", "technology", "does"],
      elements,
      { min: 2, max: limits.parts, deferMax: true },
      ["icon"],
      "Split it across slides if there are more parts.",
    ),
    links: items(["from", "to", "over"], links, { min: 1, max: limits.links, deferMax: true }, ["says"]),
    denied: text("Everything else is denied in both directions"),
  },
  variants: [],
  advice: "Use shorter names, fewer zones, or split it across slides.",
  build: ({ title, zones: ranked, elements, links, denied, path }, kit) => {
    const told = { reads: "a slide", fix: "Split it across slides." }
    pastMost("elements", elements.length, limits.parts, { things: "parts", ...told })
    pastMost("links", links.length, limits.links, { things: "links", ...told })
    policy(ranked, elements, links, denied)
    const drawn = new Map(ranked.map((zone) => [zone.name.trim(), zoneName(zone)]))
    const parts = elements.map(({ zone, ...part }) => ({ ...part, layer: drawn.get(zone.trim())! }))
    const sample = path.length === sampleRoute.length && path.every((name, at) => name === sampleRoute[at])
    const zoneOf = new Map(elements.map(({ name, zone }) => [name.trim(), zone.trim()]))
    const crossings = sample ? links.filter(({ from, to }) => zoneOf.get(from.trim()) !== zoneOf.get(to.trim())) : []
    const { child } = zoneLayout(
      {
        parts,
        zones: ranked.map((zone) => ({ name: zoneName(zone), icon: "" })),
        links,
        limits: { most: limits.zones, across: limits.across, advised: true },
        growth: kit.number("{sizing.trustZones.growth}"),
        neighboursOnly: true,
        routing: "lanes",
        plainLabels: true,
        ...(sample
          ? { hops: crossings, shaded: crossings.map(({ to }) => to.trim()) }
          : { route: { given: path, sample: sampleRoute } }),
        fields: true,
        refuse,
      },
      kit,
    )
    return {
      type: "frame",
      name: "Trust zones",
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
              {
                name: "Default policy",
                text: `Zones run from least to most trusted. ${denied.trim().replace(/\.$/, "")}.`,
                size: "caption",
              },
              { sizing: { w: "fill", h: "hug" } },
            ),
          ],
        },
        child,
      ],
    }
  },
})
