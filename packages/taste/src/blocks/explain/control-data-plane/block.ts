import { BlockPropertyError, counts, items, names, text } from "../../../block-props.js"
import type { Child } from "../../../block-tree.js"
import type { Kit } from "../../../parts/define-part.js"
import type { LegendEntry } from "../../../parts/legend.js"
import { fixedFacts } from "../../../fixed-facts.js"
import { titleMeaning } from "../../../families/charts/chart.js"
import { linkKey } from "../../../families/labels/card-labels.js"
import { defineBlock } from "../../../families/kit/define-block.js"
import { dashLinks, type Heavy, planeLinks, type PlaneLinks } from "./plane-links.js"
import { zoneLayout, type ZonePart } from "../../../families/zones/zone-layout.js"
import type { ZoneLink } from "../../../families/zones/zone-links.js"

const limits = counts({ layers: 3, parts: 6, across: 2, links: 4 })
const flat = { t: 0, r: 0, b: 0, l: 0 }
const level = [
  [0, fixedFacts.half],
  [1, fixedFacts.half],
]
const mesh = /\b(?:sidecars?|service mesh|mesh polic(?:y|ies)|istio|linkerd)\b/i

function refuse(field: string, note: string): never {
  throw new BlockPropertyError(field, `control-data-plane: ${note}`)
}

const part = (name: string, layer: string, zone: string, type: string, icon: string): ZonePart => ({
  name,
  layer,
  ...(zone === "" ? {} : { zone }),
  type,
  technology: "",
  does: "",
  ...(icon === "" ? {} : { icon }),
})

const elements: readonly ZonePart[] = [
  part("Platform team", "People", "Control plane", "Engineers", ""),
  part("Shoppers", "People", "Data plane", "Web browsers", ""),
  part("Envoy Gateway", "Interfaces", "Control plane", "Desired state interface", "tech/envoy"),
  part("Envoy proxy", "Interfaces", "Data plane", "Serving interface", "tech/envoy"),
  part("Prometheus", "Back end", "Control plane", "Metrics store", "tech/prometheus"),
  part("Shop service", "Back end", "Data plane", "Backend", "k8s/service"),
]

const configuration: readonly ZoneLink[] = [
  { from: "Platform team", to: "Envoy Gateway", over: "HTTPS" },
  { from: "Envoy Gateway", to: "Envoy proxy", says: "New routes", over: "HTTP/2" },
]
const telemetry: readonly ZoneLink[] = [{ from: "Shop service", to: "Prometheus", says: "Error rates", over: "HTTP" }]
const traffic: readonly ZoneLink[] = [
  { from: "Shoppers", to: "Envoy proxy", over: "HTTPS" },
  { from: "Envoy proxy", to: "Shop service", over: "HTTP" },
]

const zoneOf = ({ zone }: ZonePart) => zone?.trim() ?? ""

function twoPlanes(elements: readonly ZonePart[], planes: readonly string[], links: PlaneLinks) {
  const words = [...elements.flatMap(({ name, type, technology }) => [name, type, technology]), ...planes]
  const close = words.find((word) => mesh.test(word))
  if (close !== undefined)
    refuse("elements", `${close} names a sidecar or mesh policy: for sidecar proxies and mesh policy, use service-mesh`)
  const [control, data] = planes as [string, string]
  const first = elements[0]!.layer.trim()
  const stray = elements.find((each) => !planes.includes(zoneOf(each)))
  if (stray !== undefined) refuse("elements", `${stray.name} needs its plane in zone: ${control} or ${data}`)
  const planeOf = new Map(elements.map((each) => [each.name.trim(), zoneOf(each)]))
  const inPlane = (plane: string) => (name: string) => planeOf.get(name.trim()) === plane
  const people = new Set(elements.filter((each) => each.layer.trim() === first).map(({ name }) => name.trim()))
  const actor = (name: string) => people.has(name.trim())
  if (!elements.some(({ name }) => inPlane(control)(name)) || !elements.some(({ name }) => inPlane(data)(name)))
    refuse("elements", `put parts in both planes: ${control} above, ${data} below`)
  const desired = links.configuration.find(({ from, to }) => actor(from) && inPlane(control)(to))
  if (desired === undefined)
    refuse(
      "configuration",
      `link the people who set desired state to the desired-state interface in ${control}, such as a configuration API`,
    )
  const reconcile = links.configuration.some(({ from, to }) => inPlane(control)(from) && inPlane(data)(to))
  if (!reconcile)
    refuse(
      "configuration",
      `give a configuration or reconciliation link from ${control} down to the part in ${data} that applies it; for a two-zone split with ordinary links, use architecture`,
    )
  if (!links.telemetry.some(({ from, to }) => inPlane(data)(from) && inPlane(control)(to)))
    refuse("telemetry", `give a telemetry or status link from ${data} up to the part in ${control} that receives it`)
  const serving = links.traffic.find(({ from, to }) => actor(from) && inPlane(data)(to))
  if (serving === undefined) refuse("traffic", `link the people who send requests to the serving interface in ${data}`)
  if (!links.traffic.some(({ from, to }) => from === serving.to && inPlane(data)(to)))
    refuse("traffic", `continue the request from ${serving.to} to a serving dependency in ${data}, such as a backend`)
  const crossing = links.traffic.find(({ from, to }) => [from, to].some(inPlane(control)))
  if (crossing !== undefined)
    refuse(
      "traffic",
      `${crossing.from} to ${crossing.to} carries requests through ${control}: keep requests in ${data}, apart from configuration`,
    )
  if (desired.to === serving.to) refuse("traffic", "give the desired-state and serving interfaces as different parts")
  return [serving.from, serving.to, links.traffic.find(({ from }) => from === serving.to)!.to]
}

