import type { Place } from "../../block-tree.js"
import type { Kit } from "../../parts/define-part.js"
import type { Case, PartSample, SampleNode } from "./sample.js"

const spans = [240, 360, 560]
const inset = 56
const height = 148
const railY = 40
const labelRoom = 112
const years = ["2022", "2023", "2024", "2025"]
const box = (x: number, y: number, w: number, h: number) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })
const at = (x: number, y: number, w: number, h: number, heightSizing: "fixed" | "hug" = "fixed"): Place => ({
  absolute: true,
  box: box(x, y, w, h),
  sizing: { w: "fixed", h: heightSizing },
})

const cases: readonly (Case & { readonly years: readonly string[]; readonly empty?: boolean })[] = [
  ...["default", "emphasised", "muted"].map((emphasis) => ({ emphasis, years })),
  { hard: "Long text", years: ["Pilot", "Regional launch", "National roll-out"] },
  { hard: "Empty text", years: [], empty: true },
  { hard: "Number text", years: ["FY27", "FY28", "FY29", "FY30"] },
]

const inkMark = (name: string, x: number): SampleNode => ({
  type: "shape",
  name,
  props: {
    ...at(x, railY, 1, 1),
    geometry: { kind: "rect" },
    fills: [{ kind: "solid", color: { var: "text" }, opacity: 0 }],
  },
})

function axisRail(kit: Kit, span: number, rail: number, emphasis: string): SampleNode {
  const axis = kit.part("time-axis", { name: "Axis" }, at(inset, railY - rail / 2, span, rail))
  if (emphasis === "default") return axis
  const [line] = axis.children as readonly [SampleNode]
  const color = emphasis === "emphasised" ? "accent1" : "text2"
  return {
    ...axis,
    children: [{ ...line, props: { ...line.props, fills: [{ kind: "solid", color: { var: color } }] } }],
  }
}

export function timeAxisSpecimens(kit: Kit): readonly PartSample[] {
  const rail = kit.number("{part.time-axis.height}")
  const dot = kit.number("{part.milestone.size}")
  const endInk = {
    left: kit.labelSize("Pilot", "caption").w / 2,
    right: kit.labelSize("National roll-out", "caption").w / 2,
  }
  return cases.flatMap(({ hard, years: marks, empty, emphasis = "default" }) =>
    spans.map((span, column) => {
      const width = span + inset * 2
      const step = marks.length > 1 ? span / (marks.length - 1) : 0
      const room = marks.length > 1 ? step : span
      const xOf = (index: number) => inset + index * step
      const widest = marks.reduce((max, mark) => Math.max(max, kit.labelSize(mark, "caption").w), 0)
      const availableLabelWidth = Math.min(room, labelRoom)
      const oneLine = widest > 0 && widest + 16 <= availableLabelWidth
      const labelWidth = oneLine ? widest + 16 : Math.max(availableLabelWidth, marks.length ? 72 : 0)
      const shareEnds = endInk.right * 2 + 16 <= span / 2
      return {
        hard,
        empty,
        column,
        props: { emphasis },
        node: {
          type: "frame",
          name: hard ?? "Time axis",
          props: { box: box(0, 0, width, height), sizing: { w: "fixed", h: "fixed" } },
          children: [
            ...(shareEnds
              ? [inkMark("Ink left", inset - endInk.left), inkMark("Ink right", inset + span + endInk.right - 1)]
              : []),
            axisRail(kit, span, rail, empty ? "muted" : emphasis),
            ...marks.map((year, index) =>
              kit.part(
                "milestone",
                { name: `Marker: ${year}`, emphasis },
                at(xOf(index) - dot / 2, railY - dot / 2, dot, dot),
              ),
            ),
            ...marks.map((year, index) =>
              kit.part(
                "label",
                {
                  name: `Date: ${year}`,
                  text: year,
                  size: "caption",
                  emphasis: emphasis === "default" ? "muted" : emphasis,
                  align: "center",
                },
                at(xOf(index) - labelWidth / 2, railY + dot / 2 + 12, labelWidth, 0, "hug"),
              ),
            ),
          ],
        },
      }
    }),
  )
}
