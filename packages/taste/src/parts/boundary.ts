import { choice, emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./define-part.js"
import { textLayer } from "./text-layer.js"

const outlines = { default: "text2", emphasised: "accent1", muted: "text2" } as const

export const boundary = definePart({
  name: "boundary",
  group: "container",
  tier: "simple",
  props: { name: text("Group"), emphasis, outline: choice(["dashed", "contents"], "dashed") },
  variants: emphases,
  settings: {
    weight: "{part.boundary.weight}",
    inset: "{part.boundary.inset}",
    gap: "{part.boundary.gap}",
    title: "{part.boundary.title}",
  },
  build: ({ name, emphasis, outline }, { weight, inset, gap, title }, content) => {
    if (outline === "contents") return { type: "frame", name, children: content }
    const named = textLayer(
      { name: `${name} name`, text: name, emphasis: "muted" },
      { style: "label", alignV: "center" },
    )
    return {
      type: "frame",
      name,
      props: {
        strokes: [{ kind: "solid", color: { var: outlines[emphasis] } }],
        stroke: { weight, align: "inside", dash: "dash" },
        layout: { mode: "row", gap, padding: { t: inset, r: inset, b: inset, l: inset }, align: "center-left" },
      },
      children: [
        { ...named, props: { ...named.props, sizing: { w: "hug", h: "hug", minW: title, maxW: title } } },
        {
          type: "frame",
          name: `${name} parts`,
          props: {
            sizing: { w: "fill", h: "hug" },
            layout: { mode: "row", gap, padding: { t: 0, r: 0, b: 0, l: 0 }, align: "center-center" },
          },
          children: content,
        },
      ],
    }
  },
})
