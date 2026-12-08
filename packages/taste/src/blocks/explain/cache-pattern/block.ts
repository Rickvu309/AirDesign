import { BlockPropertyError, choice, items, type Item, text } from "../../../block-props.js"
import type { Kit } from "../../../parts/define-part.js"
import { defineBlock } from "../../../families/kit/define-block.js"
import { rowBox, rowFrame, rowPlace, rowRoute, serviceRow } from "../../../families/services/service-row.js"
import { layersOf, type ZonePart } from "../../../families/zones/zone-layout.js"

const policies = ["cache-aside", "read-through", "write-behind"] as const
type Policy = (typeof policies)[number]
type Route = Item<"kind" | "from" | "to" | "says">
const roles = ["application", "cache", "store"] as const
type Role = (typeof roles)[number]

const parts = [
  {
    name: "Catalogue",
    layer: "application",
    type: "Web app",
    technology: "App Service",
    does: "Serves product pages",
    icon: "azure/app-service",
  },
  {
    name: "Redis",
    layer: "cache",
    type: "Cache",
    technology: "Azure Redis",
    does: "Keeps product data",
    icon: "azure/cache-for-redis",
  },
  {
    name: "Product store",
    layer: "store",
    type: "Store",
    technology: "PostgreSQL",
    does: "Holds product data",
    icon: "azure/postgresql",
  },
]

const hit = { kind: "hit", from: "Redis", to: "Catalogue", says: "returns cached product" }
const routes: Record<Policy, readonly Route[]> = {
  "cache-aside": [
    hit,
    { kind: "miss", from: "Catalogue", to: "Product store", says: "reads product row" },
    { kind: "fill", from: "Catalogue", to: "Redis", says: "caches row for 5 minutes" },
    { kind: "write", from: "Catalogue", to: "Product store", says: "updates product row" },
    { kind: "write", from: "Catalogue", to: "Redis", says: "evicts product key" },
  ],
  "read-through": [
    hit,
    { kind: "miss", from: "Redis", to: "Product store", says: "requests product row" },
    { kind: "fill", from: "Product store", to: "Redis", says: "caches product row" },
    { kind: "fill", from: "Redis", to: "Catalogue", says: "returns product row" },
  ],
  "write-behind": [
    { kind: "write", from: "Catalogue", to: "Redis", says: "caches new price" },
    { kind: "persist", from: "Redis", to: "Product store", says: "saves price later" },
  ],
}

const names: Record<Policy, string> = {
  "cache-aside": "Cache-aside",
  "read-through": "Read-through",
  "write-behind": "Write-behind",
}

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `cache-pattern: ${note}`)
}

type Leg = {
  readonly kind: string
  readonly from: Role
  readonly to: Role
  readonly title: string
  readonly dashed: boolean
}

const hitLeg: Leg = { kind: "hit", from: "cache", to: "application", title: "Hit", dashed: false }
const readLegs: readonly Leg[] = [
  hitLeg,
  { kind: "miss", from: "cache", to: "store", title: "Miss", dashed: true },
  { kind: "fill", from: "store", to: "cache", title: "Fill", dashed: true },
  { kind: "fill", from: "cache", to: "application", title: "Filled", dashed: true },
]
const legs: Record<Policy, readonly Leg[]> = {
  "cache-aside": [
    hitLeg,
    { kind: "miss", from: "application", to: "store", title: "Miss", dashed: true },
    { kind: "miss", from: "store", to: "application", title: "Miss", dashed: true },
    { kind: "fill", from: "application", to: "cache", title: "Fill", dashed: true },
    { kind: "write", from: "application", to: "store", title: "Write 1", dashed: true },
    { kind: "write", from: "application", to: "cache", title: "Write 2", dashed: true },
  ],
  "read-through": readLegs,
  "write-behind": [
    ...readLegs,
    { kind: "write", from: "application", to: "cache", title: "Write", dashed: false },
    { kind: "persist", from: "cache", to: "store", title: "Persist", dashed: true },
  ],
}

const ownership: Record<Policy, string> = {
  "cache-aside":
    "the application reads the store and fills the cache on a miss, then on writes updates the store before invalidating the cache",
  "read-through": "the cache fetches from the store and retains the fetched row on a miss",
  "write-behind": "the application writes to the cache first and the cache persists to the store asynchronously",
}

