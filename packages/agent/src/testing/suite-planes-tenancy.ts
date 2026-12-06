import * as doom from "@airdesign/doom"

import type { Scenario } from "./suite-architecture.js"

const place =
  (block: string) =>
  (slide: string, props: Readonly<Record<string, unknown>> = {}) =>
    `
const v = variables({})
insert({ kind: "block", block: "${block}", parent: "${slide}", box: { x: v["layout.margin.side"], y: v["layout.region.body.y"] }, ...${JSON.stringify(props)} })`

const texts = (end: doom.Doom, block: string) => {
  const diagram = [...end.nodes.values()].find((node) => doom.propOf(node, "origin")?.block === block)
  if (diagram === undefined) return []
  return doom.descendantsOf(end, diagram.id).map((node) => doom.propOf(node, "text")?.chars ?? "")
}

const controlDataPlane = place("control-data-plane")
const tenancyModel = place("tenancy-model")

const flatPart = (name: string, layer: string) => ({
  name,
  layer,
  zone: "Data plane",
  type: "Service",
  technology: "",
  does: "",
})

export const controlDataPlaneScenario: Scenario = {
  id: "control-data-plane",
  prompt:
    "Draw our Envoy Gateway setup as a control plane above a data plane: the platform team changes routes through Envoy Gateway, which pushes them to the Envoy proxy; shoppers reach the shop service through the proxy, and Prometheus collects error rates. Show that route changes never travel on the request path.",
  theme: "technical",
  script: controlDataPlane,
  landed: (end) => {
    const drawn = texts(end, "control-data-plane")
    return drawn.includes("Control plane") && drawn.includes("Data plane")
  },
  wrong: (slide) =>
    controlDataPlane(slide, {
      elements: [
        flatPart("Platform team", "People"),
        flatPart("Shoppers", "People"),
        flatPart("Envoy Gateway", "Interfaces"),
        flatPart("Envoy proxy", "Interfaces"),
      ],
    }),
  reason: "tool",
}

const unmarked = [
  { name: "Acme", layer: "Tenants", type: "Standard plan", technology: "" },
  { name: "Birch", layer: "Tenants", type: "Standard plan", technology: "" },
  { name: "Shop app", layer: "App tier", type: "Containers", technology: "" },
  { name: "Orders", layer: "Storage tier", type: "Database", technology: "Aurora" },
]

export const tenancyModelScenario: Scenario = {
  id: "tenancy-model",
  prompt:
    "Compare how our SaaS tenants share AWS resources, following the SaaS Lens: Acme and Birch on the standard plan and Cobalt on premium all share the app tier; Acme and Birch share one orders database while Cobalt gets its own. Show that only the premium tenant gets its own database.",
  theme: "consulting",
  script: tenancyModel,
  landed: (end) => texts(end, "tenancy-model").some((text) => /bridged/.test(text)),
  wrong: (slide) =>
    tenancyModel(slide, {
      elements: unmarked,
      links: [
        { from: "Acme", to: "Shop app", over: "HTTPS" },
        { from: "Shop app", to: "Orders", over: "SQL" },
      ],
    }),
  reason: "tool",
}
