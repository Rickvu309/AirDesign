import { expect, it } from "vitest"

import type { TemplateNode } from "./block-tree.js"
import { definitions } from "./blocks/block-list.js"
import { type Kit } from "./parts/define-part.js"
import { kitFor } from "./parts/index.js"
import { sampleOf } from "./testing/samples.js"

const sampleParts: ReadonlySet<string> = new Set([
  "area",
  "arrow",
  "bar",
  "bubble",
  "heat-cell",
  "line",
  "map-pin",
  "pictogram-unit",
  "point",
  "rating",
  "segment",
  "status-mark",
  "step-line",
  "swatch",
  "target-mark",
])
const placedPart = Symbol("placed part")
type Placed = TemplateNode & { readonly [placedPart]?: string }

function isSample(node: Placed): boolean {
  const part = node[placedPart]
  if (part !== undefined) return sampleParts.has(part)
  return (
    node.children !== undefined &&
    !node.children.some((child: Placed) => child[placedPart] === "label") &&
    node.children.some(isSample)
  )
}

const isPair = (sample: Placed, label: Placed) => isSample(sample) && label[placedPart] === "label"

const isRow = (node: Placed) => {
  const layout = node.props?.layout
  return typeof layout === "object" && layout.mode === "row"
}
const isInline = (node: Placed) => node.props?.plot === undefined && node.props?.cell === undefined
const isInlinePair = (node: Placed) => {
  const [sample, label, ...rest] = node.children ?? []
  return (
    node[placedPart] === undefined &&
    isRow(node) &&
    isInline(node) &&
    sample !== undefined &&
    label !== undefined &&
    rest.length === 0 &&
    isInline(sample) &&
    isInline(label) &&
    isPair(sample, label)
  )
}

const keyName = /\b(?:key|legend|swatch)\b/i

function keysIn(node: Placed, insideKey = false): readonly string[] {
  if (node[placedPart] !== undefined) return node[placedPart] === "swatch" ? [node.name] : []
  const namedKey = insideKey || keyName.test(node.name)
  const children = node.children ?? []
  const rowSamples = isRow(node)
    ? children.filter((sample, index) => {
        const label = children[index + 1]
        return label !== undefined && isPair(sample, label)
      })
    : []
  const namedPair = rowSamples.some((sample) => namedKey || keyName.test(sample.name))
  const repeated = rowSamples.filter(isInline).length >= 2 || children.filter(isInlinePair).length >= 2
  return [...(namedPair || repeated ? [node.name] : []), ...children.flatMap((child) => keysIn(child, namedKey))]
}

it.each(definitions)("lays out $name keys through the legend part", (block) => {
  const kit = kitFor(block)
  const tracked: Kit = {
    ...kit,
    part(name, props, place) {
      return { ...kit.part(name, props, place), [placedPart]: name }
    },
  }
  const inputs = [{}, sampleOf(block.name)]
  const keys = block.forms.flatMap((form) => inputs.flatMap((props) => keysIn(block.build(props, tracked, form).frame)))
  expect(keys).toEqual([])
})

it.each([
  ["dot-plot", ["2019", "2024"]],
  ["fan-chart", ["30% band", "60% band", "90% band"]],
  ["tornado", ["Lower input", "Higher input"]],
  ["survival-curve", ["Standard therapy", "Test therapy"]],
  ["target-against-actual", ["Actual", "Benchmark"]],
] as const)("names the series on the %s sample", (name, labels) => {
  const block = definitions.find((block) => block.name === name)!
  const { frame } = block.build(sampleOf(name), kitFor(block))
  const namesIn = (node: TemplateNode): readonly string[] => [node.name, ...(node.children ?? []).flatMap(namesIn)]
  const drawn = namesIn(frame)
  expect(drawn.filter((name) => name.startsWith("Series: ")).sort()).toEqual(
    labels.map((label) => `Series: ${label}`).sort(),
  )
  expect(drawn).not.toContain("Key")
})

it("anchors the fan chart's inner band name between the forecast line and the band edge", () => {
  const block = definitions.find(({ name }) => name === "fan-chart")!
  const { frame } = block.build(sampleOf(block.name), kitFor(block))
  const plot = frame.children?.find(({ name }) => name === "Plot")
  const band = plot?.children?.find(({ name }) => name === "Series: 30% band")
  const placement = band?.props?.plot
  const y = typeof placement === "object" ? placement.y : undefined
  expect(y).toBeGreaterThan(0.5)
  expect(y).toBeLessThan(1.08)
})

it("recognizes repeated inline samples even when their frame names omit key", () => {
  const part = (name: string): Placed => ({ type: "shape", name, [placedPart]: name })
  const props = { layout: { mode: "row", gap: 0, align: "center-left", padding: { t: 0, r: 0, b: 0, l: 0 } } } as const
  const row = (name: string, children: readonly Placed[]): Placed => ({ type: "frame", name, props, children })
  const entries = row("Series", [
    row("North", [part("point"), part("label")]),
    row("South", [part("line"), part("label")]),
  ])
  expect(keysIn(entries)).toEqual(["Series"])
  expect(keysIn(row("Series", [part("point"), part("label"), part("line"), part("label")]))).toEqual(["Series"])
  expect(keysIn({ ...entries, [placedPart]: "legend" })).toEqual([])
  expect(keysIn(row("Value key", [part("color-scale"), part("label")]))).toEqual([])
  expect(keysIn(row("Text key", [part("label"), part("label")]))).toEqual([])
  expect(keysIn(row("Photo key", [part("marker-number"), part("note")]))).toEqual([])
})

it("names a series in the first group with clearance and uses the key when no group fits", () => {
  const entries = [{ part: "segment", words: "Revenue", label: "Revenue name" }] as const
  const kit = kitFor({ name: "Chart" })
  const tight = [{ w: 12, h: 24, place: { plot: { x: 0, y: 0 } } }]
  const clear = [{ w: 200, h: 60, place: { plot: { x: 1, y: 0 } } }]
  const direct = kit.legendNames(entries, [tight, clear])
  expect(direct.key).toBeUndefined()
  expect(direct.labels).toHaveLength(1)
  expect(direct.labels[0]?.props?.plot).toMatchObject({ x: 1, y: 0 })
  const fallback = kit.legendNames(entries, [tight])
  expect(fallback.key?.name).toBe("Key")
  expect(fallback.labels).toEqual([])
})
