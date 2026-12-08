import { choice, emphasis, emphases, text } from "../../block-props.js"
import { definePart } from "../define-part.js"
import { textLayer } from "../text-layer.js"

export const note = definePart({
  name: "note",
  group: "annotation",
  tier: "simple",
  props: { name: text("Note"), text: text(""), emphasis, size: choice(["regular", "small"], "regular") },
  variants: emphases,
  settings: { styles: { regular: "body2", small: "caption" } },
  build: ({ size, emphasis, ...words }, { styles }) =>
    textLayer(
      { ...words, emphasis: emphasis === "muted" ? "muted" : "default" },
      { style: styles[size], bold: emphasis === "emphasised", lastWordsTogether: true },
    ),
})
