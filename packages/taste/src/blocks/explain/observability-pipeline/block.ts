import { BlockPropertyError, counts, filled, items, names, advise, quote } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import {
  pathRead,
  buildStageBlock,
  stageFormOf,
  stageSize,
  type StageBlock,
  type StageInput,
  stageFills,
  stagePosterFills,
} from "../../../families/pipelines/index.js"
import type { ZonePart } from "../../../families/zones/index.js"
import type { ZoneLink } from "../../../families/zones/index.js"

const parts = [
  {
    name: "Checkout",
    layer: "Source",
    lane: "Metrics",
    type: "",
    technology: "Kubernetes",
    does: "",
    icon: "lucide/shopping-cart",
  },
  {
    name: "Web pods",
    layer: "Source",
    lane: "Logs",
    type: "",
    technology: "Kubernetes",
    does: "",
    icon: "lucide/boxes",
  },
  {
    name: "Payments",
    layer: "Source",
    lane: "Traces",
    type: "",
    technology: "Kubernetes",
    does: "",
    icon: "lucide/credit-card",
  },
  {
    name: "Log agent",
    layer: "Collect",
    lane: "Logs",
    type: "",
    technology: "CloudWatch",
    does: "",
    icon: "lucide/file-text",
  },
  {
    name: "Scraper",
    layer: "Collect",
    lane: "Metrics",
    type: "",
    technology: "Prometheus",
    does: "",
    icon: "lucide/gauge",
  },
  {
    name: "Trace agent",
    layer: "Collect",
    lane: "Traces",
    type: "",
    technology: "X-Ray",
    does: "",
    icon: "lucide/waypoints",
  },
  {
    name: "CloudWatch",
    layer: "Backends",
    lane: "Logs",
    type: "Backend",
    technology: "",
    does: "Keeps 30 days",
    icon: "lucide/database",
  },
  {
    name: "Prometheus",
    layer: "Backends",
    lane: "Metrics",
    type: "Backend",
    technology: "",
    does: "Keeps 15 days",
    icon: "lucide/database",
  },
  {
    name: "X-Ray",
    layer: "Backends",
    lane: "Traces",
    type: "Backend",
    technology: "",
    does: "Keeps traces",
    icon: "lucide/database",
  },
  {
    name: "Slow checkout",
    layer: "Read",
    lane: "Metrics",
    type: "Alert rule",
    technology: "Grafana",
    does: "",
    icon: "lucide/bell",
  },
  {
    name: "Trace view",
    layer: "Read",
    lane: "Traces",
    type: "Dashboard",
    technology: "Grafana",
    does: "",
    icon: "lucide/chart-line",
  },
  {
    name: "oncall-pages",
    layer: "Respond",
    lane: "Metrics",
    type: "Destination",
    technology: "EventBridge",
    does: "",
    icon: "lucide/smartphone",
  },
] satisfies readonly ZonePart[]

const links = [
  { from: "Web pods", to: "Log agent", says: "Log lines", over: "push" },
  { from: "Checkout", to: "Scraper", says: "Latency metrics", over: "pull" },
  { from: "Payments", to: "Trace agent", says: "Request spans", over: "push" },
  { from: "Log agent", to: "CloudWatch", says: "Parsed logs", over: "write" },
  { from: "Scraper", to: "Prometheus", says: "Time series", over: "write" },
  { from: "Trace agent", to: "X-Ray", says: "Sampled traces", over: "write" },
  { from: "Prometheus", to: "Slow checkout", says: "Query tail latency", over: "query" },
  { from: "X-Ray", to: "Trace view", says: "Slow traces", over: "query" },
  { from: "Slow checkout", to: "oncall-pages", says: "Page on-call", over: "page" },
] satisfies readonly ZoneLink[]

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `observability-pipeline: ${note}`)
}
const wish = (field: string, note: string) => advise(field, "block-form", note)

const signals = ["Logs", "Metrics", "Traces"] as const
const elsewhere = "For one undifferentiated collection-and-storage chain, use data-pipeline"
const typed = (pattern: RegExp) => (part: ZonePart) => pattern.test(part.type)
const dashboard = typed(/\b(dashboard|visuali[sz]ation)\b/i)
const alertRule = typed(/\balert rule\b/i)
const destination = typed(/\bdestination\b/i)
const store = typed(/\b(backend|storage|store)\b/i)

