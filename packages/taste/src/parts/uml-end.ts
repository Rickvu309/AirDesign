import { choice, emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./define-part.js"

export const ends = ["triangle", "filled diamond", "hollow diamond"] as const
export const tips = ["left", "right", "up", "down"] as const

const triangles = { left: "M1 0L0 .5L1 1Z", right: "M0 0L1 .5L0 1Z", up: "M0 1L.5 0L1 1Z", down: "M0 0L.5 1L1 0Z" }
const diamond = "M0 .5L.5 0L1 .5L.5 1Z"

export const umlEnd = definePart({
  name: "uml-end",
  group: "mark",
  tier: "simple",
  props: {
    name: text("UML end"),
    mark: choice(ends, "triangle"),
    tip: choice(tips, "right"),
    emphasis,
  },
  variants: emphases,
  settings: {
    length: "{part.uml-end.length}",
    breadth: "{part.uml-end.breadth}",
    weight: "{part.uml-end.weight}",
    colors: { default: "text2", emphasised: "accent1", muted: "text2" },
  },
  build: ({ name, mark, tip, emphasis }, { length, breadth, weight, colors }) => {
    const across = tip === "left" || tip === "right"
    const ink = { kind: "solid", color: { var: colors[emphasis] } } as const
    return {
      type: "shape",
      name,
      props: {
        box: {
          x: 0,
          y: 0,
          w: across ? length : breadth,
          h: across ? breadth : length,
          rotation: 0,
          flipH: false,
          flipV: false,
        },
        sizing: { w: "fixed", h: "fixed" },
        geometry: { kind: "path", d: mark === "triangle" ? triangles[tip] : diamond },
        fills: mark === "filled diamond" ? [ink] : [],
        strokes: [ink],
        stroke: { weight, align: "center", dash: "solid" },
      },
    }
  },
})
