import { counts } from "../../tree/index.js"

export const windowStyles = ["notice", "title"] as const
export type WindowStyle = (typeof windowStyles)[number]
const hues = ["top", "bottom", "edge", "glow", "words", "header", "accent", "mark", "markInk"] as const
export type Hue = (typeof hues)[number]

export const windowLookNames = [
  "notch",
  "inset",
  "edge",
  "inner",
  "innerOpacity",
  "faceOpacity",
  "sheenOpacity",
  "gem",
  "noticeGlow",
  "noticeGlowOpacity",
  "titleGlow",
  "titleGlowOpacity",
  "titleSpread",
  "padX",
  "titlePadX",
  "padTop",
  "padBottom",
  "headerGap",
  "rule",
  "ruleReach",
  "ruleOpacity",
  "control",
  "controlGap",
  "controlTop",
  "controlRight",
  "controlWidth",
  "markRadius",
  "markGap",
  "markBar",
  "markRise",
  "markDrop",
  "markDot",
  "markDotAt",
  "leading",
  "headerLeading",
] as const
export type WindowLook = Readonly<Record<(typeof windowLookNames)[number], number>>

export const windowFacts = counts({ mostLines: 4, mostCharacters: 160, balanceRounds: 12, places: 1000 })

type Point = readonly [number, number]
export type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
export type Piece = {
  readonly name: string
  readonly d: string
  readonly bounds: Box
  readonly fill?: Hue
  readonly stroke?: Hue
  readonly width?: number
  readonly opacity?: number
}

const number = (value: number) => String(Math.round(value * windowFacts.places) / windowFacts.places)

const unit = (box: Box, [x, y]: Point) => `${number((x - box.x) / box.w)} ${number((y - box.y) / box.h)}`

const boundsOf = (points: readonly Point[]): Box => {
  const xs = points.map(([x]) => x)
  const ys = points.map(([, y]) => y)
  const [x, y] = [Math.min(...xs), Math.min(...ys)]
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}

const shapeOf = (rings: readonly (readonly Point[])[], bounds = boundsOf(rings.flat())) => ({
  bounds,
  d: rings.map((ring) => `M${ring.map((point) => unit(bounds, point)).join("L")}Z`).join(""),
})

const notched = ({ x, y, w, h }: Box, cut: number): readonly Point[] => [
  [x + cut, y],
  [x + w - cut, y],
  [x + w, y + cut],
  [x + w, y + h - cut],
  [x + w - cut, y + h],
  [x + cut, y + h],
  [x, y + h - cut],
  [x, y + cut],
]

const gem = ([cx, cy]: Point, r: number): readonly Point[] => [
  [cx, cy - r],
  [cx + r, cy],
  [cx, cy + r],
  [cx - r, cy],
]

const bar = (x0: number, y0: number, x1: number, y1: number): readonly Point[] => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
]

export function framePieces(style: WindowStyle, w: number, h: number, s: WindowLook): readonly Piece[] {
  const half = s.notch / 2
  const row = (y: number): readonly (readonly Point[])[] => [gem([half, y], s.gem), gem([w - half, y], s.gem)]
  const rail = (y: number) => bar(s.inset + s.notch, y - s.inner / 2, w - s.inset - s.notch, y + s.inner / 2)
  return [
    ...(style === "notice"
      ? [
          { name: "Top rail", ...shapeOf([rail(s.inset)]), fill: "edge" as const, opacity: s.innerOpacity },
          { name: "Bottom rail", ...shapeOf([rail(h - s.inset)]), fill: "edge" as const, opacity: s.innerOpacity },
        ]
      : []),
    { name: "Top gems", ...shapeOf(row(half)), fill: "edge" },
    { name: "Bottom gems", ...shapeOf(row(h - half)), fill: "edge" },
  ]
}

export const outlineOf = (w: number, h: number, s: WindowLook) => shapeOf([notched({ x: 0, y: 0, w, h }, s.notch)])

export function sheenPieces(w: number, y: number, s: WindowLook): readonly Piece[] {
  const top = s.inset + s.inner
  return [{ name: "Sheen", ...shapeOf([bar(s.notch, top, w - s.notch, y)]), fill: "top", opacity: s.sheenOpacity }]
}

export function controlPieces(w: number, s: WindowLook): readonly Piece[] {
  const right = w - s.controlRight
  const top = s.controlTop
  const close = gem([right - s.control / 2, top + s.control / 2], s.control / 2)
  const dashEnd = right - s.control - s.controlGap
  const middle = top + s.control / 2
  return [
    {
      name: "Minimise",
      ...shapeOf([bar(dashEnd - s.control, middle - s.controlWidth / 2, dashEnd, middle + s.controlWidth / 2)]),
      fill: "edge",
    },
    { name: "Close", ...shapeOf([close]), stroke: "edge", width: s.controlWidth },
  ]
}

export function markPieces(cx: number, cy: number, size: number, s: WindowLook): readonly Piece[] {
  const r = size * s.markRadius
  const half = (size * s.markBar) / 2
  const stem = bar(cx - half, cy - size * s.markRise, cx + half, cy + size * s.markDrop)
  const spot = gem([cx, cy + size * s.markDotAt], size * s.markDot)
  return [
    {
      name: "Mark",
      bounds: { x: cx - r, y: cy - r, w: 2 * r, h: 2 * r },
      d: "M0 .5A.5 .5 0 1 1 1 .5A.5 .5 0 1 1 0 .5Z",
      fill: "mark",
    },
    { name: "Mark sign", ...shapeOf([stem, spot]), fill: "markInk" },
  ]
}

export function rulePieces(w: number, y: number, s: WindowLook): readonly Piece[] {
  const reach = w * s.ruleReach
  return [
    {
      name: "Rule",
      ...shapeOf([bar(w / 2 - reach, y - s.rule / 2, w / 2 + reach, y + s.rule / 2)]),
      fill: "edge",
      opacity: s.ruleOpacity,
    },
    { name: "Rule gem", ...shapeOf([gem([w / 2, y], s.gem)]), fill: "edge" },
  ]
}

export const paintOf = (style: WindowStyle, hue: Hue) => `{color.window.${style}.${hue}}` as const

export const glowOf = (style: WindowStyle, s: WindowLook) =>
  style === "notice"
    ? { blur: s.noticeGlow, opacity: s.noticeGlowOpacity, spread: 0 }
    : { blur: s.titleGlow, opacity: s.titleGlowOpacity, spread: s.titleSpread }
