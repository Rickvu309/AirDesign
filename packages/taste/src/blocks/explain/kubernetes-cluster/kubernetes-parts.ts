import type { Item } from "../../../tree/index.js"
import {
  pastMost,
  type Child,
  drawBlock,
  noPadding,
  originBox,
  quote,
  type TemplateNode,
  advise,
} from "../../../tree/index.js"
import { type Kit, textLayer } from "../../../parts/index.js"
import { iconBeside } from "../../../families/labels/index.js"
import { beside } from "../../../families/services/index.js"
import { type Refuse, serviceCard, type Zone, type ZonePart } from "../../../families/zones/index.js"
import type { ZoneLink } from "../../../families/zones/index.js"

export type Service = Item<"name" | "namespace" | "selector">
export type Workload = Item<"name" | "kind" | "namespace" | "pool" | "replicas" | "label">
export type Limits = {
  readonly roles: number
  readonly services: number
  readonly workloads: number
  readonly pools: number
  readonly namespaces: number
  readonly links: number
}

const needed = [
  { role: "the API server", pattern: /\bapi\s?server\b|\bkube-apiserver\b/i },
  { role: "the scheduler", pattern: /\bscheduler\b/i },
  { role: "the controller manager", pattern: /\bcontrollers?\b/i },
  { role: "the state store (etcd)", pattern: /\betcd\b|\bstate store\b/i },
]

const kinds: Readonly<Record<string, string>> = {
  deployment: "k8s/deployment",
  statefulset: "k8s/statefulset",
  daemonset: "k8s/daemonset",
  job: "k8s/job",
  cronjob: "k8s/cronjob",
}

const controlPlane = "Control plane"
const servicesColumn = "Services"
const podsOf = (workload: string) => `${workload.trim()} Pods`
const namespaceOf = (namespace: string) => `${namespace.trim()} namespace`
const roleIcon = (role: string) => (/\betcd\b/i.test(role) ? "k8s/etcd" : "k8s/control-plane")
const replicasOf = (count: string) => `${count.trim()} desired ${count.trim() === "1" ? "replica" : "replicas"}`

const twice = (list: readonly string[]) => list.find((each, at) => list.indexOf(each) !== at)

export type Cluster = {
  readonly parts: readonly ZonePart[]
  readonly zones: readonly Zone[]
  readonly links: readonly ZoneLink[]
  readonly pools: readonly string[]
  readonly namespaces: readonly string[]
  readonly roles: readonly ZonePart[]
}

