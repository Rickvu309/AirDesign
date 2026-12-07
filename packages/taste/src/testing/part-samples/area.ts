import type { Place } from "../../block-tree.js"
import type { Kit } from "../../parts/define-part.js"
import type { Case, PartSample, SampleNode } from "./sample.js"

const sizes = [
  { width: 216, height: 76 },
  { width: 328, height: 88 },
  { width: 480, height: 100 },
]
const zeroLabelRoom = 26
const tickWidth = 8
const labelGap = 14
const longLabelWidth = 132
type Point = readonly [number, number | null, number]

const track: readonly Point[] = [
  [0, 0.81, 1],
  [0.17, 0.72, 1],
  [0.34, 0.57, 1],
  [0.49, 0.62, 1],
  [0.65, 0.31, 1],
  [0.81, 0.36, 1],
  [1, 0.14, 1],
]
const [, trackEndTop, trackEndBottom] = track.at(-1)! as readonly [number, number, number]
const trackEndMiddle = (trackEndTop + trackEndBottom) / 2
const xs = [0, 0.42, 1]
const layers = [
  { text: "30%", ramp: "sequential 3", thick: [0.12, 0.2, 0.3] },
  { text: "60%", ramp: "sequential 2", thick: [0.12, 0.22, 0.3] },
  { text: "90%", ramp: "sequential 1", thick: [0.1, 0.16, 0.3] },
]

const box = (x: number, y: number, w: number, h: number) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })
const place = (x: number, y: number, w: number, h: number): Place => ({
  absolute: true,
  box: box(x, y, w, h),
  sizing: { w: "fixed", h: "fixed" },
})

const rule = (name: string, x: number, y: number, width: number): SampleNode => ({
  type: "shape",
  name,
  props: {
    ...place(x, y, width, 1),
    geometry: { kind: "rect" },
    fills: [{ kind: "solid", color: { var: "text2" }, opacity: 0.55 }],
  },
})

const stackedBands = () => {
  const below = xs.map(() => 1)
  return layers.map((layer, index) => {
    const points = xs.map((x, at) => {
      const bottom = below[at]!
      const top = Math.round((bottom - layer.thick[at]!) * 1000) / 1000
      below[at] = top
      return [x, top, bottom]
    })
    const end = points.at(-1)
    return { ...layer, points, labelAt: end![1]!, on: index === 0 ? "zero" : "area" }
  })
}

export function areaSpecimens(kit: Kit): readonly PartSample[] {
  const label = (text: string, x: number, midY: number, width: number, height: number, align = "left") =>
    kit.part(
      "label",
      { name: text, text, size: "caption", align, alignV: "center" },
      place(x, midY - height / 2, width, height),
    )
  const bands = stackedBands()
  const cases: readonly (Case & {
    readonly shade?: string
    readonly caption?: string
    readonly points?: readonly (Point | null)[]
  })[] = [
    { emphasis: "default", shade: "darkest" },
    { emphasis: "emphasised", shade: "solid" },
    { emphasis: "muted", shade: "light" },
    { hard: "Long text", emphasis: "default", shade: "darkest", caption: "Orders from loyal buyers" },
    {
      hard: "Empty text",
      emphasis: "default",
      shade: "darkest",
      points: (track as readonly (Point | null)[]).with(3, null),
    },
    { hard: "Number text", emphasis: "default" },
  ]
  return cases.flatMap(({ hard, emphasis, shade, points = track, caption }) =>
    sizes.map(({ width, height }, column) => {
      const props = { emphasis, shade, points }
      const numbers = hard === "Number text"
      const plot = place(zeroLabelRoom, 0, width, height)
      const right = zeroLabelRoom + width
      const endLabel = (text: string, y: number, w: number, h: number) => [
        rule(`${text} tick`, right, y, tickWidth),
        label(text, right + labelGap, y, w, h),
      ]
      const areas = numbers
        ? bands.map(({ text, ramp, points: bandPoints, on }) =>
            kit.part("area", { name: `${text} band`, ramp, on, points: bandPoints }, plot),
          )
        : [kit.part("area", props, plot)]
      const labels = numbers
        ? bands.flatMap(({ text, labelAt }) => endLabel(text, labelAt * height, 52, 24))
        : caption
          ? endLabel(caption, trackEndMiddle * height, longLabelWidth, 64)
          : []
      return {
        hard,
        props,
        column,
        node: {
          type: "frame",
          name: "Area from zero",
          props: {
            box: box(0, 0, right + labelGap + longLabelWidth, height + 12),
            sizing: { w: "fixed", h: "fixed" },
          },
          children: [
            ...areas,
            rule("Zero baseline", zeroLabelRoom, height, width),
            label("0", 0, height, zeroLabelRoom - 6, 24, "right"),
            ...labels,
          ],
        },
      }
    }),
  )
}
