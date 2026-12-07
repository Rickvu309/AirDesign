import { originBox, plotFrame } from "../../block-tree.js"
import type { Kit } from "../../parts/define-part.js"
import type { PartSample } from "./sample.js"

const values = [42, 58, 34, 66]
const target = 82
const share = 0.72
const reach = [-share / 2, values.length - 1 + share / 2] as const

export function referenceLineSpecimens(kit: Kit): readonly PartSample[] {
  return ["default", "emphasised", "muted"].map((emphasis) => {
    const props = { name: "Target", emphasis, orientation: "horizontal" }
    const node = plotFrame(
      "Quarters against a target",
      {
        box: originBox(640, 280),
        sizing: { w: "fixed", h: "fixed" },
        x: { kind: "band", count: values.length, share },
        y: { kind: "linear", min: 0, max: 100 },
        padding: { t: 20, r: 108, b: 16, l: 16 },
      },
      [
        ...values.map((value, index) =>
          kit.part(
            "bar",
            { name: `Quarter ${index + 1}`, orientation: "vertical", tone: "total" },
            { plot: { x: index, y: [0, value] } },
          ),
        ),
        kit.part("reference-line", props, { plot: { x: reach, y: target } }),
        kit.part(
          "label",
          { name: "Target label", text: "Target", size: "caption", emphasis, fit: "hug", backdrop: "page" },
          {
            box: originBox(84, 0),
            sizing: { w: "fixed", h: "hug" },
            plot: { x: reach[1], y: target, align: "center-left", offset: { x: 8 } },
          },
        ),
      ],
    )
    return { props, node }
  })
}
