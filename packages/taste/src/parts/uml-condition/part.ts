import { emphasis, emphases, text } from "../../block-props.js"
import { definePart } from "../define-part.js"
import { textLayer } from "../text-layer.js"

export const umlCondition = definePart({
  name: "uml-condition",
  group: "annotation",
  tier: "simple",
  props: { name: text("Extension condition"), text: text("{on request}"), emphasis },
  variants: emphases,
  settings: {
    path: "M0 0 L.88 0 L1 .29 L1 1 L0 1 Z M.88 0 L.88 .29 L1 .29",
    inset: "{part.uml-condition.inset}",
    weight: "{part.uml-condition.weight}",
    edge: { default: "text2", emphasised: "accent1", muted: "text2" },
  },
  build: ({ name, text, emphasis }, { inset, weight, edge, path }) => {
    const label = textLayer({ name, text, emphasis, align: "center" }, { style: "caption", alignV: "center", inset })
    const words = label.props?.text
    if (typeof words !== "object") throw new Error("uml-condition: its condition draws as text")
    return {
      ...label,
      props: {
        ...label.props,
        geometry: {
          kind: "path",
          d: path,
        },
        fills: [{ kind: "solid", color: { var: "background" } }],
        strokes: [{ kind: "solid", color: { var: edge[emphasis] } }],
        stroke: { weight, align: "center", dash: "solid" },
        text: { ...words, resize: "fixed" },
      },
    }
  },
})
