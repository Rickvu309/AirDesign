import * as doom from "@airdesign/doom"
import { apply, invert, type Point, type SlideGeometry } from "@/editing/slide-geometry"
import type { Member } from "./selection-frame"

export type FrameBox = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

export const isLine = (view: doom.Doom, id: doom.NodeId) => doom.propOf(view.nodes.get(id), "geometry")?.kind === "line"

function mappedLineWrites(
  view: doom.Doom,
  geometry: SlideGeometry,
  member: Member,
  mapPoint: (point: Point) => Point,
): readonly doom.Write[] {
  const node = view.nodes.get(member.id)
  const line = doom.propOf(node, "geometry")
  const placed = geometry.byId.get(member.id)
  if (line?.kind !== "line" || placed === undefined) return []
  if ("node" in line.start && "node" in line.end) return []
  const parent = placed.parent === null ? undefined : geometry.byId.get(placed.parent)
  const mapEnd = (end: doom.End): doom.End => {
    if ("node" in end) return end
    const slide = parent === undefined ? end : apply(parent.content, end)
    const moved = mapPoint(slide)
    const local = parent === undefined ? moved : apply(invert(parent.content), moved)
    return { x: Math.round(local.x), y: Math.round(local.y) }
  }
  return [{ node: member.id, prop: "geometry", value: { ...line, start: mapEnd(line.start), end: mapEnd(line.end) } }]
}

export function lineRotateWrites(
  view: doom.Doom,
  geometry: SlideGeometry,
  member: Member,
  middle: Point,
  turn: number,
): readonly doom.Write[] {
  const radians = (turn * Math.PI) / 180
  const cos = Math.cos(radians)
  const sin = Math.sin(radians)
  return mappedLineWrites(view, geometry, member, (point) => {
    const rel = { x: point.x - middle.x, y: point.y - middle.y }
    return { x: middle.x + rel.x * cos - rel.y * sin, y: middle.y + rel.x * sin + rel.y * cos }
  })
}

export function lineScaleWrites(
  view: doom.Doom,
  geometry: SlideGeometry,
  member: Member,
  frame: { readonly from: FrameBox; readonly to: FrameBox } | undefined,
): readonly doom.Write[] {
  const scaleX = frame !== undefined && frame.from.w > 0 ? frame.to.w / frame.from.w : 1
  const scaleY = frame !== undefined && frame.from.h > 0 ? frame.to.h / frame.from.h : 1
  return mappedLineWrites(view, geometry, member, (point) =>
    frame === undefined
      ? point
      : { x: frame.to.x + (point.x - frame.from.x) * scaleX, y: frame.to.y + (point.y - frame.from.y) * scaleY },
  )
}
