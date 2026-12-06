import assert from "node:assert/strict"

import { partCases, partPage, specimenWidth } from "./judge-parts.mjs"
import { mapPartPictures } from "./judge-shots.mjs"

const address = "https://example.test/picture.png"
const pictureTree = {
  children: [
    {
      props: {
        fills: [
          { kind: "image", asset: address },
          { kind: "solid", color: { var: "text" } },
        ],
        text: { spans: [{ link: address }] },
      },
    },
  ],
}
const assets = []
const mapped = mapPartPictures(pictureTree, (asset) => {
  assets.push(asset)
  return "stored image"
})
assert.deepEqual(assets, [address])
assert.equal(mapped.children[0].props.fills[0].asset, "stored image")
assert.equal(mapped.children[0].props.text.spans[0].link, address)

assert.deepEqual(
  [0, 1, 2].map((column) => specimenWidth(1760, 600, 1760, column)),
  [600, 779, 1133],
)
assert.equal(specimenWidth(600, 540, 720, 2), 720)

const partText = (name, chars, emphasis = "default") => ({
  node: { type: "shape", name, props: { text: { chars } } },
  props: { emphasis },
})
const partSamples = [
  partText("Story", "Sales", "default"),
  partText("Comparison", "Last year", "muted"),
  partText("Long story", "Revenue grew across all regions in the second half"),
  partText("Missing value", ""),
  partText("Reported value", "1,248.75"),
  { ...partText("Misformatted value", "83.41,248.75"), hard: "Number text" },
]
const part = { name: "sample-label", variants: ["default", "muted", "emphasised"], group: "text" }
const heuristic = { ...part, name: "sample-text" }
const cases = partCases(heuristic, partSamples)
assert.deepEqual(
  cases.map(({ title, samples }) => [title, samples[0].node.name]),
  [
    ["Default", "Story"],
    ["Muted", "Comparison"],
    ["Long text", "Long story"],
    ["Empty text", "Missing value"],
    ["Number text", "Reported value"],
  ],
)
assert.deepEqual(
  partCases(heuristic, partSamples.slice(0, 1)).map(({ title }) => title),
  ["Default"],
)

assert.deepEqual(partCases(heuristic, [{ node: { type: "frame", name: "Anchor" }, props: {} }]), [])

const pageCatalog = {
  parts: [part],
  specimens: new Map([[part.name, partSamples]]),
  size: { w: 1920, h: 1080 },
  textFromMarkdown: (chars) => ({ chars, paras: [{}] }),
  resolvedTree: (_owner, tree) => tree,
}
const page = partPage(pageCatalog, part.name)
assert.equal(page.children[0].props.text.chars, "Sample label")
for (const [index, heading] of page.children.slice(1, 4).entries()) {
  const cell = page.children.find(({ name }) => name === `Cell 1.${index + 1}`)
  assert.equal(heading.props.text.paras[0].align, "center")
  assert.equal(heading.props.box.x, cell.props.box.x)
  assert.equal(heading.props.box.w, cell.props.box.w)
}

const bar = { name: "bar", variants: ["default", "emphasised", "muted"], group: "mark" }
const painted = (name) => ({
  type: "shape",
  name,
  props: { fills: [{ kind: "solid", color: { var: "accent1" } }] },
})
const bars = bar.variants.flatMap((emphasis) =>
  [0, 1, 2].map((column) => ({ props: { emphasis }, column, node: painted(`${emphasis}-${column}`) })),
)
const barPage = partPage({ ...pageCatalog, parts: [bar], specimens: new Map([[bar.name, bars]]) }, bar.name)
const barCells = (row) =>
  barPage.children
    .filter(({ name }) => name.startsWith(`Cell ${row}.`))
    .map(({ children: [specimen] }) => specimen.children[0].name)
assert.deepEqual(barCells(1), ["Cell 1.1 default-0", "Cell 1.2 default-1", "Cell 1.3 default-2"])
assert.deepEqual(barCells(2), ["Cell 2.1 emphasised-0", "Cell 2.2 emphasised-1", "Cell 2.3 emphasised-2"])
assert.deepEqual(barCells(3), ["Cell 3.1 muted-0", "Cell 3.2 muted-1", "Cell 3.3 muted-2"])

