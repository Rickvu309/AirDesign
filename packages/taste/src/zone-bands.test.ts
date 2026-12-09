import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"

import { resolvedTree } from "./catalog/index.js"
import { zoneLayout, type ZonePart } from "./families/zones/index.js"
import { lineProblems } from "./line-problems.js"
import { kitFor } from "./parts/index.js"
import { problemRules } from "./problem-rules.js"
import { styles } from "./variables/index.js"
import { type Format, formats, variablesOf } from "./variables/index.js"

const measure = doom.measureWith({})

type Input = Parameters<typeof zoneLayout>[0]
type Layer = { readonly name: string | undefined; readonly box: doom.Box; readonly geometry: doom.Resolved["geometry"] }

function drawing(theme: doom.Theme, size: Format["size"], input: Omit<Input, "limits" | "growth" | "refuse">) {
  const kit = kitFor({ name: "zone-fixture" }, { theme, variables: variablesOf(theme, size) })
  const { child } = zoneLayout(
    {
      limits: { most: 4, across: 3 },
      growth: 1.3,
      routing: "lanes",
      neighboursOnly: true,
      ...input,
      refuse: (field, note) => {
        throw new Error(`${field}: ${note}`)
      },
    },
    kit,
  )
  const tree = resolvedTree("zone-fixture", child, { theme, size })
  const grown = doom.doomFromTree({ theme, size, slides: [{ children: [tree] }] })
  const resolved = doom.resolveSlide(grown.doom, grown.slides[0]!, measure)
  const visit = (nodes: readonly doom.Resolved[], origin: doom.Point): readonly Layer[] =>
    nodes.flatMap((node) => {
      const id = doom.readNodeId(node.id)
      const name = doom.propOf(id === undefined ? undefined : grown.doom.nodes.get(id), "name")
      const at = { x: node.box.x + origin.x, y: node.box.y + origin.y }
      const content = { x: at.x - (node.box.fit?.origin.x ?? 0), y: at.y - (node.box.fit?.origin.y ?? 0) }
      return [{ name, box: { ...node.box, ...at }, geometry: node.geometry }, ...visit(node.children, content)]
    })
  const layers = visit(resolved, { x: 0, y: 0 })
  return {
    layers,
    box: (name: string) => layers.find((each) => each.name === name)!.box,
    problems: [
      ...lineProblems(grown.doom, resolved),
      ...doom.slideLayoutProblems(grown.doom, grown.slides[0]!, resolved, measure, problemRules),
    ],
  }
}

const service = (name: string, layer: string, zone?: string): ZonePart => ({
  name,
  layer,
  ...(zone === undefined ? {} : { zone }),
  type: "Service",
  technology: "AWS",
  does: "Serves requests",
})

const right = ({ x, w }: doom.Box) => x + w
const looks = styles.flatMap(({ id, theme }) =>
  formats.map(({ name, size }) => [`${id} / ${name}`, theme, size] as const),
)

const availability = {
  parts: [
    service("Load balancer", "Edge"),
    service("Web a", "Web", "Zone A"),
    service("App a", "App", "Zone A"),
    service("Web b", "Web", "Zone B"),
    service("App b", "App", "Zone B"),
  ],
  zones: [
    { name: "Zone A", icon: "" },
    { name: "Zone B", icon: "" },
    { name: "Web", icon: "" },
  ],
  links: [
    { from: "Load balancer", to: "Web a", over: "TLS" },
    { from: "Load balancer", to: "Web b", over: "TLS" },
    { from: "Web a", to: "App a", over: "TLS" },
    { from: "Web b", to: "App b", over: "TLS" },
  ],
}

it.each(looks)(
  "starts each band heading a zone inset clear of a dashed column zone on its first column in %s",
  (_, theme, size) => {
    const { box, problems } = drawing(theme, size, availability)
    expect(problems).toEqual([])
    const inset = doom.numberVariable(variablesOf(theme, size), "part.boundary.zone.inset")
    const web = box("Web")
    for (const name of ["Zone A", "Zone B"]) {
      const heading = box(`${name} heading`)
      for (const edge of [web.x, right(web)])
        expect(
          Math.max(heading.x - edge, edge - right(heading)),
          `${name} heading at ${String(edge)}`,
        ).toBeGreaterThanOrEqual(inset)
    }
  },
)

