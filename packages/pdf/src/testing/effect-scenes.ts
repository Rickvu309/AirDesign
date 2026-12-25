import type * as doom from "@airdesign/doom"
import {
  blackHex as black,
  inkHex as ink,
  leafHex as leaf,
  paperHex as paper,
  roseHex as rose,
  sunHex as sun,
  whiteHex as white,
} from "./colors-art.js"

type Scene = {
  readonly name: string
  readonly size: { readonly w: number; readonly h: number }
  readonly nodes: readonly doom.Resolved[]
  readonly background: readonly doom.ResolvedPaint[]
}
type Stop = doom.GradientStop<doom.Hex>
type Place = Pick<Extract<doom.ResolvedPaint, { kind: "gradient" }>, "center" | "radius">

const size = { w: 1920, h: 1080 }

function node(id: string, look: Partial<doom.Resolved>): doom.Resolved {
  return {
    id,
    type: "shape",
    box: box(0, 0, 100, 100),
    opacity: 1,
    fills: [],
    strokes: [],
    stroke: null,
    radius: [0, 0, 0, 0],
    effects: [],
    geometry: null,
    text: null,
    clip: false,
    mask: false,
    children: [],
    ...look,
  }
}

function box(x: number, y: number, w: number, h: number, rotation = 0): doom.Resolved["box"] {
  return { x, y, w, h, rotation, flipH: false, flipV: false }
}

const solid = (color: doom.Hex, opacity = 1): doom.ResolvedPaint => ({ kind: "solid", color, opacity })

const two: readonly Stop[] = [
  { at: 0, color: ink },
  { at: 1, color: sun },
]

const many: readonly Stop[] = [
  { at: 0.1, color: rose },
  { at: 0.4, color: sun },
  { at: 0.4, color: leaf },
  { at: 0.75, color: ink },
  { at: 0.9, color: paper },
]

function gradient(angle: number, stops = two, shape: "linear" | "radial" = "linear", opacity = 1): doom.ResolvedPaint {
  return { kind: "gradient", shape, angle, stops, opacity }
}

const placed = (stops: readonly Stop[], place: Place): doom.ResolvedPaint => ({
  kind: "gradient",
  shape: "radial",
  angle: 0,
  stops,
  opacity: 1,
  ...place,
})

const stroke = (weight: number, look: Partial<doom.StrokeStyle> = {}): doom.StrokeStyle => ({
  weight,
  align: "center",
  dash: "solid",
  ...look,
})

const shadow = (look: Partial<Extract<doom.ResolvedEffect, { color: string }>>): doom.ResolvedEffect => ({
  kind: "dropShadow",
  color: black,
  opacity: 0.35,
  x: 0,
  y: 12,
  blur: 32,
  spread: 0,
  ...look,
})

const angles = [0, 45, 90, 135, 180, 225, 270, 315]

const linearFills = angles.flatMap((angle, at) => [
  node(`square-${String(angle)}`, { box: box(80 + at * 220, 80, 180, 180), fills: [gradient(angle)] }),
  node(`wide-${String(angle)}`, { box: box(80 + at * 220, 320, 180, 80), fills: [gradient(angle, many)] }),
  node(`tall-${String(angle)}`, {
    box: box(110 + at * 220, 460, 120, 260),
    fills: [gradient(angle + 20, two)],
    radius: [24, 24, 24, 24],
  }),
])

const radialFills = [
  node("radial-circle", {
    box: box(80, 80, 320, 320),
    fills: [gradient(0, two, "radial")],
    geometry: { kind: "ellipse" },
  }),
  node("radial-wide", { box: box(480, 80, 560, 280), fills: [gradient(0, many, "radial")] }),
  node("radial-over-solid", {
    box: box(1120, 80, 360, 360),
    fills: [solid(paper), gradient(0, two, "radial", 0.6)],
    radius: [40, 0, 40, 0],
  }),
  node("linear-faded", { box: box(1560, 80, 280, 360), fills: [gradient(30, many, "linear", 0.5)] }),
  node("diamond", {
    box: box(80, 520, 360, 360),
    fills: [gradient(60, many)],
    geometry: { kind: "preset", name: "diamond", adjust: [] },
  }),
  node("blob", {
    box: box(520, 520, 400, 360),
    fills: [gradient(110, two)],
    geometry: { kind: "path", d: "M0 180C0 40 120 0 200 0S400 60 400 180 300 360 200 360 0 320 0 180Z" },
  }),
  node("turned", { box: box(1040, 560, 420, 240, 30), fills: [gradient(0, two)] }),
  node("one-place", {
    box: box(1560, 560, 280, 280),
    fills: [
      gradient(90, [
        { at: 0.5, color: rose },
        { at: 0.5, color: ink },
      ]),
    ],
  }),
]

