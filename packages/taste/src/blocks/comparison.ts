import { itemOrder, focusIn, items, text, keysOf } from "../block-props.js"
import { defineBlock } from "./define-block.js"

export const comparison = defineBlock({
  name: "comparison",
  need: "compare",
  purpose: "Compare options.",
  guidance: "Use two or three options. For four or more, use a table.",
  layout: "grid",
  minimum: { w: "{sizing.comparison.minimum.w}" },
  props: {
    options: items(
      ["heading", "points"],
      [
        {
          heading: "Build",
          points: "Takes 14 months\nCosts $6.2M over three years\nKeeps the roadmap in house",
        },
        {
          heading: "Buy",
          points: "Takes 5 months\nCosts $8.9M over three years\nShares the roadmap with the vendor",
        },
      ],
      { min: 2, max: 3 },
    ),
    focus: text("Build"),
    marker: itemOrder(),
  },
  variants: [],
  build: ({ options, focus, marker }, kit) => {
    const lit = focusIn(
      "comparison",
      focus,
      options.map(({ heading }) => heading),
    )
    const keys = keysOf(options.map(({ heading }) => heading))
    return {
      type: "frame",
      name: "Comparison",
      props: {
        box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "row", gap: "{space.1200}", padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-left" },
      },
      children: options.map(({ heading, points }, at) =>
        kit.part(
          "rule",
          { name: `Option: ${keys[at]!}`, emphasis: heading === lit ? "emphasised" : "default" },
          {
            sizing: { w: "fill", h: "hug" },
            layout: {
              mode: "column",
              gap: "{space.250}",
              padding: { t: "{space.400}", r: 0, b: 0, l: 0 },
              align: "top-left",
            },
            children: [
              kit.part("header", { name: "Heading", text: heading }),
              kit.part("list-item", { name: "Points", text: points, marker }),
            ],
          },
        ),
      ),
    }
  },
})
