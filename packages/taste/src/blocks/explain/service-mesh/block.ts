import { fixedFacts } from "../../../fixed-facts.js"
import { BlockPropertyError, counts, items, names, text } from "../../../block-props.js"
import type { Child } from "../../../block-tree.js"
import type { Kit } from "../../../parts/define-part.js"
import type { LegendEntry } from "../../../parts/legend.js"
import { titleMeaning } from "../../../families/charts/chart.js"
import { defineBlock } from "../../../families/kit/define-block.js"
import { zoneLayout, type ZonePart } from "../../../families/zones/zone-layout.js"
import type { ZoneLink } from "../../../families/zones/zone-links.js"

const limits = counts({ layers: 3, pods: 2, parts: 5, links: 8, path: 4 })
const flat = { t: 0, r: 0, b: 0, l: 0 }
const mutualTls = /\bmTLS\b|\bmutual TLS\b/i

function refuse(field: string, note: string): never {
  throw new BlockPropertyError(field, `service-mesh: ${note}`)
}

const part = (
  name: string,
  layer: string,
  zone: string,
  type: string,
  technology: string,
  icon: string,
  does = "",
) => ({
  name,
  layer,
  ...(zone === "" ? {} : { zone }),
  type,
  technology,
  does,
  icon,
})

const elements: readonly ZonePart[] = [
  part("Checkout service", "Workloads", "Checkout pod", "Workload", "Go", "tech/go"),
  part("Payments service", "Workloads", "Payments pod", "Workload", "Java", "tech/java"),
  part("Checkout sidecar", "Sidecar proxies", "Checkout pod", "Proxy", "Envoy", "tech/envoy", "Enforces mTLS"),
  part("Payments sidecar", "Sidecar proxies", "Payments pod", "Proxy", "Envoy", "tech/envoy", "Enforces mTLS"),
  part("Istiod", "Control plane", "", "Controller", "Istio", "k8s/control-plane"),
]

const links: readonly ZoneLink[] = [
  { from: "Checkout service", to: "Checkout sidecar", over: "localhost" },
  { from: "Checkout sidecar", to: "Payments sidecar", over: "mTLS" },
  { from: "Payments sidecar", to: "Payments service", over: "localhost" },
  { from: "Istiod", to: "Checkout sidecar", over: "xDS" },
  { from: "Istiod", to: "Payments sidecar", over: "xDS" },
]

const zoneOf = ({ zone }: ZonePart) => zone?.trim() ?? ""
const twoPlanes = "for a two-plane split without a proxy per workload, use control-data-plane"

function mesh(elements: readonly ZonePart[], links: readonly ZoneLink[], path: readonly string[]) {
  const layers = [...new Set(elements.map(({ layer }) => layer.trim()))]
  if (layers.length !== limits.layers)
    refuse(
      "elements",
      `give three layers in order: the workloads, their sidecar proxies, then the control plane; ${twoPlanes}`,
    )
  const [workloads, proxies, control] = layers as [string, string, string]
  const inLayer = (layer: string) => elements.filter((each) => each.layer.trim() === layer)
  const planes = inLayer(control)
  if (planes.length !== 1 || zoneOf(planes[0]!) !== "")
    refuse("elements", `put one control plane in ${control}, with its zone empty`)
  const plane = planes[0]!.name.trim()
  const loose = [...inLayer(workloads), ...inLayer(proxies)].find((each) => zoneOf(each) === "")
  if (loose !== undefined) refuse("elements", `${loose.name} needs its pod in zone`)
  const pods = [...new Set(inLayer(workloads).map(zoneOf))]
  if (pods.length < 2) refuse("elements", "give at least two pods, each a workload with its own sidecar proxy")
  if (pods.length > limits.pods)
    refuse("elements", `a slide takes up to ${String(limits.pods)} pods, not ${String(pods.length)}: split it by call`)
  const pairOf = new Map<string, { readonly workload: string; readonly proxy: string }>()
  for (const pod of pods) {
    const [workload, ...moreWorkloads] = inLayer(workloads).filter((each) => zoneOf(each) === pod)
    const [proxy, ...moreProxies] = inLayer(proxies).filter((each) => zoneOf(each) === pod)
    if (proxy === undefined) refuse("elements", `give ${workload!.name} its own sidecar proxy in ${pod}; ${twoPlanes}`)
    if (moreWorkloads.length > 0 || moreProxies.length > 0)
      refuse("elements", `put one workload and its one sidecar proxy in ${pod}`)
    const pair = { workload: workload!.name.trim(), proxy: proxy.name.trim() }
    pairOf.set(pair.workload, pair)
    pairOf.set(pair.proxy, pair)
  }
  const stray = inLayer(proxies).find((each) => !pods.includes(zoneOf(each)))
  if (stray !== undefined) refuse("elements", `${stray.name} sits in a pod with no workload: pair it with one`)
  const isProxy = (name: string) => [...pairOf.values()].some(({ proxy }) => proxy === name)
  for (const { from, to, over } of links) {
    const ends = [from.trim(), to.trim()]
    if (ends.includes(plane)) {
      if (!isProxy(ends.find((end) => end !== plane) ?? ""))
        refuse("links", `${plane} configures the sidecar proxies only: link it to a proxy`)
      continue
    }
    const [one, other] = ends.map((end) => pairOf.get(end)) as [{ proxy: string } | undefined, { proxy: string }]
    const local = one !== undefined && one === other
    if (!local && !(isProxy(ends[0]!) && isProxy(ends[1]!)))
      refuse("links", `${from} to ${to}: calls between pods run proxy to proxy; link each workload to its own proxy`)
    if (local && mutualTls.test(over)) refuse("links", "mark mTLS on the proxy-to-proxy hop, not on a local link")
  }
  for (const { workload, proxy } of pairOf.values())
    if (!links.some(({ from, to }) => [from.trim(), to.trim()].sort().join() === [workload, proxy].sort().join()))
      refuse("links", `attach ${workload} to its sidecar proxy ${proxy}`)
  for (const { proxy } of pairOf.values())
    if (!links.some(({ from, to }) => from.trim() === plane && to.trim() === proxy))
      refuse("links", `give ${plane}'s configuration link to ${proxy}`)
  const [source, sent, received, target] = path
  const ok =
    path.length === limits.path &&
    pairOf.get(source!)?.workload === source &&
    pairOf.get(source!)?.proxy === sent &&
    pairOf.get(target!)?.workload === target &&
    pairOf.get(target!)?.proxy === received &&
    source !== target
  if (!ok)
    refuse(
      "path",
      "give the traced call in path: a workload, its sidecar proxy, the other pod's sidecar proxy, that pod's workload",
    )
  return { plane }
}

