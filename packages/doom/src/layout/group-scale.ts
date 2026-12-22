import type { Box, Doom, End, LayoutBox, Node, NodeId, Point, Sizing, Write } from "../model/index.js"
import { fitShift, propOf, unfittedBox } from "../model/index.js"
import { isGroup } from "./layout-node.js"

export type Limits = Partial<Omit<Sizing, "w" | "h">>
type Hold = { readonly limits: Limits; readonly keepRatio: boolean; readonly anchor: Point }
export type Scaling = Omit<Hold, "limits">
type Size = { readonly w: number; readonly h: number }
type Laid = (id: NodeId) => LayoutBox | undefined

export const limitsOf = (node: Node | undefined): Limits => propOf(node, "sizing") ?? {}

export function turned(point: Point, degrees: number): Point {
  const radians = (degrees * Math.PI) / 180
  const cos = Math.cos(radians)
  const sin = Math.sin(radians)
  return { x: point.x * cos - point.y * sin, y: point.x * sin + point.y * cos }
}

export const heldSide = (size: number, least = 0, most = Infinity) => Math.max(Math.min(size, most), least, 0)

export function heldScale(scale: Point, size: Size, limits: Limits, keepRatio: boolean): Point {
  const bound = (limit: number | undefined, side: number, otherwise: number) =>
    limit === undefined || side <= 0 ? otherwise : limit / side
  const leastX = bound(limits.minW, size.w, 0)
  const leastY = bound(limits.minH, size.h, 0)
  const mostX = bound(limits.maxW, size.w, Infinity)
  const mostY = bound(limits.maxH, size.h, Infinity)
  if (!keepRatio) return { x: heldSide(scale.x, leastX, mostX), y: heldSide(scale.y, leastY, mostY) }
  const uniform = heldSide(scale.x, Math.max(leastX, leastY), Math.min(mostX, mostY))
  return { x: uniform, y: uniform }
}

export function heldBox(box: Size, rotation: number, center: Point, scale: Point, hold: Hold) {
  const kept = heldScale(scale, box, hold.limits, hold.keepRatio)
  const w = Math.max(Math.round(box.w * kept.x), 0)
  const h = Math.max(Math.round(box.h * kept.y), 0)
  const own = turned(hold.anchor, -rotation)
  const shift = turned({ x: (own.x * (box.w * scale.x - w)) / 2, y: (own.y * (box.h * scale.y - h)) / 2 }, rotation)
  return { x: Math.round(center.x + shift.x - w / 2), y: Math.round(center.y + shift.y - h / 2), w, h }
}

const scaledEnd = (end: End, across: number, down: number): End =>
  "node" in end ? end : { x: Math.round(end.x * across), y: Math.round(end.y * down) }

function scaledChildren(
  doom: Doom,
  laid: Laid,
  id: NodeId,
  across: number,
  down: number,
  scaling: Scaling,
): readonly Write[] {
  return (doom.children.get(id) ?? []).flatMap((child): Write[] => {
    const node = doom.nodes.get(child)
    const placed = laid(child)
    if (node === undefined || placed === undefined) return []
    const line = propOf(node, "geometry")
    if (line?.kind === "line")
      return [
        {
          node: child,
          prop: "geometry",
          value: { ...line, start: scaledEnd(line.start, across, down), end: scaledEnd(line.end, across, down) },
        },
      ]
    const stored = propOf(node, "box") ?? unfittedBox(placed)
    const sideways = Math.abs(stored.rotation % 180) === 90
    const widthScale = sideways ? down : across
    const heightScale = sideways ? across : down
    const center = { x: (stored.x + stored.w / 2) * across, y: (stored.y + stored.h / 2) * down }
    const own = limitsOf(node)
    const limits = { ...own, minW: own.minW ?? 1, minH: own.minH ?? 1 }
    const box = {
      ...stored,
      ...heldBox(stored, stored.rotation, center, { x: widthScale, y: heightScale }, { ...scaling, limits }),
    }
    return [
      { node: child, prop: "box", value: box },
      ...(isGroup(node)
        ? scaledChildren(doom, laid, child, widthScale, heightScale, {
            ...scaling,
            anchor: turned(scaling.anchor, -stored.rotation),
          })
        : []),
    ]
  })
}

export function groupWrites(
  doom: Doom,
  laid: Laid,
  node: Node,
  to: Size & { readonly center: Point; readonly rotation: number },
  scaling: Scaling,
): readonly Write[] {
  const placed = laid(node.id)
  if (placed === undefined) return []
  const { rotation } = to
  const w = Math.max(1, Math.round(to.w))
  const h = Math.max(1, Math.round(to.h))
  const across = w / (placed.w || 1)
  const down = h / (placed.h || 1)
  const scaled = ({ x, y }: Point) => ({ x: x * across, y: y * down })
  const { fit } = placed
  const shift = fitShift(
    { w, h, rotation },
    fit === undefined ? undefined : { origin: scaled(fit.origin), pivot: scaled(fit.pivot) },
  )
  const box: Box = {
    ...(propOf(node, "box") ?? unfittedBox(placed)),
    x: Math.round(to.center.x - w / 2 - shift.x),
    y: Math.round(to.center.y - h / 2 - shift.y),
    w,
    h,
    rotation,
  }
  const resized = w !== Math.round(placed.w) || h !== Math.round(placed.h)
  return [
    { node: node.id, prop: "box", value: box },
    ...(resized ? scaledChildren(doom, laid, node.id, across, down, scaling) : []),
  ]
}
