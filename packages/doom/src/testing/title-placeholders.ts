import { orderKeyBetween, type NodeId, type Text, type Write } from "../model/index.js"
import type { Defaults, Placeholder, StartRules } from "../intents/index.js"

type Size = { readonly w: number; readonly h: number }
export type StartLayout = StartRules & {
  readonly middleShare: number
  readonly titleHighShare: number
  readonly subtitleHighShare: number
  readonly titleTopShare: number
  readonly titleOnlyHighShare: number
}
type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

const text = (chars: string, style: Text["style"], alignV: Text["alignV"], quiet = false): Text => ({
  chars,
  spans: quiet ? [{ end: chars.length, color: { var: "text2" } }] : [],
  paras: [{}],
  style,
  resize: quiet ? "fixed" : "height",
  alignV,
})

const placeholder = (
  node: NodeId,
  slide: NodeId,
  at: string,
  { name }: Placeholder,
  role: "title" | "subtitle",
  box: Box,
  value: Text,
): readonly Write[] => [
  { node, prop: "type", value: "shape" },
  { node, prop: "parent", value: { id: slide, at: at as never } },
  { node, prop: "name", value: name },
  { node, prop: "role", value: role },
  { node, prop: "box", value: { ...box, rotation: 0, flipH: false, flipV: false } },
  { node, prop: "text", value },
]

export function titleSlideWrites(
  slide: NodeId,
  mint: () => NodeId,
  size: Size,
  starts: StartLayout,
  { margin: x, gap }: Defaults,
): readonly Write[] {
  const w = size.w - 2 * x
  const bottom = Math.round(size.h * starts.middleShare)
  const high = Math.round(size.h * starts.titleHighShare)
  const first = orderKeyBetween(null, null)
  return [
    ...placeholder(
      mint(),
      slide,
      first,
      starts.title,
      "title",
      { x, y: bottom - high, w, h: high },
      text(starts.title.chars, "display", "bottom"),
    ),
    ...placeholder(
      mint(),
      slide,
      orderKeyBetween(first, null),
      starts.subtitle,
      "subtitle",
      { x, y: bottom + gap, w, h: Math.round(size.h * starts.subtitleHighShare) },
      text(starts.subtitle.chars, "body", "top", true),
    ),
  ]
}

export function titleOnlyWrites(
  slide: NodeId,
  mint: () => NodeId,
  size: Size,
  starts: StartLayout,
  { margin: x }: Defaults,
): readonly Write[] {
  const box = {
    x,
    y: Math.round(size.h * starts.titleTopShare),
    w: size.w - 2 * x,
    h: Math.round(size.h * starts.titleOnlyHighShare),
  }
  return placeholder(
    mint(),
    slide,
    orderKeyBetween(null, null),
    starts.title,
    "title",
    box,
    text(starts.title.chars, "title", "top"),
  )
}
