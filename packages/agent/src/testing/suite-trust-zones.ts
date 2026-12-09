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

const trustZones = place("trust-zones")

export const trustZonesScenario: Scenario = {
  id: "trust-zones",
  prompt:
    "Show our trust zones from least to most trusted: customers on the internet reach web servers in the edge zone only through Application Gateway, which allows HTTPS from the internet, and the web servers reach Azure SQL in the restricted data zone only through a private endpoint that allows SQL from them. Everything else is denied in both directions.",
  theme: "technical",
  script: trustZones,
  landed: (end) => {
    const all = texts(end, "trust-zones")
    return (
      all.some((text) => /Data\s+\(restricted\)/.test(text)) &&
      all.some((text) => /denied in both directions/.test(text))
    )
  },
  wrong: (slide) => trustZones(slide, { denied: "" }),
  reason: "tool",
}
