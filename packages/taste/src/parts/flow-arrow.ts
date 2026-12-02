import { choice, emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./define-part.js"
import { lineEnds, lineLayer } from "./line-layer.js"

const directions = ["right", "left", "up", "down"] as const
const presets = { right: "rightArrow", left: "leftArrow", up: "upArrow", down: "downArrow" } as const

export const flowArrow = definePart({
  name: "flow-arrow",
  group: "connector",
  tier: "simple",
  props: {
    name: text("Flow arrow"),
    direction: choice(directions, "right"),
    emphasis,
    from: text(""),
    to: text(""),
    label: text(""),
    ends: choice(lineEnds, "touch"),
    route: choice(["elbow", "straight"], "elbow"),
  },
  variants: emphases,
  settings: {
    length: "{part.flow-arrow.length}",
    breadth: "{part.flow-arrow.breadth}",
    colors: { default: "text2", emphasised: "accent1", muted: "text2" },
    weights: {
      default: "{part.flow-arrow.weight.default}",
      emphasised: "{part.flow-arrow.weight.emphasised}",
      muted: "{part.flow-arrow.weight.muted}",
    },
    gap: "{part.flow-arrow.gap}",
  },
  build: ({ direction, route, ...props }, { length, breadth, ...look }) => {
    const { name, emphasis, from, to } = props
    if (from !== "" || to !== "") return lineLayer({ ...props, direction }, { ...look, route, head: "triangle" })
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
        fills: [{ kind: "solid", color: { var: look.colors[emphasis] } }],
      },
    }
  },
})
