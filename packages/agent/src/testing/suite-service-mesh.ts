import * as doom from "@airdesign/doom"

import type { Scenario } from "./suite-architecture.js"

const place = (slide: string, props: Readonly<Record<string, unknown>> = {}) => `
const v = variables({})
insert({ kind: "block", block: "service-mesh", parent: "${slide}", box: { x: v["layout.margin.side"], y: v["layout.region.body.y"] }, ...${JSON.stringify(props)} })`

const texts = (end: doom.Doom) => {
  const diagram = [...end.nodes.values()].find((node) => doom.propOf(node, "origin")?.block === "service-mesh")
  if (diagram === undefined) return []
  return doom.descendantsOf(end, diagram.id).map((node) => doom.propOf(node, "text")?.chars ?? "")
}

const part = (name: string, layer: string, zone: string, type: string, technology: string) => ({
  name,
  layer,
  zone,
  type,
  technology,
  does: "",
})

const orders = {
  elements: [
    part("Orders service", "Workloads", "Orders pod", "Workload", "Node.js"),
    part("Stock service", "Workloads", "Stock pod", "Workload", "Go"),
    part("Orders sidecar", "Sidecar proxies", "Orders pod", "Proxy", "Envoy"),
    part("Stock sidecar", "Sidecar proxies", "Stock pod", "Proxy", "Envoy"),
    part("Istiod", "Control plane", "", "Controller", "Istio"),
  ],
  links: [
    { from: "Orders service", to: "Orders sidecar", over: "localhost" },
    { from: "Orders sidecar", to: "Stock sidecar", over: "mTLS" },
    { from: "Stock sidecar", to: "Stock service", over: "localhost" },
    { from: "Istiod", to: "Orders sidecar", over: "xDS" },
    { from: "Istiod", to: "Stock sidecar", over: "xDS" },
  ],
  path: ["Orders service", "Orders sidecar", "Stock sidecar", "Stock service"],
  title: "Orders reaches Stock only through the two sidecar proxies",
}

export const serviceMeshScenario: Scenario = {
  id: "service-mesh",
  prompt:
    "Draw our Istio sidecar mesh: the Orders service and the Stock service each run in their own pod beside an Envoy sidecar proxy. Orders calls Stock only proxy to proxy over mutual TLS, and Istiod pushes configuration to both proxies.",
  theme: "consulting",
  script: (slide) => place(slide, orders),
  landed: (end) => {
    const drawn = texts(end)
    return drawn.includes("Orders pod") && drawn.includes("Stock pod") && drawn.some((text) => text.includes("mTLS"))
  },
  wrong: (slide) => place(slide, { ...orders, links: orders.links.filter(({ from }) => from !== "Istiod") }),
  reason: "tool",
}