const line = (id: string, y: number, paint: doom.ResolvedPaint, look: Partial<doom.StrokeStyle> = {}) =>
  node(id, {
    box: box(80, y, 760, 120),
    strokes: [paint],
    stroke: stroke(14, look),
    geometry: {
      kind: "line",
      from: { x: 0, y: 0 },
      to: { x: 760, y: 120 },
      points: [
        { x: 0, y: 0 },
        { x: 380, y: 0 },
        { x: 380, y: 120 },
        { x: 760, y: 120 },
      ],
      route: "elbow",
      arrows: ["none", "none"],
    },
  })

const strokeGradients = [
  ...(["inside", "center", "outside", "center"] as const).map((align, at) =>
    node(`ring-${String(angles[at])}`, {
      box: box(960 + at * 230, 80, 190, 190),
      strokes: [gradient(angles[at]!, many)],
      stroke: stroke(18, { align }),
      radius: [30, 30, 30, 30],
    }),
  ),
  node("ellipse-ring", {
    box: box(960, 340, 400, 220),
    strokes: [gradient(0, two, "radial")],
    stroke: stroke(24),
    geometry: { kind: "ellipse" },
  }),
  node("dashed-ring", {
    box: box(1440, 340, 400, 220),
    fills: [solid(paper)],
    strokes: [gradient(200, two, "linear", 0.7)],
    stroke: stroke(12, { dash: "dash" }),
  }),
  line("elbow-line", 80, gradient(0, two)),
  line("elbow-line-steep", 280, gradient(70, many)),
  line("elbow-line-radial", 480, gradient(0, two, "radial"), { dash: "dot" }),
  node("wave", {
    box: box(80, 700, 1760, 260),
    strokes: [gradient(15, many)],
    stroke: stroke(20),
    geometry: { kind: "path", d: "M0 130C300 -60 500 320 880 130S1460 -60 1760 130" },
  }),
]

const masks = [
  node("full-mask", { box: box(80, 80, 360, 360), mask: true, geometry: { kind: "ellipse" }, fills: [solid(black)] }),
  node("under-full", { box: box(40, 40, 440, 440), fills: [gradient(45)] }),
  node("half-mask", {
    box: box(560, 80, 360, 360),
    mask: true,
    opacity: 0.5,
    fills: [solid(black)],
    radius: [60, 60, 60, 60],
  }),
  node("under-half-a", { box: box(520, 120, 300, 300), fills: [solid(rose)] }),
  node("under-half-b", { box: box(660, 40, 300, 300), fills: [solid(ink)] }),
  node("thin-mask", {
    box: box(1080, 80, 360, 360, 20),
    mask: true,
    fills: [solid(black, 0.3)],
    geometry: { kind: "preset", name: "diamond", adjust: [] },
  }),
  node("under-thin", { box: box(1000, 40, 520, 440), fills: [gradient(0, many)] }),
  node("frame-with-mask", {
    type: "frame",
    box: box(80, 560, 1760, 440),
    fills: [solid(paper)],
    children: [
      node("inner-mask", {
        box: box(100, 40, 1560, 360),
        mask: true,
        opacity: 0.7,
        fills: [solid(black)],
        radius: [180, 180, 180, 180],
      }),
      node("stripe-1", { box: box(0, 0, 600, 440), fills: [solid(leaf)] }),
      node("stripe-2", { box: box(500, 0, 600, 440), fills: [solid(sun, 0.8)] }),
      node("stripe-3", { box: box(1000, 0, 760, 440), fills: [gradient(90, two)] }),
    ],
  }),
]