const failover = {
  parts: [
    service("Global entry", "Global routing"),
    service("Shop app East", "Web tier", "East US 2"),
    service("Shop app Central", "Web tier", "Central US"),
    service("Orders DB East", "Data tier", "East US 2"),
    service("Orders DB Central", "Data tier", "Central US"),
  ],
  zones: [
    { name: "East US 2", icon: "" },
    { name: "Central US", icon: "" },
  ],
  links: [
    { from: "Global entry", to: "Shop app East", says: "All traffic", over: "HTTPS" },
    { from: "Global entry", to: "Shop app Central", says: "After failover", over: "HTTPS" },
    { from: "Shop app East", to: "Orders DB East", over: "SQL" },
    { from: "Shop app Central", to: "Orders DB Central", over: "SQL" },
    { from: "Orders DB East", to: "Orders DB Central", says: "Copies writes", over: "async" },
  ],
}

it.each(styles.map(({ id, theme }) => [id, theme] as const))(
  "widens a labelled fan-out gutter only by what its labels lack in a 4:3 body in %s",
  (_, theme) => {
    const size = formats.find(({ name }) => name === "standard")!.size
    const variables = variablesOf(theme, size)
    const { layers, box, problems } = drawing(theme, size, failover)
    expect(problems).toEqual([])
    expect(box("System").w).toBeLessThanOrEqual(doom.numberVariable(variables, "layout.region.body.w"))
    const inset = doom.numberVariable(variables, "part.boundary.zone.inset")
    const step = doom.numberVariable(variables, "space.100")
    const plates = ["Shop app East", "Shop app Central"].map((to) => {
      const line = layers.find((each) => each.name === `Global entry to ${to}`)!
      if (line.geometry?.kind !== "line" || line.geometry.label === undefined) throw new Error(`${to} has no label`)
      return line.geometry.label.w
    })
    const gutter = box("East US 2").x - right(box("Global entry"))
    expect(gutter).toBeLessThanOrEqual(Math.max(...plates) + 2 * inset + 4 * step)
  },
)

const serving = {
  parts: [
    { ...service("Checkout entry", "Load balancing"), type: "Load balancer" },
    service("Web 1a", "Auto Scaling group", "eu-west-1a (lost)"),
    service("Web 1b", "Auto Scaling group", "eu-west-1b"),
    service("Old primary", "RDS Multi-AZ", "eu-west-1a (lost)"),
    service("New primary", "RDS Multi-AZ", "eu-west-1b"),
  ].map((part) => ({ ...part, technology: "", does: "" })),
  zones: [
    { name: "eu-west-1a (lost)", icon: "" },
    { name: "eu-west-1b", icon: "" },
    { name: "Auto Scaling group", icon: "" },
  ],
  links: [
    { from: "Checkout entry", to: "Web 1a", says: "If healthy", over: "HTTPS" },
    { from: "Checkout entry", to: "Web 1b", says: "If healthy", over: "HTTPS" },
    { from: "Web 1a", to: "Old primary", over: "SQL" },
    { from: "Web 1b", to: "New primary", over: "SQL" },
  ],
  path: ["Checkout entry", "Web 1b", "New primary"],
}

it.each(looks)("keeps each fan-out label inside its gutter, clear of the source card, in %s", (_, theme, size) => {
  const { layers, box, problems } = drawing(theme, size, serving)
  expect(problems).toEqual([])
  const source = right(box("Checkout entry"))
  for (const to of ["Web 1a", "Web 1b"]) {
    const line = layers.find((each) => each.name === `Checkout entry to ${to}`)!
    if (line.geometry?.kind !== "line" || line.geometry.label === undefined) throw new Error(`${to} has no label`)
    expect(line.box.x + line.geometry.label.x, `${to} label`).toBeGreaterThanOrEqual(source)
  }
})

const backLink = {
  parts: [
    service("checkout", "Services", "shop"),
    service("payments", "Services", "pay"),
    service("checkout Pods", "General nodes", "shop"),
    service("payments Pods", "General nodes", "pay"),
  ],
  zones: [
    { name: "shop", icon: "" },
    { name: "pay", icon: "" },
  ],
  links: [
    { from: "checkout", to: "checkout Pods", over: "selects" },
    { from: "payments", to: "payments Pods", over: "selects" },
    { from: "checkout Pods", to: "payments", says: "Charges cards", over: "gRPC" },
  ],
}

it.each(looks)("widens a gutter a back link crosses between bands only by its label in %s", (_, theme, size) => {
  const { layers, box, problems } = drawing(theme, size, backLink)
  expect(problems).toEqual([])

  const line = layers.find((each) => each.name === "checkout Pods to payments")!
  if (line.geometry?.kind !== "line" || line.geometry.label === undefined) throw new Error("the back link has no label")
  const gutter = box("checkout Pods").x - right(box("checkout"))
  expect(gutter).toBeLessThanOrEqual(1.6 * line.geometry.label.w)
})
