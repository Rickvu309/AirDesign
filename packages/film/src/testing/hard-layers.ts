import type { Resolved, ResolvedEffect, ResolvedPaint } from "@airdesign/doom"
import { layer } from "./flat-film.js"
import { hexOf } from "../flat/hex.js"

type Hex = `#${string}`
const solid = (color: Hex, opacity = 1): ResolvedPaint => ({ kind: "solid", color, opacity })
const blend = (shape: "linear" | "radial", angle: number, ...colors: readonly Hex[]): ResolvedPaint => ({
  kind: "gradient",
  shape,
  angle,
  opacity: 1,
  stops: colors.map((color, at) => ({ at: at / (colors.length - 1), color })),
})
const cast = (kind: "dropShadow" | "innerShadow", more: object = {}): ResolvedEffect => ({
  kind,
  color: hexOf([16, 32, 64]),
  opacity: 0.5,
  x: 0,
  y: 14,
  blur: 30,
  spread: 0,
  ...more,
})
const turned = (node: Resolved, rotation: number, flipH = false): Resolved => ({
  ...node,
  box: { ...node.box, rotation, flipH },
})
const wave = "M0 80C40 0 80 0 120 80S200 160 240 80"
const ring = "M100 0A100 100 0 1 1 99 0ZM100 50A50 50 0 1 1 99 50Z"

export const hardLayers = (picture: string): readonly Resolved[] => [
  turned(
    layer("star", [60, 60, 300, 260], {
      type: "shape",
      geometry: { kind: "preset", name: "star5", adjust: [] },
      fills: [blend("linear", 60, hexOf([255, 90, 31]), hexOf([255, 209, 102]))],
      effects: [cast("dropShadow"), cast("innerShadow")],
    }),
    20,
  ),
  layer("pressed", [440, 60, 300, 260], {
    fills: [solid(hexOf([232, 234, 242]))],
    radius: [80, 20, 120, 0],
    effects: [cast("dropShadow", { spread: 10, x: 8, opacity: 0.2 })],
  }),
  layer("glow", [820, 60, 300, 260], {
    geometry: { kind: "ellipse" },
    fills: [blend("radial", 0, hexOf([255, 255, 255]), hexOf([28, 126, 214]), hexOf([11, 37, 69]))],
  }),
  layer("dashes", [1200, 60, 300, 260], {
    radius: [40, 40, 40, 40],
    fills: [solid(hexOf([255, 244, 230]))],
    strokes: [solid(hexOf([217, 72, 15]))],
    stroke: { weight: 10, align: "inside", dash: "dash" },
  }),
  layer("outer", [1580, 60, 260, 260], {
    radius: [40, 40, 40, 40],
    strokes: [blend("linear", 90, hexOf([47, 158, 68]), hexOf([28, 126, 214]))],
    stroke: { weight: 16, align: "outside", dash: "solid" },
  }),
  layer("masked", [60, 420, 300, 260], {
    children: [
      layer("round", [0, 0, 300, 260], {
        type: "shape",
        geometry: { kind: "ellipse" },
        fills: [solid(hexOf([0, 0, 0]))],
        mask: true,
      }),
      layer("behind", [0, 0, 300, 260], { fills: [{ kind: "image", asset: picture, fit: "fill", opacity: 1 }] }),
    ],
  }),
  layer("stripes", [440, 420, 300, 260], {
    clip: true,
    radius: [24, 24, 24, 24],
    fills: [solid(hexOf([255, 255, 255]))],
    children: [0, 60, 120, 180, 240].map((x, at) =>
      layer(`stripe${String(at)}`, [x, 0, 30, 260], { fills: [solid(hexOf([54, 79, 199]))] }),
    ),
  }),
  layer("glass", [500, 480, 180, 140], {
    fills: [solid(hexOf([255, 255, 255]), 0.3)],
    radius: [20, 20, 20, 20],
    effects: [{ kind: "backgroundBlur", radius: 24 }],
  }),
  layer("soft", [840, 440, 260, 220], {
    fills: [solid(hexOf([194, 37, 92]))],
    effects: [{ kind: "layerBlur", radius: 30 }],
  }),
  layer("faded", [1200, 420, 300, 260], {
    opacity: 0.5,
    children: [
      layer("one", [0, 0, 200, 180], { fills: [solid(hexOf([95, 61, 196]))] }),
      layer("two", [100, 80, 200, 180], { fills: [solid(hexOf([240, 140, 0]))] }),
    ],
  }),
  layer("group", [1580, 420, 260, 260], {
    effects: [cast("dropShadow")],
    children: [
      layer("left", [0, 0, 110, 110], { fills: [solid(hexOf([9, 146, 104]))] }),
      layer("right", [150, 150, 110, 110], { fills: [solid(hexOf([9, 146, 104]))], radius: [55, 55, 55, 55] }),
    ],
  }),
  turned(
    layer("wave", [60, 800, 240, 160], {
      type: "shape",
      geometry: { kind: "path", d: wave },
      strokes: [solid(hexOf([11, 114, 133]))],
      stroke: { weight: 12, align: "center", dash: "solid" },
    }),
    -15,
    true,
  ),
  layer("ring", [460, 780, 200, 200], {
    type: "shape",
    geometry: { kind: "path", d: ring, fillRule: "evenodd" },
    fills: [solid(hexOf([224, 49, 49]))],
    effects: [cast("dropShadow")],
  }),
  layer("dotted", [820, 800, 300, 160], {
    type: "shape",
    geometry: { kind: "ellipse" },
    strokes: [solid(hexOf([33, 37, 41]), 0.6)],
    stroke: { weight: 8, align: "center", dash: "dot" },
  }),
  layer("twice", [1200, 780, 300, 200], {
    fills: [solid(hexOf([255, 224, 102])), blend("linear", 0, hexOf([255, 0, 0]), hexOf([0, 0, 255]))],
    radius: [100, 100, 100, 100],
  }),
]
