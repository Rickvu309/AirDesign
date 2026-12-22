import { pastMost, choice, counts, filled, items, advise } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { zoneFills } from "../../../families/zones/index.js"
import { checkStepInput, checkSteps, refusal, stepRoute } from "../../../families/flows/index.js"
import { dynamicSlide } from "./dynamic-slide.js"
import { zoneLayout, type ZoneLink } from "../../../families/zones/index.js"
import { zonePosterPage } from "../../../families/zones/index.js"

const refuse = refusal("dynamic-view")
const alternatives =
  "For message order between lifelines with no topology, use sequence-diagram. For per-hop latency, use request-path."
const limits = counts({ most: 5, across: 3, parts: 9, links: 10, steps: 8, zones: 4 })
const layerLimits = { most: limits.most, across: limits.across, advised: true } as const
const c4Types = ["Person", "Software system", "Container", "Component"]
const sizes = ["slide", "poster"] as const
const hop = (from: string, to: string) => JSON.stringify([from, to])

const timedField = (field: string) =>
  /(?:^ms$|[ _-]ms$|milliseconds?|latency|duration|timing)/i.test(field) || field.endsWith("Ms")
const timedWords = (_: string, entry: unknown) =>
  typeof entry === "string" && /\d\s*(?:ms\b|milliseconds?\b)/i.test(entry)

function fieldWhere(value: unknown, timed: (field: string, entry: unknown) => boolean): string | undefined {
  if (value === null || typeof value !== "object") return undefined
  for (const [field, entry] of Object.entries(value)) {
    if (timed(field, entry)) return field
    const nested = fieldWhere(entry, timed)
    if (nested !== undefined) return nested
  }
  return undefined
}

