import {
  pastMost,
  BlockPropertyError,
  choice,
  counts,
  type Item,
  items,
  keysOf,
  text,
  quote,
} from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { grownKits } from "./grown-kits.js"
import { defineBlock } from "../../../families/kit/index.js"
import { partitionExample } from "./partition-example.js"
import { partitionLayout } from "./partition-layout.js"
import { checkLinks, keysFor, type ZonePart } from "../../../families/zones/index.js"
import type { ZoneLink } from "../../../families/zones/index.js"

const limits = counts({ shards: 5, parts: 25, replicas: 20, roles: 3, ranges: 5, hosts: 20 })
const sideSize = "{sizing.dataPartitioning.side}"
const shardGap = "{sizing.dataPartitioning.shard.gap}"
type Part = ZonePart & Item<never, "role">
type Range = Item<"label" | "shard">

function widthOf(shards: number, kit: Kit) {
  const occupied =
    shards * kit.number("{sizing.serviceCard.w}") + (shards - 1) * kit.number(shardGap) + 2 * kit.number(sideSize)
  return Math.max(occupied, kit.number("{sizing.dataPartitioning.minimum.w}"))
}

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `data-partitioning: ${note}`)
}

const signature = (field: string, note: string): never =>
  refuse(
    field,
    `${note}. Cells behind a router for blast radius: use cell-architecture. Sized areas with no key: use treemap.`,
  )

function byName<T extends { readonly name: string }>(list: readonly T[], field: string) {
  const named = new Map<string, T>()
  for (const item of list) {
    if (!item.name || named.has(item.name)) refuse(field, "give every entry a unique name")
    named.set(item.name, item)
  }
  return named
}

function shardOrder(shards: readonly Part[], ranges: readonly Range[], strategy: string): readonly string[] {
  const named = byName(shards, "parts")
  for (const { label, shard } of ranges)
    if (!named.has(shard)) refuse("ranges", `assign ${quote(label)} to a named shard`)
  const order = [...new Set(ranges.map(({ shard }) => shard))]
  if (order.length !== shards.length) refuse("ranges", "assign at least one range or bucket to every shard")
  const groups = ranges.filter(({ shard }, index) => index === 0 || ranges[index - 1]?.shard !== shard)
  if (groups.length !== order.length)
    refuse("ranges", "interleaved shard assignments cross. Split the drawing into contiguous key-space windows")
  if (strategy === "range" && !order.every((shard, index) => shard === shards[index]?.name))
    refuse("ranges", "keep range owners in shard order from left to right")
  return order
}

function displayNames(names: readonly string[], prefix: string, fits: (name: string) => boolean) {
  const taken = new Set(names.filter(fits))
  let next = 1
  return new Map(
    names.map((name) => {
      if (taken.has(name)) return [name, name]
      while (taken.has(`${prefix} ${String(next)}`)) next += 1
      const id = `${prefix} ${String(next++)}`
      taken.add(id)
      return [name, id]
    }),
  )
}

function groupsOf(
  parts: readonly Part[],
  zones: readonly Item<"name" | "icon", "within">[],
  links: readonly ZoneLink[],
) {
  const shards = parts.filter(({ type }) => type === "shard")
  const replicas = parts.filter(({ type }) => type === "replica")
  if (shards.length < 2 || replicas.length === 0 || links.length === 0)
    signature("parts", "give at least two shards and link each shard to its replicas")
  pastMost("parts", shards.length, limits.shards, {
    things: "shards",
    reads: "a slide",
    fix: "Split a larger key space into windows.",
  })
  if (parts.length !== shards.length + replicas.length) refuse("parts", 'use type "shard" or "replica" for every part')
  const named = byName(parts, "parts")
  const hosts = byName(zones, "zones")
  const byShard = new Map(shards.map(({ name }) => [name, new Map<string, Part>()]))
  checkLinks(links, new Map(parts.map(({ name, type }) => [name, type === "shard" ? 0 : 1])), {
    zoned: true,
    neighboursOnly: true,
    refuse,
    advised: true,
  })
  const owned = new Set<string>()
  for (const { from, to } of links) {
    const group = byShard.get(from)
    const replica = named.get(to)
    if (group === undefined || replica?.type !== "replica" || owned.has(to))
      return refuse("links", "link every replica from exactly one shard")
    owned.add(to)
    group.set(to, replica)
  }
  for (const replica of replicas) {
    if (!owned.has(replica.name)) signature("links", `link replica ${quote(replica.name)} from its shard`)
    if (!replica.role?.trim()) signature("parts", `give replica ${quote(replica.name)} its role`)
    if (!hosts.has(replica.layer))
      refuse("zones", `name the host zone ${quote(replica.layer)} for replica ${quote(replica.name)}`)
  }
  for (const [shard, group] of byShard)
    if (group.size === 0) signature("links", `link at least one replica from ${quote(shard)}`)
  return { shards, byShard }
}

