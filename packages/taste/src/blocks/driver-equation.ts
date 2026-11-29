import { choice, focusIn, items, text } from "../block-props.js"
import type { Child } from "../block-tree.js"
import { signs } from "../parts/operator.js"
import { defineBlock } from "./definition.js"

const joins = { "×": "Times", "+": "Plus", "−": "Minus", "÷": "Over" } as const

export const driverEquation = defineBlock({
  name: "driver-equation",
  need: "Show what a number is made of: two to four drivers joined by one sign, then the result after the equals sign. Each term names what it counts and gives its value and change in its note.",
  layout: "sequence",
  props: {
    drivers: items(
      ["name", "note"],
      [
        { name: "Stores", note: "120, nine opened this year" },
        { name: "Visits", note: "40K a store each year, flat" },
        { name: "Spend", note: "$20 a visit, up 6%" },
      ],
      { min: 2, max: 4 },
    ),
    sign: choice(
      signs.filter((each) => each !== "="),
      "×",
    ),
    result: text("Revenue"),
    resultNote: text("$96M, up 15%"),
    focus: text("Visits"),
  },
  variants: [],
  build: ({ drivers, sign, result, resultNote, focus }, kit) => {
    const lit = focusIn(
      "driver-equation",
      focus,
      drivers.map(({ name }) => name),
    )
    const hug = { w: "hug", h: "hug" } as const
    const terms = drivers.flatMap(({ name, note }, at): Child[] => [
      ...(at === 0 ? [] : [kit.part("operator", { name: `${joins[sign]} ${String(at)}`, sign })]),
      kit.part(
        "card",
        { name: `Driver ${String(at + 1)}`, emphasis: name === lit ? "emphasised" : "default" },
        {
          sizing: { w: "fill", h: "fill" },
          layout: {
            mode: "column",
            gap: "{space.100}",
            padding: { t: "{inset.card}", r: "{inset.card}", b: "{inset.card}", l: "{inset.card}" },
            align: "top-left",
          },
          children: [
            kit.part("header", { name: "Name", text: name }),
            kit.part("caption", { name: "Note", text: note }),
          ],
        },
      ),
    ])
    return {
      type: "frame",
      name: "Driver equation",
      props: {
        box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "row", gap: "{space.200}", padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-left" },
      },
      children: [
        ...terms,
        kit.part("operator", { name: "Equals", sign: "=" }),
        {
          type: "frame",
          name: "Result",
          props: {
            sizing: { w: "hug", h: "fill" },
            layout: {
              mode: "column",
              gap: "{space.100}",
              padding: { t: "{inset.card}", r: 0, b: "{inset.card}", l: 0 },
              align: "top-left",
            },
          },
          children: [
            kit.part("header", { name: "Name", text: result }, { sizing: hug }),
            kit.part("caption", { name: "Note", text: resultNote }, { sizing: hug }),
          ],
        },
      ],
    }
  },
})
