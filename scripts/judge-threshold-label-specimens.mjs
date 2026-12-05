import { packageBuild } from "./package-build.mjs"

const widths = [340, 394, 448]
const values = [58, 92, 72]
const longLabelWidths = [234, 244, 254]
const baseline = 0
const threshold = 80
const cases = [
  ...["default", "emphasised", "muted"].map((emphasis) => ({ text: `Target ${threshold}%`, emphasis })),
  { text: "Minimum service level across all regions", hard: "Long text" },
  { text: "", hard: "Empty text" },
  { text: `${threshold}%`, hard: "Number text" },
]

export async function thresholdLabelSpecimens(kit, { repo }) {
  const { originBox, plotFrame } = await packageBuild(repo, "@airdesign/taste", "block-tree.js")
  return cases.flatMap(({ text, emphasis = "default", hard }) =>
    widths.map((width, column) => {
      const props = { text, emphasis, side: "right", tone: "plain" }
      const labelWidth = hard === "Long text" ? longLabelWidths[column] : 142
      const node = plotFrame(
        "Columns against a threshold",
        {
          box: originBox(width, 100),
          sizing: { w: "fixed", h: "fixed" },
          x: { kind: "band", count: values.length, share: 0.44 },
          y: { kind: "linear", min: baseline, max: 100 },
        },
        [
          ...values.map((value, index) =>
            kit.part(
              "bar",
              { name: `Group ${index + 1}`, orientation: "vertical", emphasis: "muted" },
              {
                plot: { x: index, y: [baseline, value] },
              },
            ),
          ),
          kit.part("reference-line", { name: "Service threshold", emphasis }, { plot: { y: threshold } }),
          kit.part("threshold-label", props, {
            box: originBox(labelWidth, 0),
            sizing: { w: "fixed", h: "hug" },
            plot: { x: "end", y: threshold },
          }),
        ],
      )
      return { node, props, column, hard, empty: text === "" }
    }),
  )
}
