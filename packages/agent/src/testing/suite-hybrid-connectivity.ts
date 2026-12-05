import * as doom from "@airdesign/doom"

import type { Scenario } from "./suite-architecture.js"

const block = "hybrid-connectivity"

const place = (slide: string, props: Readonly<Record<string, unknown>> = {}) => `
const v = variables({})
insert({ kind: "block", block: "${block}", parent: "${slide}", box: { x: v["layout.margin.side"], y: v["layout.region.body.y"] }, ...${JSON.stringify(props)} })`

export const hybridConnectivityScenario: Scenario = {
  id: block,
  prompt:
    "Draw our on-premises to AWS connection. The core router normally reaches the transit gateway via 10 Gbps Direct Connect at Equinix DC2. If it fails, the VPN device reaches the VPN gateway at 1.25 Gbps per tunnel.",
  theme: "technical",
  script: place,
  landed: (end) => {
    const diagram = [...end.nodes.values()].find((node) => doom.propOf(node, "origin")?.block === block)
    if (diagram === undefined) return false
    const labels = doom
      .descendantsOf(end, diagram.id)
      .filter((node) => doom.propOf(node, "geometry")?.kind === "line")
      .map((node) => doom.propOf(node, "text")?.chars ?? "")
    return (
      labels.some((label) => /Normal traffic \[Direct Connect, Equinix DC2,\s+10\s+Gbps\]/.test(label)) &&
      labels.some((label) => /Takes over on failure \[IPsec VPN,\s+1\.25\s+Gbps\/tunnel\]/.test(label))
    )
  },
  wrong: (slide) =>
    place(slide, { path: [], links: [{ from: "Core router", to: "Transit gateway", over: "Direct Connect" }] }),
  reason: "tool",
}
