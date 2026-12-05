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

const highAvailability = place("high-availability")

export const highAvailabilityScenario: Scenario = {
  id: "high-availability",
  prompt:
    "Show how our checkout in AWS eu-west-1 keeps serving when availability zone eu-west-1a fails: a load balancer health-checks checkout servers in eu-west-1a and eu-west-1b, each writing to the RDS orders database across both zones, and the standby in eu-west-1b is promoted.",
  theme: "technical",
  script: highAvailability,
  landed: (end) => texts(end, "high-availability").some((text) => /eu-west-1a\s+·\s+lost/.test(text)),
  wrong: (slide) => highAvailability(slide, { lost: "" }),
  reason: "tool",
}
