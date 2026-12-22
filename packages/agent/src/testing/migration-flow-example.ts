import * as doom from "@airdesign/doom"

import type { Scenario } from "./suite-architecture.js"

const moveScript = (slide: string, props: Readonly<Record<string, unknown>> = {}) => `
const v = variables({})
insert({ kind: "block", block: "migration-flow", parent: "${slide}", box: { x: v["layout.margin.side"], y: v["layout.region.body.y"], w: v["layout.region.body.w"], h: v["layout.region.body.h"] }, ...${JSON.stringify(props)} })`

const directCopy = {
  elements: [
    {
      name: "orders",
      layer: "On premises",
      lane: "Before cutover",
      type: "Source",
      technology: "Oracle",
      does: "Orders",
    },
    {
      name: "orders copy",
      layer: "Cloud target",
      lane: "Before cutover",
      type: "Target",
      technology: "Aurora",
      does: "Copy",
    },
    {
      name: "orders live",
      layer: "Cloud target",
      lane: "After cutover",
      type: "Live",
      technology: "Aurora",
      does: "Serves",
    },
  ],
  links: [
    { from: "orders", to: "orders copy", says: "Copies rows", over: "SQL" },
    { from: "orders copy", to: "orders live", says: "Switches over", over: "DNS" },
  ],
}

const onDeck = (end: doom.Doom) => [...end.nodes.values()].filter((node) => doom.onDeck(end.nodes, node.id))
const texts = (end: doom.Doom) => onDeck(end).map((node) => doom.propOf(node, "text")?.chars ?? "")
const lineLabels = (end: doom.Doom) =>
  onDeck(end).flatMap((node) => {
    const text = doom.propOf(node, "text")?.chars ?? ""
    return doom.propOf(node, "geometry")?.kind === "line" && text !== "" ? [text] : []
  })

export const migrationFlowScenario: Scenario = {
  id: "architecture-migration-flow",
  prompt:
    "Draw the move of the on-premises Oracle orders database, Oracle Database 19c with 2.1 terabytes in 40 tables, to Amazon Aurora PostgreSQL. AWS DMS runs a full load plus change data capture into an orders replica. Show the source, the migration tool with its transfer mode and the cloud target, the cutover that repoints the orders app, and the live orders database after cutover apart from the replication path.",
  script: (slide) => moveScript(slide),
  wrong: (slide) => moveScript(slide, directCopy),
  theme: "technical",
  landed: (end) =>
    ["orders replica", "orders primary", "AWS DMS"].every((name) => texts(end).some((text) => text.includes(name))) &&
    texts(end).some((text) => text.includes("Full load, then sync")) &&
    lineLabels(end).length === 3 &&
    lineLabels(end).some((label) => label.startsWith("Cutover")),
  reason: "landed",
}
