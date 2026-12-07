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

const multiRegionFailover = place("multi-region-failover")

export const multiRegionFailoverScenario: Scenario = {
  id: "multi-region-failover",
  prompt:
    "Draw our Azure disaster recovery: Front Door sends shop traffic to East US 2 and fails over to West US 2 after 3 failed health probes. Azure SQL copies writes from East to West with a delay. The recovery time objective is 5 minutes and the recovery point objective is 5 seconds.",
  theme: "consulting",
  script: multiRegionFailover,
  landed: (end) => {
    const all = texts(end, "multi-region-failover")
    return (
      all.some((text) => /RTO\)\s+5\s+min/.test(text) && /RPO\)\s+5\s+s/.test(text)) &&
      all.includes("East US 2") &&
      all.some((text) => /^Active until \d+ failed/.test(text))
    )
  },
  wrong: (slide) => multiRegionFailover(slide, { rpo: "" }),
  reason: "tool",
}