function checkRoutes(policy: Policy, input: readonly Route[], roleOf: ReadonlyMap<string, Role>) {
  if (input.length === 0) refuse("routes", "a message list: use sequence-diagram")
  const ranged = input.map((route) => {
    const from = roleOf.get(route.from)
    const to = roleOf.get(route.to)
    if (from === undefined || to === undefined)
      refuse("routes", "name the source and destination using names from elements")
    const leg =
      legs[policy].find((leg) => leg.kind === route.kind && leg.from === from && leg.to === to) ??
      refuse("routes", `${policy}: ${ownership[policy]}. Check ${route.kind} from ${route.from} to ${route.to}`)
    if (route.says.trim() === "") refuse("routes", "give every route a short action in says")
    return { ...route, leg }
  })
  if (new Set(ranged.map(({ leg }) => leg.title)).size !== ranged.length) refuse("routes", "show each policy step once")
  const shown = new Set(input.map(({ kind }) => kind))
  const reads = shown.has("hit") || shown.has("miss") || shown.has("fill")
  if ((reads || policy !== "write-behind") && ["hit", "miss", "fill"].some((kind) => !shown.has(kind)))
    refuse("routes", `${policy}: show the hit, miss and fill. On a miss, ${ownership[policy]}`)
  if (policy === "cache-aside" && shown.has("write")) {
    const store = ranged.findIndex(({ leg }) => leg.title === "Write 1")
    const cache = ranged.findIndex(({ leg }) => leg.title === "Write 2")
    if (store < 0 || cache < store) refuse("routes", `cache-aside: ${ownership[policy]}`)
  }
  if (policy === "write-behind") {
    const write = input.findIndex(({ kind }) => kind === "write")
    const persist = input.findIndex(({ kind }) => kind === "persist")
    if (write < 0 || persist <= write) refuse("routes", `write-behind: ${ownership[policy]}`)
  }
  return ranged
}

type Form = "spread" | "compact"

function dimensions(elements: readonly ZonePart[], routes: readonly Route[], form: Form, kit: Kit) {
  const width: `{${string}}` = form === "spread" ? "{sizing.cachePattern.spreadWidth}" : "{sizing.cachePattern.width}"
  const inset = kit.number("{sizing.cachePattern.inset}")
  const gap =
    (kit.number(width) - 2 * inset - elements.length * kit.number("{sizing.serviceCard.w}")) / (elements.length - 1)
  const row = serviceRow(elements, gap, kit, kit.number("{sizing.cachePattern.cardHeight}"))
  const heading = kit.number("{sizing.cachePattern.heading}")
  const band = kit.number("{sizing.cachePattern.band}")
  const key = kit.number("{sizing.cachePattern.key}")
  const rolesByName = new Map(elements.map(({ name, layer }) => [name, layer.trim().toLowerCase()]))
  const bypass = routes.filter(({ from, to }) => {
    const ends = [rolesByName.get(from), rolesByName.get(to)]
    return ends.includes("application") && ends.includes("store")
  })
  const topBand = bypass.some(({ kind }) => kind === "miss") ? band : 0
  const bottomBand = bypass.some(({ kind }) => kind === "write") ? band : 0
  const cardTop = heading + topBand
  const cardBottom = cardTop + row.cardH
  return { row, width, gap, heading, topBand, bottomBand, key, cardTop, cardBottom, h: cardBottom + bottomBand + key }
}

