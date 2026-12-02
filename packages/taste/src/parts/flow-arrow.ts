import { choice, emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./define-part.js"

const directions = ["right", "left", "up", "down"] as const
const presets = { right: "rightArrow", left: "leftArrow", up: "upArrow", down: "downArrow" } as const

export const flowArrow = definePart({
  name: "flow-arrow",
  group: "connector",
  tier: "simple",
  props: { name: text("Flow arrow"), direction: choice(directions, "right"), emphasis },
  variants: emphases,
  settings: {
    length: "{part.flow-arrow.length}",
    breadth: "{part.flow-arrow.breadth}",
    colors: { default: "text2", emphasised: "accent1", muted: "text2" },
  },
  build: ({ name, direction, emphasis }, { length, breadth, colors }) => {
    const vertical = direction === "up" || direction === "down"
    return {
      type: "shape",
      name,
      props: {
        geometry: { kind: "preset", name: presets[direction] },
        box: {
          x: 0,
          y: 0,
          w: vertical ? breadth : length,
          h: vertical ? length : breadth,
          rotation: 0,
          flipH: false,
          flipV: false,
        },
        sizing: { w: "fixed", h: "fixed" },
        fills: [{ kind: "solid", color: { var: colors[emphasis] } }],
      },
    }
  },
})
