import type { Item } from "../../../tree/index.js"
import { type Child, originBox, rowFrame, quote, advise } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { cardRoom, iconBeside, labelledWords, marked } from "../../../families/labels/index.js"
import { type Refuse, serviceCard, type Zone, type ZonePart } from "../../../families/zones/index.js"
import type { ZoneLink } from "../../../families/zones/index.js"

export type Role = Item<"name" | "type" | "technology" | "does", "icon">
export type Partition = Item<"name" | "nodes" | "technology" | "does", "icon">

const computeZone = "Compute zone"
export const storageZone = "Storage zone"
export const sharedStorage = "Shared storage"
const accessZone = "Access and management zone"
const accessName = "Access and management"

const login = /\blog-?in\b|\baccess\b|\bsubmi/i
const scheduler = /\bschedul|\bworkload manager\b|\bresource manager\b|\bslurm\b|\bpbs\b|\blsf\b/i
const orchestrated = /\bpods?\b|\bkubernetes\b|\bcontrol plane\b|\bkubelet\b/i
const racked = /\brack\b|\bslots?\b|\bU\d+\b/i
const capacity = /^(?:[1-9]\d*|\d+\s*[–-]\s*[1-9]\d*)$/

const twice = (list: readonly string[]) => list.find((each, at) => list.indexOf(each) !== at)

export const partitionOf = ({ name, nodes }: Pick<Partition, "name" | "nodes">) =>
  `${name.trim()} partition (${nodesOf(nodes)})`

export const partitionsZone = `${computeZone}: Slurm partitions`

