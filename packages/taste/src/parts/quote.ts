import { BlockPropertyError, choice, emphasis, emphases, filled, text } from "../block-props.js"
import { definePart } from "./define-part.js"
import { textLayer } from "./text-layer.js"

const opening = /^["'“‘«]/u

export const quote = definePart({
  name: "quote",
  group: "text",
  tier: "simple",
  props: {
    name: text("Quote"),
    words: filled("We cut the month-end close from nine days to four, and nobody works the weekend any more."),
    person: text("Maya Chen"),
    role: text("Finance Director, Northwind"),
    size: choice(["small", "regular", "large"], "regular"),
    emphasis,
  },
  variants: emphases,
  settings: {
    styles: { small: "body2", regular: "body", large: "heading" },
    who: "body2",
    weight: "{part.quote.weight}",
    inset: "{part.quote.inset}",
    gap: "{part.quote.gap}",
    bars: { default: { var: "text2" }, emphasised: { var: "accent1" }, muted: "{part.quote.rule}" },
  },
  build: ({ name, words, person, role, size, emphasis }, { styles, who, weight, inset, gap, bars }) => {
    const lines = [person.trim(), role.trim()].filter((line) => line !== "")
    if (lines.length === 0)
      throw new BlockPropertyError("person", "quote: name who said it, as a person, a role or both")
    const said = opening.test(words) ? words : `“${words.trim()}”`
    const chars = lines.join("\n")
    const named = person.trim() === ""
    return {
      type: "frame",
      name,
      props: {
        sizing: { w: "fill", h: "hug" },
        strokes: [{ kind: "solid", color: bars[emphasis] }],
        stroke: { weight, align: "inside", dash: "solid", sides: { l: weight } },
        layout: { mode: "column", gap, padding: { t: 0, r: 0, b: 0, l: inset }, align: "top-left" },
      },
      children: [
        textLayer(
          { name: `${name} words`, text: said, emphasis: emphasis === "muted" ? "muted" : "default" },
          { style: styles[size], lastWordsTogether: true },
        ),
        {
          type: "shape",
          name: `${name} by`,
          props: {
            geometry: { kind: "rect" },
            sizing: { w: "fill", h: "hug" },
            text: {
              chars,
              spans: named
                ? [{ end: chars.length, color: { var: "text2" } } as const]
                : [
                    { end: lines[0]!.length, bold: true, color: { var: "text" } } as const,
                    ...(lines.length > 1 ? [{ end: chars.length, color: { var: "text2" } } as const] : []),
                  ],
              paras: lines.map(() => ({})),
              style: who,
              resize: "height",
              alignV: "top",
              wrap: "words",
            },
          },
        },
      ],
    }
  },
})
