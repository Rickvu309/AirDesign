import { advise, BlockPropertyError, type Row, rows, text, keysOf, counts } from "../../../tree/index.js"
import {
  chartFrame,
  conciseTotal,
  conciseValue,
  focusMeaning,
  lit,
  noteMeaning,
  subtitleMeaning,
  suffixMeaning,
  titleMeaning,
} from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { orderedStrips } from "./ordered-strips.js"
import { sourceProperty } from "../../../families/charts/index.js"
import { plotFrame } from "../../../tree/index.js"

const rules = counts({ fewest: 4, most: 15 })
const inset = { t: "{space.150}", r: "{space.150}", b: "{space.150}", l: "{space.150}" } as const

function readParts(given: readonly Row[], note: string, smallestShare: number): readonly (readonly [string, number])[] {
  const drawn = given.flatMap(([name, value]) => (value === null ? [] : [[name, value] as const]))
  if (drawn.some(([, value]) => value < 0))
    throw new BlockPropertyError(
      "rows",
      "treemap: areas cannot be negative. A bridge of gains and losses goes to the waterfall block, values that do not add to one whole to the bar block.",
    )
  if (drawn.length < rules.fewest)
    advise(
      "rows",
      "block-count",
      `A treemap reads best with ${String(rules.fewest)} parts or more, and this one has ${String(drawn.length)}. Three or fewer read faster as a share box, a pie or a single 100% bar.`,
    )
  if (drawn.length > rules.most)
    advise(
      "rows",
      "block-count",
      `${String(drawn.length)} boxes are more than the ${String(rules.most)} a treemap reads well with. Keep the largest parts and merge the rest into one part named Other, or use a sorted bar chart.`,
    )
  if (drawn.length < given.length && note.trim() === "")
    throw new BlockPropertyError(
      "note",
      "treemap: say in the note which part has no value; it is left out of the boxes.",
    )
  const total = drawn.reduce((sum, [, value]) => sum + value, 0)
  if (total === 0)
    throw new BlockPropertyError(
      "rows",
      "treemap: the parts add to zero, so there is no whole to divide. Give each part its value.",
    )
  const empty = drawn.find(([, value]) => value === 0)
  if (empty !== undefined)
    throw new BlockPropertyError(
      "rows",
      `treemap: ${JSON.stringify(empty[0])} is zero and has no area. Leave it out, or merge it into one part named Other.`,
    )
  const small = drawn.find(([, value]) => value / total < smallestShare)
  if (small !== undefined) {
    const threshold = new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 1 }).format(smallestShare)
    advise(
      "rows",
      "block-form",
      `${JSON.stringify(small[0])} is under ${threshold} of the whole, and its box is small for a label. Merge the smallest parts into one part named Other.`,
    )
  }
  return drawn.toSorted((a, b) => b[1] - a[1])
}

export const treemap = defineBlock({
  name: "treemap",
  evidence: ["One total divided into categories or units"],
  purpose: "Show the parts of one whole by size.",
  guidance:
    "Four to fifteen parts of one whole with no natural order, when the largest parts and their rough shares are the point. Each box carries its name and value, largest first from the top left, and the total is printed under the boxes. Merge parts under 3% of the whole into one part named Other. Focus names the part the title is about. Exact comparison of similar parts goes to a sorted bar chart, ordered parts to stacked columns.",
  layout: "plot",
  minimum: { w: "{sizing.treemap.minimum.w}" },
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
    const parts = readParts(given, note, kit.number("{layout.region.treemap.smallestShare}"))
    const light = lit("treemap", given, focus)
    const total = parts.reduce((sum, [, value]) => sum + value, 0)
    const keys = keysOf(parts.map(([name]) => name))
    const aspect = kit.number("{layout.region.treemap.aspect}")
    const gapShare = kit.number("{layout.region.treemap.gapShare}")
    const areas = orderedStrips(
      parts.map(([, value]) => value),
      aspect,
      1,
    )
    const totalLine = `Total ${conciseTotal(total, parts[0]![1], suffix)}`
    const half = (gapShare * aspect) / 2
    return chartFrame(
      "Treemap",
      "{layout.region.body.w}",
      { title, subtitle, source },
      plotFrame(
        "Plot",
        {
          sizing: { w: "fill", h: "fill" },
          x: { kind: "linear", min: 0, max: aspect },
          y: { kind: "linear", min: 0, max: 1 },
        },
        parts.map(([name, value], at) => {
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
                kit.part("value-label", { name: "Value", text: conciseValue(value, suffix), side: "none", on }),
              ],
            },
          )
        }),
      ),
      kit,
      note.trim() === "" ? totalLine : `${totalLine}. ${note.trim()}`,
    )
  },
})
