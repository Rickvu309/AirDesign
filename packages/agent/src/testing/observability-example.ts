import * as doom from "@airdesign/doom"
import { blockOf } from "@airdesign/taste"

import type { Scenario } from "./suite-architecture.js"

const signalScript = (slide: string, props: Readonly<Record<string, unknown>> = {}) => `
const v = variables({})
insert({ kind: "block", block: "observability-pipeline", parent: "${slide}", box: { x: v["layout.margin.side"], y: v["layout.region.body.y"], w: v["layout.region.body.w"], h: v["layout.region.body.h"] }, ...${JSON.stringify(props)} })`

function leanElements() {
  const sample = blockOf("observability-pipeline")?.props.elements?.default
  if (!Array.isArray(sample)) throw new Error("The observability eval needs the sample elements")
  return sample.map((part: { readonly type: string; readonly does: string }) =>
    part.type === "Alert rule" ? part : { ...part, does: "" },
  )
}

const oneChain = {
  elements: [
    { name: "Checkout API", layer: "Source", type: "", technology: "Amazon EKS", does: "Writes logs" },
    { name: "Log agent", layer: "Collect", type: "Collector", technology: "", does: "Ships logs" },
    { name: "CloudWatch", layer: "Store", type: "Backend", technology: "", does: "Keeps 30 days" },
    { name: "Error board", layer: "Read", type: "Dashboard", technology: "", does: "Shows errors" },
  ],
  links: [
    { from: "Checkout API", to: "Log agent", says: "JSON logs", over: "OTLP" },
    { from: "Log agent", to: "CloudWatch", says: "Parsed logs", over: "HTTPS" },
    { from: "CloudWatch", to: "Error board", says: "Error logs", over: "query" },
  ],
}

const onDeck = (end: doom.Doom) => [...end.nodes.values()].filter((node) => doom.onDeck(end.nodes, node.id))
const texts = (end: doom.Doom) => onDeck(end).map((node) => doom.propOf(node, "text")?.chars ?? "")
const besideName = (end: doom.Doom, name: string) => {
  const named = onDeck(end).find((node) => doom.propOf(node, "text")?.chars === name)
  const holder = named === undefined ? undefined : doom.parentOf(named)?.id
  return onDeck(end)
    .filter((node) => holder !== undefined && doom.parentOf(node)?.id === holder)
    .map((node) => doom.propOf(node, "text")?.chars ?? "")
}
const lineLabels = (end: doom.Doom) =>
  onDeck(end).flatMap((node) => {
    const text = doom.propOf(node, "text")?.chars ?? ""
    return doom.propOf(node, "geometry")?.kind === "line" && text !== "" ? [text] : []
  })

export const observabilityScenario: Scenario = {
  id: "architecture-observability-pipeline",
  prompt:
    "Draw how checkout telemetry on Kubernetes reaches its backends in three lanes: logs through a log agent to CloudWatch, metrics through a scraper to Prometheus, and traces through a trace agent to X-Ray and a trace dashboard. Add the Slow checkout alert rule on Prometheus that pages on-call. Label every hand-off with the signal and its protocol.",
  script: (slide) => signalScript(slide, { elements: leanElements() }),
  wrong: (slide) => signalScript(slide, oneChain),
  theme: "technical",
  landed: (end) =>
    ["Logs", "Metrics", "Traces"].every((lane) => texts(end).includes(lane)) &&
    texts(end).some((text) => text.includes("Slow checkout")) &&
    besideName(end, "oncall-pages").some((text) => text.includes("Destination")) &&
    besideName(end, "Trace view").some((text) => text.includes("Dashboard")) &&
    lineLabels(end).length === 9 &&
    lineLabels(end).every((label) => !label.includes("[")),
  reason: "landed",
}
