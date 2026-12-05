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

const hubAndSpokeNetwork = place("hub-and-spoke-network")

const part = (name: string, layer: string, zone: string, type: string) => ({
  name,
  layer,
  zone,
  type,
  technology: "",
  does: "",
})

const twoSpokes = {
  elements: [
    part("Web app", "Front end", "Web 10.1.0.0/16", "App service"),
    part("Azure Firewall", "Hub", "Hub 10.0.0.0/16", "Firewall"),
    part("Shop API", "Back end", "Shop 10.2.0.0/16", "Kubernetes"),
  ],
  links: [
    { from: "Web app", to: "Azure Firewall", over: "VNet peering" },
    { from: "Azure Firewall", to: "Shop API", over: "VNet peering" },
  ],
}

export const hubAndSpokeNetworkScenario: Scenario = {
  id: "hub-and-spoke-network",
  prompt:
    "Draw our Azure hub and spoke network: the Web spoke 10.1.0.0/16 and the Shop spoke 10.2.0.0/16 peer with a hub VNet 10.0.0.0/16 that runs Azure Firewall. Show that Web reaches Shop only through the firewall, with the Web route table sending 10.2.0.0/16 via Azure Firewall.",
  theme: "consulting",
  script: (slide) => hubAndSpokeNetwork(slide, twoSpokes),
  landed: (end) =>
    texts(end, "hub-and-spoke-network").some((text) =>
      /Route table of .+: 10\.2\.0\.0\/16 via Azure Firewall/.test(text),
    ),
  wrong: (slide) => hubAndSpokeNetwork(slide, { ...twoSpokes, route: "" }),
  reason: "tool",
}
