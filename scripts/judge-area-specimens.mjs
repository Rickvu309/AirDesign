const widths = [240, 344, 496]
const height = 112
const zeroLabelRoom = 26
const bandLabelRoom = 86
const labelGap = 36
const track = [
  [0, 0.81, 1],
  [0.17, 0.72, 1],
  [0.34, 0.57, 1],
  [0.49, 0.62, 1],
  [0.65, 0.31, 1],
  [0.81, 0.36, 1],
  [1, 0.14, 1],
]
const xs = [0, 0.42, 1]
const layers = [
  { text: "30%", ramp: "sequential 3", thick: [0.12, 0.2, 0.3] },
  { text: "60%", ramp: "sequential 2", thick: [0.12, 0.22, 0.3] },
  { text: "90%", ramp: "sequential 1", thick: [0.1, 0.16, 0.28] },
]

const box = (x, y, w, h) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })
const place = (x, y, w, h, heightSizing = "fixed") => ({
  absolute: true,
  box: box(x, y, w, h),
  sizing: { w: "fixed", h: heightSizing },
})

const stackedBands = () => {
  const below = xs.map(() => 1)
  return layers.map((layer, index) => {
    const points = xs.map((x, at) => {
      const bottom = below[at]
      const top = Math.round((bottom - layer.thick[at]) * 1000) / 1000
      below[at] = top
      return [x, top, bottom]
    })
    const end = points.at(-1)
    return { ...layer, points, labelAt: (end[1] + end[2]) / 2, on: index === 0 ? "zero" : "area" }
  })
}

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
  const bands = stackedBands()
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
      const numbers = hard === "Number text"
      return {
        hard,
        props,
        column,
        node: {
          type: "frame",
          name: "Area from zero",
          props: {
            box: box(0, 0, width + zeroLabelRoom + (numbers ? bandLabelRoom : 62), height + 24),
            sizing: { w: "fixed", h: "fixed" },
          },
          children: numbers
            ? [
                ...bands.map(({ text, ramp, points: bandPoints, on }) =>
                  kit.part(
                    "area",
                    { name: `${text} band`, ramp, on, points: bandPoints },
                    place(zeroLabelRoom, 0, width, height),
                  ),
                ),
                baseline(width),
                label("0", 2, height, 20),
                ...bands.map(({ text, labelAt }) =>
                  label(text, zeroLabelRoom + width + labelGap, labelAt * height, 50),
                ),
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
