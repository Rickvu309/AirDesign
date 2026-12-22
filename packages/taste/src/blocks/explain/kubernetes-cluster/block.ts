import { pastMost, BlockPropertyError, choice, counts, items, names, text } from "../../../tree/index.js"
import { titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { bodyFrame, hostFrame, narrowed, stacked } from "../../../families/services/index.js"
import { zonePosterPage } from "../../../families/zones/index.js"
import {
  type Cluster,
  clusterParts,
  clusterRegion,
  controlPlaneField,
  controlPlaneRow,
  type Limits,
  type Service,
  type Workload,
} from "./kubernetes-parts.js"
import type { Kit } from "../../../parts/index.js"
import { zoneLayout, zoneFills } from "../../../families/zones/index.js"
import type { ZoneLink } from "../../../families/zones/index.js"

const slide = counts({ roles: 4, services: 2, workloads: 3, pools: 2, namespaces: 2, links: 3 })
const poster = counts({ roles: 4, services: 3, workloads: 8, pools: 2, namespaces: 2, links: 8 })
const sizes = ["auto", "slide", "poster"] as const

function refuse(field: string, note: string): never {
  throw new BlockPropertyError(field, `kubernetes-cluster: ${note}`)
}

const split = (field: string, note: string): never =>
  refuse(field, `${note}. To fit it, split it into two diagrams, one per namespace`)

const roles = ["API server", "Scheduler", "Controllers", "etcd store"]

const workload = (
  name: string,
  kind: string,
  namespace: string,
  pool: string,
  replicas: string,
  label: string,
): Workload => ({ name, kind, namespace, pool, replicas, label })

const services: readonly Service[] = [{ name: "payments", namespace: "payments", selector: "app=payments" }]

const workloads: readonly Workload[] = [
  workload("payments", "Deployment", "payments", "General nodes", "3", "app=payments"),
  workload("ledger", "StatefulSet", "payments", "Memory nodes", "3", "app=ledger"),
]

const links: readonly ZoneLink[] = [{ from: "payments Pods", to: "ledger Pods", over: "SQL" }]

type Input = {
  readonly size: (typeof sizes)[number]
  readonly services: readonly Service[]
  readonly workloads: readonly Workload[]
  readonly links: readonly ZoneLink[]
}

function fits({ services, workloads, links }: Input, limits: Limits) {
  const pools = new Set(workloads.map(({ pool }) => pool.trim())).size
  const spaces = new Set([...services, ...workloads].map(({ namespace }) => namespace.trim())).size
  return (
    services.length <= limits.services &&
    workloads.length <= limits.workloads &&
    links.length <= limits.links &&
    pools * spaces <= 2
  )
}

function followedPath(drawn: Cluster, links: readonly ZoneLink[]): readonly string[] {
  const lead = links[0]
  const picked = lead && drawn.links.find(({ over, to }) => over === "selects" && to === lead.from)
  return lead && picked ? [picked.from, lead.from, lead.to] : []
}

function formOf(input: Input) {
  if (input.size === "poster") return "poster"
  return input.size === "auto" && !fits(input, slide) ? "poster" : undefined
}

const podNames = (kit: Kit): Kit => ({
  ...kit,
  number: (reference) =>
    kit.number(reference === "{sizing.zoneService.narrowest}" ? "{sizing.kubernetesCluster.narrowest}" : reference),
})

export const kubernetesCluster = defineBlock({
  name: "kubernetes-cluster",
  evidence: ["Components and the calls between them"],
  family: "architecture-diagrams",
  checkLines: true,
  purpose: "Show a cluster's control plane, node groups, namespaces, replicas and Services.",
  guidance: [
    "Use `deployment-view` for generic hosts and the instances that run on them.",
    `Name the cluster in \`cluster\`, spelling out its product once. List the control-plane roles: API server, scheduler, controller manager and the etcd state store. Give each workload its kind (Deployment or StatefulSet), namespace, node group in \`pool\`, desired replica count and Pod label, such as app=payments. Give each Service its namespace and selector; it selects the workloads in its namespace whose label matches. Every namespace runs a workload on every node group. Links carry traffic between Pods and Services, and "payments Pods" names a workload's Pods. The poster draws the first link's path thick, from the Service that selects its source Pods; the other links stay thin. A slide takes two node groups with one namespace, or one node group with two namespaces, up to ${String(slide.workloads)} workloads. Size auto moves a larger cluster to the poster: up to ${String(poster.pools)} node groups, ${String(poster.namespaces)} namespaces, ${String(poster.workloads)} workloads and ${String(poster.services)} Services.`,
  ].join("\n\n"),
  layout: "graph",
  fill: (props, kit) => (formOf(props) === "poster" ? [] : zoneFills(kit, props)),
  formOf,
  minimum: { w: "{sizing.kubernetesCluster.minimum.w}", h: "{sizing.kubernetesCluster.minimum.h}" },
  props: {
    size: choice(sizes, "auto"),
    title: text("Payments reads a ledger that runs only on memory nodes", titleMeaning),
    cluster: text("Amazon Elastic Kubernetes Service (EKS) cluster shop-prod"),
    roles: names(roles, { min: 1, max: poster.roles, deferMax: true }),
    services: items(["name", "namespace", "selector"], services, { min: 1, max: poster.services, deferMax: true }),
    workloads: items(["name", "kind", "namespace", "pool", "replicas", "label"], workloads, {
      min: 1,
      max: poster.workloads,
      deferMax: true,
    }),
    links: items(["from", "to", "over"], links, { min: 0, max: poster.links, deferMax: true }, ["says"]),
  },
  variants: [],
  advice: "Use shorter names, fewer workloads, or split the cluster by namespace.",
  build: (input, kit) => {
    const { title, cluster, roles, services, workloads, links } = input
    const onPoster = formOf(input) === "poster"
    const most = onPoster ? poster : slide
    const told = onPoster
      ? { reads: "a poster", fix: "Split the cluster by namespace." }
      : { reads: "a slide", fix: "Use size auto or poster for a larger cluster." }
    pastMost("roles", roles.length, most.roles, { things: "control-plane roles", ...told })
    pastMost("services", services.length, most.services, { things: "Services", ...told })
    pastMost("workloads", workloads.length, most.workloads, { things: "workloads", ...told })
    pastMost("links", links.length, most.links, { things: "links", ...told })
    const drawn = clusterParts(
      { roles, services, workloads, links, limits: onPoster ? poster : slide, slide: !onPoster },
      onPoster ? split : refuse,
    )
    const name = cluster.trim()
    if (onPoster) {
      const path = followedPath(drawn, links)
      return zonePosterPage(
        kit,
        "Kubernetes cluster poster",
        [{ text: title, size: "heading" }],
        [],
        split,
        (page) =>
          zoneLayout(
            {
              anatomy: true,
              parts: drawn.parts,
              zones: [
                ...drawn.pools.map((pool) => ({ name: pool, icon: "" })),
                ...drawn.zones.slice(drawn.pools.length),
              ],
              frame: name,
              links: drawn.links,
              path,
              emphasisePath: true,
              poster: {
                sheet: true,
                banner: { label: "Control plane", text: drawn.roles.map(({ name: role }) => role).join(", ") },
              },
              limits: { most: poster.pools + 1, across: poster.workloads, advised: true },
              growth: 1,
              form: "poster",
              refuse: split,
            },
            page,
          ).child,
      )
    }
    if (kit.number("{sizing.zoneService.fields}") === 0) {
      const { child } = zoneLayout(
        {
          anatomy: true,
          parts: drawn.parts,
          zones: drawn.zones,
          links: drawn.links,
          limits: { most: slide.pools + 1, across: slide.services + 1, advised: true },
          growth: kit.number("{sizing.kubernetesCluster.growth}"),
          neighboursOnly: true,
          routing: "lanes",
          refuse,
        },
        podNames(narrowed(kit, 1)),
      )
      return bodyFrame("Kubernetes cluster", [
        ...(title.trim() === "" ? [] : [kit.part("header", { name: "Title", text: title, size: "small" })]),
        hostFrame(kit, name, [controlPlaneRow(drawn.roles, kit, kit.number("{sizing.kubernetesCluster.role}")), child]),
      ])
    }
    const target = links[0]?.to.trim()
    const { child } = zoneLayout(
      {
        fields: true,
        parts: drawn.parts,
        zones: drawn.zones.slice(drawn.pools.length),
        tile: "row",
        links: drawn.links,
        hops: drawn.links.filter(({ to }) => to.trim() === target),
        shaded: links[0] === undefined ? [] : [links[0].from.trim(), links[0].to.trim()],
        limits: { most: slide.pools + 1, across: slide.services + 1, advised: true },
        growth: kit.number("{sizing.kubernetesCluster.growth}"),
        neighboursOnly: true,
        routing: "lanes",
        refuse,
      },
      podNames(narrowed(kit, 1)),
    )
    return bodyFrame("Kubernetes cluster", [
      ...(title.trim() === "" ? [] : [kit.part("header", { name: "Title", text: title, size: "small" })]),
      clusterRegion(kit, name, [
        stacked(kit, [controlPlaneField(drawn.roles, kit, kit.number("{sizing.kubernetesCluster.fieldRole}")), child]),
      ]),
    ])
  },
})
