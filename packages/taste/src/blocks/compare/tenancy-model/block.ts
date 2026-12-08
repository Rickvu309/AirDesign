import { BlockPropertyError, counts, type Item, items, text } from "../../../block-props.js"
import type { Child } from "../../../block-tree.js"
import type { Kit } from "../../../parts/define-part.js"
import type { LegendEntry } from "../../../parts/legend.js"
import { titleMeaning } from "../../../families/charts/chart.js"
import { defineBlock } from "../../../families/kit/define-block.js"
import { zoneLayout, type ZonePart } from "../../../families/zones/zone-layout.js"
import type { ZoneLink } from "../../../families/zones/zone-links.js"

const limits = counts({ layers: 3, parts: 9, across: 3, links: 8 })
const flat = { t: 0, r: 0, b: 0, l: 0 }
const cellular = /\bcells?\b/i
const duties = /\b(?:shared responsibility|provider duties|customer duties|responsibilit(?:y|ies))\b/i

type Resource = Item<"name" | "layer" | "type" | "technology", "tenants" | "icon" | "does">

function refuse(field: string, note: string): never {
  throw new BlockPropertyError(field, `tenancy-model: ${note}`)
}

const resource = (
  name: string,
  layer: string,
  type: string,
  technology: string,
  tenants: string,
  icon = "",
  does = "",
): Resource => ({
  name,
  layer,
  type,
  technology,
  ...(tenants === "" ? {} : { tenants }),
  ...(icon === "" ? {} : { icon }),
  does,
})

const elements: readonly Resource[] = [
  resource("Acme", "Tenants", "Tenant", "", "", "", "Standard plan"),
  resource("Birch", "Tenants", "Tenant", "", "", "", "Standard plan"),
  resource("Cobalt", "Tenants", "Tenant", "", "", "", "Premium plan"),
  resource("Shop app", "App tier", "Containers", "", "Acme, Birch, Cobalt", "aws/fargate"),
  resource("Shared orders", "Storage tier", "Database", "Aurora", "Acme, Birch", "aws/aurora"),
  resource("Cobalt orders", "Storage tier", "Database", "Aurora", "Cobalt", "aws/aurora"),
]

const links: readonly ZoneLink[] = [
  { from: "Acme", to: "Shop app", over: "HTTPS" },
  { from: "Birch", to: "Shop app", over: "HTTPS" },
  { from: "Cobalt", to: "Shop app", over: "HTTPS" },
  { from: "Shop app", to: "Shared orders", over: "PostgreSQL" },
  { from: "Shop app", to: "Cobalt orders", over: "PostgreSQL" },
]

const listed = (tenants = "") =>
  tenants
    .split(/,|\band\b/)
    .map((name) => name.trim())
    .filter((name) => name !== "")

export type Tenancy = { readonly parts: readonly ZonePart[]; readonly pools: readonly string[] }

export function tenancyOf(elements: readonly Resource[]): Tenancy {
  const words = elements.flatMap(({ name, layer, type, technology }) => [name, layer, type, technology])
  const cell = words.find((word) => cellular.test(word))
  if (cell !== undefined)
    refuse("elements", `${cell} names a cell: for failures routed into cells, use cell-architecture`)
  const duty = words.find((word) => duties.test(word))
  if (duty !== undefined)
    refuse("elements", `${duty} names duties: for provider versus customer duties, use shared-responsibility`)
  const layers = [...new Set(elements.map(({ layer }) => layer.trim()))]
  const [first = "", ...tiers] = layers
  const tenants = elements.filter(({ layer }) => layer.trim() === first).map(({ name }) => name.trim())
  if (tenants.length < 2) refuse("elements", `name two tenants or more in the first layer, ${first}`)
  const marked = elements.find(({ layer, tenants: owners = "" }) => layer.trim() === first && owners.trim() !== "")
  if (marked !== undefined) refuse("elements", `${marked.name} is a tenant in ${first}: leave its tenants empty`)
  if (tiers.length === 0)
    refuse("elements", "give one tier or more after the tenants, such as App tier or Storage tier")
  const ownersOf = new Map<string, readonly string[]>()
  for (const { name, layer, tenants: owners } of elements) {
    if (layer.trim() === first) continue
    const named = listed(owners)
    if (named.length === 0) refuse("elements", `${name} needs its tenants: one tenant if siloed, two or more if pooled`)
    const unknown = named.find((owner) => !tenants.includes(owner))
    if (unknown !== undefined)
      refuse("elements", `${name} names ${unknown}, which is no tenant: add it to ${first}, or fix its spelling`)
    ownersOf.set(name.trim(), named)
  }
  for (const tier of tiers) {
    const held = elements.filter(({ layer }) => layer.trim() === tier)
    for (const tenant of tenants) {
      const uses = held.filter(({ name }) => ownersOf.get(name.trim())!.includes(tenant)).length
      if (uses !== 1)
        refuse(
          "elements",
          `${tenant} uses ${String(uses)} parts in ${tier}: give each tenant one part per tier, pooled or siloed`,
        )
    }
  }
  const everyone = (owners: readonly string[]) => owners.length === tenants.length
  const poolName = (owners: readonly string[]) =>
    owners.length === 1 ? `${owners[0]!} only` : everyone(owners) ? "All tenants" : owners.join(", ")
  const held = (tier: string) => elements.filter(({ layer }) => layer.trim() === tier)
  const whole = (tier: string) => {
    if (tier !== tiers[0]) return false
    const [only, ...more] = held(tier)
    return more.length === 0 && everyone(ownersOf.get(only!.name.trim())!)
  }
  const statusOf = (tier: string) => {
    const shares = held(tier).map(({ name }) => ownersOf.get(name.trim())!)
    if (shares.every((owners) => owners.length > 1)) return "pooled"
    return shares.every((owners) => owners.length === 1) ? "siloed" : "bridged"
  }
  const headingOf = (tier: string) => (whole(tier) ? `${tier} · pooled` : `${tier} · ${statusOf(tier)}`)
  const heading = new Map([[first, first], ...tiers.map((tier) => [tier, headingOf(tier)] as const)])
  const parts = elements.map(({ name, layer, type, technology, icon = "", does = "" }): ZonePart => {
    const owners = ownersOf.get(name.trim()) ?? []
    return {
      name,
      layer: heading.get(layer.trim())!,
      type,
      technology,
      does,
      ...(owners.length === 0 || whole(layer.trim()) ? {} : { zone: poolName(owners) }),
      ...(icon.trim() === "" ? {} : { icon }),
    }
  })
  const columns = tiers.filter(whole).map((tier) => heading.get(tier)!)
  return { parts, pools: [...columns, ...new Set(parts.flatMap(({ zone }) => (zone === undefined ? [] : [zone])))] }
}