function keyOf(kit: Kit, plainTraffic: boolean): Child {
  const across: [number, number][] = [
    [0, fixedFacts.half],
    [1, fixedFacts.half],
  ]
  const entries: LegendEntry[] = [
    ...(plainTraffic ? [{ part: "arrow", words: "Solid: traffic" } satisfies LegendEntry] : []),
    { part: "line", props: { dash: "dot", on: "comparison", points: across }, words: "Dotted: configuration" },
    { part: "arrow", props: { emphasis: "emphasised" }, words: "Thick: traced call" },
    { part: "swatch", props: { mark: "path" }, words: "Part on the call" },
  ]
  return kit.part("legend", { name: "Key", entries, sampleSize: "diagram" }, { sizing: { w: "hug", h: "hug" } })
}

export const serviceMesh = defineBlock({
  name: "service-mesh",
  evidence: ["Components and the calls between them"],
  family: "architecture-diagrams",
  checkLines: true,
  purpose: "Show calls that run only through each workload's own sidecar proxy.",
  guidance: [
    "Use `control-data-plane` for a two-plane split without a proxy per workload.",
    `Give three layers in order: Workloads, Sidecar proxies, Control plane. Put each workload and its own sidecar proxy in one pod, named in \`zone\`; up to ${String(limits.pods)} pods. Put one control plane, such as Istiod, in the last layer with its zone empty. Link each workload to its own proxy, over localhost. Run calls between pods proxy to proxy, with the protocol in \`over\`, mTLS where used. Link the control plane to every proxy, with its protocol in \`over\`, such as xDS; those links are drawn dotted. Give the traced call in \`path\`: workload, its proxy, the other proxy, that workload. State the mesh security mode in \`security\`, such as "Mesh security: strict mutual Transport Layer Security (mTLS) between proxies"; leave it empty when unknown.`,
  ].join("\n\n"),
  layout: "graph",
  minimum: { w: "{sizing.serviceMesh.minimum.w}", h: "{sizing.serviceMesh.minimum.h}" },
  props: {
    title: text("Checkout reaches Payments only through the two sidecar proxies", titleMeaning),
    elements: items(
      ["name", "layer", "type", "technology", "does"],
      elements,
      { min: 3, max: limits.parts },
      ["zone", "icon"],
      "Split it by call if there are more pods.",
    ),
    links: items(["from", "to", "over"], links, { min: 2, max: limits.links }, ["says"]),
    path: names(["Checkout service", "Checkout sidecar", "Payments sidecar", "Payments service"], {
      min: limits.path,
      max: limits.path,
    }),
    security: text("Mutual Transport Layer Security (mTLS) between proxies · xDS (discovery service) config"),
  },
  variants: [],
  spacing: { "gap.group": "{space.100}", "gap.related": "{space.050}" },
  advice: "Use shorter link labels or split it by call.",
  build: ({ title, elements, links, path, security }, kit) => {
    const { plane } = mesh(elements, links, path)
    const pods = [...new Set(elements.map(zoneOf).filter((zone) => zone !== ""))]
    const { child } = zoneLayout(
      {
        parts: elements,
        zones: pods.map((name) => ({ name, icon: "" })),
        links,
        path,
        limits: { most: limits.layers, across: limits.pods },
        growth: kit.number("{sizing.serviceMesh.growth}"),
        routing: "lanes",
        emphasisePath: true,
        plainLabels: true,
        dashed: ({ from }) => (from.trim() === plane ? "dot" : false),
        refuse,
      },
      kit,
    )
    return {
      type: "frame",
      name: "Service mesh",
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
        layout: { mode: "column", gap: kit.space("{gap.group}"), padding: flat, align: "center-center" },
      },
      children: [
        {
          type: "frame",
          name: "Heading",
          props: {
            sizing: { w: "fill", h: "hug" },
            layout: { mode: "column", gap: kit.space("{gap.related}"), padding: flat, align: "top-left" },
          },
          children: [
            ...(title.trim() === "" ? [] : [kit.part("header", { name: "Title", text: title, size: "small" })]),
            ...(security.trim() === ""
              ? []
              : [
                  kit.part(
                    "label",
                    { name: "Security mode", text: security.trim(), size: "caption" },
                    { sizing: { w: "fill", h: "hug" } },
                  ),
                ]),
          ],
        },
        child,
        keyOf(
          kit,
          links.some(
            ({ from, to }) =>
              from.trim() !== plane && !path.some((name, at) => name === to.trim() && path[at - 1] === from.trim()),
          ),
        ),
      ],
    }
  },
})
