import { pastMost, items, text, counts, quote } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { flat, networkRules } from "../../../families/graphs/index.js"
import { columnFrame, originBox } from "../../../tree/index.js"

const rules = counts({ across: 3, most: 12, links: 16, widest: 7 })
const advice = "Split the map by subsystem or use critical path for a schedule."
const { refuse, named, joined, ranked } = networkRules("dependency-map", advice)

export const dependencyMap = defineBlock({
  name: "dependency-map",
  evidence: ["Dependencies or feedback between factors"],
  purpose: "Show what a named item depends on, through direct and indirect links.",
  guidance:
    'Name the focus item and place up to twelve items in ranks "1" to "4", up to three per rank. Each link goes from the dependent to its prerequisite. List both directions for mutual dependence. To group items in boundaries, give all items in each rank the same layer name. Mark a known unresolved item with status "unresolved".',
  advice,
  layout: "graph",
  minimum: { w: "{sizing.dependencyMap.minimum.w}", h: "{sizing.dependencyMap.minimum.h}" },
  props: {
    focus: text("Booking portal"),
    items: items(
      ["name", "rank"],
      [
        { name: "Booking portal", rank: "1" },
        { name: "Booking service", rank: "2" },
        { name: "Identity service", rank: "3" },
        { name: "Availability index", rank: "3" },
        { name: "Key store", rank: "4" },
      ],
      { min: 2, max: rules.most, deferMax: true },
      ["layer", "status"],
      advice,
    ),
    links: items(
      ["from", "to"],
      [
        { from: "Booking portal", to: "Booking service" },
        { from: "Booking portal", to: "Availability index" },
        { from: "Booking service", to: "Availability index" },
        { from: "Booking service", to: "Identity service" },
        { from: "Identity service", to: "Key store" },
        { from: "Key store", to: "Identity service" },
      ],
      { min: 1, max: rules.links, deferMax: true },
      [],
      advice,
    ),
  },
  variants: [],
  build: ({ focus, items, links }, kit) => {
    pastMost("items", items.length, rules.most, { things: "items", reads: "one map", fix: advice })
    pastMost("links", links.length, rules.links, { things: "links", reads: "one map", fix: advice })
    const byName = named("items", items)
    const root = byName.get(focus.trim()) ?? refuse("focus", "name an item from the map")
    const rows = ranked("items", byName, rules.across)
    if (rows.some((row) => row.length > rules.widest))
      refuse("items", `arrows cross past ${String(rules.widest)} items in a rank. Move some to another rank`)
    const edgeList = joined(links, byName)
    const layout = {
      mode: "graph",
      direction: "down",
      arrange: "ranks",
      rankGap: "{space.700}",
      gap: "{space.700}",
      padding: flat,
    } as const
    const groups = new Set([...byName.values()].map(({ key }) => key))
    const groupOf = (item: (typeof rows)[number][number]) => item.layer?.trim() ?? ""
    const nodes = rows.flatMap((row, rank) => {
      const layer = groupOf(row[0]!)
      if (row.some((item) => groupOf(item) !== layer))
        refuse("items", "give a rank one layer name or leave it ungrouped")
      if (layer) {
        if (groups.has(layer))
          refuse("items", `give the layer ${quote(layer)} a name distinct from the items and other layers`)
        groups.add(layer)
      }
      const placed = row.map((item) => {
        const { key, name, status = "" } = item
        if (status !== "" && status !== "unresolved")
          refuse("items", `use "unresolved" for the status of ${quote(name)}`)
        return kit.part(
          "node",
          {
            name: key,
            text: name,
            size: "detail",
            align: "center",
            tone: root === item ? "light" : "quiet",
            does: status === "unresolved" ? "Unresolved" : "",
            detailPart: "tag",
            outline: status === "unresolved" ? "dashed" : "solid",
          },
          {
            sizing: { w: "fill", h: "hug", maxW: "{sizing.dependencyMap.node}" },
            ...(layer ? {} : { graph: { rank } }),
          },
        )
      })
      return layer
        ? [
            kit.part(
              "boundary",
              { name: layer },
              { sizing: { w: "fill", h: "hug" }, graph: { rank }, children: placed },
            ),
          ]
        : placed
    })
    const drawnPairs = new Set<string>()
    const lines = edgeList.flatMap(({ from, to, name, start, end }) => {
      const pair = JSON.stringify([from, to])
      const reverse = JSON.stringify([to, from])
      if (drawnPairs.has(reverse)) return []
      drawnPairs.add(pair)
      const source = byName.get(from)!
      const target = byName.get(to)!
      const step = Number(target.rank) - Number(source.rank)
      const rank = rows[Number(source.rank) - 1]!
      const targetRank = rows[Number(target.rank) - 1]!
      const outer = targetRank.length > 1 ? targetRank : rank
      const near = targetRank.length > 1 ? target : source
      const bypass = outer.indexOf(near) < (outer.length - 1) / 2 ? "left-left" : "right-right"
      const direction =
        Math.abs(step) > 1
          ? bypass
          : step > 0
            ? "down"
            : step < 0
              ? "up"
              : rank.indexOf(source) < rank.indexOf(target)
                ? "right"
                : "left"
      return [
        kit.part("arrow", {
          name,
          from: start,
          to: end,
          direction,
          heads: edgeList.some((edge) => edge.from === to && edge.to === from) ? "both" : "one",
          ends: "clear",
        }),
      ]
    })
    return columnFrame(
      "Dependency map",
      {
        box: originBox("{layout.region.body.w}", "{layout.region.dependencyMap.h}"),
        sizing: { w: "fixed", h: "hug" },
        gap: "{gap.group}",
        padding: flat,
        align: "top-center",
      },
      [
        kit.part("header", {
          name: "Dependency focus",
          text: `${root.name} dependencies`,
          size: "regular",
          align: "center",
        }),
        {
          type: "frame",
          name: "Dependencies",
          props: { sizing: { w: "fill", h: "hug", maxW: "{sizing.dependencyMap.width}" }, layout },
          children: [...nodes, ...lines],
        },
        kit.part("label", {
          name: "Arrow key",
          text: "Arrow points to what an item depends on",
          size: "caption",
          align: "center",
          emphasis: "muted",
        }),
      ],
    )
  },
})
