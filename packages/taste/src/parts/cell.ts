import { choice, emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./define-part.js"
import { textLayer } from "./text-layer.js"

export const cell = definePart({
  name: "cell",
  group: "container",
  tier: "simple",
  props: {
    name: text("Cell"),
    text: text(""),
    emphasis,
    role: choice(["head", "body"], "body"),
    align: choice(["start", "end"], "start"),
    weight: choice(["regular", "bold"], "regular"),
  },
  variants: emphases,
  settings: {
    head: { style: "label", color: { var: "text2" }, alignV: "bottom" },
    body: { style: "body2", alignV: "top" },
    missing: "—",
  },
  build: ({ name, text, emphasis, role, align, weight }, settings) => {
    const body = role === "body"
    return textLayer(
      {
        name,
        text: body && text.trim() === "" ? settings.missing : text,
        emphasis,
        align: align === "end" ? "right" : "left",
      },
      {
        ...settings[role],
        fill: true,
        ...(weight === "bold" ? { bold: true } : {}),
        ...(align === "end" && body ? { figures: "tabular" } : {}),
      },
    )
  },
})