function requestLine(kit: Kit): Heavy {
  const { stroke, strokes } = kit.part("arrow", { name: "Request line", emphasis: "emphasised" }).props ?? {}
  if (stroke === undefined || strokes === undefined) throw new Error("An emphasised arrow needs a stroke")
  return { stroke, strokes }
}

function keyOf(kit: Kit): Child {
  const lines: LegendEntry[] = [
    { part: "arrow", props: { emphasis: "emphasised" }, words: "Thick: requests" },
    { part: "line", props: { dash: "dash", on: "columns", points: level }, words: "Dashed: configuration" },
    { part: "line", props: { dash: "dot", on: "columns", points: level }, words: "Dotted: telemetry, sent up" },
  ]
  const labels: LegendEntry[] = [
    { part: "swatch", props: { mark: "group" }, words: "Dashed frame: plane" },
    {
      part: "text",
      key: "Labels",
      words: `${linkKey("Label: what moves", "protocol")} (HTTP, HTTPS, HTTP/2: web protocols)`,
    },
  ]
  const legend = (name: string, entries: readonly LegendEntry[]) =>
    kit.part("legend", { name, entries, sampleSize: "diagram" }, { sizing: { w: "hug", h: "hug" } })
  return {
    type: "frame",
    name: "Key",
    props: {
      sizing: { w: "hug", h: "hug" },
      layout: { mode: "column", gap: "{gap.related}", padding: flat, align: "top-center" },
    },
    children: [legend("Key lines", lines), legend("Key labels", labels)],
  }
}

export const controlDataPlane = defineBlock({
  name: "control-data-plane",
  evidence: ["Components and the calls between them"],
  family: "architecture-diagrams",
  checkLines: true,
  purpose: "Show desired state sent down and telemetry sent up between two planes.",
  guidance: [
    "Use `service-mesh` for sidecar proxies and mesh policy, and `architecture` for a two-zone split with ordinary links.",
    `Name the two planes in \`planes\`, control first. Put the people in the first layer with no zone, then give each part its plane in \`zone\`: the desired-state interface and what receives telemetry in the control plane, the serving interface and its dependency in the data plane, one part per plane in each layer. Say what each link carries in \`says\` and how in \`over\`. \`configuration\` takes desired state from people to the desired-state interface and down to the part that applies it; \`telemetry\` reports up from the data plane; \`traffic\` takes requests into the serving interface and on to its dependency. Up to ${String(limits.parts)} parts; split it beyond that.`,
  ].join("\n\n"),
  layout: "graph",
  minimum: { w: "{sizing.controlDataPlane.minimum.w}", h: "{sizing.controlDataPlane.minimum.h}" },
  props: {
    title: text("New routes never travel on the request path", titleMeaning),
    elements: items(
      ["name", "layer", "type", "technology", "does"],
      elements,
      { min: 4, max: limits.parts },
      ["zone", "icon"],
      "Split it across slides if there are more parts.",
    ),
    planes: names(["Control plane", "Data plane"], { min: 2, max: 2 }),
    configuration: items(["from", "to", "over"], configuration, { min: 2, max: limits.links }, ["says"]),
    telemetry: items(["from", "to", "over"], telemetry, { min: 1, max: limits.links }, ["says"]),
    traffic: items(["from", "to", "over"], traffic, { min: 2, max: limits.links }, ["says"]),
  },
  variants: [],
  advice: "Use shorter link labels, fewer parts, or split it across slides.",
  build: ({ title, elements, planes: raw, configuration, telemetry, traffic }, kit) => {
    const planes = raw.map((plane) => plane.trim())
    const links = { configuration, telemetry, traffic }
    twoPlanes(elements, planes, links)
    const { child } = zoneLayout(
      {
        parts: elements,
        zones: planes.map((name) => ({ name, icon: "" })),
        links: [...configuration, ...telemetry, ...traffic],
        limits: { most: limits.layers, across: limits.across },
        growth: kit.number("{sizing.controlDataPlane.growth}"),
        neighboursOnly: true,
        routing: "lanes",
        plainLabels: true,
        refuse,
      },
      kit,
    )
    return {
      type: "frame",
      name: "Control and data planes",
      props: {
        box: {
          x: 0,
          y: 0,
          w: "{layout.region.body.w}",
          h: "{layout.region.body.h}",
          rotation: 0,
          flipH: false,
          flipV: false,
        },
        sizing: { w: "fixed", h: "fixed" },
        layout: { mode: "column", gap: "{gap.related}", padding: flat, align: "center-center" },
      },
      children: [
        ...(title.trim() === "" ? [] : [kit.part("header", { name: "Title", text: title, size: "small" })]),
        dashLinks(child, planeLinks(elements, planes, links), requestLine(kit)),
        keyOf(kit),
      ],
    }
  },
})
