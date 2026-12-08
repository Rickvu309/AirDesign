import { emphasis, emphases, text } from "../../block-props.js"
import { definePart } from "../define-part.js"

export const umlActor = definePart({
  name: "uml-actor",
  group: "mark",
  tier: "simple",
  props: { name: text("Actor"), emphasis },
  variants: emphases,
  settings: {
    path: "M.5 .04 C.63 .04 .73 .10 .73 .19 C.73 .28 .63 .34 .5 .34 C.37 .34 .27 .28 .27 .19 C.27 .10 .37 .04 .5 .04 Z M0 .5 L1 .5 M.5 .34 L.5 .68 M.5 .68 L.15 .96 M.5 .68 L.85 .96",
    w: "{part.uml-actor.w}",
    h: "{part.uml-actor.h}",
    weight: "{part.uml-actor.weight}",
    colors: { default: "text2", emphasised: "accent1", muted: "text2" },
  },
  build: ({ name, emphasis }, { w, h, weight, colors, path }) => ({
    type: "shape",
    name,
    props: {
      box: { x: 0, y: 0, w, h, rotation: 0, flipH: false, flipV: false },
      sizing: { w: "fixed", h: "fixed" },
      geometry: {
        kind: "path",
        d: path,
      },
      fills: [],
      strokes: [{ kind: "solid", color: { var: colors[emphasis] } }],
      stroke: { weight, align: "center", dash: "solid" },
    },
  }),
})