function wedge(id: string, x: number, from: number, to: number, opacity: number, color: doom.Hex) {
  const r = 150
  const point = (turn: number) =>
    `${String(Math.round((r + r * Math.cos(turn)) * 1000) / 1000)} ${String(Math.round((r + r * Math.sin(turn)) * 1000) / 1000)}`
  return node(id, {
    box: box(x, 120, 300, 300),
    opacity,
    fills: [solid(color)],
    geometry: {
      kind: "path",
      d: `M${point(from)}A${String(r)} ${String(r)} 0 0 1 ${point(to)}L${String(r)} ${String(r)}Z`,
      fillStroke: true,
    },
  })
}

const quarter = Math.PI / 2
const fan = (id: string, x: number, d: string, opacity: number, color: doom.Hex) =>
  node(id, {
    box: box(x, 560, 400, 400),
    opacity,
    fills: [solid(color)],
    geometry: { kind: "path", d, fillStroke: true },
  })

const pathFades = [
  ...[0, 1, 2, 3].map((at) =>
    wedge(`pie-${String(at)}`, 80, at * quarter, (at + 1) * quarter, 0.5, [ink, sun, leaf, rose][at]!),
  ),
  ...[0, 1, 2].map((at) =>
    wedge(
      `pie-two-${String(at)}`,
      480,
      (at * 2 * Math.PI) / 3,
      (at + 1) * ((2 * Math.PI) / 3),
      at === 0 ? 0.625 : 0.25,
      [ink, sun, leaf][at]!,
    ),
  ),
  ...[0, 1, 2, 3].map((at) =>
    wedge(`pie-solid-${String(at)}`, 880, at * quarter, (at + 1) * quarter, 1, [ink, sun, leaf, rose][at]!),
  ),
  fan("fan-a", 80, "M0 0L400 0L400 200Z", 0.25, ink),
  fan("fan-b", 80, "M0 0L400 200L400 400Z", 0.625, ink),
  fan("fan-c", 80, "M0 0L400 400L0 400Z", 1, ink),
  fan("pair-a", 600, "M0 0L400 0L400 400Z", 0.4, rose),
  fan("pair-b", 600, "M0 0L400 400L0 400Z", 0.4, rose),
  fan("lone", 1120, "M0 0L400 0L200 400Z", 0.5, leaf),
]

const card = (id: string, x: number, y: number, look: Partial<doom.Resolved>) =>
  node(id, { box: box(x, y, 280, 200), fills: [solid(white)], radius: [16, 16, 16, 16], ...look })

const boxShadows = [
  card("soft", 80, 80, { effects: [shadow({})] }),
  card("spread", 480, 80, { effects: [shadow({ spread: 12, blur: 24, x: 10 })] }),
  card("sharp", 880, 80, { effects: [shadow({ blur: 0, x: 12, y: 12, opacity: 0.6 })], radius: [0, 0, 0, 0] }),
  card("two-drops", 1280, 80, {
    effects: [shadow({ y: 2, blur: 4, opacity: 0.4 }), shadow({ y: 24, blur: 48, color: ink, opacity: 0.4 })],
  }),
  card("ring", 1600, 80, {
    box: box(1600, 80, 240, 240),
    geometry: { kind: "ellipse" },
    effects: [shadow({ spread: 8 })],
  }),
  card("inset-opaque", 80, 420, {
    fills: [solid(sun)],
    effects: [shadow({ kind: "innerShadow", y: 8, blur: 16, opacity: 0.6 })],
  }),
  card("inset-clear", 480, 420, {
    fills: [solid(sun, 0.4)],
    effects: [shadow({ kind: "innerShadow", x: 6, y: 8, blur: 16, spread: 6, opacity: 0.7 })],
  }),
  card("inset-sharp", 880, 420, {
    fills: [solid(leaf, 0.3)],
    effects: [shadow({ kind: "innerShadow", x: 10, y: 10, blur: 0, opacity: 0.8 })],
  }),
  card("both", 1280, 420, {
    fills: [gradient(90, two, "linear", 0.5)],
    effects: [
      shadow({ blur: 40, y: 20 }),
      shadow({ kind: "innerShadow", blur: 30, spread: 4, color: ink, opacity: 0.8 }),
    ],
  }),
  card("turned-card", 1580, 460, { box: box(1580, 460, 260, 160, -12), effects: [shadow({ x: 16, y: 16, blur: 20 })] }),
  card("glow", 120, 760, {
    fills: [solid(ink)],
    effects: [shadow({ color: sun, y: 0, blur: 60, spread: 10, opacity: 0.9 })],
  }),
  card("faded-card", 520, 760, { opacity: 0.6, effects: [shadow({ blur: 28, y: 14, opacity: 0.6 })] }),
]

