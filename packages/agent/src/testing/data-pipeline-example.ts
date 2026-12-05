import * as doom from "@airdesign/doom"
import { blockOf } from "@airdesign/taste"

import type { Scenario } from "./suite-architecture.js"

const pipelineScript = (slide: string, props: Readonly<Record<string, unknown>> = {}) => `
const v = variables({})
insert({ kind: "block", block: "data-pipeline", parent: "${slide}", box: { x: v["layout.margin.side"], y: v["layout.region.body.y"], w: v["layout.region.body.w"], h: v["layout.region.body.h"] }, ...${JSON.stringify(props)} })`

function pipelineElements() {
  const sample = blockOf("data-pipeline")?.props.elements?.default
  if (!Array.isArray(sample)) throw new Error("The data-pipeline eval needs the sample elements")
  const used = new Set<string>()
  return sample.map((part: unknown) => {
    if (typeof part !== "object" || part === null || !("icon" in part) || typeof part.icon !== "string") return part
    if (used.has(part.icon)) return { ...part, icon: "" }
    used.add(part.icon)
    return part
  })
}

const genericFlow = {
  elements: [
    { name: "Order events", layer: "Collect", type: "Service", technology: "Amazon S3", does: "Stores events" },
    { name: "Daily totals", layer: "Serve", type: "Service", technology: "Athena", does: "Totals orders" },
  ],
  links: [{ from: "Order events", to: "Daily totals", says: "Totals orders", over: "SQL" }],
}

const dataPipelineExample = {
  prompt:
    "Draw the AWS lakehouse that joins tax events to point-of-sale orders. Land orders_raw and tax_raw in Amazon S3 Bronze. Show a Glue job that enforces the order schema and joins tax events, and a Glue Spark job on the other tax branch that drops duplicate tax events. Store orders_clean and tax_clean separately in Amazon S3 Silver. Distinguish the named datasets from their jobs and label every lineage link with the data it carries and its transport.",
  script: (slide: string) => pipelineScript(slide, { elements: pipelineElements() }),
  wrong: (slide: string) => pipelineScript(slide, genericFlow),
}

const onDeck = (end: doom.Doom) => [...end.nodes.values()].filter((node) => doom.onDeck(end.nodes, node.id))
const texts = (end: doom.Doom) => onDeck(end).map((node) => doom.propOf(node, "text")?.chars ?? "")
const icons = (end: doom.Doom) =>
  onDeck(end).flatMap((node) => {
    const geometry = doom.propOf(node, "geometry")
    return geometry?.kind === "icon" ? [geometry.name] : []
  })
const lineLabels = (end: doom.Doom) =>
  onDeck(end).flatMap((node) => {
    const text = doom.propOf(node, "text")?.chars ?? ""
    return doom.propOf(node, "geometry")?.kind === "line" && text !== "" ? [text] : []
  })

export const dataPipelineScenario: Scenario = {
  id: "architecture-data-pipeline",
  ...dataPipelineExample,
  theme: "technical",
  landed: (end) =>
    icons(end).filter((icon) => icon.startsWith("aws/")).length === 2 &&
    icons(end).includes("tech/spark") &&
    ["orders_raw", "tax_raw", "orders_clean", "tax_clean"].every((name) =>
      texts(end).some((text) => text.startsWith(name)),
    ) &&
    lineLabels(end).length === 5 &&
    lineLabels(end).every((label) => /\[S3\]$/.test(label)) &&
    texts(end).some((text) => text.includes("Enforces order schema")) &&
    texts(end).some((text) => text.includes("Drops duplicate tax events")),
  reason: "tool",
}
