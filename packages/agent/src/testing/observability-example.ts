import * as doom from "@airdesign/doom"

import type { Scenario } from "./suite-architecture.js"

const signalScript = (slide: string, props: Readonly<Record<string, unknown>> = {}) => `
const v = variables({})
insert({ kind: "block", block: "observability-pipeline", parent: "${slide}", box: { x: v["layout.margin.side"], y: v["layout.region.body.y"], w: v["layout.region.body.w"], h: v["layout.region.body.h"] }, ...${JSON.stringify(props)} })`

const oneChain = {
  elements: [
    { name: "Checkout API", layer: "Source", type: "", technology: "Amazon EKS", does: "Writes logs" },
    { name: "Log agent", layer: "Collect", type: "Collector", technology: "", does: "Ships logs" },
    { name: "CloudWatch Logs", layer: "Store", type: "Backend", technology: "", does: "Keeps 30 days" },
    { name: "Error board", layer: "Read", type: "Dashboard", technology: "", does: "Shows errors" },
  ],
  links: [
    { from: "Checkout API", to: "Log agent", says: "JSON logs", over: "OTLP" },
    { from: "Log agent", to: "CloudWatch Logs", says: "Parsed logs", over: "HTTPS" },
    { from: "CloudWatch Logs", to: "Error board", says: "Error logs", over: "query" },
  ],
}

const onDeck = (end: doom.Doom) => [...end.nodes.values()].filter((node) => doom.onDeck(end.nodes, node.id))
const texts = (end: doom.Doom) => onDeck(end).map((node) => doom.propOf(node, "text")?.chars ?? "")
const lineLabels = (end: doom.Doom) =>
  onDeck(end).flatMap((node) => {
    const text = doom.propOf(node, "text")?.chars ?? ""
    return doom.propOf(node, "geometry")?.kind === "line" && text !== "" ? [text] : []
  })

export const observabilityScenario: Scenario = {
  id: "architecture-observability-pipeline",
  prompt:
    "Draw how checkout telemetry on Amazon EKS reaches its backends in three lanes: logs through an OpenTelemetry log pipeline to CloudWatch Logs, metrics through a metric pipeline to Prometheus, and traces through a trace pipeline to X-Ray and a latency dashboard. Add the HighLatency alert rule on Prometheus that pages PagerDuty. Label every hand-off with the signal and its protocol.",
  script: (slide) => signalScript(slide),
  wrong: (slide) => signalScript(slide, oneChain),
  theme: "technical",
  landed: (end) =>
    ["Logs", "Metrics", "Traces"].every((lane) => texts(end).includes(lane)) &&
    texts(end).some((text) => text.startsWith("HighLatency") && text.includes("Pages PagerDuty")) &&
    texts(end).some((text) => text.startsWith("Latency board") && text.includes("[Dashboard]")) &&
    lineLabels(end).length === 8 &&
    lineLabels(end).every((label) => /\[[^\]]+\]$/.test(label)),
  reason: "tool",
}
