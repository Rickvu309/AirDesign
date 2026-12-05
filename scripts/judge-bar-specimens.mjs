import { packageBuild } from "./package-build.mjs"

const sizes = [
  { width: 360, name: 120, value: 56, bar: 16, gap: 8 },
  { width: 456, name: 128, value: 64, bar: 20, gap: 8 },
  { width: 640, name: 140, value: 72, bar: 26, gap: 10 },
]

const markets = [
  { name: "Germany", value: "412", share: 0.92, focus: true },
  { name: "France", value: "268", share: 0.6 },
  { name: "Spain", value: "164", share: 0.38 },
]

const figures = [
  { name: "1,248.75", share: 0.96 },
  { name: "860.40", share: 0.66 },
  { name: "42", share: 0.28 },
]

const longText = "Orders awaiting a manual address check"
const fixed = { w: "fixed", h: "fixed" }

const mark = (row, item) => (row === "emphasised" ? (item.focus ? "emphasised" : "muted") : row)

export async function barSpecimens(kit, { repo }) {
  const { columnFrame, rowFrame, originBox } = await packageBuild(repo, "@airdesign/taste", "block-tree.js")
  const barOf = (name, emphasis, length, thickness) =>
    kit.part(
      "bar",
      { name, emphasis, orientation: "horizontal" },
      { box: originBox(Math.max(8, length), thickness), sizing: fixed },
    )
  const caption = (name, text, width, emphasis, align) =>
    kit.part(
      "label",
      { name, text, size: "caption", align, emphasis, ...(align === "right" ? { figures: "tabular" } : {}) },
      { box: originBox(width, 0), sizing: { w: "fixed", h: "hug" } },
    )
  const stack = (size, items, row, nameWidth = size.name, nameAlign = "left") => {
    const valueWidth = items.some((item) => item.value) ? size.value : 0
    const track = size.width - nameWidth - valueWidth - size.gap * (valueWidth > 0 ? 2 : 1)
    return columnFrame(
      "Ranking",
      { box: originBox(size.width, 0), sizing: { w: "fixed", h: "hug" }, gap: size.gap },
      items.map((item) => {
        const emphasis = mark(row, item)
        return rowFrame(item.name, { sizing: { w: "fill", h: "hug" }, gap: size.gap, align: "center-left" }, [
          caption(`Name: ${item.name}`, item.name, nameWidth, emphasis, nameAlign),
          rowFrame(`Track: ${item.name}`, { box: originBox(track, size.bar), sizing: fixed, align: "center-left" }, [
            barOf(`Bar: ${item.name}`, emphasis, Math.round(track * item.share), size.bar),
          ]),
          ...(item.value ? [caption(`Value: ${item.value}`, item.value, valueWidth, emphasis, "right")] : []),
        ])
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
      node: columnFrame(
        "Long label",
        {
          box: originBox(size.width, 0),
          sizing: { w: "fixed", h: "hug" },
          gap: 8,
          padding: { t: 0, r: 8, b: 0, l: 8 },
        },
        [
          caption("Long name", longText, size.width - 16, "default", "left"),
          rowFrame("Track", { box: originBox(size.width - 16, size.bar), sizing: fixed, align: "center-left" }, [
            barOf("Bar", "default", Math.round((size.width - 16) * 0.78), size.bar),
          ]),
        ],
      ),
    })),
    ...sizes.map((size, column) => ({
      column,
      hard: "Empty text",
      empty: true,
      props: { emphasis: "default" },
      node: rowFrame("Empty bar", { box: originBox(size.width, size.bar), sizing: fixed, align: "center-left" }, [
        barOf("Bar", "default", Math.round(size.width * 0.62), size.bar),
      ]),
    })),
    ...sizes.map((size, column) => ({
      column,
      hard: "Number text",
      props: { emphasis: "default" },
      node: stack(size, figures, "default", 160, "right"),
    })),
  ]
}