function signalFlow(elements: readonly ZonePart[], flows: readonly ZoneLink[]) {
  const laneOf = (part: ZonePart) => part.lane?.trim().toLowerCase() ?? ""
  const missing = signals.filter((signal) => !elements.some((part) => laneOf(part) === signal.toLowerCase()))
  if (missing.length > 0)
    wish(
      "elements",
      `no part is in a lane named ${missing.join(" or ")}. Put the parts in signal lanes named Logs, Metrics and Traces. ${elsewhere}.`,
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
  for (const signal of signals.filter((each) => !missing.includes(each))) {
    const sources = elements.filter((part) => laneOf(part) === signal.toLowerCase() && part.layer.trim() === first)
    if (sources.length === 0 || !sources.every((part) => reaches(part)))
      wish(
        "links",
        `the ${signal} lane does not run from a source in ${quote(String(first))} to a backend. Start it there and link it through a collector to the part of type Backend that stores it.`,
      )
  }
  const boards = elements.filter(dashboard)
  if (!boards.some((board) => into(board).some(({ from }) => store(named.get(from.trim()) ?? board))))
    wish(
      "elements",
      "no dashboard reads a backend. Add a dashboard (type Dashboard) and link it from the backend it reads.",
    )
  const rule = elements
    .filter(alertRule)
    .find(
      (each) => into(each).some(({ from }) => from.trim() !== "") && (each.does.trim() !== "" || out(each).length > 0),
    )
  if (rule === undefined)
    wish(
      "elements",
      "no alert rule says what it watches and whom it tells. Add an alert rule (type Alert rule) linked from the backend it evaluates, and name the destination it notifies in its does.",
    )
}

const slide = counts({ stages: 5, across: 3, elements: 12, links: 16 })
const poster = counts({ stages: 5, across: 3, elements: 14, links: 20, zones: 8 })

const spec: StageBlock = {
  frame: "Observability pipeline",
  refuse,
  slide,
  poster,
  splitBy: () => "To fit it, split it by workload or by alert group, repeating the signal and backend names",
  cardStyle: () => ({ tone: "quiet" }),
  lit: (elements) => {
    const alerts = new Set(elements.filter(alertRule).map(({ name }) => name.trim()))
    return ({ from, to }) => alerts.has(from.trim()) || alerts.has(to.trim())
  },
  key: [],
  minimum: { w: "{sizing.observabilityPipeline.minimum.w}", h: "{sizing.observabilityPipeline.minimum.h}" },
  drops: true,
  sizes: (kit) => ({
    gutterLimit: kit.number("{sizing.observabilityPipeline.gutter}"),
    inset: kit.number("{sizing.observabilityPipeline.inset}"),
    cardFloor: kit.number("{sizing.observabilityPipeline.card}"),
    rowGap: kit.number("{sizing.observabilityPipeline.rowGap}"),
    share: kit.number("{sizing.observabilityPipeline.share}"),
  }),
  compact: "{sizing.observabilityPipeline.compact}",
  compactBare: true,
}

const formOf = stageFormOf(slide)

export const observabilityPipeline = defineBlock({
  name: "observability-pipeline",
  evidence: ["Logs, metrics and traces through collectors to backends, dashboards and alerts"],
  family: "architecture-diagrams",
  checkLines: true,
  purpose: "Trace logs, metrics and traces to backends, dashboards and an alert.",
  guidance:
    "Use to trace each telemetry signal from its source through collection to the backend that stores it, with the dashboards that read it and an alert branch. Put the stages in order through elements.layer, such as Source, Collect, Store and Read, and the signals in lanes named Logs, Metrics and Traces through elements.lane. Set type to Backend for each store. Add a part of type Dashboard linked from the backend it reads. Add an alert rule (type Alert rule) in the last stage, linked from the backend it evaluates, and name the destination it notifies in its does. A shared collector is fine when each signal still has its own link. Use two words or more in says to name the signal, and use over for how it is delivered. Size auto turns a larger system, up to 14 parts, into a poster on a wide slide that draws the same tiles and routes on the whole page. Split a larger one by workload or alert group. For one undifferentiated collection-and-storage chain, use data-pipeline. Write the operational question or finding in title. List the parts of the one relationship to light in path, in order, or set path to [] to light none; a path naming no part lights the links into and out of the alert rule.",
  layout: "graph",
  leastWhenNarrow: true,
  fill: (props, kit) =>
    formOf(props) === "poster" ? stagePosterFills(kit) : stageFills(kit, props.elements, props.links, props),
  fitWidth: true,
  formOf,
  minimum: { w: "{sizing.observabilityPipeline.minimum.w}", h: "{sizing.observabilityPipeline.minimum.h}" },
  props: {
    size: stageSize,
    title: filled("Checkout latency pages on-call; traces show why"),
    path: names(["Prometheus", "Slow checkout", "oncall-pages"], { min: 0, max: 6, deferMax: true }),
    elements: items(
      ["name", "layer", "type", "technology", "does"],
      parts,
      { min: 6, max: poster.elements, deferMax: true, least: 2 },
      ["icon", "lane"],
    ),
    links: items(["from", "to", "says", "over"], links, { min: 5, max: poster.links, deferMax: true, least: 1 }),
  },
  variants: [],
  advice: "Shorten a link label or split the system by workload or alert group.",
  build: (input, kit, _form, width) => {
    pathRead(input.path)
    signalFlow(input.elements, input.links)
    const names = kit.number("{sizing.observabilityPipeline.compact}") > 0 && formOf(input as StageInput) !== "poster"
    if (!names) return buildStageBlock(spec, input as StageInput, kit, width)
    const gone = new Set(input.elements.filter(destination).map(({ name }) => name.trim()))
    const elements = input.elements.filter(({ name }) => !gone.has(name.trim()))
    const links = input.links.filter(({ from, to }) => !gone.has(from.trim()) && !gone.has(to.trim()))
    return buildStageBlock(spec, { ...input, elements, links } as StageInput, kit, width)
  },
})
