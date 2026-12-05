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
    const benchmark = (named) => {
      const props = { orientation: "vertical" }
      const x = left + span * 0.61
      const markHeight = bar * 1.25
      return sample(
        "Benchmark on an actual bar",
        props,
        [
          kit.part("bar", { orientation: "horizontal", emphasis: "muted" }, place(left, baseline - bar / 2, span, bar)),
          kit.part("target-mark", props, place(x - weight / 2, baseline - markHeight / 2, weight, markHeight)),
          ...(named ? [label("Benchmark", x - 60, 27, 120)] : []),
        ],
        named ? undefined : "Empty text",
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
    const horizontal = { orientation: "horizontal" }
    const radial = { orientation: "radial", at: 0.67, hole }
    const arc = place(center - dial / 2, 35, dial, dial / 2)
    return [
      benchmark(true),
      censorTick("emphasised"),
      censorTick("muted"),
      sample(
        "Minimum across three columns",
        horizontal,
        [
          label("Minimum service level across all regions", 0, 18, width),
          ...[45, 29, 55].map((depth, index) =>
            kit.part(
              "bar",
              { name: `Region ${index + 1}`, emphasis: "muted" },
              place(left + ((index + 0.5) * span) / 3 - bar / 2, 115 - depth, bar, depth),
            ),
          ),
          kit.part("target-mark", horizontal, place(left, 84, span, weight)),
        ],
        "Long text",
      ),
      benchmark(false),
      sample(
        "Target on a dial",
        radial,
        [
          kit.part("track", { shape: "dial", hole }, arc),
          kit.part("slice", { name: "Actual", turn: "half", to: 0.54, hole, emphasis: "emphasised" }, arc),
          kit.part("target-mark", radial, arc),
          label("67%", center - 44, 2, 88),
        ],
        "Number text",
      ),
    ]
  })
}
