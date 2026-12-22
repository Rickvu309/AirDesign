import { pastMost, BlockPropertyError, counts, items, names, text, quote, advise } from "../../../tree/index.js"
import { titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { zoneLayout, type ZonePart, zoneFills } from "../../../families/zones/index.js"
import type { ZoneLink } from "../../../families/zones/index.js"

const limits = counts({ layers: 3, parts: 6, across: 2, links: 4 })
const flat = { t: 0, r: 0, b: 0, l: 0 }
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
  part("Platform team", "People", "Control plane", "Engineers", "users"),
  part("Shoppers", "People", "Data plane", "Web browsers", "monitor"),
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

type PlaneLinks = {
  readonly configuration: readonly ZoneLink[]
  readonly telemetry: readonly ZoneLink[]
  readonly traffic: readonly ZoneLink[]
}

const zoneOf = ({ zone }: ZonePart) => zone?.trim() ?? ""

function twoPlanes(elements: readonly ZonePart[], planes: readonly string[], links: PlaneLinks) {
  const words = [...elements.flatMap(({ name, type, technology }) => [name, type, technology]), ...planes]
  const close = words.find((word) => mesh.test(word))
  if (close !== undefined)
    advise(
      "elements",
      "block-form",
      `${quote(close)} names a sidecar or mesh policy. A service-mesh block shows those better.`,
    )
  const [control, data] = planes as [string, string]
  const first = elements[0]!.layer.trim()
  const stray = elements.find((each) => !planes.includes(zoneOf(each)))
  if (stray !== undefined)
    refuse("elements", `${quote(stray.name)} needs its plane in zone: ${quote(control)} or ${quote(data)}`)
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
  fill: (props, kit) => zoneFills(kit, props),
  minimum: { w: "{sizing.controlDataPlane.minimum.w}", h: "{sizing.controlDataPlane.minimum.h}" },
  props: {
    title: text("New routes never travel on the request path", titleMeaning),
    elements: items(
      ["name", "layer", "type", "technology", "does"],
      elements,
      { min: 4, max: limits.parts, deferMax: true },
      ["zone", "icon"],
      "Split it across slides if there are more parts.",
    ),
    planes: names(["Control plane", "Data plane"], { min: 2, max: 2 }),
    configuration: items(["from", "to", "over"], configuration, { min: 2, max: limits.links, deferMax: true }, [
      "says",
    ]),
    telemetry: items(["from", "to", "over"], telemetry, { min: 1, max: limits.links, deferMax: true }, ["says"]),
    traffic: items(["from", "to", "over"], traffic, { min: 2, max: limits.links, deferMax: true }, ["says"]),
  },
  variants: [],
  advice: "Use shorter link labels, fewer parts, or split it across slides.",
  build: ({ title, elements, planes: raw, configuration, telemetry, traffic }, kit) => {
    const planes = raw.map((plane) => plane.trim())
    const links = { configuration, telemetry, traffic }
    const told = { reads: "a slide", fix: "Split it across slides." }
    pastMost("elements", elements.length, limits.parts, { things: "parts", ...told })
    for (const field of ["configuration", "telemetry", "traffic"] as const)
      pastMost(field, links[field].length, limits.links, { things: "links", ...told })
    const route = twoPlanes(elements, planes, links)
    const { child } = zoneLayout(
      {
        parts: elements,
        zones: planes.map((name) => ({ name, icon: "" })),
        links: [...configuration, ...telemetry, ...traffic],
        limits: { most: limits.layers, across: limits.across, advised: true },
        growth: kit.number("{sizing.controlDataPlane.growth}"),
        neighboursOnly: true,
        routing: "lanes",
        fields: true,
        hops: traffic,
        shaded: route,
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
        child,
      ],
    }
  },
})
