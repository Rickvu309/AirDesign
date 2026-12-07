import { columnFrame, originBox, type Place, type TemplateNode } from "../../block-tree.js"
import type { Kit } from "../../parts/define-part.js"
import type { PartSample } from "./sample.js"

const sizes = [
  { span: 168, bar: 16, dial: 112 },
  { span: 248, bar: 24, dial: 144 },
  { span: 352, bar: 32, dial: 184 },
]

export function targetMarkSpecimens(kit: Kit): readonly PartSample[] {
  const weight = kit.number("{part.target-mark.weight}")
  const hole = kit.number("{layout.region.gauge.holeShare}")
  const width = 408
  const height = 144
  const arcTop = 44
  const dialHeight = arcTop + Math.max(...sizes.map((size) => size.dial)) / 2
  const place = (x: number, y: number, w: number, h: number, fit: "fixed" | "hug" = "fixed"): Place => ({
    absolute: true,
    box: { ...originBox(w, h), x, y },
    sizing: { w: "fixed", h: fit },
  })
  const label = (text: string, x: number, y: number, w: number, emphasis = "default") =>
    kit.part("label", { name: text, text, size: "caption", align: "center", emphasis }, place(x, y, w, 0, "hug"))

  return sizes.flatMap(({ span, bar, dial }, column) => {
    const center = width / 2
    const sample = (
      name: string,
      props: Readonly<Record<string, unknown>>,
      children: readonly TemplateNode[],
      hard: string | undefined,
      tall = height,
    ): PartSample => ({
      column,
      props,
      hard,
      empty: hard === "Empty text",
      node: columnFrame(name, { box: originBox(width, tall), sizing: { w: "fixed", h: "fixed" } }, children),
    })
    const onBar = (
      name: string,
      {
        shown = span,
        at = 0.5,
        line = 78,
        emphasis = "default",
        hard,
        caption = "Benchmark",
      }: {
        readonly shown?: number
        readonly at?: number
        readonly line?: number
        readonly emphasis?: string
        readonly hard?: string
        readonly caption?: string
      },
    ) => {
      const props = { orientation: "vertical", emphasis }
      const barLeft = center - shown / 2
      const x = barLeft + shown * at
      const markHeight = bar + 16
      const labelW = hard === "Long text" ? 300 : 160
      const labelY = hard === "Long text" ? 8 : 12
      return sample(
        name,
        props,
        [
          ...(caption ? [label(caption, center - labelW / 2, labelY, labelW, emphasis)] : []),
          kit.part("bar", { orientation: "horizontal", emphasis: "muted" }, place(barLeft, line - bar / 2, shown, bar)),
          kit.part("target-mark", props, place(x - weight / 2, line - markHeight / 2, weight, markHeight)),
        ],
        hard,
      )
    }
    const at = 0.67
    const radial = { orientation: "radial", at, hole }
    const radius = dial / 2
    const arc = place(center - radius, arcTop, dial, radius)
    const angle = (0.75 + at * 0.5) * Math.PI * 2
    const tickX = center + radius * Math.sin(angle)
    const tickY = arcTop + radius - radius * Math.cos(angle)
    const gaugeLabelW = 56
    return [
      onBar("Benchmark on an actual bar", {}),
      onBar("Emphasised benchmark on an actual bar", { emphasis: "emphasised" }),
      onBar("Muted benchmark on an actual bar", { emphasis: "muted" }),
      onBar("Benchmark with a long name", {
        line: 108,
        hard: "Long text",
        caption: "Minimum service level across all regions",
      }),
      onBar("Unlabeled target on a bar", {
        shown: Math.round(span * 0.46),
        at: 0.72,
        line: height / 2,
        hard: "Empty text",
        caption: "",
      }),
      sample(
        "Target on a dial",
        radial,
        [
          label("Service level", center - 70, 0, 140),
          kit.part("track", { shape: "dial", hole }, arc),
          kit.part("slice", { name: "Actual", turn: "half", to: 0.54, hole, emphasis: "emphasised" }, arc),
          kit.part("target-mark", radial, arc),
          label("67%", tickX + 6, tickY - 8, gaugeLabelW),
        ],
        "Number text",
        dialHeight,
      ),
    ]
  })
}