function replicaWords(replicas: readonly Part[], hosts: ReadonlyMap<string, string>, width: number, kit: Kit) {
  const roleOf = ({ role }: Part) => role?.trim() ?? ""
  const ordered = replicas.toSorted(
    (first, second) =>
      Number(roleOf(second).toLowerCase() === "leader") - Number(roleOf(first).toLowerCase() === "leader"),
  )
  const roles = [...new Set(ordered.map(roleOf))]
  const grouped =
    ordered.length > limits.roles
      ? roles.map((role) => ordered.filter((replica) => roleOf(replica) === role))
      : ordered.map((replica) => [replica])
  pastMost("parts", grouped.length, limits.roles, {
    things: "role rows in one shard",
    reads: "a shard card",
    fix: "Split groups with more roles.",
  })
  return grouped.map((copies) => {
    const first = copies[0]!
    const places = [...new Set(copies.map(({ layer }) => hosts.get(layer)!))]
    const role = `${roleOf(first)}${copies.length === 1 ? "" : ` ×${String(copies.length)}`}`
    const lead = roleOf(first).toLowerCase() === "leader"
    const said = lead ? `**${role}:**` : `${role}:`
    const inline = `${said} ${places.join(", ")}`
    if (kit.labelSize(inline, "body2").w <= width) return inline
    const stacked = `${said}\n${places.join(", ")}`
    const tall = kit.number("{sizing.dataPartitioning.replica.tall}")
    if (kit.labelSize(stacked, "body2", width).h <= tall) return stacked
    return refuse("parts", `shorten the role or host list for ${quote(first.name)} so both fit in two lines`)
  })
}

