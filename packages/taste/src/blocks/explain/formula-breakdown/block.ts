import { pastMost, filled, items, text, counts } from "../../../tree/index.js"
import { type LayoutFrame, gridFrame, originBox, rowFrame } from "../../../tree/index.js"
import { equationTerms } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { flat, networkRules } from "../../../families/graphs/index.js"

const limits = counts({ quantities: 6, twoColumns: 4, wideColumns: 3 })
const advice =
  "Divide a multi-step derivation across slides with one principal equation each. Use driver-equation to quantify the drivers of a result."
const { refuse } = networkRules("formula-breakdown", advice)
const symbolName = /^\p{L}[\p{L}\p{N}₀-₉]*$/u
const times = /\s[xX]\s/u

const terms = {
  ...equationTerms,
  type: `${equationTerms.type}. ${advice}`,
  default: [
    { kind: "variable", text: "R" },
    { kind: "upright", text: " = " },
    { kind: "variable", text: "n" },
    { kind: "upright", text: " × " },
    { kind: "variable", text: "p" },
    { kind: "upright", text: " − " },
    { kind: "variable", text: "c" },
  ] satisfies typeof equationTerms.default,
}

const hug = { w: "fill", h: "hug" } as const
const column = { mode: "column", gap: "{space.050}", padding: flat, align: "top-left" } as const

export const formulaBreakdown = defineBlock({
  name: "formula-breakdown",
  evidence: ["A result and its measured or possible drivers"],
  purpose: "Teach one equation by defining its quantities, units and conditions.",
  guidance:
    'Write the formula in order as terms with text and kind "variable" or "upright". Start with one result symbol, then = and the full expression. Mark each quantity as a variable and put operators, numerals, functions and units in upright runs. Use × for multiplication. List definitions by symbol with its meaning and unit, and state any restrictions in conditions. If the numerical relation requires specific units, put those next to the expression in equationUnits. Set equationUnits to empty if no specific units are required. Use up to five input symbols.',
  advice,
  layout: "sequence",
  minimum: { w: "{sizing.formulaBreakdown.minimum.w}", h: "{sizing.formulaBreakdown.minimum.h}" },
  props: {
    heading: filled("Fee revenue is what remains after refunds"),
    subtitle: text("Monthly permit reconciliation"),
    terms,
    definitions: items(
      ["symbol"],
      [
        { symbol: "R", meaning: "Net fee revenue", unit: "USD" },
        { symbol: "n", meaning: "Permits paid", unit: "permits" },
        { symbol: "p", meaning: "Fee per permit", unit: "USD per permit" },
        { symbol: "c", meaning: "Refunds issued", unit: "USD" },
      ],
      { min: 0, max: limits.quantities, deferMax: true },
      ["meaning", "unit"],
      advice,
    ),
    equationUnits: text("amounts in USD"),
    conditions: text("Use one fee rate and include only refunds for the same permits."),
  },
  variants: [],
  build: ({ heading, subtitle, terms, definitions, equationUnits, conditions }, kit) => {
    const [result, equals, ...expression] = terms
    const written = expression.map(({ text }) => text).join("")
    if (
      result?.kind !== "variable" ||
      equals?.kind !== "upright" ||
      equals.text.trim() !== "=" ||
      written.trim() === "" ||
      written.includes("=")
    )
      return refuse("terms", "start with a result symbol and =, and give it one expression")
    if (times.test(written) || expression.some(({ kind, text }) => kind === "upright" && /^[xX]$/u.test(text.trim())))
      refuse("terms", "use × for multiplication")
    const symbols = [...new Set(terms.filter(({ kind }) => kind === "variable").map(({ text }) => text))]
    if (symbols.some((symbol) => !symbolName.test(symbol)))
      refuse("terms", "give each variable one symbol, including any subscript")
    pastMost("terms", symbols.length, limits.quantities, { things: "symbols", reads: "an equation", fix: advice })
    const bySymbol = new Map(definitions.map((definition) => [definition.symbol, definition]))
    if (bySymbol.size !== definitions.length || definitions.some(({ symbol }) => !symbols.includes(symbol)))
      refuse("definitions", "give each defined symbol one entry and use only symbols from the equation")
    const basis = equationUnits.trim()
    if (basis !== "" && !filled("").accepts(basis)) refuse("equationUnits", "state the required units on one line")
    const columns = symbols.length <= limits.twoColumns ? 2 : limits.wideColumns
    const rows = Array.from({ length: Math.ceil(symbols.length / columns) }, (_, row): LayoutFrame =>
      gridFrame(
        `Definition row ${String(row + 1)}`,
        {
          sizing: hug,
          columns: Array.from({ length: columns }, () => ({ fr: 1 })),
          rows: ["hug"],
          gap: "{gap.group}",
          padding: flat,
        },
        symbols.slice(row * columns, (row + 1) * columns).map((symbol): LayoutFrame => {
          const definition = bySymbol.get(symbol)
          return rowFrame(`Definition: ${symbol}`, { sizing: hug, gap: "{gap.related}", padding: flat }, [
            kit.part(
              "header",
              { name: "Symbol", text: `*${symbol}*`, size: "smaller" },
              {
                box: originBox("{sizing.formulaBreakdown.symbol}", 0),
                sizing: { w: "fixed", h: "hug" },
              },
            ),
            {
              type: "frame",
              name: "Explanation",
              props: { sizing: hug, layout: column },
              children: [
                kit.part("header", {
                  name: "Quantity",
                  text: definition?.meaning?.trim() || "Name to be supplied",
                  size: "smaller",
                }),
                kit.part("label", {
                  name: "Unit",
                  text: definition?.unit?.trim() || "Unit to be supplied",
                  size: "caption",
                  emphasis: "muted",
                }),
              ],
            },
          ])
        }),
      ),
    )
    return {
      type: "frame",
      name: "Formula breakdown",
      props: {
        box: originBox("{layout.region.formulaBreakdown.w}", "{layout.region.formulaBreakdown.h}"),
        sizing: { w: "fixed", h: "hug" },
        layout: { ...column, gap: "{gap.group}" },
      },
      children: [
        {
          type: "frame",
          name: "Formula heading",
          props: { sizing: hug, layout: column },
          children: [
            kit.part("header", { name: "Heading", text: heading, size: "small" }),
            ...(subtitle.trim() === ""
              ? []
              : [kit.part("label", { name: "Subtitle", text: subtitle, size: "caption", emphasis: "muted" })]),
          ],
        },
        kit.part("equation", {
          name: "Equation",
          terms: basis === "" ? terms : [...terms, { kind: "upright", text: `   (${basis})` }],
        }),
        {
          type: "frame",
          name: "Definitions",
          props: { sizing: hug, layout: { ...column, gap: "{gap.related}" } },
          children: [kit.part("label", { name: "Where", text: "where", size: "caption", emphasis: "muted" }), ...rows],
        },
        ...(conditions.trim() === ""
          ? []
          : [kit.part("label", { name: "Conditions", text: conditions, size: "caption", emphasis: "muted" })]),
      ],
    }
  },
})
