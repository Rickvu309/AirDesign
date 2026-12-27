import type { Zoom } from "../canvas-gestures/index"
import type { TextFormat } from "../text/index"

export type CanvasCommands = {
  zoomTo: (zoom: Zoom) => void
  zoomSelection: (() => void) | null
  linkWords: (link: string | null) => void
  formatText: (format: TextFormat) => void
}

export function idleCommands(zoomTo: (zoom: Zoom) => void): CanvasCommands {
  return {
    zoomTo,
    zoomSelection: null,
    linkWords: () => undefined,
    formatText: () => undefined,
  }
}
