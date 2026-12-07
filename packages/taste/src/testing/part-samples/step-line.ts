import type { Place } from "../../block-tree.js"
import type { Kit } from "../../parts/define-part.js"
import type { PartSample, SampleNode } from "./sample.js"

const sizes = [
  { span: 176, drop: 36 },
  { span: 272, drop: 48 },
  { span: 396, drop: 64 },
]
const height = 124
const longLabelWidth = 280
const box = (x: number, y: number, w: number, h: number) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })
const fixed = { w: "fixed", h: "fixed" } as const
const at = (x: number, y: number, w: number, h: number): Place => ({
  absolute: true,
  box: box(x, y, w, h),
  sizing: fixed,
})

type Options = { readonly emphasis?: string; readonly hard?: string; readonly empty?: boolean; readonly tall?: number }

function specimen(
  column: number,
  width: number,
  children: readonly SampleNode[],
  { emphasis = "default", hard, empty, tall = height }: Options = {},
): PartSample {
  return {
    column,
    hard,
    empty,
    props: { emphasis },
    node: {
      type: "frame",
      name: hard ?? "Step line treatments",
      props: { box: box(0, 0, width, tall), sizing: fixed },
      children,
    },
  }
}

export function stepLineSpecimens(kit: Kit): readonly PartSample[] {
  const weight = kit.number("{part.step-line.weight}")
  const step = (name: string, emphasis: string, x: number, y: number, w: number, h: number) =>
    kit.part("step-line", { name, emphasis }, at(x, y, w, h))
  const label = (text: string, x: number, y: number, width: number) =>
    kit.part("label", { text, size: "caption" }, { ...at(x, y, width, 0), sizing: { w: "fixed", h: "hug" } })

  return sizes.flatMap(({ span, drop }, column) => {
    const stairs = (emphasis: string, top: number) => {
      const first = Math.round(span * 0.29)
      const second = Math.round(span * 0.62)
      const middle = top + drop / 2
      const end = top + drop
      return [
        step("First level", emphasis, 0, top - weight / 2, first, weight),
        step("First drop", emphasis, first - weight / 2, top - weight / 2, weight, drop / 2 + weight),
        step("Second level", emphasis, first, middle - weight / 2, second - first, weight),
        step("Second drop", emphasis, second - weight / 2, middle - weight / 2, weight, drop / 2 + weight),
        step("Final level", emphasis, second, end - weight / 2, span - second, weight),
      ]
    }
    const top = (height - drop) / 2
    const rising = (emphasis: string, bottom: number) => {
      const rise = drop / 3
      const run = span / 4
      return [0, 1, 2, 3].flatMap((index) => {
        const level = bottom - rise * index
        const x = Math.round(run * index)
        const next = Math.round(run * (index + 1))
        const tread = step(`Level ${index + 1}`, emphasis, x, level - weight / 2, next - x, weight)
        if (index === 3) return [tread]
        return [
          tread,
          step(`Rise ${index + 1}`, emphasis, next - weight / 2, level - rise - weight / 2, weight, rise + weight),
        ]
      })
    }
    return [
      ...["default", "emphasised", "muted"].map((emphasis) =>
        specimen(column, span, stairs(emphasis, top), { emphasis }),
      ),
      specimen(
        column,
        Math.max(span, longLabelWidth),
        [label("Relapse-free survival after second-line treatment", 0, 0, longLabelWidth), ...stairs("emphasised", 88)],
        { hard: "Long text", tall: 88 + drop },
      ),
      specimen(column, span, rising("default", top + drop), {
        hard: "Empty text",
        empty: true,
      }),
      specimen(column, span + 80, [...stairs("emphasised", top), label("62.4%", span + 12, top + drop - 13, 68)], {
        hard: "Number text",
      }),
    ]
  })
}
