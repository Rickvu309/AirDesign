import { choice, emphasis, emphases, text, whole } from "../block-props.js"
import { definePart } from "./definition.js"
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
    marker: choice(["bullet", "number"], "bullet"),
    startAt: whole(1, 99),
    lastWords: choice(["apart", "together"], "apart"),
  },
  variants: emphases,
  settings: {
    styles: { regular: "body", small: "body2", caption: "caption" },
    color: { var: "text2" },
    spaceAfter: "{part.list-item.spaceAfter}",
  },
  build: ({ size, marker, startAt, lastWords, ...words }, { styles, color, spaceAfter }) => {
    const counted = marker === "number" && startAt > 1 ? { startAt } : {}
    return textLayer(words, {
      style: styles[size],
      color,
      para: { list: marker, ...counted, spaceAfter },
      lastWordsTogether: lastWords === "together",
    })
  },
})
