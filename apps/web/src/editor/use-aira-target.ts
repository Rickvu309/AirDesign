import type { Doom, NodeId } from "@airdesign/doom"
import { useCallback, useMemo, useState } from "react"
import { hasSlideContent, resolveAiraTarget } from "./aira-target"

function sameSlides(left: readonly NodeId[], right: readonly NodeId[]): boolean {
  return left.length === right.length && left.every((id, index) => id === right[index])
}

export function useAiraTarget({
  view,
  slides,
  slide,
  grid,
  layers,
}: {
  view: Doom
  slides: readonly NodeId[]
  slide: NodeId | undefined
  grid: boolean
  layers: readonly NodeId[]
}) {
  const [pickedSlide, pickSlide] = useState<NodeId>()
  const [stripPicks, setStripPicks] = useState<readonly NodeId[]>([])
  const [gridPicks, setGridPicks] = useState<readonly NodeId[]>([])
  const reportStripPicks = useCallback(
    (indices: readonly number[]) => {
      const ids = indices.length <= 1 ? [] : indices.flatMap((index) => slides[index] ?? [])
      setStripPicks((held) => (sameSlides(held, ids) ? held : ids))
    },
    [slides],
  )
  const reportGridPicks = useCallback((ids: readonly NodeId[]) => {
    setGridPicks((held) => (sameSlides(held, ids) ? held : ids))
  }, [])
  const target = useMemo(() => {
    const targetSlides =
      layers.length > 0
        ? slide === undefined
          ? []
          : [slide]
        : grid
          ? gridPicks
          : stripPicks.length > 0
            ? stripPicks
            : pickedSlide === undefined
              ? []
              : [pickedSlide]
    return resolveAiraTarget(view, slides, targetSlides, layers)
  }, [view, slides, layers, slide, grid, gridPicks, stripPicks, pickedSlide])
  const hasSlides = useMemo(() => hasSlideContent(view, slides), [view, slides])
  return { target, hasSlides, pickSlide, onGridPicks: reportGridPicks, onStripPicks: reportStripPicks }
}
