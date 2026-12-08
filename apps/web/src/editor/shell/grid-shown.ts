import { useCallback, useState } from "react"
import type { GridShownZoom } from "../grid/index"

export function useGridShown() {
  const [shown, setShown] = useState<GridShownZoom>({ percent: 25, fit: true, selection: false })
  const onShown = useCallback(
    (next: GridShownZoom) =>
      setShown((held) =>
        held.percent === next.percent && held.fit === next.fit && held.selection === next.selection ? held : next,
      ),
    [],
  )
  return [shown, onShown] as const
}
