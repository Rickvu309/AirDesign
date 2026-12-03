import { focusIn, items, text } from "../block-props.js"
import { titleMeaning } from "./chart.js"
import { defineBlock } from "./define-block.js"

const quadrants = ["Top left", "Top right", "Bottom left", "Bottom right"]
const looks = {
  regular: { inset: "{space.400}", action: "regular" },
  compact: { inset: "{inset.text}", action: "small" },
} as const

export const twoByTwo = defineBlock({
  name: "two-by-two",
  need: "compare",
  purpose: "Sort by two criteria.",
  guidance:
    "Name each quadrant by the action it calls for. Give quadrants in reading order and put the priority action at top right. A narrow box uses smaller type.",
  layout: "grid",
  minimum: {
    regular: { w: "{sizing.twoByTwo.minimum.regular.w}", h: "{sizing.twoByTwo.minimum.regular.h}" },
    compact: { w: "{sizing.twoByTwo.minimum.compact.w}", h: "{sizing.twoByTwo.minimum.compact.h}" },
  },
  props: {
    title: text("", titleMeaning),
    yAxis: text("Market growth"),
    xAxis: text("Our share today"),
    quadrants: items(
      ["action", "members"],
      [
        { action: "Partner", members: "Poland" },
        { action: "Invest", members: "Nordics\nBenelux" },
        { action: "Exit", members: "Baltics" },
        { action: "Harvest", members: "Germany" },
      ],
      { min: 4, max: 4 },
    ),
    focus: text("Invest"),
  },
  variants: [],
  forms: ["regular", "compact"],
  build: ({ title, yAxis, xAxis, quadrants: given, focus }, kit, form) => {
    const { inset, action: size } = looks[form]
    const actions = given.map(({ action }) => action)
    const lit = focusIn("two-by-two", focus, actions)
    const labels = given.map(({ action, members }) =>
      actions.indexOf(action) === actions.lastIndexOf(action)
        ? action
        : `${action} (${members.replace(/\s+/gu, " ").trim()})`,
    )
    const titled = title.trim() !== ""
    const up = kit.part("label", { name: "Y name", text: yAxis, size: "small", emphasis: "muted" })
    return {
      type: "frame",
      name: "Two by two",
      props: {
        box: {
          x: 0,
          y: 0,
          w: "{layout.region.matrix.w}",
          h: "{layout.region.body.h}",
          rotation: 0,
          flipH: false,
          flipV: false,
        },
        sizing: { w: "fixed", h: "fixed" },
        layout: {
          mode: "column",
          gap: titled ? "{space.100}" : "{gap.related}",
          padding: { t: 0, r: 0, b: 0, l: 0 },
          align: "top-left",
        },
      },
      children: [
        !titled
          ? up
          : {
              type: "frame",
              name: "Heading",
              props: {
                sizing: { w: "fill", h: "hug" },
                layout: { mode: "column", gap: "{gap.group}", padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-left" },
              },
              children: [kit.part("header", { name: "Title", text: title, size }), up],
            },
        {
          type: "frame",
          name: "Chart",
          props: {
            sizing: { w: "fill", h: "fill" },
            layout: { mode: "column", gap: 0, padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-left" },
          },
          children: [
            {
              type: "frame",
              name: "Upper",
              props: {
                sizing: { w: "fill", h: "fill" },
                layout: { mode: "row", gap: 0, padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-left" },
              },
              children: [
                kit.part("axis", { name: "Y axis", direction: "up" }),
                {
                  type: "frame",
                  name: "Quadrants",
                  props: {
                    sizing: { w: "fill", h: "fill" },
                    layout: {
                      mode: "grid",
                      columns: [{ fr: 1 }, { fr: 1 }],
                      rows: [{ fr: 1 }, { fr: 1 }],
                      gap: "{space.200}",
                      padding: {
                        ...(titled ? { t: "{space.050}", b: "{space.050}" } : { t: "{space.100}", b: "{space.200}" }),
                        r: 0,
                        l: "{space.200}",
                      },
                    },
                  },
                  children: given.map(({ action, members }, at) =>
                    kit.part(
                      "cell",
                      {
                        role: "quadrant",
                        name: quadrants[at] ?? "",
                        emphasis: action === lit ? "emphasised" : "default",
                      },
                      {
                        sizing: { w: "fill", h: "fill" },
                        cell: { row: Math.floor(at / 2), col: at % 2 },
                        layout: {
                          mode: "column",
                          gap: "{gap.related}",
                          padding: { t: inset, r: inset, b: inset, l: inset },
                          align: "top-left",
                        },
                        children: [
                          kit.part("header", { name: `Action: ${labels[at]!}`, text: action, size }),
                          kit.part("caption", { name: `Members: ${labels[at]!}`, text: members }),
                        ],
                      },
                    ),
                  ),
                },
              ],
            },
            kit.part("axis", { name: "X axis", direction: "right" }),
          ],
        },
        kit.part("label", { name: "X name", text: xAxis, size: "small", emphasis: "muted", align: "right" }),
      ],
    }
  },
})
