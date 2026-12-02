import { paletteColorVars } from "@airdesign/doom"
import { choice, emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./define-part.js"

export const swatch = definePart({
  name: "swatch",
  group: "mark",
  tier: "simple",
  props: {
    name: text("Swatch"),
    mark: choice(["square", "part", "anchor", "path", "group", "highlighted-node"], "square"),
    color: choice(paletteColorVars, "accent1"),
    emphasis,
  },
  variants: emphases,
  settings: {
    size: "{part.swatch.size}",
    path: "{part.swatch.path}",
    group: "{part.swatch.group}",
    highlight: { opacity: "{part.swatch.highlight.opacity}", weight: "{part.swatch.highlight.weight}" },
  },
  build: ({ name, mark, color }, { size, path, group, highlight }) => {
    if (mark === "anchor") return { type: "frame", name }
    if (mark === "square")
      return {
        type: "shape",
        name,
        props: {
          box: { x: 0, y: 0, w: size, h: size, rotation: 0, flipH: false, flipV: false },
          sizing: { w: "fixed", h: "fixed" },
          fills: [{ kind: "solid", color: { var: color } }],
        },
      }
    if (mark === "group")
      return {
        type: "shape",
        name,
        props: {
          strokes: [{ kind: "solid", color: { var: "text2" } }],
          stroke: { weight: group, align: "inside", dash: "dash" },
        },
      }
    const lit = mark === "highlighted-node"
    return {
      type: "shape",
      name,
      props: {
        fills: [
          lit
            ? { kind: "solid", color: { var: "accent1" }, opacity: highlight.opacity }
            : { kind: "solid", color: { var: "background2" } },
        ],
        ...(mark === "part"
          ? {}
          : {
              strokes: [{ kind: "solid", color: { var: "accent1" } }],
              stroke: { weight: lit ? highlight.weight : path, align: "inside", dash: "solid" },
            }),
      },
    }
  },
})
