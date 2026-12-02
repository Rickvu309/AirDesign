import { choice, emphasis, emphases, itemOrder, text, whole } from "../block-props.js"
import { definePart } from "./define-part.js"
import { textLayer } from "./text-layer.js"

export const listItem = definePart({
  name: "list-item",
  group: "text",
  tier: "simple",
  props: {
    name: text("Points"),
    text: text(""),
    emphasis,
    size: choice(["regular", "small", "caption"], "regular"),
    marker: itemOrder(),
    spacing: choice(["regular", "compact"], "regular"),
    presentation: choice(["list", "plain"], "list"),
    startAt: whole(1, 99),
    lastWords: choice(["apart", "together"], "apart"),
  },
  variants: emphases,
  settings: {
    styles: { regular: "body", small: "body2", caption: "caption" },
    spaceAfter: { regular: "{part.list-item.spaceAfter}", compact: 0 },
  },
  build: (
    { size, marker, spacing, presentation, startAt, lastWords, ...words },
    { styles, spaceAfter },
    _content,
    kit,
  ) => {
    if (presentation === "plain" && lastWords === "apart")
      return kit.part("label", { ...words, size: size === "small" ? "body2" : size })
    const counted = marker === "number" && startAt > 1 ? { startAt } : {}
    return textLayer(words, {
      style: styles[size],
      ...(presentation === "plain" ? {} : { para: { list: marker, ...counted, spaceAfter: spaceAfter[spacing] } }),
      lastWordsTogether: lastWords === "together",
    })
  },
})
