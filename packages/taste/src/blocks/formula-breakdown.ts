import { filled, items, text, counts } from "../block-props.js"
import type { LayoutFrame } from "../block-tree.js"
import { equationTerms } from "../parts/equation.js"
import { defineBlock } from "./define-block.js"
import { flat, networkRules } from "./network.js"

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
  need: "explain",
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
      { min: 0, max: limits.quantities },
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
    if (symbols.length > limits.quantities) refuse("terms", "show five inputs or fewer")
    const bySymbol = new Map(definitions.map((definition) => [definition.symbol, definition]))
    if (bySymbol.size !== definitions.length || definitions.some(({ symbol }) => !symbols.includes(symbol)))
      refuse("definitions", "give each defined symbol one entry and use only symbols from the equation")
    const basis = equationUnits.trim()
    if (basis !== "" && !filled("").accepts(basis)) refuse("equationUnits", "state the required units on one line")
    const columns = symbols.length <= limits.twoColumns ? 2 : limits.wideColumns
    const rows = Array.from({ length: Math.ceil(symbols.length / columns) }, (_, row): LayoutFrame => ({
      type: "frame",
      name: `Definition row ${String(row + 1)}`,
      props: {
        sizing: hug,
        layout: {
          mode: "grid",
          columns: Array.from({ length: columns }, () => ({ fr: 1 })),
          rows: ["hug"],
          gap: "{gap.group}",
          padding: flat,
        },
      },
      children: symbols.slice(row * columns, (row + 1) * columns).map((symbol): LayoutFrame => {
        const definition = bySymbol.get(symbol)
        return {
          type: "frame",
          name: `Definition: ${symbol}`,
          props: { sizing: hug, layout: { mode: "row", gap: "{gap.related}", padding: flat, align: "top-left" } },
          children: [
            kit.part(
              "header",
              { name: "Symbol", text: `*${symbol}*`, size: "smaller" },
              {
                box: {
                  x: 0,
                  y: 0,
                  w: "{sizing.formulaBreakdown.symbol}",
                  h: 0,
                  rotation: 0,
                  flipH: false,
                  flipV: false,
                },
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
          ],
        }
      }),
    }))
    return {
      type: "frame",
      name: "Formula breakdown",
      props: {
        box: {
          x: 0,
          y: 0,
          w: "{layout.region.formulaBreakdown.w}",
          h: "{layout.region.formulaBreakdown.h}",
          rotation: 0,
          flipH: false,
          flipV: false,
        },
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
