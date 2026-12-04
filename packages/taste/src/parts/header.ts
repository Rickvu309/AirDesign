import { choice, emphasis, emphases, level, text } from "../block-props.js"
import { formats } from "../variables.js"
import { definePart } from "./define-part.js"
import { aligns, textLayer } from "./text-layer.js"

export const header = definePart({
  name: "header",
  group: "text",
  tier: "simple",
  props: {
    name: text("Header"),
    text: text(""),
    emphasis,
    size: choice(["eyebrow", "minor", "smaller", "small", "regular", "large"], "regular"),
    lastWords: choice(["auto", "apart", "together"], "auto"),
    lines: level(0, 16),
    align: choice(aligns, "left"),
  },
  variants: emphases,
  settings: {
    action: "{part.header.action}",
    regularSize: "{part.header.regular}",
    sizes: {
      eyebrow: { style: "label", color: { var: "accent1" } },
      minor: { style: "body2", bold: true, size: "{part.header.minor}" },
      smaller: { style: "body2", bold: true },
      small: { style: "body", bold: true },
      regular: { style: "heading" },
      large: { style: "display" },
    },
  },
  build: ({ size, lastWords, lines, ...words }, { action, regularSize, sizes }, _content, kit) => {
    const title = size === "regular" || size === "large"
    const actionTitle = title && kit.number(action) === 1 && kit.number("{layout.slide.w}") === formats[0]!.size.w
    const keepWords = actionTitle && lastWords !== "apart"
    return textLayer(words, {
      ...sizes[size],
      ...(actionTitle && size === "regular" ? { size: regularSize } : {}),
      lastWordsTogether: keepWords && size === "large" ? "title" : keepWords || lastWords === "together",
      ...(lines === 0 ? {} : { lines }),
    })
  },
})
