import { originBox, plotFrame } from "../../block-tree.js"
import type { Kit } from "../../parts/define-part.js"
import type { Case, PartSample } from "./sample.js"

const dataWidths = [192, 236, 288]
const labelWidth = 252
const height = 128
const values = [58, 92, 72]
const baseline = 0
const threshold = 80
const cases: readonly (Case & { readonly text: string })[] = [
  ...["default", "emphasised", "muted"].map((emphasis) => ({ text: `Target ${threshold}%`, emphasis })),
  { text: "Minimum service level across all regions", hard: "Long text" },
  { text: "", hard: "Empty text" },
  { text: `${threshold}%`, hard: "Number text" },
]

const ruleFor = (emphasis: string) =>
  emphasis === "emphasised"
    ? { emphasis: "emphasised", treatment: "baseline" }
    : { emphasis: "default", treatment: "axis" }

export function thresholdLabelSpecimens(kit: Kit): readonly PartSample[] {
  return cases.flatMap(({ text, emphasis = "default", hard }) =>
    dataWidths.map((data, column) => {
      const props = { text, emphasis, side: "right", tone: "plain" }
      const node = plotFrame(
        "Columns against a threshold",
        {
          box: originBox(data + labelWidth, height),
          sizing: { w: "fixed", h: "fixed" },
          x: { kind: "band", count: values.length, share: 0.52 },
          y: { kind: "linear", min: baseline, max: 100 },
        },
        [
          ...values.map((value, index) =>
            kit.part(
              "bar",
              { name: `Group ${index + 1}`, orientation: "vertical", emphasis: "muted" },
              { plot: { x: index, y: [baseline, value] } },
            ),
          ),
          kit.part("reference-line", { name: "Service threshold", ...ruleFor(emphasis) }, { plot: { y: threshold } }),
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
