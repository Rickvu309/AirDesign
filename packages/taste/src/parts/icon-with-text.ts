import { BlockPropertyError, choice, emphasis, emphases, filled, iconOrNone, text } from "../block-props.js"
import { definePart } from "./define-part.js"
import { iconSizes } from "./icon-badge.js"

const flat = { t: 0, r: 0, b: 0, l: 0 } as const
const oneLine = filled("Next-day delivery")

export const iconWithText = definePart({
  name: "icon-with-text",
  group: "media",
  tier: "compound",
  props: {
    name: text("Item"),
    icon: iconOrNone("truck"),
    text: text(oneLine.default, "a short label, on one line unless placed in a grid"),
    detail: text(""),
    side: choice(["above", "beside"], "above"),
    align: choice(["center", "left"], "center"),
    size: choice(iconSizes, "medium"),
    piece: choice(["whole", "icon", "label", "detail"], "whole"),
    emphasis,
  },
  variants: emphases,
  settings: { gap: "{part.icon-with-text.gap}", near: "{part.icon-with-text.near}" },
  build: ({ name, icon, text, detail, side, align, size, emphasis, piece }, { gap, near }, kit) => {
    const centred = side === "above" && align === "center"
    const words = centred ? "center" : "left"
    const badge = () => kit.part("icon-badge", { name: `${name} icon`, icon, size, emphasis })
    const label = () => kit.part("header", { name: `${name} label`, text, size: "smaller", align: words, emphasis })
    const caption = () =>
      kit.part("caption", {
        name: `${name} detail`,
        text: detail,
        align: words,
        emphasis: emphasis === "muted" ? "muted" : "default",
      })
    if (piece === "icon") return badge()
    if (piece === "label") return label()
    if (piece === "detail") return caption()
    if (!oneLine.accepts(text)) throw new BlockPropertyError("text", `icon-with-text: give ${oneLine.type}`)
    return {
      type: "frame",
      name,
      props: {
        sizing: { w: "fill", h: "hug" },
        layout: {
          mode: side === "above" ? "column" : "row",
          gap,
          padding: flat,
          align: centred ? "top-center" : "top-left",
        },
      },
      children: [
        ...(icon === "" ? [] : [badge()]),
        {
          type: "frame",
          name: `${name} words`,
          props: {
            sizing: { w: "fill", h: "hug" },
            layout: { mode: "column", gap: near, padding: flat, align: "top-left" },
          },
          children: [label(), ...(detail.trim() === "" ? [] : [caption()])],
        },
      ],
    }
  },
})
