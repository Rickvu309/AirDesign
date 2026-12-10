import { BlockPropertyError, choice, emphasis, emphases, filled, text } from "../../tree/index.js"
import { definePart } from "../define-part.js"
import { joinLastWords } from "../../tree/index.js"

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
    sizes: { small: "regular", regular: "body", large: "heading" },
    gap: "{part.quote.gap}",
  },
  build: ({ name, words, person, role, size, emphasis, treatment, attribution }, { sizes, gap }, kit) => {
    if (person.trim() === "" && role.trim() === "")
      throw new BlockPropertyError("person", "quote: name who said it, as a person, a role or both")
    const said = opening.test(words) ? words : `“${words.trim()}”`
    if (treatment === "excerpt")
      return kit.part("label", { name, text: joinLastWords(said), emphasis, size: "caption" })
    const place = {
      sizing: { w: "fill", h: "hug" },
      layout: { mode: "column", gap, padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-left" },
    } as const
    const children = [
      kit.part("caption", {
        name: `${name} words`,
        text: said,
        emphasis: emphasis === "muted" ? "muted" : "default",
        size: sizes[size],
        lastWords: "together",
        ink: "inherit",
        weight: emphasis === "emphasised" ? "bold" : "regular",
      }),
      kit.part(attribution === "label" ? "label" : "caption", {
        name: `${name} by`,
        text: person,
        detail: role,
        size: "byline",
      }),
    ]
    return { type: "frame", name, props: place, children }
  },
})
