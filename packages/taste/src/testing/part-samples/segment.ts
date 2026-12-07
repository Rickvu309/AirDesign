import { columnFrame, originBox, plotFrame } from "../../block-tree.js"
import type { Kit } from "../../parts/define-part.js"
import type { PartSample } from "./sample.js"

const sizes = [
  { width: 360, height: 64 },
  { width: 408, height: 80 },
  { width: 456, height: 104 },
]
const cases = [
  { emphasis: "default" },
  { emphasis: "emphasised" },
  { emphasis: "muted" },
  { hard: "Long text", caption: "Orders awaiting independent quality review" },
  { hard: "Empty text", figures: [] },
  { hard: "Number text", share: 0.442, figures: ["44.2%", "55.8%"] },
]

export function segmentSpecimens(kit: Kit): readonly PartSample[] {
  return cases.flatMap(({ emphasis = "default", hard, caption, share = 0.44, figures = ["44%", "56%"] }) =>
    sizes.map(({ width, height }, column) => {
      const props = { emphasis, orientation: "horizontal", shade: emphasis === "muted" ? "light" : "darkest" }
      const bar = plotFrame(
        "Composition",
        {
          box: originBox(width, height),
          sizing: { w: "fixed", h: "fixed" },
          x: { kind: "linear", min: 0, max: 1 },
          y: { kind: "band", count: 1, share: 1 },
        },
        [
          kit.part("segment", { name: "First share", ...props }, { plot: { x: [0, share] } }),
          kit.part(
            "segment",
            { name: "Remainder", orientation: "horizontal", shade: "lightest", on: "segment" },
            { plot: { x: [share, 1] } },
          ),
          ...figures.map((text, index) =>
            kit.part(
              "value-label",
              {
                name: `Share: ${text}`,
                text,
                side: "inside",
                figures: "tabular",
                on: index === 0 && emphasis === "emphasised" ? "accent" : "page",
              },
              { plot: { x: (share + index) / 2, y: 0 } },
            ),
          ),
        ],
      )
      return {
        column,
        hard,
        props,
        empty: figures.length === 0,
        node: columnFrame("Segment specimen", { box: originBox(width, 0), sizing: { w: "fixed", h: "hug" }, gap: 8 }, [
          bar,
          ...(caption
            ? [kit.part("label", { text: caption, size: "caption" }, { sizing: { w: "fill", h: "hug" } })]
            : []),
        ]),
      }
    }),
  )
}
