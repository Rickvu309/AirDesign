import type { ReactNode } from "react"
import { notesWidth, slideRoom, type SlideSize } from "@/editing/canvas-zoom"
import { percentOf, scaleOf, type Size, type Zoom } from "./canvas-gestures/canvas-view"
import type { CanvasMeasured, CanvasRoom } from "./use-canvas-room"
import { useWatchedValue } from "./watched"

export type RoomView = {
  readonly measured: CanvasMeasured
  readonly room: SlideSize
  readonly fit: Size
  readonly scale: number
  readonly percent: number
  readonly notes: number
}

export function Roomed({
  canvas,
  zoom,
  size,
  children,
}: {
  readonly canvas: CanvasRoom
  readonly zoom: Zoom
  readonly size: Size
  readonly children: (view: RoomView) => ReactNode
}) {
  const measured = useWatchedValue(canvas)
  const room = measured.room ?? slideRoom(800)
  const fit = { w: room.width, h: room.height }
  const scale = scaleOf(zoom, fit, size)
  const notes = notesWidth(room, { width: size.w * scale, height: size.h * scale })
  return children({ measured, room, fit, scale, percent: percentOf(scale), notes })
}
