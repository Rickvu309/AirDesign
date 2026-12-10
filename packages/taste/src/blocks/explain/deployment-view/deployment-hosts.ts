import type { Item } from "../../../tree/index.js"
import type { Child } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import type { LegendEntry } from "../../../parts/index.js"
import type { Refuse, Zone, ZonePart } from "../../../families/zones/index.js"
import type { ZoneLink } from "../../../families/zones/index.js"
import { quote } from "../../../tree/index.js"

export type Host = Item<"name" | "icon" | "count", "within">
export type Instance = Item<"name" | "host" | "type" | "technology" | "each", "icon" | "does">

const environments = /\b(?:production|prod|staging|development|dev|test|testing|uat|qa|sandbox|live)\b/i
const clusterInternals = /\b(?:pods?|control plane|kubelet|namespaces?|etcd|label selector)\b/i

export const headingOf = ({ name, count }: Pick<Host, "name" | "count">) =>
  count.trim() === "" ? name.trim() : `${name.trim()} ×${count.trim()}`

const twice = (list: readonly string[]) => list.find((each, at) => list.indexOf(each) !== at)

export function deploymentParts(
  {
    environment,
    hosts,
    instances,
    links,
  }: {
    readonly environment: string
    readonly hosts: readonly Host[]
    readonly instances: readonly Instance[]
    readonly links: readonly ZoneLink[]
  },
  refuse: Refuse,
): { readonly parts: readonly ZonePart[]; readonly zones: readonly Zone[]; readonly links: readonly ZoneLink[] } {
  if (environment.trim() === "")
    refuse("environment", "name the one environment this deployment runs in, such as Production")
  if (/\s(?:and|&|\/|vs\.?)\s|,/i.test(environment.trim()))
    refuse("environment", "draw one environment per diagram: make a second deployment-view for the other")
  if (hosts.length === 0)
    refuse(
      "hosts",
      "give the deployment nodes the instances run on; for cloud-service cards in layers, use architecture",
    )
  const named = hosts.map(({ name }) => name.trim())
  const repeated = twice(named)
  if (repeated !== undefined)
    refuse("hosts", `two deployment nodes are named ${quote(repeated)}; give each its own name`)
  const other = named.find((name) => environments.test(name))
  if (other !== undefined)
    refuse(
      "hosts",
      `${other} names an environment: draw one environment per diagram, named in environment, and make a second deployment-view for the other`,
    )
  const internal = [...named, ...instances.flatMap(({ name, type }) => [name, type])].find((each) =>
    clusterInternals.test(each),
  )
  if (internal !== undefined)
    refuse(
      "instances",
      `${internal} is a cluster internal: for control planes, Pods and selection, use kubernetes-cluster`,
    )
  const byName = new Map(hosts.map((host) => [host.name.trim(), host]))
  for (const { name, within = "" } of hosts)
    if (within.trim() !== "" && !byName.has(within.trim()))
      refuse(
        "hosts",
        `${name} sits within ${within}, which is no deployment node: add it to hosts, or fix its spelling`,
      )
  if (!hosts.some(({ within = "" }) => within.trim() !== ""))
    refuse("hosts", "nest the deployment nodes, such as a server within a network within a region, using within")
  const running = new Set(instances.map(({ host }) => host.trim()))
  for (const host of running) {
    const found = byName.get(host)
    if (found === undefined) refuse("instances", `${host} is no deployment node: add it to hosts, or fix its spelling`)
    if (!/^[1-9]\d*$/.test(found.count.trim())) refuse("hosts", `give ${host} how many of it run in count, such as 2`)
    if (hosts.some(({ within = "" }) => within.trim() === host))
      refuse("hosts", `${host} runs instances and holds other nodes: put its instances in a node of their own`)
  }
  for (const { name, each } of instances)
    if (!/^[1-9]\d*$/.test(each.trim()))
      refuse("instances", `give ${name} how many instances run on each host in each, such as 1`)
  const heading = (name: string) => headingOf(byName.get(name.trim())!)
  return {
    parts: instances.map(({ name, host, type, technology, each, icon = "", does = "" }) => ({
      name: name.trim(),
      layer: heading(host),
      type,
      technology,
      does: [does.trim(), `${each.trim()} per host`].filter(Boolean).join("\n"),
      icon,
    })),
    zones: hosts.map(({ name, icon, within = "" }) => ({
      name: heading(name),
      icon: icon.trim(),
      ...(within.trim() === "" ? {} : { within: heading(within) }),
    })),
    links,
  }
}

const keyEntries: readonly LegendEntry[] = [
  { part: "swatch", props: { mark: "group" }, words: "Dashed frame: deployment node (×n = instance count)" },
  { part: "swatch", props: { mark: "part" }, words: "Card: container instance" },
]

export function deploymentKey(kit: Kit): { readonly child: Child; readonly height: number } {
  const lines = keyEntries.map(({ words }) => Math.ceil(kit.labelSize(words, "caption").h))
  return {
    child: kit.part(
      "legend",
      { name: "Key", entries: [...keyEntries], sampleSize: "diagram" },
      { sizing: { w: "hug", h: "hug" } },
    ),
    height: Math.max(...lines) + kit.number("{space.100}"),
  }
}