const block = defineBlock({
  name: "data-partitioning",
  evidence: ["Data entities, how their records relate or how they are partitioned"],
  fill: (_props, kit) => grownKits(kit, ["{sizing.dataPartitioning.range.h}", "{sizing.dataPartitioning.mapping.h}"]),
  family: "architecture-diagrams",
  purpose: "Map a partition key's ranges or hash buckets to shards and their replicas.",
  layout: "graph",
  checkLines: true,
  guidance:
    'Supply key, strategy, ranges, parts, zones and links together. Order ranges or hash buckets by their bounds. For range strategy, give bounds (for example “Lower bound inclusive, upper bound exclusive”) and list shard parts in key order. For hash, keep each shard’s buckets contiguous so their lines can reach it. Use parts of type "shard" and "replica", with each replica’s layer naming its host zone and role naming its actual role. Link from the shard to each replica with over "Replica group". Mark a measured hot spot with one hot entry whose target is "range" or "shard", name matches its label or name, and load describes the observed load. Use at most five buckets or ranges. Four shards fit the standard slide and five fit the wide slide. Split larger diagrams into titled key-space windows.',
  minimum: ({ parts }, _form, kit) => ({
    w: widthOf(parts.filter(({ type }) => type === "shard").length, kit),
    h: "{sizing.dataPartitioning.minimum.h}",
  }),
  props: {
    title: text("One hash bucket accounts for 34% of writes"),
    scope: text("Cosmos DB orders, illustrative peak-hour writes in zones A–C"),
    key: text("customerId"),
    strategy: choice(["range", "hash"], "hash"),
    bounds: text(""),
    ranges: items(
      ["label", "shard"],
      [
        { label: "Bucket 000–019", shard: "Shard 1" },
        { label: "Bucket 020–039", shard: "Shard 2" },
        { label: "Bucket 040–059", shard: "Shard 2" },
        { label: "Bucket 060–079", shard: "Shard 3" },
      ],
      { min: 0, max: limits.ranges, deferMax: true },
      [],
      "Split a larger key space into titled windows",
    ),
    parts: items(
      ["name", "layer", "type", "technology", "does"],
      partitionExample.parts,
      { min: 0, max: limits.parts, deferMax: true },
      ["icon", "role"],
    ),
    zones: items(["name", "icon"], partitionExample.zones, { min: 0, max: limits.hosts, deferMax: true }, ["within"]),
    links: items(["from", "to", "over"], partitionExample.links, { min: 0, max: limits.replicas, deferMax: true }, [
      "says",
    ]),
    hot: items(["target", "name", "load"], [{ target: "range", name: "Bucket 020–039", load: "34% of writes" }], {
      min: 0,
      max: 1,
    }),
  },
  variants: [],
  advice: "Show a smaller key-space window, or shorten the names.",
  build: ({ title, scope, key, strategy, bounds, ranges, parts, zones, links, hot }, kit) => {
    if (key.trim() === "") signature("key", "name the partition key")
    if (strategy === "range" && bounds.trim() === "")
      refuse("bounds", "state which ends of adjacent ranges are inclusive")
    if (ranges.length < 2 || ranges.some(({ label }) => !label.trim()))
      signature("ranges", "give at least two labelled intervals or buckets")
    pastMost("ranges", ranges.length, limits.ranges, {
      things: "ranges",
      reads: "a slide",
      fix: "Split a larger key space into titled windows.",
    })
    byName(
      ranges.map(({ label: name }) => ({ name })),
      "ranges",
    )
    const { shards, byShard } = groupsOf(parts, zones, links)
    const order = shardOrder(shards, ranges, strategy)
    const [hotspot] = hot
    if (
      hotspot !== undefined &&
      (!hotspot.load.trim() ||
        !(
          (hotspot.target === "range" && ranges.some(({ label }) => label === hotspot.name)) ||
          (hotspot.target === "shard" && order.includes(hotspot.name))
        ))
    )
      refuse("hot", "give measured load for one named range, bucket or shard")

    const least = widthOf(shards.length, kit)
    if (least > kit.number("{layout.region.body.w}"))
      refuse(
        "parts",
        `${String(shards.length)} shards need ${String(least)} px and the slide has ${String(kit.number("{layout.region.body.w}"))} px. Show fewer shards${shards.length > limits.shards ? "" : ", or use a wide slide"}`,
      )
    const side = kit.number(sideSize)
    const gap = kit.number(shardGap)
    const right = kit.number("{sizing.dataPartitioning.replica.right}")
    const width = Math.max(least, kit.number("{layout.region.body.w}")) - 2 * side
    const replicaW = (width - (shards.length - 1) * gap) / shards.length - 2 * kit.number("{space.200}") - right
    const keyFor = keysFor(parts, [], zones)
    const shardKeys = displayNames(
      shards.map(({ name }) => name),
      "Shard",
      (name) =>
        kit.labelSize(name, "label").w <= replicaW - kit.number("{sizing.icon.zone}") - kit.number("{space.150}"),
    )
    const hostKeys = displayNames(
      zones.map(({ name }) => name),
      "Host",
      (name) => kit.labelSize(name, "caption").w <= replicaW,
    )
    const icons = kit.icons !== "none"
    const groups = order.map((name) => ({
      name: shardKeys.get(name)!,
      key: keyFor(name),
      icon: icons ? (shards.find((shard) => shard.name === name)?.icon ?? "") : "",
      rows: replicaWords([...byShard.get(name)!.values()], hostKeys, replicaW, kit),
      load: hotspot?.target === "shard" && hotspot.name === name ? hotspot.load : "",
    }))
    const rangeKeys = keysOf(ranges.map(({ label }) => label))
    const axis = ranges.map(({ label, shard }, index) => ({
      label,
      key: rangeKeys[index]!,
      group: order.indexOf(shard),
      load: hotspot?.target === "range" && hotspot.name === label ? hotspot.load : "",
    }))
    const kind = strategy === "range" ? "Range" : "Hash"
    const keyWords = `**${kind} on ${key}**${strategy === "range" ? `\n${bounds}` : ""}`
    return partitionLayout(
      { title, scope, keyWords, width, axis, groups },
      {
        side,
        gap,
        right,
        captionH: kit.number("{sizing.dataPartitioning.caption.h}"),
        cellH: kit.number("{sizing.dataPartitioning.range.h}"),
        divider: kit.number("{sizing.dataPartitioning.range.divider}"),
        laneStart: kit.number("{sizing.dataPartitioning.mapping.laneStart}"),
        laneStep: kit.number("{sizing.dataPartitioning.mapping.laneStep}"),
        titleH: kit.number("{sizing.dataPartitioning.title.h}"),
        bandH: kit.number("{sizing.dataPartitioning.mapping.h}"),
      },
      kit,
    )
  },
})

export const dataPartitioning = {
  ...block,
  build(raw: unknown, kit: Kit, form?: string) {
    if (typeof raw === "object" && raw !== null && !Array.isArray(raw) && Object.keys(raw).length > 0) {
      for (const field of ["key", "strategy", "ranges", "parts", "zones", "links"])
        if (!Object.hasOwn(raw, field)) signature(field, `supply ${field} for the partition diagram`)
      return block.build({ title: "", scope: "", hot: [], ...raw }, kit, form)
    }
    return block.build(raw, kit, form)
  },
}