const star = "M140 0L173 98L280 100L195 162L226 260L140 200L54 260L85 162L0 100L107 98Z"

const outlineShadows = [
  node("star", {
    box: box(80, 80, 280, 260),
    fills: [solid(sun)],
    geometry: { kind: "path", d: star },
    effects: [shadow({})],
  }),
  node("star-clear", {
    box: box(440, 80, 280, 260),
    fills: [solid(sun, 0.5)],
    geometry: { kind: "path", d: star },
    effects: [shadow({ opacity: 0.6, blur: 20 })],
  }),
  node("diamond-chain", {
    box: box(800, 80, 280, 280),
    fills: [solid(leaf)],
    geometry: { kind: "preset", name: "diamond", adjust: [] },
    effects: [shadow({ x: 12, y: 0, blur: 8, opacity: 0.5 }), shadow({ y: 20, blur: 30, color: ink, opacity: 0.5 })],
  }),
  node("diamond-sharp", {
    box: box(1160, 80, 280, 280),
    fills: [solid(rose)],
    geometry: { kind: "preset", name: "diamond", adjust: [] },
    effects: [shadow({ x: 16, y: 16, blur: 0, opacity: 0.5 })],
  }),
  node("star-inner", {
    box: box(80, 480, 280, 260),
    fills: [solid(sun)],
    geometry: { kind: "path", d: star },
    effects: [shadow({ kind: "innerShadow", x: 4, y: 8, blur: 12, opacity: 0.8 })],
  }),
  node("diamond-inner-spread", {
    box: box(440, 480, 280, 280),
    fills: [solid(paper)],
    geometry: { kind: "preset", name: "diamond", adjust: [] },
    effects: [shadow({ kind: "innerShadow", blur: 20, spread: 10, color: ink, opacity: 0.9 })],
  }),
  node("blob-both", {
    box: box(800, 480, 400, 360),
    fills: [gradient(45, two)],
    geometry: { kind: "path", d: "M0 180C0 40 120 0 200 0S400 60 400 180 300 360 200 360 0 320 0 180Z" },
    effects: [
      shadow({ blur: 36, y: 18 }),
      shadow({ kind: "innerShadow", y: -10, blur: 24, color: white, opacity: 0.7 }),
    ],
  }),
  node("turned-star", {
    box: box(1360, 480, 280, 260, 25),
    fills: [solid(ink)],
    geometry: { kind: "path", d: star },
    effects: [shadow({ x: 10, y: 14, blur: 16, spread: 20, opacity: 0.5 })],
  }),
]

const blurred = (radius: number): readonly doom.ResolvedEffect[] => [{ kind: "layerBlur", radius }]
const glow = [
  { at: 0, color: sun },
  { at: 1, color: rose },
]

const layerBlurs = [
  node("glow-90", {
    box: box(80, 60, 420, 300),
    fills: [gradient(0, glow, "radial")],
    geometry: { kind: "ellipse" },
    effects: blurred(90),
  }),
  node("glow-180", {
    box: box(700, 60, 520, 320),
    fills: [gradient(0, glow, "radial")],
    geometry: { kind: "ellipse" },
    effects: blurred(180),
  }),
  node("soft-star", {
    box: box(1500, 80, 280, 260, 25),
    fills: [solid(sun), gradient(90, two, "linear", 0.6)],
    strokes: [solid(ink)],
    stroke: stroke(10),
    geometry: { kind: "path", d: star },
    effects: [shadow({ x: 20, y: 40, blur: 10 }), ...blurred(16)],
  }),
  node("soft-group", {
    type: "frame",
    box: box(100, 560, 480, 360),
    opacity: 0.6,
    effects: blurred(24),
    children: [
      node("group-a", { box: box(0, 0, 300, 240), fills: [solid(leaf)] }),
      node("group-b", { box: box(180, 120, 300, 240), fills: [solid(ink)], geometry: { kind: "ellipse" } }),
    ],
  }),
  node("clipping", {
    type: "frame",
    box: box(720, 560, 480, 360),
    fills: [solid(paper)],
    radius: [48, 48, 48, 48],
    clip: true,
    children: [
      node("clipped-glow", {
        box: box(-120, -80, 400, 300),
        fills: [solid(rose)],
        geometry: { kind: "ellipse" },
        effects: blurred(60),
      }),
      node("thin-ring", {
        box: box(240, 180, 160, 120),
        strokes: [solid(ink)],
        stroke: stroke(3),
        effects: blurred(4),
      }),
    ],
  }),
  node("off-slide", { box: box(1500, 700, 900, 800), fills: [gradient(45, many)], effects: blurred(40) }),
]

