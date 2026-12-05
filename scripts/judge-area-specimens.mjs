const widths = [240, 344, 496]
const height = 112
const zeroLabelRoom = 26
const bandLabelRoom = 62
const track = [
  [0, 0.81, 1],
  [0.17, 0.72, 1],
  [0.34, 0.57, 1],
  [0.49, 0.62, 1],
  [0.65, 0.31, 1],
  [0.81, 0.36, 1],
  [1, 0.14, 1],
]
const coverages = [
  { text: "90%", ramp: "sequential 1", top: 0.06, bottom: 0.94, labelAt: 0.13 },
  { text: "60%", ramp: "sequential 2", top: 0.25, bottom: 0.79, labelAt: 0.32 },
  { text: "30%", ramp: "sequential 3", top: 0.43, bottom: 0.64, labelAt: 0.54 },
]

const box = (x, y, w, h) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })
const place = (x, y, w, h, heightSizing = "fixed") => ({
  absolute: true,
  box: box(x, y, w, h),
  sizing: { w: "fixed", h: heightSizing },
})

export function areaSpecimens(kit) {
  const label = (text, x, midY, width) =>
    kit.part("label", { name: text, text, size: "caption", fit: "hug" }, place(x, midY - 12, width, 0, "hug"))
  const baseline = (width) => ({
    type: "shape",
    name: "Zero baseline",
    props: {
      ...place(zeroLabelRoom, height, width, 1),
      geometry: { kind: "rect" },
      fills: [{ kind: "solid", color: { var: "text2" }, opacity: 0.55 }],
    },
  })
  const cases = [
    { emphasis: "default", shade: "darkest" },
    { emphasis: "emphasised", shade: "solid" },
    { emphasis: "muted", shade: "light" },
    { hard: "Empty text", emphasis: "default", shade: "darkest", points: track.with(3, null) },
    { hard: "Number text", emphasis: "default" },
  ]
  return cases.flatMap(({ hard, emphasis, shade, points = track }) =>
    widths.map((width, column) => {
      const props = { emphasis, shade, points }
      const fan = hard === "Number text"
      return {
        hard,
        props,
        column,
        node: {
          type: "frame",
          name: fan ? "Prediction bands" : "Area from zero",
          props: {
            box: box(0, 0, width + zeroLabelRoom + bandLabelRoom, height + 24),
            sizing: { w: "fixed", h: "fixed" },
          },
          children: fan
            ? [
                ...coverages.map(({ text, ramp, top, bottom }) =>
                  kit.part(
                    "area",
                    {
                      name: `${text} band`,
                      ramp,
                      points: [
                        [0, 0.65, 0.65],
                        [0.38, (0.65 + top) / 2, (0.65 + bottom) / 2],
                        [1, top, bottom],
                      ],
                    },
                    place(zeroLabelRoom, 0, width, height),
                  ),
                ),
                ...coverages.map(({ text, labelAt }) => label(text, zeroLabelRoom + width + 12, labelAt * height, 50)),
              ]
            : [
                kit.part("area", props, place(zeroLabelRoom, 0, width, height)),
                baseline(width),
                label("0", 2, height, 20),
              ],
        },
      }
    }),
  )
}
