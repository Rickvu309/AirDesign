import type { Item } from "../../../block-props.js"
import { type Child, originBox } from "../../../block-tree.js"
import type { Kit } from "../../../parts/define-part.js"
import { iconBeside } from "../../../families/labels/card-labels.js"
import { beside } from "../../../families/services/host-frames.js"
import type { Refuse, Zone, ZonePart } from "../../../families/zones/zone-layout.js"
import type { ZoneLink } from "../../../families/zones/zone-links.js"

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

export const controlPlane = "Control plane"
export const servicesColumn = "Services"
export const podsOf = (workload: string) => `${workload.trim()} Pods`
export const namespaceOf = (namespace: string) => `${namespace.trim()} namespace`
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
    refuse("roles", `name ${missing.map(({ role }) => role).join(", ")} among the control-plane roles`)
  const repeated = twice([
    ...named,
    ...given.map(({ name }) => name.trim()),
    ...workloads.map(({ name }) => podsOf(name)),
  ])
  if (repeated !== undefined) refuse("workloads", `two parts are named "${repeated}"; give each its own name`)
  const pools = [...new Set(workloads.map(({ pool }) => pool.trim()))]
  if (pools.includes("")) refuse("workloads", "give every workload the node group it runs on in pool")
  if (pools.length > limits.pools)
    refuse("workloads", `this form takes up to ${String(limits.pools)} node groups, not ${String(pools.length)}`)
  const namespaces = [...new Set([...given, ...workloads].map(({ namespace }) => namespace.trim()))]
  if (namespaces.includes("")) refuse("workloads", "give every workload and Service its namespace")
  if (namespaces.length > limits.namespaces)
    refuse(
      "workloads",
      `this form takes up to ${String(limits.namespaces)} namespaces, not ${String(namespaces.length)}`,
    )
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
      technology: "",
      does: `${slide ? replicasOf(replicas) : `Desired: ${replicas.trim()}`}\n${label.trim()}`,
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