const vanishing = (from: doom.Hex, to: doom.Hex): readonly Stop[] => [
  { at: 0, color: from },
  { at: 1, color: to, opacity: 0 },
]

const half: readonly Stop[] = [
  { at: 0, color: sun, opacity: 0.9 },
  { at: 0.5, color: ink, opacity: 0.2 },
  { at: 1, color: rose, opacity: 0.8 },
]

const blob = { kind: "path", d: "M0 120C0 27 90 0 150 0S300 40 300 120 225 240 150 240 0 213 0 120Z" } as const

const fadesOver = (side: string, left: number, art: doom.Hex): readonly doom.Resolved[] => [
  node(`${side}-linear`, { box: box(left, 60, 260, 200), fills: [solid(art), gradient(30, vanishing(white, black))] }),
  node(`${side}-half`, { box: box(left + 300, 60, 260, 200), fills: [gradient(0, half)] }),
  node(`${side}-faded`, { box: box(left + 600, 60, 260, 200), fills: [gradient(90, half, "radial", 0.6)] }),
  node(`${side}-ball`, {
    box: box(left, 320, 300, 300),
    geometry: { kind: "ellipse" },
    fills: [
      solid(art),
      placed(
        vanishing(black, white)
          .toReversed()
          .map((stop, at) => ({ ...stop, at })),
        {
          center: { x: 0.35, y: 0.3 },
          radius: { x: 0.8, y: 0.8 },
        },
      ),
      placed(vanishing(white, white), { center: { x: 0.35, y: 0.3 }, radius: { x: 0.3, y: 0.25 } }),
    ],
  }),
  node(`${side}-cast`, {
    box: box(left + 440, 340, 300, 240),
    geometry: blob,
    fills: [gradient(90, vanishing(rose, sun))],
    effects: [shadow({ opacity: 0.6, x: 40, y: 30, blur: 16 })],
  }),
  node(`${side}-ring`, {
    box: box(left + 20, 700, 240, 240),
    strokes: [gradient(45, vanishing(leaf, black))],
    stroke: stroke(28),
    geometry: { kind: "ellipse" },
  }),
  node(`${side}-spot-ring`, {
    box: box(left + 340, 700, 480, 240),
    strokes: [placed(half, { center: { x: 0.2, y: 0.2 }, radius: { x: 0.9, y: 0.6 } })],
    stroke: stroke(28),
  }),
]

const gradientFades = [
  node("night", { box: box(960, 0, 960, 1080), fills: [solid(black)] }),
  ...fadesOver("day", 50, ink),
  ...fadesOver("night", 1010, leaf),
]

export function effectScenes(): Scene[] {
  const scene = (name: string, nodes: readonly doom.Resolved[], background: readonly doom.ResolvedPaint[] = []) => ({
    name,
    size,
    nodes,
    background,
  })
  return [
    scene("effect-linear-fills", linearFills),
    scene("effect-radial-fills", radialFills, [
      gradient(100, [
        { at: 0, color: white },
        { at: 1, color: paper },
      ]),
    ]),
    scene("effect-stroke-gradients", strokeGradients),
    scene("effect-gradient-fades", gradientFades, [solid(paper)]),
    scene("effect-masks", masks),
    scene("effect-path-fades", pathFades),
    scene("effect-box-shadows", boxShadows, [solid(paper)]),
    scene("effect-layer-blurs", layerBlurs, [solid(white)]),
    scene("effect-outline-shadows", outlineShadows, [solid(white)]),
  ]
}
