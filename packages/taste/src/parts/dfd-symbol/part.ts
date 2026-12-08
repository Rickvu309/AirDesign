import { choice, emphasis, emphases, text } from "../../block-props.js"
import { definePart } from "../define-part.js"
import { textLayer } from "../text-layer.js"

const processWords = (name: string, number: string) => `${number}\n**${name}**`

export const dfdSymbol = definePart({
  name: "dfd-symbol",
  group: "mark",
  tier: "simple",
  props: {
    name: text("DFD symbol"),
    type: choice(["process", "store"], "process"),
    text: text("Fulfil"),
    number: text("2"),
    emphasis,
  },
  variants: [...emphases, "store"],
  settings: {
    width: "{part.dfd-symbol.width}",
    height: "{part.dfd-symbol.height}",
    weight: "{part.dfd-symbol.weight}",
    inset: "{part.dfd-symbol.inset}",
    colors: { default: "text2", emphasised: "accent1", muted: "text2" },
  },
  build: ({ name, type, text, number, emphasis }, { width, height, weight, inset, colors }) => {
    const process = type === "process"
    const label = textLayer(
      { name, text: process ? processWords(text, number) : text, emphasis: "default", align: "center" },
      { style: "caption", alignV: "center" },
    )
    const words = label.props?.text
    return {
      ...label,
      props: {
        ...label.props,
        box: { x: 0, y: 0, w: width, h: height, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "fixed" },
        geometry: process ? { kind: "ellipse" } : { kind: "path", d: "M0 0H1 M0 1H1" },
        ...(typeof words !== "object"
          ? {}
          : {
              text: {
                ...words,
                resize: "fixed",
                padding: { t: 0, r: process ? 0 : inset, b: 0, l: process ? 0 : inset },
              },
            }),
        strokes: [{ kind: "solid", color: { var: colors[emphasis] } }],
        stroke: { weight, align: process ? "inside" : "center", dash: "solid" },
      },
    }
  },
})
