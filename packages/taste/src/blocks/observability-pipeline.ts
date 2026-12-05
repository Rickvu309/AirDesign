import { BlockPropertyError, counts, filled, items } from "../block-props.js"
import { defineBlock } from "./define-block.js"
import { buildStageBlock, stageFormOf, stageSize, type StageBlock, type StageInput } from "./stage-block.js"
import type { ZonePart } from "./zone-layout.js"
import type { ZoneLink } from "./zone-links.js"

const parts = [
  {
    name: "Checkout pods",
    layer: "Source",
    lane: "Logs",
    type: "",
    technology: "Amazon EKS",
    does: "Writes JSON logs",
    icon: "aws/eks",
  },
  {
    name: "Checkout API",
    layer: "Source",
    lane: "Metrics",
    type: "",
    technology: "Amazon EKS",
    does: "Times requests",
    icon: "aws/eks",
  },
  {
    name: "Payment API",
    layer: "Source",
    lane: "Traces",
    type: "",
    technology: "Amazon EKS",
    does: "Emits spans",
    icon: "aws/eks",
  },
  {
    name: "Log pipeline",
    layer: "Collect",
    lane: "Logs",
    type: "Collector",
    technology: "OpenTelemetry",
    does: "",
    icon: "tech/opentelemetry",
  },
  {
    name: "Metric pipeline",
    layer: "Collect",
    lane: "Metrics",
    type: "Collector",
    technology: "OpenTelemetry",
    does: "",
    icon: "tech/opentelemetry",
  },
  {
    name: "Trace pipeline",
    layer: "Collect",
    lane: "Traces",
    type: "Collector",
    technology: "OpenTelemetry",
    does: "",
    icon: "tech/opentelemetry",
  },
  {
    name: "CloudWatch Logs",
    layer: "Store",
    lane: "Logs",
    type: "Backend",
    technology: "",
    does: "Keeps 30 days",
    icon: "aws/cloudwatch",
  },
  {
    name: "Prometheus",
    layer: "Store",
    lane: "Metrics",
    type: "Backend",
    technology: "",
    does: "Keeps 15 days",
    icon: "tech/prometheus",
  },
  {
    name: "X-Ray",
    layer: "Store",
    lane: "Traces",
    type: "Backend",
    technology: "",
    does: "Indexes traces",
    icon: "aws/x-ray",
  },
  {
    name: "HighLatency",
    layer: "Read",
    lane: "Metrics",
    type: "Alert rule",
    technology: "",
    does: "Pages PagerDuty",
    icon: "tech/grafana",
  },
  {
    name: "Latency board",
    layer: "Read",
    lane: "Traces",
    type: "Dashboard",
    technology: "",
    does: "Shows slow calls",
    icon: "tech/grafana",
  },
] satisfies readonly ZonePart[]

const links = [
  { from: "Checkout pods", to: "Log pipeline", says: "JSON logs", over: "OTLP" },
  { from: "Checkout API", to: "Metric pipeline", says: "Latency metrics", over: "HTTP" },
  { from: "Payment API", to: "Trace pipeline", says: "Request spans", over: "OTLP" },
  { from: "Log pipeline", to: "CloudWatch Logs", says: "Parsed logs", over: "HTTPS" },
  { from: "Metric pipeline", to: "Prometheus", says: "Time series", over: "HTTPS" },
  { from: "Trace pipeline", to: "X-Ray", says: "Sampled traces", over: "HTTPS" },
  { from: "Prometheus", to: "HighLatency", says: "p99 latency", over: "PromQL" },
  { from: "X-Ray", to: "Latency board", says: "Slow traces", over: "HTTPS" },
] satisfies readonly ZoneLink[]

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `observability-pipeline: ${note}`)
}

const signals = ["Logs", "Metrics", "Traces"] as const
const elsewhere = "For one undifferentiated collection-and-storage chain, use data-pipeline"
const typed = (pattern: RegExp) => (part: ZonePart) => pattern.test(part.type)
const dashboard = typed(/\b(dashboard|visuali[sz]ation)\b/i)
const alertRule = typed(/\balert rule\b/i)
const store = typed(/\b(backend|storage|store)\b/i)

