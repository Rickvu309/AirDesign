import { gestureFor } from "@/lib/gestures"

export type SlideSize = { readonly width: number; readonly height: number }

export type Zoom = "fit" | number

export const zoomPresets = [50, 100, 200] as const

const zoomStops = [10, 25, 50, 75, 100, 150, 200, 300, 400] as const

export const zoomRanges = {
  slides: { least: 10, most: 400 },
  grid: { least: 1, most: 400 },
} as const

export type ZoomRange = { readonly least: number; readonly most: number }

export function boundedZoom(percent: number, range: ZoomRange = zoomRanges.slides): number {
  return Math.min(range.most, Math.max(range.least, percent))
}

export function slideRoom(width: number): SlideSize {
  return { width, height: (width * 3) / 4 }
}

export const canvasInset = { side: 31, gap: 40 } as const

export type CanvasEdges = { readonly head: number; readonly overlay: number }

export function canvasRoom(canvas: SlideSize, { head, overlay }: CanvasEdges): SlideSize {
  return {
    width: Math.max(0, canvas.width - 2 * canvasInset.side),
    height: Math.max(0, canvas.height - head - overlay - 2 * canvasInset.gap),
  }
}

export function slideTop({ height, head, overlay, slide }: CanvasEdges & { height: number; slide: number }): number {
  return head + Math.max(canvasInset.gap, (height - head - overlay - slide) / 2)
}

export function fitWidth(room: SlideSize, slide: SlideSize): number {
  if (slide.width <= 0 || slide.height <= 0) return room.width
  return Math.floor(Math.min(room.width, (room.height * slide.width) / slide.height))
}

export function notesWidth(room: SlideSize, painted: SlideSize): number {
  return Math.min(room.width, Math.max(painted.width, fitWidth(room, painted), room.height))
}

export type ZoomKey = "in" | "out" | "fit" | "selection" | "actual"

export function zoomKey(event: {
  readonly key: string
  readonly code?: string
  readonly metaKey: boolean
  readonly ctrlKey: boolean
  readonly altKey: boolean
  readonly shiftKey: boolean
  readonly field: boolean
}): ZoomKey | null {
  if (event.field) return null
  const gesture = gestureFor(event, "editor")
  if (gesture === "zoom-in") return "in"
  if (gesture === "zoom-out") return "out"
  if (gesture === "zoom-selection") return "selection"
  if (gesture === "zoom-actual") return "actual"
  return gesture === "zoom-fit" ? "fit" : null
}

export function steppedZoom(direction: "in" | "out", percent: number, range: ZoomRange = zoomRanges.slides): number {
  const stops = [...(range.least < zoomStops[0] ? [range.least, 5] : []), ...zoomStops]
  if (direction === "in") return stops.find((stop) => stop > percent) ?? range.most
  return [...stops].reverse().find((stop) => stop < percent) ?? range.least
}

export function typedZoom(text: string, range: ZoomRange = zoomRanges.slides): number | null {
  const match = /^\s*(\d+(?:\.\d+)?)\s*%?\s*$/.exec(text)
  if (match === null) return null
  const percent = Math.round(Number(match[1]))
  return boundedZoom(percent, range)
}
