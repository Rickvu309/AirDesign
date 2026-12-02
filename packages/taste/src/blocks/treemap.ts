import { BlockPropertyError, blockRules, type Row, rows, text, keysOf, counts } from "../block-props.js"
import {
  chartFrame,
  digitsOf,
  focusMeaning,
  lit,
  noteMeaning,
  shown,
  subtitleMeaning,
  suffixMeaning,
  titleMeaning,
} from "./chart.js"
import { defineBlock } from "./define-block.js"
import { orderedStrips } from "./ordered-strips.js"
import { sourceProperty } from "./source-line.js"

const rules = blockRules({ ...counts({ fewest: 4, most: 15 }), smallest: 0.03, aspect: 2.5, gapShare: 0.004 })
const inset = { t: "{space.150}", r: "{space.150}", b: "{space.150}", l: "{space.150}" } as const

function readParts(given: readonly Row[], note: string): readonly (readonly [string, number])[] {
  const drawn = given.flatMap(([name, value]) => (value === null ? [] : [[name, value] as const]))
  if (drawn.some(([, value]) => value < 0))
    throw new BlockPropertyError(
      "rows",
      "treemap: areas cannot be negative. A bridge of gains and losses goes to the waterfall block, values that do not add to one whole to the bar block.",
    )
  if (drawn.length < rules.fewest)
    throw new BlockPropertyError(
      "rows",
      "treemap: give at least four parts; three or fewer read faster as a share box, a pie or a single 100% bar.",
    )
  if (drawn.length > rules.most)
    throw new BlockPropertyError(
      "rows",
      "treemap: label at most fifteen boxes; keep the largest parts and merge the rest into one part named Other, or use a sorted bar chart.",
    )
  if (drawn.length < given.length && note.trim() === "")
    throw new BlockPropertyError(
      "note",
      "treemap: say in the note which part has no value; it is left out of the boxes.",
    )
  const total = drawn.reduce((sum, [, value]) => sum + value, 0)
  const small = drawn.find(([, value]) => value / total < rules.smallest)
  if (small !== undefined)
    throw new BlockPropertyError(
      "rows",
      `treemap: ${JSON.stringify(small[0])} is under 3% of the whole, too small to label inside its box. Merge the smallest parts into one part named Other.`,
    )
  return drawn.toSorted((a, b) => b[1] - a[1])
}

export const treemap = defineBlock({
  name: "treemap",
  need: "prove",
  purpose: "Show the parts of one whole by size.",
  guidance:
    "Four to fifteen parts of one whole with no natural order, when the largest parts and their rough shares are the point. Each box carries its name and value, largest first from the top left, and the total is printed under the boxes. Merge parts under 3% of the whole into one part named Other. Focus names the part the title is about. Exact comparison of similar parts goes to a sorted bar chart, ordered parts to stacked columns.",
  layout: "plot",
  minimum: blockRules({ w: 720 }),
  props: {
    title: text("Clothing alone brings in 31% of online sales", titleMeaning),
    subtitle: text("Online sales by category, FY26, $M", subtitleMeaning),
    rows: rows([
      ["Clothing", 126],
      ["Shoes", 78],
      ["Home", 62],
      ["Beauty", 48],
      ["Sport", 36],
      ["Kids", 30],
      ["Tech", 26],
    ]),
    focus: text("Clothing", focusMeaning),
    suffix: text("", suffixMeaning),
    note: text("", noteMeaning),
    source: sourceProperty,
  },
  variants: [],
  advice: "Keep the largest parts and merge the rest into one part named Other.",
  build: ({ source, title, subtitle, rows: given, focus, suffix, note }, kit) => {
    const parts = readParts(given, note)
    const light = lit("treemap", given, focus)
    const digits = digitsOf(parts.map(([, value]) => value))
    const total = parts.reduce((sum, [, value]) => sum + value, 0)
    const keys = keysOf(parts.map(([name]) => name))
    const areas = orderedStrips(
      parts.map(([, value]) => value),
      rules.aspect,
      1,
    )
    const totalLine = `Total ${shown(total, digits, suffix)}`
    const half = (rules.gapShare * rules.aspect) / 2
    return chartFrame(
      "Treemap",
      "{layout.region.stack.w}",
      { title, subtitle, source },
      {
        type: "frame",
        name: "Plot",
        props: {
          sizing: { w: "fill", h: "fill" },
          layout: {
            mode: "plot",
            x: { kind: "linear", min: 0, max: rules.aspect },
            y: { kind: "linear", min: 0, max: 1 },
            padding: { t: 0, r: 0, b: 0, l: 0 },
          },
        },
        children: parts.map(([name, value], at) => {
          const { x, y, w, h } = areas[at]!
          const emphasis = light.mark(name)
          const on = emphasis === "muted" ? "page" : "accent"
          return kit.part(
            "tile",
            { name: `Tile: ${keys[at]!}`, emphasis },
            {
              plot: { x: [x + half, x + w - half], y: [1 - y - h + half, 1 - y - half] },
              sizing: { w: "fixed", h: "fixed" },
              layout: { mode: "column", gap: 0, padding: inset, align: "top-left" },
              children: [
                kit.part("label", { name: "Name", text: name, size: "small", on }),
                kit.part("value-label", { name: "Value", text: shown(value, digits, suffix), side: "none", on }),
              ],
            },
          )
        }),
      },
      kit,
      note.trim() === "" ? totalLine : `${totalLine}. ${note.trim()}`,
    )
  },
})