function keyOf(bridged: boolean, kit: Kit): Child {
  const entries: LegendEntry[] = [
    {
      part: "swatch",
      props: { mark: "group" },
      words: "Dashed frame: the tenants it serves, or every tenant for a tier",
    },
    ...(bridged
      ? [{ part: "text", key: "Bridged", words: "Bridged: pooled and siloed in one tier" } satisfies LegendEntry]
      : []),
  ]
  return kit.part(
    "legend",
    { name: "Key", entries, sampleSize: "diagram", flow: "column" },
    { sizing: { w: "hug", h: "hug" } },
  )
}

export const tenancyModel = defineBlock({
  name: "tenancy-model",
  evidence: ["Tenants and the resources they share or own at each tier"],
  family: "architecture-diagrams",
  checkLines: true,
  purpose: "Compare which tenants share or own each tier's resources: pooled, siloed or bridged.",
  guidance: [
    "Use `cell-architecture` for failures routed into cells and `shared-responsibility` for provider versus customer duties.",
    `Put the tenants in the first layer, then one layer per tier, such as App tier and Storage tier. Give each resource its \`tenants\`, separated by commas: one tenant for a siloed resource, two or more for a pooled one. Each tenant uses one resource per tier. The block marks each tier pooled, siloed or bridged, frames pooled resources with the tenants that share them, and marks siloed ones with their owner. Link the tenants to their first tier and each tier to the next, with the protocol in \`over\`. Up to ${String(limits.parts)} parts; split it beyond that.`,
  ].join("\n\n"),
  layout: "graph",
  minimum: { w: "{sizing.tenancyModel.minimum.w}", h: "{sizing.tenancyModel.minimum.h}" },
  props: {
    title: text("Only the premium tenant gets its own database", titleMeaning),
    elements: items(
      ["name", "layer", "type", "technology"],
      elements,
      { min: 4, max: limits.parts },
      ["tenants", "icon", "does"],
      "Split it across slides if there are more parts.",
    ),
    links: items(["from", "to", "over"], links, { min: 2, max: limits.links }, ["says"]),
  },
  variants: [],
  advice: "Use shorter names, fewer tenants, or split it across slides.",
  build: ({ title, elements, links }, kit) => {
    const { parts, pools } = tenancyOf(elements)
    const { child } = zoneLayout(
      {
        parts,
        zones: pools.map((name) => ({ name, icon: "" })),
        links,
        limits: { most: limits.layers, across: limits.across },
        growth: kit.number("{sizing.tenancyModel.growth}"),
        neighboursOnly: true,
        routing: "lanes",
        refuse,
      },
      kit,
    )
    return {
      type: "frame",
      name: "Tenancy model",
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
        layout: { mode: "column", gap: "{gap.related}", padding: flat, align: "center-center" },
      },
      children: [
        ...(title.trim() === "" ? [] : [kit.part("header", { name: "Title", text: title, size: "small" })]),
        child,
        keyOf(
          parts.some(({ layer }) => layer.endsWith("· bridged")),
          kit,
        ),
      ],
    }
  },
})
