import { DoomCanvas, type CanvasProps } from "./canvas"
import type { CanvasCard } from "../canvas-gestures/index"

export function GridLiveCanvas(
  props: Omit<
    CanvasProps,
    "zoom" | "room" | "viewport" | "edges" | "slideNumber" | "toolbarHost" | "notice" | "onZoom"
  > & {
    readonly card: CanvasCard
  },
) {
  return (
    <DoomCanvas
      {...props}
      zoom={1}
      room={{ w: 1, h: 1 }}
      viewport={null}
      edges={{ head: 0, overlay: 0 }}
      slideNumber={0}
      toolbarHost={null}
      notice={null}
      onZoom={() => undefined}
    />
  )
}
