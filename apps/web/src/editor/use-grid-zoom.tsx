import { useCallback, useRef } from "react"
import { zoomRanges } from "@/editing/canvas-zoom"
import type { GridCommands } from "./grid/index"
import { useGridShown, ZoomMenu } from "./shell/index"

export function useGridZoom() {
  const [shown, onShown] = useGridShown()
  const commands = useRef<GridCommands | null>(null)
  const onCommands = useCallback((next: GridCommands | null) => {
    commands.current = next
  }, [])
  const menu = (
    <ZoomMenu
      range={zoomRanges.grid}
      zoom={shown.fit ? "fit" : shown.percent}
      percent={shown.percent}
      onZoom={(next) => commands.current?.zoomTo(next)}
      {...(shown.selection ? { onSelection: () => commands.current?.zoomSelection() } : {})}
    />
  )
  return { menu, onShown, onCommands }
}