function signalFlow(elements: readonly ZonePart[], flows: readonly ZoneLink[]) {
  const laneOf = (part: ZonePart) => part.lane?.trim().toLowerCase() ?? ""
  const missing = signals.filter((signal) => !elements.some((part) => laneOf(part) === signal.toLowerCase()))
  if (missing.length > 0)
    refuse(
      "elements",
      `put the parts in three signal lanes named Logs, Metrics and Traces; ${missing.join(", ")} has no part. ${elsewhere}`,
    )
  const named = new Map(elements.map((part) => [part.name.trim(), part]))
  const into = (part: ZonePart) => flows.filter(({ to }) => to.trim() === part.name.trim())
  const out = (part: ZonePart) => flows.filter(({ from }) => from.trim() === part.name.trim())
  const reaches = (part: ZonePart, seen = new Set<string>()): boolean =>
    store(part) ||
    out(part).some(({ to }) => {
      const next = named.get(to.trim())
      if (next === undefined || seen.has(to.trim())) return false
      seen.add(to.trim())
      return reaches(next, seen)
    })
  const first = elements[0]?.layer.trim()
  for (const signal of signals) {
    const sources = elements.filter((part) => laneOf(part) === signal.toLowerCase() && part.layer.trim() === first)
    if (sources.length === 0 || !sources.every((part) => reaches(part)))
      refuse(
        "links",
        `start the ${signal} lane with a source in ${String(first)} and link it through a collector to the backend (type Backend) that stores it`,
      )
  }
  const boards = elements.filter(dashboard)
  if (!boards.some((board) => into(board).some(({ from }) => store(named.get(from.trim()) ?? board))))
    refuse("elements", "add a dashboard (type Dashboard) and link it from the backend it reads")
  const rule = elements
    .filter(alertRule)
    .find((each) => into(each).some(({ from }) => from.trim() !== "") && each.does.trim() !== "")
  if (rule === undefined)
    refuse(
      "elements",
      'add an alert rule (type Alert rule) linked from the signal or backend it evaluates, and name the destination it notifies in its does, such as "Pages PagerDuty on-call"',
    )
}

const slide = counts({ stages: 4, across: 3, elements: 12, links: 16 })
const poster = counts({ stages: 5, across: 3, elements: 14, links: 20, zones: 8 })

const spec: StageBlock = {
  frame: "Observability pipeline",
  refuse,
  slide,
  poster,
  splitBy: () => "To fit it, split it by workload or by alert group, repeating the signal and backend names",
  cardStyle: (part) => (store(part) ? { tone: "light", emphasis: "emphasised" } : { tone: "quiet" }),
  key: [
    { part: "swatch", props: { mark: "group" }, words: "Stage" },
    { part: "arrow", words: "Signal [protocol]" },
  ],
  posterKey: [
    { part: "swatch", props: { mark: "group" }, words: "Stage" },
    { part: "arrow", words: "Signal hand-off, numbered as in Steps" },
  ],
  minimum: { w: "{sizing.observabilityPipeline.minimum.w}", h: "{sizing.observabilityPipeline.minimum.h}" },
  sizes: (kit) => ({
    gutterLimit: kit.number("{sizing.observabilityPipeline.gutter}"),
    inset: kit.number("{sizing.observabilityPipeline.inset}"),
    cardFloor: kit.number("{sizing.observabilityPipeline.card}"),
    rowGap: kit.number("{sizing.observabilityPipeline.rowGap}"),
  }),
  icons: "{sizing.observabilityPipeline.icons}",
  compact: "{sizing.observabilityPipeline.compact}",
}

const formOf = stageFormOf(slide)

export const observabilityPipeline = defineBlock({
  name: "observability-pipeline",
  need: "explain",
  family: "architecture-diagrams",
  checkLines: true,
  purpose: "Trace logs, metrics and traces to backends, dashboards and an alert.",
  guidance:
    "Use to trace each telemetry signal from its source through collection to the backend that stores it, with the dashboards that read it and an alert branch. Put the stages in order through elements.layer, such as Source, Collect, Store and Read, and the signals in lanes named Logs, Metrics and Traces through elements.lane. Set type to Backend for each store. Add a part of type Dashboard linked from the backend it reads. Add an alert rule (type Alert rule) in the last stage, linked from the backend it evaluates, and name the destination it notifies in its does. A shared collector is fine when each signal still has its own link. Use two words or more in says to name the signal, and use over for the protocol. Size auto turns a larger system, up to 14 parts, into a poster on a wide slide that numbers each link and lists its says in Steps. Split a larger one by workload or alert group. For one undifferentiated collection-and-storage chain, use data-pipeline. Write the operational question or finding in title.",
  layout: "graph",
  fitWidth: true,
  formOf,
  minimum: { w: "{sizing.observabilityPipeline.minimum.w}", h: "{sizing.observabilityPipeline.minimum.h}" },
  props: {
    size: stageSize,
    title: filled("Checkout latency pages on-call; traces show why"),
    elements: items(
      ["name", "layer", "type", "technology", "does"],
      parts,
      { min: 6, max: poster.elements, deferMax: true },
      ["icon", "lane"],
    ),
    links: items(["from", "to", "says", "over"], links, { min: 5, max: poster.links, deferMax: true }),
  },
  variants: [],
  advice: "Shorten a link label or split the system by workload or alert group.",
  build: (input, kit, _form, width) => {
    signalFlow(input.elements, input.links)
    return buildStageBlock(spec, input as StageInput, kit, width)
  },
})
