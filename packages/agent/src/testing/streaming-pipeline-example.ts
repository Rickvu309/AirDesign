import * as doom from "@airdesign/doom"

import type { Scenario } from "./suite-architecture.js"

const streamScript = (slide: string, props: Readonly<Record<string, unknown>>) => `
const v = variables({})
insert({ kind: "block", block: "streaming-pipeline", parent: "${slide}", box: { x: v["layout.margin.side"], y: v["layout.region.body.y"], w: v["layout.region.body.w"], h: v["layout.region.body.h"] }, ...${JSON.stringify(props)} })`

const elements = [
  { name: "Order API", layer: "Producer", type: "Producer", technology: "AWS Lambda", does: "", icon: "aws/lambda" },
  ...[0, 1].map((at) => ({
    name: `orders-${String(at)}`,
    layer: "orders",
    type: "Partition",
    technology: "Amazon MSK",
    does: "",
    icon: "aws/msk",
  })),
  ...[1, 2].map((at) => ({
    name: `fraud-${String(at)}`,
    layer: "fraud",
    type: "Group member",
    technology: "Kafka Streams",
    does: "",
    icon: "tech/kafka",
  })),
]

const links = [
  { from: "Order API", to: "orders", says: "New orders", over: "Kafka" },
  ...[0, 1].map((at) => ({
    from: `orders-${String(at)}`,
    to: `fraud-${String(at + 1)}`,
    says: "Owned orders",
    over: "Kafka",
  })),
]

const stream = {
  title: "Each fraud member owns one orders partition",
  elements,
  links,
  key: "account_id",
  retention: "3 days",
  window: "",
  checkpoint: "Score state and offsets to S3",
}

const onDeck = (end: doom.Doom) => [...end.nodes.values()].filter((node) => doom.onDeck(end.nodes, node.id))
const texts = (end: doom.Doom) =>
  onDeck(end).map((node) => (doom.propOf(node, "text")?.chars ?? "").replace(/\s+/g, " "))
const lineLabels = (end: doom.Doom) =>
  onDeck(end).flatMap((node) => {
    const text = doom.propOf(node, "text")?.chars ?? ""
    return doom.propOf(node, "geometry")?.kind === "line" && text !== "" ? [text] : []
  })

export const streamingPipelineScenario: Scenario = {
  id: "architecture-streaming-pipeline",
  prompt:
    "Draw the Amazon MSK orders topic, keyed by account_id and kept 3 days, with partitions orders-0 and orders-1 fed by the Order API on AWS Lambda. Each partition is owned by one member of the Kafka Streams fraud group, fraud-1 and fraud-2, which checkpoints its score state and offsets to S3. Label every link with what it carries and how it travels.",
  theme: "technical",
  script: (slide) => streamScript(slide, stream),
  wrong: (slide) => streamScript(slide, { elements, links }),
  landed: (end) =>
    ["orders-0", "orders-1", "fraud-1", "fraud-2"].every((name) => texts(end).some((text) => text.startsWith(name))) &&
    texts(end).some((text) => text.includes("account_id") && text.includes("3 days")) &&
    texts(end).some((text) => /state and offsets/.test(text)) &&
    lineLabels(end).length === 3 &&
    lineLabels(end).every((label) => /\[Kafka\]$/.test(label.replace(/\s+/g, " "))),
  reason: "tool",
}