export function clusterParts(
  {
    roles,
    services: given,
    workloads,
    links,
    limits,
    slide,
  }: {
    readonly roles: readonly string[]
    readonly services: readonly Service[]
    readonly workloads: readonly Workload[]
    readonly links: readonly ZoneLink[]
    readonly limits: Limits
    readonly slide: boolean
  },
  refuse: Refuse,
): Cluster {
  const named = roles.map((role) => role.trim())
  if (named.length === 0 || named.includes(""))
    refuse(
      "roles",
      "name the control-plane roles apart from the node groups; for generic hosting nodes or instances on hosts, use deployment-view",
    )
  const missing = needed.filter(({ pattern }) => !named.some((role) => pattern.test(role)))
  if (missing.length > 0)
    advise(
      "roles",
      "block-form",
      `the control plane leaves out ${missing.map(({ role }) => role).join(", ")}. Name every role it runs.`,
    )
  const repeated = twice([
    ...named,
    ...given.map(({ name }) => name.trim()),
    ...workloads.map(({ name }) => podsOf(name)),
  ])
  if (repeated !== undefined) refuse("workloads", `two parts are named ${quote(repeated)}; give each its own name`)
  const pools = [...new Set(workloads.map(({ pool }) => pool.trim()))]
  if (pools.includes("")) refuse("workloads", "give every workload the node group it runs on in pool")
  const told = { reads: "this form", fix: "Split the cluster by namespace." }
  pastMost("workloads", pools.length, limits.pools, { things: "node groups", ...told })
  const namespaces = [...new Set([...given, ...workloads].map(({ namespace }) => namespace.trim()))]
  if (namespaces.includes("")) refuse("workloads", "give every workload and Service its namespace")
  pastMost("workloads", namespaces.length, limits.namespaces, { things: "namespaces", ...told })
  if (slide && pools.length * namespaces.length > 2)
    refuse(
      "size",
      "a slide takes two node groups with one namespace, or one node group with two namespaces: use size poster, or split the cluster by namespace",
    )
  for (const namespace of namespaces) {
    if (!given.some((each) => each.namespace.trim() === namespace))
      refuse("services", `give the ${namespace} namespace a Service with the selector of its Pods`)
    const empty = pools.find(
      (pool) => !workloads.some((each) => each.namespace.trim() === namespace && each.pool.trim() === pool),
    )
    if (empty !== undefined)
      refuse(
        "workloads",
        `the ${namespace} namespace runs nothing on ${empty}: give every namespace a workload on each node group, or split the cluster by namespace`,
      )
  }
  for (const { name, replicas } of workloads)
    if (!/^[1-9]\d*$/.test(replicas.trim()))
      refuse("workloads", `give ${name} its desired replica count as a whole number, such as 3`)
  const selects: ZoneLink[] = given.flatMap(({ name, namespace, selector }) => {
    const chosen = workloads.filter(
      (each) =>
        each.namespace.trim() === namespace.trim() && each.label.trim() !== "" && each.label.trim() === selector.trim(),
    )
    if (selector.trim() === "" || chosen.length === 0)
      refuse(
        "services",
        `${name} selects no Pods: give it the label of a workload in the ${namespace} namespace, such as app=${name}`,
      )
    const far = slide ? chosen.find(({ pool }) => pool.trim() !== pools[0]) : undefined
    if (far !== undefined)
      refuse(
        "services",
        `${name} selects ${podsOf(far.name)} on ${far.pool}: list ${far.pool} first in workloads, or use size poster`,
      )
    return chosen.map((each) => ({ from: name.trim(), to: podsOf(each.name), over: "selects" }))
  })
  const parts: readonly ZonePart[] = [
    ...given.map(({ name, namespace, selector }) => ({
      name: name.trim(),
      layer: servicesColumn,
      zone: namespaceOf(namespace),
      type: "Service",
      technology: "",
      does: `selector ${selector.trim()}`,
      icon: "k8s/service",
    })),
    ...workloads.map(({ name, kind, namespace, pool, replicas, label }) => ({
      name: podsOf(name),
      layer: pool.trim(),
      zone: namespaceOf(namespace),
      type: kind.trim(),
      technology: slide ? kind.trim() : "",
      does: `${slide ? `${replicasOf(replicas)} on ${pool.trim()}` : `Desired: ${replicas.trim()}`}\n${label.trim()}`,
      icon: kinds[kind.trim().toLowerCase()] ?? "k8s/pod",
    })),
  ]
  return {
    parts,
    zones: [
      ...pools.map((name) => ({ name, icon: "" })),
      ...namespaces.map((namespace) => ({ name: namespaceOf(namespace), icon: "" })),
    ],
    links: [...selects, ...links],
    pools,
    namespaces,
    roles: named.map((name) => ({
      name,
      layer: controlPlane,
      type: "",
      technology: "",
      does: "",
      icon: roleIcon(name),
    })),
  }
}

export function controlPlaneRow(roles: readonly ZonePart[], kit: Kit, roleWidth: number): Child {
  return kit.part(
    "boundary",
    { name: controlPlane, outline: "zone", icon: "" },
    {
      sizing: { w: "hug", h: "hug" },
      children: [
        beside(
          kit,
          roles.map(({ name, icon = "" }) =>
            iconBeside(
              kit.part(
                "node",
                { name, text: name, size: "detail", align: "left", icon },
                { box: originBox(roleWidth, 0), sizing: { w: "fixed", h: "hug" } },
              ),
            ),
          ),
        ),
      ],
    },
  )
}

export function controlPlaneField(roles: readonly ZonePart[], kit: Kit, roleWidth: number): Child {
  return kit.part(
    "boundary",
    { name: controlPlane, outline: "tab", icon: "" },
    {
      children: [
        beside(
          kit,
          roles.map(({ name, icon = "" }) =>
            serviceCard(kit, {
              key: name,
              words: { name, does: "", technology: "", icon },
              state: "plain",
              form: "beside",
              place: { box: originBox(roleWidth, 0), sizing: { w: "fixed", h: "hug" } },
              attach: "card",
            }),
          ),
        ),
      ],
    },
  )
}

export function clusterRegion(kit: Kit, name: string, children: readonly Child[]): Child {
  return drawBlock({
    type: "frame",
    name,
    props: {
      sizing: { w: "hug", h: "hug" },
      layout: { mode: "column", gap: kit.number("{gap.related}"), padding: noPadding, align: "top-left" },
    },
    children: [
      textLayer({ name: `${name} name`, text: name, emphasis: "muted" }, { style: "label", hug: true }),
      {
        type: "frame",
        name: `${name} rule`,
        props: {
          sizing: { w: "hug", h: "hug" },
          strokes: [{ kind: "solid", color: { var: "text2" }, opacity: "{opacity.zoneService.rule}" }],
          stroke: { weight: "{stroke.thin}", align: "inside", dash: "solid", sides: { t: "{stroke.thin}" } },
          layout: {
            mode: "column",
            gap: 0,
            padding: { ...noPadding, t: kit.number("{gap.group}") - kit.number("{sizing.kubernetesCluster.ruleTrim}") },
            align: "top-left",
          },
        },
        children: children as readonly TemplateNode[],
      },
    ],
  })
}