export const dynamicView = defineBlock({
  name: "dynamic-view",
  evidence: ["Messages or one traced scenario in time order"],
  family: "architecture-diagrams",
  checkLines: true,
  layout: "graph",
  purpose: "Trace a named scenario on the links of a C4 view.",
  guidance:
    "Name the system or container in view and label each part Person, Software system, Container or Component. Put components inside the named container in a component view. Use parts and zones from the static view. Each numbered step repeats an existing link’s from and to. Include a return on the same link if it represents the whole exchange. For timed hops, use request-path. The slide writes each step's number and action on its link and lights those links. Size poster fills a wide slide with large icons and lists the steps below; there each step needs its own link.",
  formOf: ({ size }) => (size === "poster" ? "poster" : undefined),
  forms: ["fields", "steps"],
  fill: (props, kit) => (props.size === "poster" ? [] : zoneFills(kit, props, { earlier: false })),
  minimum: ({ size }) =>
    size === "poster"
      ? { w: "{sizing.zonePoster.w}", h: "{sizing.zonePoster.h}" }
      : { w: "{sizing.dynamicView.minimum.w}", h: "{sizing.dynamicView.minimum.h}" },
  checkInput(raw) {
    const timed = fieldWhere(raw, timedField)
    if (timed !== undefined) refuse(timed, "use request-path for measurements in milliseconds")
    checkStepInput(raw, refuse, `give at least one numbered step. ${alternatives}`)
  },
  props: {
    size: choice(sizes, "slide"),
    title: filled("Balances load only after Cognito verifies sign-in"),
    scenario: filled("Sign in"),
    view: filled("Internet banking"),
    scope: choice(["container", "component"], "container"),
    parts: items(
      ["name", "layer", "type", "technology", "does"],
      [
        {
          name: "Customer",
          layer: "Outside the bank",
          type: "Person",
          technology: "",
          does: "Signs in",
          icon: "lucide/user",
        },
        {
          name: "Cognito",
          layer: "Outside the bank",
          type: "Software system",
          technology: "AWS",
          does: "Checks users",
          icon: "aws/cognito",
        },
        {
          name: "Banking web",
          layer: "Internet banking",
          type: "Container",
          technology: "React",
          does: "Shows pages",
          icon: "tech/react",
        },
        {
          name: "Ledger",
          layer: "Internet banking",
          type: "Container",
          technology: "Aurora",
          does: "Stores data",
          icon: "aws/aurora",
        },
        {
          name: "Go profiles",
          layer: "Account services",
          type: "Container",
          technology: "Go",
          does: "Serves data",
          icon: "tech/go",
        },
        {
          name: "Accounts API",
          layer: "Account services",
          type: "Container",
          technology: "Node.js",
          does: "Reads ledger",
          icon: "tech/nodejs",
        },
      ],
      { min: 2, max: limits.parts, deferMax: true },
      ["icon"],
    ),
    zones: items(
      ["name", "icon"],
      [
        { name: "Internet banking", icon: "" },
        { name: "Account services", within: "Internet banking", icon: "" },
      ],
      { min: 0, max: limits.zones, deferMax: true },
      ["within"],
    ),
    links: items(
      ["from", "to", "over"],
      [
        { from: "Customer", to: "Banking web", over: "HTTPS" },
        { from: "Banking web", to: "Cognito", over: "HTTPS" },
        { from: "Banking web", to: "Go profiles", over: "HTTPS" },
        { from: "Banking web", to: "Accounts API", over: "HTTPS" },
        { from: "Accounts API", to: "Ledger", over: "SQL" },
      ],
      { min: 0, max: limits.links, deferMax: true },
      ["says"],
    ),
    steps: items(
      ["from", "to", "does"],
      [
        { from: "Customer", to: "Banking web", does: "Submit credentials" },
        { from: "Banking web", to: "Cognito", does: "Verify sign-in" },
        { from: "Banking web", to: "Accounts API", does: "Request account summary" },
        { from: "Accounts API", to: "Ledger", does: "Read balances" },
      ],
      { min: 0, max: limits.steps, deferMax: true },
    ),
  },
  variants: [],
  spacing: {
    "space.150": "{space.050}",
    "space.100": "{space.050}",
    "space.050": "{space.025}",
    "sizing.stepRoute.zoneInset": "{part.boundary.zone.inset}",
    "gap.group": "{space.100}",
    "sizing.zoneService.rowGap": "{space.050}",
    "space.300": "{space.150}",
  },
  advice: "Shorten step labels or split the view by scenario.",
  build: ({ size, parts, zones, links, steps, scenario, view, scope, title }, kit, form) => {
    for (const [field, given] of Object.entries({ scenario, parts, links, steps }))
      if (fieldWhere({ [field]: given }, timedWords) !== undefined)
        advise(
          field,
          "block-form",
          "a scenario shows order, not time. A request-path block shows measurements in milliseconds better.",
        )
    for (const [field, given, things] of [
      ["parts", parts.length, "parts"],
      ["zones", zones.length, "zones"],
      ["links", links.length, "links"],
      ["steps", steps.length, "steps"],
    ] as const)
      pastMost(field, given, limits[field], { things, reads: "one scenario", fix: "Split the view by scenario." })
    checkSteps(steps, links, refuse, alternatives)
    const outer = new Map(zones.map(({ name, within }) => [name.trim(), within?.trim()]))
    for (const { name, type, layer } of parts) {
      const kind = c4Types.find((label) => label.toLowerCase() === type.trim().toLowerCase())
      if (kind === undefined || (kind === "Component" && scope === "container"))
        refuse(
          "parts",
          `${name} is outside the C4 ${scope} view. Use Person, Software system or Container, or choose a component view for its own components.`,
        )
      if (kind === "Component") {
        const visited = new Set<string>()
        for (let at: string | undefined = layer.trim(); at !== undefined && !visited.has(at); at = outer.get(at))
          visited.add(at)
        if (!visited.has(view.trim())) refuse("parts", `place ${name} inside the named ${view} container`)
      }
    }
    const caption = `**${scenario}:** ${view} dynamic view (${scope}s)`
    if (size === "poster") {
      const told = new Map<string, string>()
      for (const { from, to, does } of steps) {
        if (from === to) refuse("steps", `the poster numbers links only: drop the check at ${from}, or use size slide`)
        if (told.has(hop(from, to)))
          refuse("steps", `the poster numbers each link once: ${from} to ${to} repeats, so use size slide`)
        told.set(hop(from, to), does.trim())
      }
      const drawn = links.map((link) => {
        const does = told.get(hop(link.from, link.to))
        return does === undefined ? link : { ...link, says: does }
      })
      const numbered = steps.map(({ from, to }) => drawn.find((link) => link.from === from && link.to === to)!)
      return zonePosterPage(
        kit,
        "Dynamic view poster",
        [
          { text: title, size: "heading" },
          { text: `${caption}. Key: each blue numbered line is one step of the scenario, in order`, size: "small" },
        ],
        [],
        refuse,
        (room) =>
          zoneLayout(
            {
              parts: parts.map((part) => (part.type.trim().toLowerCase() === scope ? { ...part, type: "" } : part)),
              zones,
              links: drawn,
              limits: layerLimits,
              growth: 1,
              form: "poster",
              spread: true,
              poster: { numbered: numbered satisfies readonly ZoneLink[], sheet: true },
              refuse,
            },
            room,
          ).child,
      )
    }
    if (form === "fields" && kit.number("{sizing.zoneService.fields}") > 0)
      return dynamicSlide({ parts, zones, links, steps, scope, title, caption, limits: layerLimits }, kit)
    return stepRoute(
      {
        parts,
        zones,
        links,
        steps,
        limits: layerLimits,
        refuse,
        title,
        caption,
        boundary: "System or container boundary",
        gap: kit.number("{sizing.dynamicView.linkGap}"),
      },
      kit,
    )
  },
})
