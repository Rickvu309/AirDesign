import { packageBuild } from "./package-build.mjs"

const sizes = [
  { span: 168, bar: 16, censor: 12, dial: 112 },
  { span: 248, bar: 24, censor: 16, dial: 144 },
  { span: 352, bar: 32, censor: 22, dial: 184 },
]

export async function targetMarkSpecimens(kit, { repo }) {
  const { columnFrame, originBox } = await packageBuild(repo, "@airdesign/taste", "block-tree.js")
  const weight = kit.number("{part.target-mark.weight}")
  const curveWeight = kit.number("{part.line.weight.onColumns}")
  const hole = kit.number("{layout.region.gauge.holeShare}")
  const width = 408
  const height = 132
  const place = (x, y, w, h, fit = "fixed") => ({
    absolute: true,
    box: { ...originBox(w, h), x, y },
    sizing: { w: "fixed", h: fit },
  })
  const label = (text, x, y, w) =>
    kit.part("label", { text, size: "caption", align: "center" }, place(x, y, w, 0, "hug"))

  return sizes.flatMap(({ span, bar, censor, dial }, column) => {
    const center = width / 2
    const left = center - span / 2
    const baseline = 78
    const sample = (name, props, children, hard) => ({
      column,
      props,
      hard,
      empty: hard === "Empty text",
      node: columnFrame(name, { box: originBox(width, height), sizing: { w: "fixed", h: "fixed" } }, children),
    })
    const onBar = (name, shown, at, line, hard, caption) => {
      const props = { orientation: "vertical" }
      const barLeft = center - shown / 2
      const x = barLeft + shown * at
      const markHeight = bar * 1.25
      const labelW = caption === "Benchmark" ? 120 : 300
      const labelX = Math.min(Math.max(16, x - labelW / 2), width - 16 - labelW)
      const labelY = caption === "Benchmark" ? 27 : 8
      return sample(
        name,
        props,
        [
          ...(caption ? [label(caption, labelX, labelY, labelW)] : []),
          kit.part("bar", { orientation: "horizontal", emphasis: "muted" }, place(barLeft, line - bar / 2, shown, bar)),
          kit.part("target-mark", props, place(x - weight / 2, line - markHeight / 2, weight, markHeight)),
        ],
        hard,
      )
    }
    const censorTick = (emphasis) => {
      const props = { emphasis, orientation: "vertical" }
      const solid = emphasis === "emphasised"
      return sample("Censor tick on a curve", props, [
        kit.part(
          "line",
          {
            dash: solid ? "solid" : "dash",
            on: solid ? "page" : "columns",
            points: [
              [0, 0],
              [0.25, 0],
              [0.25, 0.45],
              [0.73, 0.45],
              [0.73, 1],
              [1, 1],
            ],
          },
          place(left, 40, span, 56),
        ),
        kit.part(
          "target-mark",
          props,
          place(center - curveWeight / 2, 40 + 56 * 0.45 - censor / 2, curveWeight, censor),
        ),
      ])
    }
    const at = 0.67
    const radial = { orientation: "radial", at, hole }
    const arcTop = 40
    const arc = place(center - dial / 2, arcTop, dial, dial / 2)
    const angle = (0.75 + at * 0.5) * Math.PI * 2
    const radius = dial / 2
    const tickX = center + radius * Math.sin(angle)
    const tickY = arcTop + radius - radius * Math.cos(angle)
    const gaugeLabelW = 72
    return [
      onBar("Benchmark on an actual bar", span, 0.61, baseline, undefined, "Benchmark"),
      censorTick("emphasised"),
      censorTick("muted"),
      onBar("Benchmark with a long name", span, 0.61, 108, "Long text", "Minimum service level across all regions"),
      onBar("Unlabeled target on a bar", Math.round(span * 0.46), 0.72, height / 2, "Empty text"),
      sample(
        "Target on a dial",
        radial,
        [
          kit.part("track", { shape: "dial", hole }, arc),
          kit.part("slice", { name: "Actual", turn: "half", to: 0.54, hole, emphasis: "emphasised" }, arc),
          kit.part("target-mark", radial, arc),
          label("67%", tickX - gaugeLabelW / 2, Math.max(4, tickY - 40), gaugeLabelW),
        ],
        "Number text",
      ),
    ]
  })
}
