import { packageBuild } from "./package-build.mjs"

const sizes = [
  { size: "word", width: "{part.sparkline.word.width}", height: "{part.sparkline.word.height}" },
  { size: "small", width: 304, height: "{part.sparkline.height.small}" },
  { size: "regular", width: 384, height: "{part.sparkline.height}" },
]

const points = [
  [0, 0.6],
  [0.14, 0.5],
  [0.29, 0.55],
  [0.43, 0.4],
  [0.57, 0.45],
  [0.71, 0.27],
  [0.86, 0.2],
  [1, 0.1],
]

const cases = [
  ...["default", "emphasised", "muted"].map((emphasis) => ({ emphasis, label: "On-time delivery" })),
  { hard: "Long text", label: "Orders delivered on the promised day across all regions" },
  { hard: "Empty text", label: "" },
  { hard: "Number text", label: "96.1%" },
]

const fixed = { w: "fixed", h: "fixed" }
const targetHeight = 28

export async function sparklineSpecimens(kit, { repo }) {
  const { columnFrame, originBox, rowFrame } = await packageBuild(repo, "@airdesign/taste", "block-tree.js")
  const place = (x, y, w, h, sizing = fixed) => ({ absolute: true, box: { ...originBox(w, h), x, y }, sizing })
  const area = (baseline) =>
    kit.part("area", {
      name: "Emphasis",
      points: points.map(([x, y]) => [x, y, baseline]),
      emphasis: "emphasised",
      shade: "dark",
    })
  return cases.flatMap(({ hard, emphasis = "default", label }) =>
    sizes.map(({ size, width, height }, column) => {
      const w = typeof width === "number" ? width : kit.number(width)
      const h = kit.number(height)
      const top = label === "" ? 0 : hard === "Long text" ? 60 : 32
      const reference = size === "word" || label === "" ? null : 0.78
      const targetTop = reference === null ? 0 : top + h * reference - targetHeight / 2
      const specimenHeight = Math.max(top + h, targetTop + targetHeight)
      const props = { emphasis, size, points, reference }
      const chart = kit.part(
        "sparkline",
        props,
        size === "word" ? { box: originBox(w, h), sizing: fixed } : place(0, top, w, h),
      )
      const drawn =
        emphasis === "emphasised" ? { ...chart, children: [area(reference ?? 1), ...chart.children] } : chart
      if (size === "word") {
        return {
          hard,
          props,
          column,
          empty: label === "",
          node: rowFrame("Trend specimen", { sizing: { w: "hug", h: "hug" }, gap: 8, align: "center-left" }, [
            ...(label === ""
              ? []
              : [
                  kit.part(
                    "label",
                    { name: "Measure", text: label, size: "caption", fit: hard === "Long text" ? "wrap" : "hug" },
                    {
                      box: originBox(hard === "Long text" ? 240 : 0, 0),
                      sizing: { w: hard === "Long text" ? "fixed" : "hug", h: "hug" },
                    },
                  ),
                ]),
            drawn,
          ]),
        }
      }
      return {
        hard,
        props,
        column,
        empty: label === "",
        node: columnFrame("Trend specimen", { box: originBox(472, specimenHeight), sizing: fixed }, [
          ...(label === ""
            ? []
            : [
                kit.part(
                  "label",
                  { name: "Measure", text: label, size: "caption" },
                  place(0, 0, 340, 0, { w: "fixed", h: "hug" }),
                ),
              ]),
          drawn,
          ...(reference === null
            ? []
            : [
                kit.part(
                  "label",
                  { name: "Target", text: "Target", size: "caption", emphasis: "muted", alignV: "center" },
                  place(w + 12, targetTop, 72, targetHeight),
                ),
              ]),
        ]),
      }
    }),
  )
}
