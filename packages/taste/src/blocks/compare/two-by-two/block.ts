import { focusIn, items, text } from "../../../block-props.js"
import { titleMeaning } from "../../../families/charts/chart.js"
import { defineBlock } from "../../../families/kit/define-block.js"
import { columnFrame, gridFrame, originBox, rowFrame } from "../../../block-tree.js"

const quadrants = ["Top left", "Top right", "Bottom left", "Bottom right"]
const looks = {
  regular: { inset: "{space.400}", action: "regular" },
  compact: { inset: "{inset.text}", action: "small" },
} as const

export const twoByTwo = defineBlock({
  name: "two-by-two",
  evidence: ["Two or three measures that position each item"],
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
    const matrix = columnFrame(
      "Matrix",
      {
        sizing: { w: "fill", h: "fill", maxW: "{layout.region.matrix.field.w}" },
        gap: titled ? "{space.100}" : "{gap.related}",
      },
      [
        !titled
          ? up
          : columnFrame("Heading", { sizing: { w: "fill", h: "hug" }, gap: "{gap.group}" }, [
              kit.part("header", { name: "Title", text: title, size }),
              up,
            ]),
        columnFrame("Chart", { sizing: { w: "fill", h: "fill" } }, [
          rowFrame("Upper", { sizing: { w: "fill", h: "fill" } }, [
            kit.part("axis", { name: "Y axis", direction: "up" }),
            gridFrame(
              "Quadrants",
              {
                sizing: { w: "fill", h: "fill" },
                columns: [{ fr: 1 }, { fr: 1 }],
                rows: [{ fr: 1 }, { fr: 1 }],
                gap: "{space.200}",
                padding: {
                  ...(titled ? { t: "{space.050}", b: "{space.050}" } : { t: "{space.100}", b: "{space.200}" }),
                  r: 0,
                  l: "{space.200}",
                },
              },
              given.map(({ action, members }, at) =>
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
            ),
          ]),
          kit.part("axis", { name: "X axis", direction: "right" }),
        ]),
        kit.part("label", { name: "X name", text: xAxis, size: "small", emphasis: "muted", align: "right" }),
      ],
    )
    return columnFrame(
      "Two by two",
      {
        box: originBox("{layout.region.matrix.w}", "{layout.region.body.h}"),
        sizing: { w: "fixed", h: "fixed" },
        align: "top-center",
      },
      [matrix],
    )
  },
})