const sizedPart = { ...part, props: { size: { options: ["small", "regular", "large"], default: "regular" } } }
const sizedSamples = [
  { ...partText("Small label", "Sales"), props: { size: "small" } },
  partText("Standard label", "Sales"),
  {
    node: {
      type: "shape",
      name: "White label",
      props: { text: { chars: "Sales growth", spans: [{ color: { var: "background" } }] } },
    },
    props: { size: "large" },
  },
  { ...partText("Large label", "Sales"), props: { size: "large" } },
]
const sizedPage = partPage(
  { ...pageCatalog, parts: [sizedPart], specimens: new Map([[part.name, sizedSamples]]) },
  part.name,
)
const labels = sizedPage.children
  .filter(({ name }) => name.startsWith("Cell "))
  .map(({ children: [sample] }) => sample.children[0].name)
assert.deepEqual(labels, ["Cell 1.1 Small label", "Cell 1.2 Standard label", "Cell 1.3 Large label"])

const caption = {
  ...part,
  name: "caption",
  props: { size: { options: ["compact", "regular", "body", "heading"], default: "regular" } },
}
const captionSamples = ["heading", "compact", "regular", "body"].map((size) => ({
  ...partText(size, "Revenue grew in all regions"),
  props: { size },
}))
const captionPage = partPage(
  { ...pageCatalog, parts: [caption], specimens: new Map([[caption.name, captionSamples]]) },
  caption.name,
)
assert.deepEqual(
  captionPage.children
    .filter(({ name }) => name.startsWith("Cell 1."))
    .map(({ children: [specimen] }) => specimen.children[0].name),
  ["Cell 1.1 compact", "Cell 1.2 regular", "Cell 1.3 body"],
)

const rejected = { ...partText("Refused label", "Shop figures"), root: {} }
const allowed = { ...partText("Placed label", "Net margin"), root: {} }
const fittedPage = partPage(
  {
    ...pageCatalog,
    specimens: new Map([[part.name, [rejected, allowed]]]),
    fit: (sample) =>
      sample.node === allowed.node
        ? new Map([[sample.node, { x: 0, y: 0, w: 200, h: 24, rotation: 0, flipH: false, flipV: false }]])
        : undefined,
  },
  part.name,
)
for (const cell of fittedPage.children.filter(({ name }) => name.startsWith("Cell ")))
  assert.equal(cell.children[0].children[0].name, `${cell.name} Placed label`)

const axis = { name: "value-axis", variants: [], group: "scale" }
const ticks = [0, 500, 1000, 1500]
const axisNode = {
  type: "frame",
  name: "Axis",
  children: ticks.map((at) => ({
    type: "shape",
    name: `Tick ${at}`,
    props: { plot: { y: at }, text: { chars: at.toLocaleString("en") } },
  })),
}
const barNode = { type: "shape", name: "Bar", props: { plot: { x: 0, y: [0, 1250] } } }
const pointNode = { type: "shape", name: "Cumulative marker", props: { plot: { x: 0, y: 1250 } } }
const kinds = new Map([
  [axisNode, ["value-axis"]],
  [barNode, ["bar"]],
  [pointNode, ["point"]],
])
const axisPlot = {
  props: {
    layout: {
      mode: "plot",
      x: { kind: "band", count: 1 },
      y: { kind: "linear", min: 0, max: 1500 },
    },
  },
  children: [axisNode, barNode, pointNode],
}
const numberAxis = { node: axisNode, props: {}, plot: axisPlot, root: {}, hard: "Number text" }
const axisPage = partPage(
  {
    ...pageCatalog,
    parts: [axis],
    specimens: new Map([[axis.name, [numberAxis]]]),
    measure: () => new Map(),
    partNamesOf: (node) => kinds.get(node) ?? [],
  },
  axis.name,
)
for (const cell of axisPage.children.filter(({ name }) => name.startsWith("Cell "))) {
  const [specimen] = cell.children
  assert.equal(specimen.children.length, 2)
  const [shownAxis, bar] = specimen.children
  assert.deepEqual(specimen.props.layout.y, axisPlot.props.layout.y)
  assert.deepEqual(bar.props.plot.y, [0, 1250])
  assert.deepEqual(
    shownAxis.children.map(({ props }) => [props.plot.y, props.text.chars]),
    [
      [0, "0"],
      [500, "500"],
      [1000, "1,000"],
      [1500, "1,500"],
    ],
  )
}
