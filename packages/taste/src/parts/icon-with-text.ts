import { choice, emphasis, emphases, filled, iconOrNone, text } from "../block-props.js"
import { definePart } from "./define-part.js"
import { iconSizes } from "./icon-badge.js"

const flat = { t: 0, r: 0, b: 0, l: 0 } as const

export const iconWithText = definePart({
  name: "icon-with-text",
  group: "media",
  tier: "compound",
  props: {
    name: text("Item"),
    icon: iconOrNone("truck"),
    text: filled("Next-day delivery"),
    detail: text(""),
    side: choice(["above", "beside"], "above"),
    align: choice(["center", "left"], "center"),
    size: choice(iconSizes, "medium"),
    emphasis,
  },
  variants: emphases,
  settings: { gap: "{part.icon-with-text.gap}", near: "{part.icon-with-text.near}" },
  build: ({ name, icon, text, detail, side, align, size, emphasis }, { gap, near }, kit) => {
    const centred = side === "above" && align === "center"
    const words = centred ? "center" : "left"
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
        ...(icon === "" ? [] : [kit.part("icon-badge", { name: `${name} icon`, icon, size, emphasis })]),
        {
          type: "frame",
          name: `${name} words`,
          props: {
            sizing: { w: "fill", h: "hug" },
            layout: { mode: "column", gap: near, padding: flat, align: "top-left" },
          },
          children: [
            kit.part("header", { name: `${name} label`, text, size: "smaller", align: words, emphasis }),
            ...(detail.trim() === ""
              ? []
              : [
                  kit.part("caption", {
                    name: `${name} detail`,
                    text: detail,
                    align: words,
                    emphasis: emphasis === "muted" ? "muted" : "default",
                  }),
                ]),
          ],
        },
      ],
    }
  },
})
