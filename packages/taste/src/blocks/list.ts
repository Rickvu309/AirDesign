import { BlockPropertyError, blockRules, choice, list as listOf, text } from "../block-props.js"
import { defineBlock } from "./definition.js"

const counts = blockRules({ fewest: 2, most: 7 })

const subPoint = /^\s*[-*•]\s+/u

function itemLines(items: readonly string[], marker: "bullet" | "number"): string {
  return items
    .map((item, at) => {
      const [head = "", ...under] = item.split("\n").filter((line) => line.trim() !== "")
      if (head.trim() === "") throw new BlockPropertyError("items", `list: item ${String(at + 1)} is empty`)
      if (under.length > 0 && marker === "bullet")
        throw new BlockPropertyError(
          "items",
          `list: item ${String(at + 1)} has sub-points, and a bulleted list cannot mark a second level apart. Number the items (marker "number") or fold the sub-points into their item.`,
        )
      const deeper = under.find((line) => /^\s{2,}/.test(line))
      if (deeper !== undefined)
        throw new BlockPropertyError(
          "items",
          `list: "${deeper.trim()}" is a third level. Keep one level of sub-points under an item.`,
        )
      const top = `${marker === "number" ? `${String(at + 1)}.` : "-"} ${head.trim()}`
      return [top, ...under.map((line) => `  - ${line.replace(subPoint, "").trim()}`)].join("\n")
    })
    .join("\n")
}

export const list = defineBlock({
  name: "list",
  need: "state",
  purpose: "List points of equal weight.",
  guidance:
    "Two to seven items of similar length that start with different words, under a heading that introduces them. Number them when the order or a stated count is part of the claim. A long item leads with **bold words**. Under a numbered item, its next lines are sub-points, one level deep.",
  layout: "sequence",
  minimum: blockRules({ w: 640 }),
  props: {
    heading: text("Customers named five frictions in 42 interviews"),
    items: listOf(
      text(""),
      [
        "Delivery dates stay vague until checkout",
        "Returns by post take longer than returns in a store",
        "App prices differ from the prices on the shelf",
        "Loyalty points are hard to find at checkout",
        "Live chat answers come too late to save an order",
      ],
      20,
    ),
    marker: choice(["bullet", "number"], "bullet"),
  },
  variants: ["numbered"],
  build: ({ heading, items, marker }, kit) => {
    if (items.length < counts.fewest || items.length > counts.most)
      throw new BlockPropertyError(
        "items",
        `list: give two to seven items, not ${String(items.length)}. ${items.length < counts.fewest ? "One point belongs in a statement block." : "Group the items under headings or split them across two slides."}`,
      )
    return {
      type: "frame",
      name: "List",
      props: {
        box: { x: 0, y: 0, w: "{layout.region.statement.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: "{gap.group}", padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-left" },
      },
      children: [
        ...(heading.trim() === ""
          ? []
          : [kit.part("header", { name: "Heading", text: heading.trim(), lastWords: "together" })]),
        kit.part("list-item", { name: "Items", text: itemLines(items, marker), marker }),
      ],
    }
  },
})
