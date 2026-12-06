import { packageBuild } from "./package-build.mjs"

const sizes = [
  { width: 360, bar: 16, gap: 8 },
  { width: 456, bar: 20, gap: 8 },
  { width: 640, bar: 26, gap: 10 },
]

const nameWidth = 160
const valueWidth = 72

const markets = [
  { name: "Germany", value: "412", share: 0.92, focus: true },
  { name: "France", value: "268", share: 0.6 },
  { name: "Spain", value: "164", share: 0.38 },
]

const figures = [
  { name: "Germany", value: "1,248.75", share: 0.88 },
  { name: "France", value: "860.40", share: 0.66 },
  { name: "Spain", value: "42", share: 0.28 },
]

const longText = "Orders awaiting a manual address check"
const fixed = { w: "fixed", h: "fixed" }
const footprint = { kind: "solid", color: "{color.surface.default}", opacity: 0 }

const mark = (row, item) => (row === "emphasised" ? (item.focus ? "emphasised" : "muted") : row)

export async function barSpecimens(kit, { repo }) {
  const { columnFrame, rowFrame, originBox } = await packageBuild(repo, "@airdesign/taste", "block-tree.js")
  const barOf = (name, emphasis, length, thickness) =>
    kit.part(
      "bar",
      { name, emphasis, orientation: "horizontal" },
      { box: originBox(Math.max(8, length), thickness), sizing: fixed },
    )
  const caption = (name, text, width, emphasis, figures) =>
    kit.part(
      "label",
      { name, text, size: "caption", align: "left", emphasis, ...(figures ? { figures } : {}) },
      { box: originBox(width, 0), sizing: { w: width ? "fixed" : "hug", h: "hug" } },
    )
  const stack = (size, items, row) => {
    const reach = size.width - nameWidth - valueWidth - size.gap * 2
    return columnFrame(
      "Ranking",
      { box: originBox(size.width, 0), sizing: { w: "fixed", h: "hug" }, gap: size.gap, fills: [footprint] },
      items.map((item) => {
        const emphasis = mark(row, item)
        return rowFrame(
          item.name || "Empty",
          { sizing: { w: "fill", h: "hug" }, gap: size.gap, align: "center-left" },
          [
            caption(`Name: ${item.name}`, item.name, nameWidth, emphasis),
            barOf(`Bar: ${item.name}`, emphasis, Math.round(reach * item.share), size.bar),
            ...(item.value ? [caption(`Value: ${item.value}`, item.value, 0, emphasis, "tabular")] : []),
          ],
        )
      }),
    )
  }
  const ranked = (row) =>
    sizes.map((size, column) => ({
      column,
      props: { emphasis: row },
      node: stack(size, markets, row),
    }))
  return [
    ...ranked("default"),
    ...ranked("emphasised"),
    ...ranked("muted"),
    ...sizes.map((size, column) => ({
      column,
      hard: "Long text",
      props: { emphasis: "default" },
      node: stack(size, [{ name: longText, value: "92", share: 0.78 }], "default"),
    })),
    ...sizes.map((size, column) => ({
      column,
      hard: "Empty text",
      empty: true,
      props: { emphasis: "default" },
      node: stack(size, [{ name: "", value: "", share: 0.62 }], "default"),
    })),
    ...sizes.map((size, column) => ({
      column,
      hard: "Number text",
      props: { emphasis: "default" },
      node: stack(size, figures, "default"),
    })),
  ]
}