const nodesOf = (nodes: string) =>
  `${nodes.trim().replace(/(?:(?<!\s)\s+)?[–-]\s*/, "–")} ${nodes.trim() === "1" ? "node" : "nodes"}`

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
    advise(
      "partitions",
      "block-form",
      `${quote(pods)} names orchestrated pods or a control plane. A kubernetes-cluster block shows those better.`,
    )
  const slot = words.find((each) => racked.test(each))
  if (slot !== undefined)
    advise(
      "partitions",
      "block-form",
      `${quote(slot)} names physical equipment in slots. A rack block shows that better.`,
    )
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
  if (repeated !== undefined) refuse("partitions", `two parts are named ${quote(repeated)}; give each its own name`)
  return {
    parts: [
      ...partitions.map(({ name, nodes, technology, does, icon = "" }) =>
        poster
          ? {
              name: name.trim(),
              layer: partitionsZone,
              type: "Partition",
              technology,
              does: `${nodesOf(nodes)}\n${does.trim()}`,
              icon,
            }
          : {
              name: technology.trim() === "" ? `${name.trim()} nodes` : technology.trim(),
              layer: partitionOf({ name, nodes }),
              type: "Compute nodes",
              technology: "",
              does,
              icon,
            },
      ),
      ...storage.map(({ name, type, technology, does, icon = "" }) => ({
        name: name.trim(),
        layer: poster ? storageZone : sharedStorage,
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
      : [],
    links: [],
  }
}

function roleCard(kit: Kit, part: Role, width: number, rank = 0): Child {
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
    { box: originBox(width, 0), sizing: { w: "fixed", h: "hug" }, graph: { rank } },
  )
  return marked(icon) ? iconBeside(node) : node
}

function serviceRow(kit: Kit, part: Role, width: number, rank = 0): Child {
  return serviceCard(kit, {
    key: part.name.trim(),
    words: {
      name: part.name.trim(),
      does: part.does.trim(),
      technology: part.technology.trim(),
      icon: part.icon?.trim() ?? "",
    },
    state: "plain",
    form: "row",
    place: { box: originBox(width, 0), sizing: { w: "fixed", h: "hug" }, graph: { rank } },
    attach: "card",
  })
}

const arrow = (kit: Kit, name: string) => kit.part("flow-arrow", { name, direction: "down", emphasis: "default" })

export const schedules = (role: Role) => scheduler.test(`${role.name} ${role.type}`)

export function tiers(kit: Kit, roles: readonly Role[], width: number): Child {
  const links = roles.slice(1).flatMap((role, at) => {
    const before = roles[at]!
    return login.test(`${before.name} ${before.type}`) && schedules(role)
      ? [
          kit.part("arrow", {
            name: `${before.name.trim()} to ${role.name.trim()}`,
            from: before.name.trim(),
            to: role.name.trim(),
            label: "Sends jobs",
            direction: "right",
          }),
        ]
      : []
  })
  return kit.part(
    "boundary",
    { name: accessZone, outline: "zone", icon: "" },
    {
      sizing: { w: "hug", h: "hug" },
      children: [
        {
          type: "frame",
          name: "Hosts",
          props: {
            sizing: { w: "hug", h: "hug" },
            layout: {
              mode: "graph",
              direction: "right",
              arrange: "ranks",
              rankGap: "{space.600}",
              gap: "{gap.group}",
              padding: { t: 0, r: 0, b: 0, l: 0 },
            },
          },
          children: [...roles.map((role, at) => roleCard(kit, role, width, at)), ...links],
        },
      ],
    },
  )
}

export function accessField(kit: Kit, roles: readonly Role[], width: number): Child {
  const links = roles.slice(1).flatMap((role, at) => {
    const before = roles[at]!
    return login.test(`${before.name} ${before.type}`) && schedules(role)
      ? [
          kit.part("arrow", {
            name: `${before.name.trim()} to ${role.name.trim()}`,
            from: before.name.trim(),
            to: role.name.trim(),
            label: "Sends jobs",
            direction: "right",
          }),
        ]
      : []
  })
  return kit.part(
    "boundary",
    { name: accessName, outline: "tab", icon: "" },
    {
      children: [
        {
          type: "frame",
          name: "Hosts",
          props: {
            sizing: { w: "hug", h: "hug" },
            layout: {
              mode: "graph",
              direction: "right",
              arrange: "ranks",
              rankGap: "{space.600}",
              gap: "{gap.group}",
              padding: { t: 0, r: 0, b: 0, l: 0 },
            },
          },
          children: [...roles.map((role, at) => serviceRow(kit, role, width, at)), ...links],
        },
      ],
    },
  )
}

export function allocation(kit: Kit, scheduler: string, inset: number): Child {
  return rowFrame(
    "Allocation",
    {
      sizing: { w: "hug", h: "hug" },
      gap: kit.number("{gap.related}"),
      align: "center-left",
      padding: { t: 0, r: 0, b: 0, l: inset },
    },
    [
      arrow(kit, "Allocation arrow"),
      kit.part("label", {
        name: "Allocation words",
        text: `${scheduler} allocates nodes in each partition`,
        size: "caption",
      }),
    ],
  )
}

type Third = "middle" | "first-third" | "last-third"
type Drop = { readonly zone: string; readonly departure: Third; readonly landing: Third }

export function bus(
  kit: Kit,
  grid: Child,
  fabric: string,
  zones: readonly Drop[],
  drop: `{${string}}` = "{gap.group}",
): Child {
  const ranked = (child: Child, rank: number) =>
    ({ ...child, props: { ...("props" in child ? child.props : {}), graph: { rank } } }) as Child
  return {
    type: "frame",
    name: "Fabric bus",
    props: {
      sizing: { w: "hug", h: "hug" },
      layout: {
        mode: "graph",
        direction: "down",
        arrange: "ranks",
        rankGap: drop,
        gap: "{gap.group}",
        padding: { t: 0, r: 0, b: 0, l: 0 },
      },
    },
    children: [
      ranked(grid, 0),
      ranked(fabricBar(kit, fabric), 1),
      ...zones.map(({ zone, departure, landing }) =>
        kit.part("arrow", {
          name: `${zone} to Interconnect`,
          from: zone,
          to: "Interconnect",
          direction: "down",
          heads: "none",
          departure,
          landing,
        }),
      ),
    ],
  }
}

function fabricBar(kit: Kit, fabric: string): Child {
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
