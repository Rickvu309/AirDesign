import type { Item } from "../block-props.js"
import { type Child, originBox, rowFrame } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { cardRoom, iconBeside, labelledWords, marked } from "./card-labels.js"
import type { Refuse, Zone, ZonePart } from "./zone-layout.js"
import type { ZoneLink } from "./zone-links.js"

export type Role = Item<"name" | "type" | "technology" | "does", "icon">
export type Partition = Item<"name" | "nodes" | "technology" | "does", "icon">

export const computeZone = "Compute zone"
export const storageZone = "Storage zone"
export const sharedStorage = "Shared storage"
export const accessZone = "Access and management zone"

const login = /\blog-?in\b|\baccess\b|\bsubmi/i
const scheduler = /\bschedul|\bworkload manager\b|\bresource manager\b|\bslurm\b|\bpbs\b|\blsf\b/i
const orchestrated = /\bpods?\b|\bkubernetes\b|\bcontrol plane\b|\bkubelet\b/i
const racked = /\brack\b|\bslots?\b|\bU\d+\b/i
const capacity = /^(?:[1-9]\d*|\d+\s*[–-]\s*[1-9]\d*)$/

const twice = (list: readonly string[]) => list.find((each, at) => list.indexOf(each) !== at)

export const partitionOf = ({ name, nodes }: Pick<Partition, "name" | "nodes">) =>
  `${name.trim()} partition · ${nodesOf(nodes)}`

const partitionsZone = `${computeZone} · Slurm partitions`

export const nodesOf = (nodes: string) =>
  `${nodes.trim().replace(/\s*[–-]\s*/, "–")} ${nodes.trim() === "1" ? "node" : "nodes"}`

export function clusterParts(
  {
    access,
    partitions,
    fabric,
    storage,
  }: {
    readonly access: readonly Role[]
    readonly partitions: readonly Partition[]
    readonly fabric: string
    readonly storage: readonly Role[]
  },
  refuse: Refuse,
  poster = false,
): { readonly parts: readonly ZonePart[]; readonly zones: readonly Zone[]; readonly links: readonly ZoneLink[] } {
  const words = [...access, ...partitions, ...storage].flatMap(({ name, technology, does }) => [name, technology, does])
  const pods = words.find((each) => orchestrated.test(each))
  if (pods !== undefined)
    refuse("partitions", `${pods} names orchestrated pods or a control plane: use kubernetes-cluster`)
  const slot = words.find((each) => racked.test(each))
  if (slot !== undefined) refuse("partitions", `${slot} names physical equipment in slots: use rack`)
  const roles = access.map(({ name, type }) => `${name} ${type}`)
  if (!roles.some((role) => login.test(role)))
    refuse("access", "give the login node where users submit jobs, such as type Login node")
  if (!roles.some((role) => scheduler.test(role)))
    refuse("access", "give the scheduler that allocates nodes apart from the login node, such as type Scheduler")
  if (partitions.length === 0) refuse("partitions", "give the scheduler partitions, each with its node count")
  for (const { name, nodes } of partitions)
    if (!capacity.test(nodes.trim()))
      refuse("partitions", `give the ${name} partition its node count in nodes, such as 16, or a range such as 0–64`)
  if (fabric.trim() === "")
    refuse("fabric", "name the interconnect that joins the partitions, such as InfiniBand HDR 200 Gb/s")
  if (storage.length === 0)
    refuse("storage", "give the parallel file system the partitions share, such as Amazon FSx for Lustre")
  const named = [...access, ...partitions, ...storage].map(({ name }) => name.trim())
  if (named.includes("")) refuse("partitions", "name every part")
  const repeated = twice(named)
  if (repeated !== undefined) refuse("partitions", `two parts are named "${repeated}"; give each its own name`)
  return {
    parts: [
      ...partitions.map(({ name, nodes, technology, does, icon = "" }) =>
        poster
          ? {
              name: name.trim(),
              layer: partitionsZone,
              type: "Partition",
              technology,
              does: `${nodesOf(nodes)}, ${does.trim()}`,
              icon,
            }
          : {
              name: technology.trim() === "" ? `${name.trim()} nodes` : technology.trim(),
              layer: partitionOf({ name, nodes }),
              zone: computeZone,
              type: "Compute nodes",
              technology: "",
              does,
              icon,
            },
      ),
      ...storage.map(({ name, type, technology, does, icon = "" }) => ({
        name: name.trim(),
        layer: poster ? storageZone : sharedStorage,
        ...(poster ? {} : { zone: storageZone }),
        type,
        technology,
        does,
        icon,
      })),
    ],
    zones: poster
      ? [
          { name: partitionsZone, icon: "" },
          { name: storageZone, icon: "" },
        ]
      : [
          { name: computeZone, icon: "" },
          { name: storageZone, icon: "" },
        ],
    links: [],
  }
}

export function roleCard(kit: Kit, part: Role, width: number): Child {
  const icon = part.icon?.trim() ?? ""
  const inset = kit.number("{part.node.inset.detail}")
  const side = marked(icon) ? kit.number("{part.node.icon}") + kit.number("{part.node.icon.gap}") : 0
  const node = kit.part(
    "node",
    {
      name: part.name.trim(),
      text: part.name.trim(),
      ...labelledWords(part, cardRoom(kit, width, side, inset)),
      size: "detail",
      align: "left",
      icon,
    },
    { box: originBox(width, 0), sizing: { w: "fixed", h: "hug" } },
  )
  return marked(icon) ? iconBeside(node) : node
}

const arrow = (kit: Kit, name: string, direction: "right" | "down") =>
  kit.part("flow-arrow", { name, direction, emphasis: "default" })

export const schedules = (role: Role) => scheduler.test(`${role.name} ${role.type}`)

export function tiers(kit: Kit, roles: readonly Role[], width: number): Child {
  const cards = roles.flatMap((role, at) => {
    const card = roleCard(kit, role, width)
    const before = roles[at - 1]
    return before !== undefined && login.test(`${before.name} ${before.type}`) && schedules(role)
      ? [arrow(kit, `${before.name.trim()} to ${role.name.trim()}`, "right"), card]
      : [card]
  })
  return rowFrame(
    "Access tier",
    { sizing: { w: "hug", h: "hug" }, gap: kit.number("{gap.group}"), align: "bottom-left" },
    [
      kit.part(
        "boundary",
        { name: accessZone, outline: "zone", icon: "" },
        {
          sizing: { w: "hug", h: "hug" },
          children: [
            rowFrame(
              "Hosts",
              { sizing: { w: "hug", h: "hug" }, gap: kit.number("{space.400}"), align: "center-left" },
              cards,
            ),
          ],
        },
      ),
      rowFrame(
        "Allocation",
        { sizing: { w: "hug", h: "hug" }, gap: kit.number("{gap.related}"), align: "bottom-left" },
        [
          arrow(kit, "Allocation arrow", "down"),
          kit.part(
            "label",
            { name: "Allocation words", text: "Allocates nodes in each partition", size: "caption" },
            { box: originBox(width, 0), sizing: { w: "fixed", h: "hug" } },
          ),
        ],
      ),
    ],
  )
}

export function fabricBar(kit: Kit, fabric: string): Child {
  return kit.part(
    "node",
    {
      name: "Interconnect",
      text: `Interconnect: ${fabric.trim()}, joins all nodes and storage`,
      size: "detail",
      align: "center",
      icon: "",
    },
    { sizing: { w: "fill", h: "hug" } },
  )
}
