import { BlockPropertyError, choice, emphasis, emphases, filled, text } from "../block-props.js"
import { definePart } from "./define-part.js"
import { joinLastWords } from "../last-words.js"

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
    size: choice(["small", "regular", "large", "headline"], "regular"),
    treatment: choice(["bar", "excerpt"], "bar"),
    attribution: choice(["integral", "label"], "integral"),
    emphasis,
  },
  variants: emphases,
  settings: {
    sizes: { small: "regular", regular: "body", large: "heading", headline: "headline" },
    inset: "{part.quote.inset}",
    gap: "{part.quote.gap}",
  },
  build: ({ name, words, person, role, size, emphasis, treatment, attribution }, { sizes, inset, gap }, kit) => {
    if (person.trim() === "" && role.trim() === "")
      throw new BlockPropertyError("person", "quote: name who said it, as a person, a role or both")
    const said = opening.test(words) ? words : `“${words.trim()}”`
    if (treatment === "excerpt")
      return kit.part("label", { name, text: joinLastWords(said), emphasis, size: "caption" })
    return kit.part(
      "rule",
      { name, treatment: "quote", emphasis },
      {
        sizing: { w: "fill", h: "hug" },
        layout: { mode: "column", gap, padding: { t: 0, r: 0, b: 0, l: inset }, align: "top-left" },
        children: [
          kit.part("caption", {
            name: `${name} words`,
            text: said,
            emphasis: emphasis === "muted" ? "muted" : "default",
            size: sizes[size],
            lastWords: "together",
            ink: "inherit",
          }),
          kit.part(attribution === "label" ? "label" : "caption", {
            name: `${name} by`,
            text: person,
            detail: role,
            size: "byline",
            emphasis,
          }),
        ],
      },
    )
  },
})
