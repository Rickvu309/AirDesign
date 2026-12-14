import { grownKits } from "../../../families/services/index.js"
import { BlockPropertyError, choice, counts, fixedFacts, items, type Item, text } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { rowBox, rowFrame, rowPlace, rowRoute, serviceRow } from "../../../families/services/index.js"
import { layersOf, type ZonePart } from "../../../families/zones/index.js"

const stacking = counts({ labels: 3 })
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
    icon: "app-window",
  },
  {
    name: "Redis",
    layer: "cache",
    type: "Cache",
    technology: "Azure Cache for Redis",
    does: "Caches product rows",
    icon: "zap",
  },
  {
    name: "Product store",
    layer: "store",
    type: "Store",
    technology: "PostgreSQL",
    does: "Keeps product records",
    icon: "database",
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
    { kind: "miss", from: "Redis", to: "Product store", says: "requests missing row" },
    { kind: "fill", from: "Product store", to: "Redis", says: "returns row to Redis" },
    { kind: "fill", from: "Redis", to: "Catalogue", says: "serves fetched product" },
  ],
  "write-behind": [
    { kind: "write", from: "Catalogue", to: "Redis", says: "caches new price" },
    { kind: "persist", from: "Redis", to: "Product store", says: "saves to PostgreSQL" },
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
  readonly lit: boolean
}