export const cachePattern = defineBlock({
  name: "cache-pattern",
  evidence: ["Components and the calls between them"],
  family: "architecture-diagrams",
  checkLines: true,
  purpose: "Show one cache policy’s hit, miss, fill and write routes.",
  guidance:
    "Choose cache-aside, read-through or write-behind. Use one element in each layer: application, cache and store. Name element endpoints in routes and give each route a kind (hit, miss, fill, write or persist) and a short action in says. List writes in order. For cache-aside, show the app reading the store, then filling the cache. For read-through, the cache fetches and retains the row. Use a second fill route to show its return to the application. For write-behind, the cache saves the write later.",
  layout: "graph",
  props: {
    title: text(""),
    elements: items(
      ["name", "layer", "type", "technology", "does"],
      parts,
      { min: 3, max: 3 },
      ["icon"],
      "Use one application, one cache and one store",
    ),
    links: items(["from", "to", "over"], [], { min: 0, max: 0 }, ["says"], "Describe cache branches in routes"),
    zones: items(["name", "icon"], [], { min: 0, max: 0 }, ["within"]),
    policy: choice(policies, "cache-aside"),
    routes: items(["kind", "from", "to", "says"], routes["cache-aside"], { min: 0, max: 6 }),
  },
  forms: ["spread", "compact"],
  variants: ["read-through", "write-behind"],
  variantDefaults: {
    "read-through": { routes: routes["read-through"] },
    "write-behind": { routes: routes["write-behind"] },
  },
  checkInput: (raw) => {
    if (typeof raw !== "object" || raw === null) return
    if (!("elements" in raw || "links" in raw || "routes" in raw || "policy" in raw)) return
    if (!("policy" in raw) || raw.policy === undefined || raw.policy === null || raw.policy === "")
      refuse("policy", "an untyped cache on a service path: use request-path")
    if (("elements" in raw || "links" in raw) && !("routes" in raw))
      refuse("routes", "a message list: use sequence-diagram")
  },
  minimum: ({ elements, routes }, form, kit) => {
    const { width, h } = dimensions(elements, routes, form, kit)
    return { w: width, h }
  },
  build: ({ title, elements, policy, routes }, kit, form) => {
    layersOf(elements, { most: roles.length, across: 1 }, refuse)
    const ordered = roles.map(
      (role) =>
        elements.find(({ layer }) => layer.trim().toLowerCase() === role) ??
        refuse("elements", `name one layer ${role}`),
    )
    const roleOf = new Map(ordered.map(({ name }, at) => [name, roles[at]!]))
    const checked = checkRoutes(policy, routes, roleOf)
    const { row, width, gap, heading, topBand, bottomBand, key, cardTop, cardBottom, h } = dimensions(
      ordered,
      routes,
      form,
      kit,
    )
    const labelHeight = kit.number("{sizing.cachePattern.routeLabel}")
    const labelGap = kit.number("{space.100}")
    const slot = labelHeight + 2 * labelGap
    const routed = checked.map((route) => {
      const start = roles.indexOf(route.leg.from)
      const end = roles.indexOf(route.leg.to)
      return { ...route, start, end, gutter: Math.min(start, end), bypass: Math.abs(start - end) > 1 }
    })
    const lines = routed.flatMap((route) => {
      const { from, to, says, leg, start, end, gutter, bypass } = route
      const acrossTop = leg.kind === "miss"
      const neighbours = routed
        .filter((each) => !each.bypass && each.gutter === gutter)
        .toSorted((a, b) => legs[policy].indexOf(a.leg) - legs[policy].indexOf(b.leg))
      const port = (row.cardH - neighbours.length * slot) / 2 + (neighbours.indexOf(route) + 1) * slot - labelGap
      const left = row.x(gutter) + row.cardW
      const label = `${leg.title === "Filled" ? "Fill" : leg.title}: ${says.trim()}`
      const arrow = rowRoute(
        kit,
        {
          name: `${leg.title} route`,
          from: row.name(from),
          to: row.name(to),
          label: bypass ? label : "",
          direction: bypass ? (acrossTop ? "up-up" : "down-down") : start < end ? "right" : "left",
        },
        [
          bypass
            ? { axis: "y", at: acrossTop ? cardTop - topBand / 2 : cardBottom + bottomBand / 2 }
            : { axis: "x", at: left + gap / 2 },
        ],
        { dashed: leg.dashed, ...(bypass ? {} : { along: port / row.cardH }) },
      )
      return bypass
        ? [arrow]
        : [
            arrow,
            kit.part(
              "label",
              {
                name: `${leg.title} label`,
                text: label,
                size: "caption",
                align: "center",
                alignV: "center",
              },
              rowPlace(gap - 2 * labelGap, labelHeight, left + labelGap, cardTop + port - labelHeight - labelGap),
            ),
          ]
    })
    const showsReads = checked.some(({ leg }) => leg.kind === "hit")
    const showsWrites = checked.some(({ leg }) => leg.kind === "write")
    const entries = [
      {
        part: "arrow",
        words: policy === "write-behind" ? (showsReads ? "Hit or cache write" : "Write to cache") : "Cache hit",
      },
      {
        part: "arrow",
        props: { message: "reply" },
        words:
          policy === "write-behind"
            ? showsReads
              ? "On a miss or saved later"
              : "Saved later by the cache"
            : showsWrites
              ? "On a miss or update"
              : "On a cache miss",
      },
    ]
    const drawing = rowFrame("Cache routes", row.w, h, [
      kit.part(
        "label",
        {
          name: "Policy",
          text: title.trim() === "" ? names[policy] : `**${title.trim()}**\n${names[policy]}`,
          size: "small",
          align: "center",
        },
        rowPlace(row.w, heading, 0, 0),
      ),
      ...row.cards(cardTop),
      ...lines,
      kit.part(
        "legend",
        { name: "Route key", entries, sampleSize: "message" },
        rowPlace(row.w, key, 0, cardBottom + bottomBand + kit.number("{space.200}")),
      ),
    ])
    return {
      type: "frame",
      name: "Cache pattern",
      props: {
        box: { ...rowBox(0, h), w: width },
        sizing: { w: "fixed", h: "fixed" },
        layout: { mode: "column", gap: 0, padding: { t: 0, l: 0, b: 0, r: 0 }, align: "center-center" },
      },
      children: [drawing],
    }
  },
})
