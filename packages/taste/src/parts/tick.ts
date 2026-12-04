import { choice, emphasis, emphases, text } from "../block-props.js"
import { beside } from "./beside.js"
import { definePart } from "./define-part.js"
import { textBeside, textLayer } from "./text-layer.js"

export const axisSides = ["left", "right", "bottom", "top"] as const
export const tickSpacing = ["outside", "close", "centered", "inside-edge"] as const
export const tickMarks = ["none", "short", "long"] as const

const besideAxis = { left: "left", right: "right", bottom: "below", top: "above" } as const
const ink = { default: "text", muted: "text2", emphasised: "accent1" } as const
const hug = { w: "hug", h: "hug" } as const
const flat = { t: 0, r: 0, b: 0, l: 0 }

export const tick = definePart({
  name: "tick",
  group: "scale",
  tier: "simple",
  props: {
    name: text("Tick"),
    text: text(""),
    side: choice(axisSides, "left"),
    spacing: choice(tickSpacing, "outside"),
    mark: choice(tickMarks, "none"),
    emphasis,
  },
  variants: emphases,
  settings: {
    gap: "{part.tick.gap}",
    close: "{part.tick.close}",
    shortLength: "{part.tick.shortLength}",
    longLength: "{part.tick.length}",
    weight: "{part.tick.weight}",
  },
  build: ({ side, mark, spacing, ...words }, { gap, close, shortLength, longLength, weight }) => {
    const look = { style: "caption", hug: true } as const
    const space = spacing === "close" ? close : gap
    const placed = beside(besideAxis[side], space)
    if (mark === "none") {
      if (spacing === "centered") return textLayer(words, look)
      if (spacing === "inside-edge") {
        const layer = textLayer({ ...words, align: placed.align }, look)
        return { ...layer, props: { ...layer.props, plot: placed.plot } }
      }
      return textBeside(words, look, { ...placed, hug: true })
    }

    const across = side === "left" || side === "right"
    const long = mark === "long"
    const extent = long ? longLength : shortLength
    const caption = textLayer({ ...words, name: long ? `${words.name} label` : "Number" }, look)
    const dash = {
      type: "shape",
      name: long ? `${words.name} mark` : "Mark",
      props: {
        box: {
          x: 0,
          y: 0,
          w: across ? extent : weight,
          h: across ? weight : extent,
          rotation: 0,
          flipH: false,
          flipV: false,
        },
        geometry: { kind: "rect" },
        fills: [{ kind: "solid", color: { var: long ? ink[words.emphasis] : "text2" } }],
      },
    } as const
    return {
      type: "frame",
      name: words.name,
      props: {
        sizing: hug,
        plot: placed.plot,
        layout: {
          mode: across ? "row" : "column",
          gap: space,
          padding: flat,
          align: across ? "center-left" : "top-center",
        },
      },
      children: side === "left" || side === "top" ? [caption, dash] : [dash, caption],
    }
  },
})