const hitLeg: Leg = { kind: "hit", from: "cache", to: "application", title: "Hit", lit: false }
const readLegs = (fetches: boolean): readonly Leg[] => [
  hitLeg,
  { kind: "miss", from: "cache", to: "store", title: "Miss", lit: fetches },
  { kind: "fill", from: "store", to: "cache", title: "Fill", lit: fetches },
  { kind: "fill", from: "cache", to: "application", title: "Filled", lit: false },
]
const legs: Record<Policy, readonly Leg[]> = {
  "cache-aside": [
    { ...hitLeg, lit: true },
    { kind: "miss", from: "application", to: "store", title: "Miss", lit: false },
    { kind: "miss", from: "store", to: "application", title: "Miss", lit: false },
    { kind: "fill", from: "application", to: "cache", title: "Fill", lit: false },
    { kind: "write", from: "application", to: "store", title: "Write 1", lit: false },
    { kind: "write", from: "application", to: "cache", title: "Write 2", lit: false },
  ],
  "read-through": readLegs(true),
  "write-behind": [
    ...readLegs(false),
    { kind: "write", from: "application", to: "cache", title: "Write", lit: true },
    { kind: "persist", from: "cache", to: "store", title: "Persist", lit: true },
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

const bypassOf = (from: Role, to: Role) => Math.abs(roles.indexOf(from) - roles.indexOf(to)) > 1

function dimensions(
  elements: readonly ZonePart[],
  bypasses: number,
  gutters: readonly (readonly string[])[],
  form: Form,
  kit: Kit,
  strict = false,
) {
  const width: `{${string}}` = form === "spread" ? "{sizing.cachePattern.spreadWidth}" : "{sizing.cachePattern.width}"
  const w = kit.number(width)
  const clear = kit.number("{space.200}")
  const lineGap = kit.number("{space.100}")
  const text = kit.number(form === "spread" ? "{sizing.cachePattern.text}" : "{sizing.cachePattern.compactText}")
  const least = text + kit.number("{space.300}")
  const lane = kit.number("{sizing.cachePattern.lane}")
  const ends = kit.number("{part.node.tile.hub}") + 2 * clear
  const wanted = gutters.map((labels) => ends + Math.max(lane, ...labels.map((label) => kit.labelSize(label).w)))
  const span = w - text
  const share = gutters[0]!.length === gutters[1]!.length ? fixedFacts.half : wanted[0]! / (wanted[0]! + wanted[1]!)
  const first = Math.min(span - least, Math.max(least, span * share))
  const centers = [text / 2, text / 2 + first, w - text / 2]
  const plan = { width: w, centers, text, hub: elements[1]?.name ?? "" }
  const measuring = serviceRow(elements, kit, plan)
  const rooms = [0, 1].map((gutter) => measuring.left(gutter + 1) - measuring.right(gutter) - 2 * clear)
  const heights = gutters.map((labels, gutter) =>
    labels.map((label) =>
      Math.ceil(
        Math.max(
          kit.labelSize(label, "caption", rooms[gutter]).h,
          kit.labelSize(`**${label}**`, "label", rooms[gutter]).h,
        ),
      ),
    ),
  )
  const offsetsOf = (each: readonly number[], spaced: number) => {
    const steps = each.slice(1).map((h) => h + lineGap + spaced)
    const spread = steps.reduce((sum, step) => sum + step, 0)
    return steps.reduce((list, step) => [...list, list.at(-1)! + step], [-spread / 2])
  }
  const spreads = heights.map((each) =>
    each.length < stacking.labels ? 0 : Math.max(...offsetsOf(each, clear).map(Math.abs)),
  )
  const row = serviceRow(elements, kit, { ...plan, least: 2 * (Math.max(...spreads) + lineGap) })
  const ports = heights.map((each, gutter) => {
    if (each.length < stacking.labels) return each.map(() => 0)
    const room = Math.min(row.side(gutter), row.side(gutter + 1)) / 2 - lineGap
    const fits = (offsets: readonly number[]) => offsets.every((offset) => Math.abs(offset) <= room)
    const roomy = offsetsOf(each, clear)
    if (fits(roomy)) return roomy
    const tight = offsetsOf(each, lineGap)
    if (strict && !fits(tight))
      refuse("routes", "shorten the says of the routes between two neighbours so their labels fit beside the tiles")
    return tight
  })
  const heading = kit.labelSize("**Cache**", "body").h + kit.number("{space.300}")
  const band = kit.number("{sizing.cachePattern.band}")
  const lifted = bypasses * band + (bypasses > 0 ? kit.number("{space.300}") : 0)
  const content = heading + lifted + row.tile + row.h
  const h = Math.max(content, kit.number("{sizing.serviceTile.body}"))
  const top = heading + lifted + (h - content) / 2
  return { row, width, heading, band, rooms, heights, ports, top, axis: Math.round(top + row.tile / 2), h }
}

function sketch(elements: readonly ZonePart[], routes: readonly Route[]) {
  const rank = new Map(elements.map(({ name, layer }) => [name, roles.indexOf(layer.trim().toLowerCase() as Role)]))
  const spans = routes.map(({ from, to, says }) => ({
    low: Math.min(rank.get(from) ?? 0, rank.get(to) ?? 0),
    high: Math.max(rank.get(from) ?? 0, rank.get(to) ?? 0),
    label: `Write 2: ${says.trim()}`,
  }))
  return {
    bypasses: spans.filter(({ low, high }) => high - low > 1).length,
    gutters: [0, 1].map((gutter) =>
      spans.filter(({ low, high }) => high - low <= 1 && low === gutter).map(({ label }) => label),
    ),
  }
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
    focus: text(
      "",
      "the route kind to light: hit, miss, fill, write or persist; empty lights the policy's defining routes, none lights nothing",
    ),
  },
  forms: ["spread", "compact"],
  fill: (_props, kit) => grownKits(kit, ["{sizing.cachePattern.band}"], ["wider"]),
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
    const { bypasses, gutters } = sketch(elements, routes)
    const { width, h } = dimensions(elements, bypasses, gutters, form, kit)
    return { w: width, h }
  },
  build: ({ title, elements, policy, routes, focus }, kit, form) => {
    layersOf(elements, { most: roles.length, across: 1 }, refuse)
    const ordered = roles.map(
      (role) =>
        elements.find(({ layer }) => layer.trim().toLowerCase() === role) ??
        refuse("elements", `name one layer ${role}`),
    )
    const roleOf = new Map(ordered.map(({ name }, at) => [name, roles[at]!]))
    const checked = checkRoutes(policy, routes, roleOf)
    const labelOf = ({ leg, says }: (typeof checked)[number]) =>
      `${leg.title === "Filled" ? "Fill" : leg.title}: ${says.trim()}`
    const order = (leg: Leg) =>
      legs[policy].findIndex((each) => each.title === leg.title && each.from === leg.from && each.to === leg.to)
    const named = focus.trim().toLowerCase()
    if (named !== "" && named !== "none" && !checked.some(({ kind }) => kind.trim().toLowerCase() === named))
      refuse(
        "focus",
        `light one route kind drawn here: ${[...new Set(checked.map(({ kind }) => kind))].join(", ")}, or none`,
      )
    const routed = checked.map((route) => {
      const start = roles.indexOf(route.leg.from)
      const end = roles.indexOf(route.leg.to)
      const lit = named === "" ? route.leg.lit : route.kind.trim().toLowerCase() === named
      return {
        ...route,
        leg: { ...route.leg, lit },
        start,
        end,
        gutter: Math.min(start, end),
        bypass: bypassOf(route.leg.from, route.leg.to),
      }
    })
    const bypasses = routed.filter(({ bypass }) => bypass)
    const gutters = [0, 1].map((gutter) =>
      routed.filter((each) => !each.bypass && each.gutter === gutter).toSorted((a, b) => order(a.leg) - order(b.leg)),
    )
    const { row, width, heading, band, rooms, heights, ports, top, axis, h } = dimensions(
      ordered,
      bypasses.length,
      gutters.map((each) => each.map(labelOf)),
      form,
      kit,
      true,
    )
    const clear = kit.number("{space.200}")
    const lineGap = kit.number("{space.100}")
    const litWeight = kit.number("{sizing.cachePattern.lit}")
    const wordOf = ({ leg }: (typeof checked)[number]) =>
      policy === "write-behind"
        ? leg.kind === "write"
          ? "Now"
          : leg.kind === "persist"
            ? "Later"
            : leg.title
        : leg.title
    const capitalised = (says: string) => says.trim().charAt(0).toUpperCase() + says.trim().slice(1)
    const lit = new Set(routed.filter(({ leg }) => leg.lit).flatMap(({ from, to }) => [from, to]))
    const lines = routed.flatMap((route) => {
      const { from, to, leg, start, end, gutter, bypass } = route
      const label = labelOf(route)
      const emphasis = leg.lit ? "emphasised" : "default"
      if (bypass) {
        const at = bypasses.indexOf(route)
        const outer = bypasses.length - 1 - at
        const fromApp = start < end
        const along =
          kit.number("{sizing.cachePattern.port}") +
          (kit.number("{sizing.cachePattern.portSpread}") * at) / Math.max(1, bypasses.length - 1)
        const away = 1 - along
        return [
          rowRoute(
            kit,
            { name: `${leg.title} route`, from: row.name(from), to: row.name(to), label, direction: "up-up", emphasis },
            [{ axis: "y", at: top - kit.number("{space.300}") - (outer + fixedFacts.half) * band }],
            { along: fromApp ? [along, away] : [away, along], lit: litWeight },
          ),
        ]
      }
      const inGutter = gutters[gutter]!
      const index = inGutter.indexOf(route)
      const room = rooms[gutter]!
      const x = row.right(gutter) + clear
      const arrowOf = (port: number) =>
        rowRoute(
          kit,
          {
            name: `${leg.title} route`,
            from: row.name(from),
            to: row.name(to),
            label: "",
            direction: start < end ? "right" : "left",
            emphasis,
          },
          [],
          { along: [row.along(roles.indexOf(leg.from), port), row.along(roles.indexOf(leg.to), port)], lit: litWeight },
        )
      const words = (name: string, text: string, size: string, lit: boolean, y: number, below: boolean) => {
        const bold = size === "heading-compact" || size === "subheading"
        const style = size === "heading-compact" ? "body" : size === "subheading" ? "body2" : size
        const height = Math.ceil(kit.labelSize(bold ? `**${text}**` : text, style as "body", room).h)
        return kit.part(
          "label",
          { name, text, size, align: "center", ...(lit ? { emphasis: "emphasised" } : {}) },
          rowPlace(room, height, x, axis + (below ? y + clear : y - height - clear)),
        )
      }
      if (inGutter.length === 1)
        return [
          arrowOf(0),
          words(`${leg.title} label`, wordOf(route), "heading-compact", leg.lit, 0, false),
          words(`${leg.title} action`, capitalised(route.says), "body2", false, 0, true),
        ]
      if (inGutter.length === 2) {
        const port = (index === 0 ? -1 : 1) * kit.number("{sizing.cachePattern.pair}")
        return [
          arrowOf(port),
          words(`${leg.title} label`, labelOf(route), leg.lit ? "subheading" : "caption", leg.lit, port, index === 1),
        ]
      }
      const port = ports[gutter]![index]!
      const height = heights[gutter]![index]!
      return [
        arrowOf(port),
        kit.part(
          "label",
          {
            name: `${leg.title} label`,
            text: label,
            size: leg.lit ? "small" : "caption",
            align: "center",
            emphasis: leg.lit ? "emphasised" : "default",
          },
          rowPlace(room, height, x, axis + port - height - lineGap),
        ),
      ]
    })
    const policyW = Math.ceil(kit.labelSize(`**${names[policy]}**`, "label").w) + kit.number("{space.100}")
    const drawing = rowFrame("Cache routes", row.w, h, [
      ...(title.trim() === ""
        ? []
        : [
            kit.part(
              "label",
              { name: "Claim", text: title.trim(), size: "heading-compact", align: "left" },
              rowPlace(row.w - policyW - kit.number("{space.300}"), heading - kit.number("{space.300}"), 0, 0),
            ),
          ]),
      kit.part(
        "label",
        { name: "Policy", text: names[policy], size: "small", align: "right", emphasis: "muted", alignV: "center" },
        rowPlace(policyW, heading - kit.number("{space.300}"), row.w - policyW, 0),
      ),
      ...row.stacks(
        top,
        ordered.filter(({ name }) => lit.has(name)).map(({ name }) => name),
      ),
      ...lines,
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
