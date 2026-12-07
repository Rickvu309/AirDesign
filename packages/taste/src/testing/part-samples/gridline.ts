import { originBox, type Place, plotFrame } from "../../block-tree.js"
import type { Kit } from "../../parts/define-part.js"
import type { PartSample } from "./sample.js"

const share = 0.6
const values = [38, 62, 46, 84]
const steps = [0, 25, 50, 75, 100]
const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun"]
const tasks = [
  [0, 2.5],
  [1.5, 4],
  [3, 6],
] as const

export function gridlineSpecimens(kit: Kit): readonly PartSample[] {
  const label = (text: string, plot: object, align: string) =>
    kit.part("label", { name: `Label ${text}`, text, size: "caption", emphasis: "muted", fit: "hug" }, {
      box: originBox(56, 0),
      sizing: { w: "fixed", h: "hug" },
      plot: { ...plot, align },
    } as Place)
  const reach = [-share / 2, values.length - 1 + share / 2] as const
  const columns = (name: string, tone: string, w: number, h: number) =>
    plotFrame(
      name,
      {
        box: originBox(w, h),
        sizing: { w: "fixed", h: "fixed" },
        x: { kind: "band", count: values.length, share },
        y: { kind: "linear", min: 0, max: 100 },
        padding: { t: 16, r: 16, b: 16, l: 56 },
      },
      [
        ...(tone === "ink"
          ? steps.map((step) => kit.part("gridline", { name: `Gridline ${step}` }, { plot: { y: step } }))
          : []),
        ...values.map((value, index) =>
          kit.part(
            "bar",
            { name: `Quarter ${index + 1}`, orientation: "vertical", tone: "total" },
            { plot: { x: index, y: [0, value] } },
          ),
        ),
        ...(tone === "gap"
          ? steps
              .slice(1, -1)
              .map((step) =>
                kit.part("gridline", { name: `Gap ${step}`, tone: "gap" }, { plot: { x: reach, y: step } }),
              )
          : []),
        ...steps.map((step) => label(String(step), { x: reach[0], y: step, offset: { x: -12 } }, "center-right")),
      ],
    )
  const timeline = (w: number, h: number) =>
    plotFrame(
      "Workstreams by month",
      {
        box: originBox(w, h),
        sizing: { w: "fixed", h: "fixed" },
        x: { kind: "linear", min: 0, max: months.length },
        y: { kind: "band", count: tasks.length, share: 0.42 },
        padding: { t: 40, r: 16, b: 16, l: 16 },
      },
      [
        ...months
          .concat("")
          .map((_, at) => kit.part("gridline", { name: `Month ${at}`, orientation: "vertical" }, { plot: { x: at } })),
        ...tasks.map((span, index) =>
          kit.part(
            "bar",
            { name: `Workstream ${index + 1}`, orientation: "horizontal", tone: "total" },
            { plot: { x: span, y: index } },
          ),
        ),
        ...months.map((month, at) => label(month, { x: at + 0.5, y: -0.5, offset: { y: -12 } }, "bottom-center")),
      ],
    )
  return [
    { column: 0, props: { name: "Gridline" }, node: columns("Quarterly revenue", "ink", 440, 720) },
    { column: 1, props: { name: "Gridline", orientation: "vertical" }, node: timeline(470, 720) },
    { column: 2, props: { name: "Gridline", tone: "gap" }, node: columns("Quarterly revenue", "gap", 440, 720) },
  ]
}
