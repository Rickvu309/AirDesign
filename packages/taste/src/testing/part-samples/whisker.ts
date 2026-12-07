import type { Place } from "../../block-tree.js"
import type { Kit } from "../../parts/define-part.js"
import type { PartSample, SampleNode } from "./sample.js"

const box = (x: number, y: number, w: number, h: number) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })
const fixed = { w: "fixed", h: "fixed" } as const
const at = (x: number, y: number, w: number, h: number): Place => ({
  absolute: true,
  box: box(x, y, w, h),
  sizing: fixed,
})

const sizes = [
  { span: 144, rise: 48 },
  { span: 216, rise: 66 },
  { span: 300, rise: 88 },
]

export function whiskerSpecimens(kit: Kit): readonly PartSample[] {
  const cap = kit.number("{part.whisker.cap}")
  const dot = kit.number("{part.point.size}")
  const markY = 53
  const labelWidth = 440

  return sizes.flatMap(({ span, rise }, column) => {
    const bound = (name: string, value: string, x: number) =>
      kit.part("value-label", { name, text: value, side: "none", align: "center" }, at(x - 48, 74, 96, 32))
    const point = (name: string, x: number, y: number, emphasis: string) =>
      kit.part("point", { name, emphasis }, at(x - dot / 2, y - dot / 2, dot, dot))
    const interval = (emphasis: string, left = 48) => [
      kit.part("whisker", { name: "Horizontal interval", emphasis }, at(left, markY - cap / 2, span, cap)),
      point("Horizontal estimate", left + span * 0.58, markY, emphasis),
    ]
    const vertical = (emphasis: string) => {
      const x = 48 + span + 60
      const half = rise / 2
      return [
        kit.part(
          "whisker",
          { name: "Upper whisker", emphasis, orientation: "vertical", caps: "start" },
          at(x - cap / 2, markY - half, cap, half),
        ),
        kit.part(
          "whisker",
          { name: "Lower whisker", emphasis, orientation: "vertical", caps: "end" },
          at(x - cap / 2, markY, cap, half),
        ),
        point("Vertical estimate", x, markY, emphasis),
      ]
    }
    const sample = (
      name: string,
      children: readonly SampleNode[],
      {
        emphasis = "default",
        hard,
        empty,
      }: { readonly emphasis?: string; readonly hard?: string; readonly empty?: boolean } = {},
    ): PartSample => ({
      props: { emphasis },
      column,
      hard,
      empty,
      node: { type: "frame", name, props: { box: box(0, 0, 448, 106), sizing: fixed }, children },
    })

    return [
      ...["default", "emphasised", "muted"].map((emphasis) =>
        sample("Interval orientations", [...interval(emphasis), ...vertical(emphasis)], { emphasis }),
      ),
      sample(
        "Interval with a long label",
        [
          ...interval("default", (labelWidth - span) / 2),
          kit.part(
            "label",
            {
              name: "Measure",
              text: "Assessment scores after training",
              size: "caption",
              align: "center",
            },
            at(0, 74, labelWidth, 32),
          ),
        ],
        { hard: "Long text" },
      ),
      sample("Interval without labels", interval("default"), { hard: "Empty text", empty: true }),
      sample(
        "Interval with numeric bounds",
        [...interval("default"), bound("Lower bound", "−0.8", 48), bound("Upper bound", "+1.6", 48 + span)],
        { hard: "Number text" },
      ),
    ]
  })
}
