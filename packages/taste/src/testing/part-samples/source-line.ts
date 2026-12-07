import { columnFrame, originBox, plotFrame } from "../../block-tree.js"
import type { Kit } from "../../parts/define-part.js"
import type { PartSample } from "./sample.js"

const width = 440
const values = [42, 68, 55, 81, 74]
const forms = [{}, { attribution: "AirDesign analysis" }, { boundaryCredit: "Boundaries: Natural Earth, 2025" }]
const cases = [
  { text: "CRM extract, December 2026" },
  { hard: "Long text", text: "U.S. EPA and DOE, 2025 Fuel Economy Guide data, all light-duty models" },
  { hard: "Number text", text: "1,248 store audits, FY2025" },
]

export function sourceLineSpecimens(kit: Kit): readonly PartSample[] {
  return cases.flatMap(({ hard, text }) =>
    forms.map((form, column) => {
      const props = { text, ...form }
      const chart = plotFrame(
        "Chart above the source",
        {
          box: originBox(width, 112),
          sizing: { w: "fixed", h: "fixed" },
          x: { kind: "band", count: values.length, share: 0.56 },
          y: { kind: "linear", min: 0, max: 100 },
        },
        values.map((value, index) =>
          kit.part(
            "bar",
            { name: `Year ${index + 1}`, orientation: "vertical", emphasis: "muted" },
            { plot: { x: index, y: [0, value] } },
          ),
        ),
      )
      const node = columnFrame(
        "Chart with source",
        { box: originBox(width, 0), sizing: { w: "fixed", h: "hug" }, gap: 16 },
        [chart, kit.part("source-line", props, { sizing: { w: "fill", h: "hug" } })],
      )
      return { node, props, column, hard }
    }),
  )
}
