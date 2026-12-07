import type { Place } from "../../block-tree.js"
import type { Kit } from "../../parts/define-part.js"
import type { Case, PartSample } from "./sample.js"

const spans = [
  { width: 320, height: 92 },
  { width: 368, height: 106 },
  { width: 440, height: 120 },
]
const longRail = [400, 444, 468]
const cases: readonly (Case & {
  readonly title: string
  readonly labels: readonly string[]
  readonly direction?: string
})[] = [
  { title: "Delivery readiness", labels: ["Ready", "In review", "Pending"], direction: "up" },
  { title: "Funding decision", labels: ["Defer", "Approve", "Expand"], emphasis: "emphasised" },
  { title: "Implementation effort", labels: ["Low", "Medium", "High"], emphasis: "muted" },
  {
    title: "Rollout stage",
    labels: ["Pilot", "Regional rollout readiness review", "Launch"],
    hard: "Long text",
  },
  { title: "Readiness bands", labels: ["Low", "", "High"], hard: "Empty text" },
  { title: "Units per week", labels: ["0", "5,000", "10,000"], hard: "Number text" },
]

const box = (x: number, y: number, w: number, h: number) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })
const place = (x: number, y: number, w: number, h: number, height: "fixed" | "hug" = "fixed"): Place => ({
  absolute: true,
  box: box(x, y, w, h),
  sizing: { w: "fixed", h: height },
})

export function axisSpecimens(kit: Kit): readonly PartSample[] {
  const head = kit.number("{part.axis.arrow}")
  const weight = kit.number("{part.axis.weight}")
  const titleHeight = 32
  return cases.flatMap(({ title, labels, direction = "right", emphasis = "default", hard }) =>
    spans.map(({ width, height }, column) => {
      const vertical = direction === "up"
      const props = { direction, emphasis }
      const axisWidth = hard === "Long text" ? longRail[column]! : width
      const labelWidth = hard === "Long text" ? 176 : Math.max(168, width * 0.48)
      const inset = hard === "Long text" ? 48 : 40
      const tickLength = vertical ? 16 : 8
      const firstTick = head + 4
      const lastTick = height - 8
      const labelX = head / 2 + tickLength + 14
      const rail = vertical ? place(0, titleHeight, head, height) : place(0, titleHeight, axisWidth, head)
      return {
        hard,
        column,
        props,
        empty: hard === "Empty text",
        node: {
          type: "frame",
          name: title,
          props: {
            box: box(0, 0, vertical ? width : axisWidth, vertical ? titleHeight + height + 4 : 122),
            sizing: rail.sizing!,
          },
          children: [
            kit.part(
              "label",
              { name: "Scale title", text: title, size: "caption", weight: "bold" },
              place(0, 0, vertical ? width : axisWidth, 0, "hug"),
            ),
            kit.part("axis", { direction }, rail),
            ...labels.flatMap((text, index) => {
              const x = [inset, axisWidth / 2, axisWidth - inset][index]!
              const y = titleHeight + firstTick + (index * (lastTick - firstTick)) / 2
              const ink = emphasis === "emphasised" && index !== 1 ? "muted" : emphasis
              return [
                kit.part(
                  "reference-line",
                  { name: `Tick ${index + 1}`, treatment: "axis", orientation: vertical ? "horizontal" : "vertical" },
                  vertical
                    ? place(head / 2, y - weight / 2, tickLength, weight)
                    : place(x - weight / 2, titleHeight + head / 2, weight, tickLength),
                ),
                kit.part(
                  "axis",
                  {
                    treatment: "ordinal",
                    name: `Value ${index + 1}`,
                    text,
                    emphasis: ink,
                    align: vertical ? "left" : "center",
                  },
                  vertical
                    ? place(labelX, y - 14, width - labelX - 8, 0, "hug")
                    : place(
                        x - (index === 1 ? labelWidth / 2 : 40),
                        titleHeight + head + 6,
                        index === 1 ? labelWidth : 80,
                        0,
                        "hug",
                      ),
                ),
              ]
            }),
          ],
        },
      }
    }),
  )
}
