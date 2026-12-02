import { describe, expect, it } from "vitest"

import { partNamesOf, type TemplateNode } from "./block-tree.js"
import { definitions } from "./blocks/block-list.js"
import { kitFor, parts } from "./parts/index.js"
import { cards, checklistOf } from "./testing/cards.js"
import { proveChartSamples } from "./testing/prove-chart-samples.js"
import { sampleOf, variantsOf } from "./testing/samples.js"

const exhibits = [
  "area",
  "bar",
  "box-plot",
  "bubble",
  "bubble-map",
  "bump-chart",
  "butterfly",
  "calendar-heat-map",
  "candlestick",
  "column",
  "column-with-line",
  "control-chart",
  "diverging-bar",
  "dot-plot",
  "error-bar-chart",
  "fan-chart",
  "financial-table",
  "forest-plot",
  "heat-map",
  "histogram",
  "line",
  "mekko",
  "pareto",
  "pie",
  "positioning-map",
  "range-chart",
  "ranked-list",
  "sankey",
  "scatter",
  "slope",
  "small-multiples",
  "sparkline-table",
  "stacked-column",
  "survival-curve",
  "table",
  "target-against-actual",
  "tornado",
  "treemap",
  "value-map",
  "variance-chart",
  "waterfall",
]

const debt = ["definition", "survival-curve"]

const citation = "National accounts, 2026"
const layers = (node: TemplateNode): readonly TemplateNode[] => [node, ...(node.children ?? []).flatMap(layers)]
const words = (node: TemplateNode) => {
  const text = node.props?.text
  return typeof text === "object" ? text.chars : undefined
}

describe("exhibit sources", () => {
  it("draws an attribution as left-aligned caption text from the wayfinding part", () => {
    expect(parts.find(({ name }) => name === "source-line")).toMatchObject({ group: "wayfinding" })
    const kit = kitFor({ name: "exhibit" })
    const part = kit.part("source-line", { text: citation })
    expect(part.props?.text).toMatchObject({
      chars: `Source: ${citation}`,
      style: "caption",
      spans: [{ end: `Source: ${citation}`.length, size: "{part.source-line.size}", color: { var: "text2" } }],
    })
  })

  it("includes attribution rules on each sourced chart sample", () => {
    const all = cards()
    for (const name of Object.keys(proveChartSamples)) {
      for (const variant of [undefined, ...variantsOf(name)]) {
        expect(sampleOf(name, variant).source, `${name}/${variant ?? "default"}`).toMatch(/\S/)
        expect(checklistOf(name, all, variant).map(({ id }) => id)).toContain("source-line-specific")
      }
    }
  })

  it("uses the source-line part for attribution, up to the listed debt", () => {
    expect(exhibits.filter((name) => !definitions.some((block) => block.name === name))).toEqual([])
    const offenders = definitions.flatMap((block) => {
      const kit = kitFor(block)
      const sources = new Set<TemplateNode>()
      const place: typeof kit.part = (name, props, at) => {
        const node = kit.part(name, props, at)
        if (name === "source-line") sources.add(node)
        return node
      }
      const probes = Object.fromEntries(
        ["source", "sourceLine"].filter((key) => Object.hasOwn(block.props, key)).map((key) => [key, citation]),
      )
      const renders = block.forms.flatMap((form) =>
        [block.build({}, { ...kit, part: place }, form), block.build(probes, { ...kit, part: place }, form)].map(
          ({ frame }) => layers(frame),
        ),
      )
      const legacy = renders.some((nodes) =>
        nodes.some((node) => {
          const text = words(node)
          return (
            typeof text === "string" &&
            !sources.has(node) &&
            (text.includes(citation) ||
              /(?:^|\n)Sources?:\s/iu.test(text) ||
              /^(Source(?:$|:)|Attribution$)/u.test(node.name))
          )
        }),
      )
      const missing =
        exhibits.includes(block.name) &&
        (!("source" in block.props) ||
          block.props.source.default !== "" ||
          renders.some((nodes, at) => {
            const placed = nodes.filter((node) => sources.has(node))
            return at % 2 === 0
              ? placed.length > 0
              : placed.length !== 1 ||
                  words(placed[0]!)?.split("\n")[0] !== `Source: ${citation}` ||
                  nodes.slice(nodes.indexOf(placed[0]!) + 1).some((node) => !partNamesOf(node).includes("note"))
          }))
      return legacy || missing ? [block.name] : []
    })
    expect(offenders.sort()).toEqual(debt)
  })
})
