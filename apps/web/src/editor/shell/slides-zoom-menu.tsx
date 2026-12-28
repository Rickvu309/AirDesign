import type { RefObject } from "react"
import type { CanvasCommands } from "./canvas-commands"
import { Roomed } from "./canvas-roomed"
import type { Size, Zoom } from "../canvas-gestures/index"
import type { CanvasRoom } from "./use-canvas-room"
import { ZoomMenu } from "./zoom-menu"

export function SlidesZoomMenu({
  canvas,
  zoom,
  size,
  selected,
  commands,
}: {
  readonly canvas: CanvasRoom
  readonly zoom: Zoom
  readonly size: Size
  readonly selected: boolean
  readonly commands: RefObject<CanvasCommands>
}) {
  return (
    <Roomed canvas={canvas} zoom={zoom} size={size}>
      {({ percent }) => (
        <ZoomMenu
          zoom={zoom === "fit" ? "fit" : percent}
          percent={percent}
          onZoom={(next) => commands.current.zoomTo(next === "fit" ? "fit" : next / 100)}
          {...(selected ? { onSelection: () => commands.current.zoomSelection?.() } : {})}
        />
      )}
    </Roomed>
  )
}
