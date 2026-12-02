import { BlockPropertyError, choice, emphasis, emphases, filled, text } from "../block-props.js"
import { markPart } from "../block-tree.js"
import { definePart } from "./define-part.js"
import { byline } from "./label.js"
import { joinLastWords } from "../last-words.js"
import { textLayer } from "./text-layer.js"

const opening = /^["'“‘«]/u

export const quote = definePart({
  name: "quote",
  group: "text",
  tier: "compound",
  props: {
    name: text("Quote"),
    words: filled("We cut the month-end close from nine days to four, and nobody works the weekend any more."),
    person: text("Maya Chen"),
    role: text("Finance Director, Northwind"),
    size: choice(["small", "regular", "large"], "regular"),
    treatment: choice(["bar", "excerpt"], "bar"),
    attribution: choice(["integral", "label"], "integral"),
    emphasis,
  },
  variants: emphases,
  settings: {
    styles: { small: "body2", regular: "body", large: "heading" },
    weight: "{part.quote.weight}",
    inset: "{part.quote.inset}",
    gap: "{part.quote.gap}",
    bars: { default: { var: "text2" }, emphasised: { var: "accent1" }, muted: "{part.quote.rule}" },
  },
  build: (
    { name, words, person, role, size, emphasis, treatment, attribution },
    { styles, weight, inset, gap, bars },
    kit,
  ) => {
    if (person.trim() === "" && role.trim() === "")
      throw new BlockPropertyError("person", "quote: name who said it, as a person, a role or both")
    const said = opening.test(words) ? words : `“${words.trim()}”`
    if (treatment === "excerpt")
      return kit.part("label", { name, text: joinLastWords(said), emphasis, size: "caption" })
    const credit = `${name} by`
    return markPart({
      type: "frame",
      name,
      props: {
        sizing: { w: "fill", h: "hug" },
        strokes: [{ kind: "solid", color: bars[emphasis] }],
        stroke: { weight, align: "inside", dash: "solid", sides: { l: weight } },
        layout: { mode: "column", gap, padding: { t: 0, r: 0, b: 0, l: inset }, align: "top-left" },
      },
      children: [
        markPart(
          textLayer(
            { name: `${name} words`, text: said, emphasis: emphasis === "muted" ? "muted" : "default" },
            { style: styles[size], lastWordsTogether: true },
          ),
        ),
        attribution === "label"
          ? kit.part("label", { name: credit, text: person, detail: role, size: "byline" })
          : markPart(byline(credit, person, role)),
      ],
    })
  },
})
