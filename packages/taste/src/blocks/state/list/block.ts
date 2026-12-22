import {
  itemOrder,
  type ListMarker,
  advise,
  BlockPropertyError,
  list as listOf,
  text,
  counts as itemCounts,
  quote,
} from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { columnFrame, noPadding, originBox } from "../../../tree/index.js"

const counts = itemCounts({ fewest: 2, most: 7 })

const subPoint = /^\s*[-*\u2022]\s+/u

function itemLines(items: readonly string[], marker: ListMarker): string {
  return items
    .map((item, at) => {
      const [head = "", ...under] = item.split("\n").filter((line) => line.trim() !== "")
      if (head.trim() === "") throw new BlockPropertyError("items", `list: item ${String(at + 1)} is empty`)
      const depths = under.map((line) => Math.floor(/^\s*/u.exec(line)![0].length / 2))
      const shallowest = Math.min(...depths)
      const deeper = depths.findIndex((depth) => depth > shallowest)
      if (deeper !== -1)
        advise(
          `items.${String(at)}`,
          "block-form",
          `${quote(under[deeper]!.replace(subPoint, "").trim())} is a third level, and a list reads best with one level of sub-points. Move it up a level, or into its own list.`,
        )
      const top = `${marker === "number" ? `${String(at + 1)}.` : "-"} ${head.trim()}`
      return [
        top,
        ...under.map(
          (line, below) => `${"  ".repeat(1 + depths[below]! - shallowest)}- ${line.replace(subPoint, "").trim()}`,
        ),
      ].join("\n")
    })
    .join("\n")
}

export const list = defineBlock({
  name: "list",
  evidence: ["Categorised findings or parallel points"],
  purpose: "List points of equal weight.",
  guidance:
    "Two to seven items of similar length that start with different words, under a heading that introduces them. Number them when the order or a stated count is part of the claim. A long item leads with **bold words**. An item's next lines are its sub-points, one level deep.",
  layout: "sequence",
  minimum: { w: "{sizing.list.minimum.w}" },
  props: {
    heading: text("Customers named five frictions in 42 interviews"),
    items: listOf(
      text(""),
      [
        "**Delivery dates** stay vague until checkout",
        "**Returns by post** take longer than returns in a store",
        "**App prices** differ from the prices on the shelf",
        "**Loyalty points** are hard to find at checkout",
        "**Live chat answers** come too late to save an order",
      ],
      20,
    ),
    marker: itemOrder(),
  },
  variants: ["number"],
  build: ({ heading, items, marker }, kit) => {
    if (items.length === 0) throw new BlockPropertyError("items", "list: give at least one item.")
    if (items.length < counts.fewest)
      advise(
        "items",
        "block-count",
        `one item makes a thin list; it reads best with ${String(counts.fewest)} to ${String(counts.most)}. Put one point in a statement block.`,
      )
    if (items.length > counts.most)
      advise(
        "items",
        "block-count",
        `${String(items.length)} items are more than the ${String(counts.most)} a list reads well with. Group them under headings, or split them across two slides.`,
      )
    const points = kit.part("list-item", { name: "Items", text: itemLines(items, marker), marker, size: "small" })
    const content =
      heading.trim() === ""
        ? [points]
        : [
            kit.part("header", { name: "Heading", text: heading.trim(), lastWords: "together" }),
            kit.part(
              "rule",
              { name: "Heading divider", emphasis: "muted" },
              {
                sizing: { w: "fill", h: "hug" },
                layout: { mode: "column", gap: 0, padding: { ...noPadding, t: "{gap.related}" }, align: "top-left" },
                children: [points],
              },
            ),
          ]
    return columnFrame(
      "List",
      { box: originBox("{layout.region.statement.w}", 0), sizing: { w: "fixed", h: "hug" }, gap: "{gap.group}" },
      content,
    )
  },
})
