import type { Doom, NodeId } from "@airdesign/doom"
import { useCallback, useMemo, useState } from "react"
import type { AiraTarget } from "@/aira/aira-target"
import { sameIds, useDoomSlice, type LiveView } from "@/lib/doom-slice"
import { hasSlideContent, resolveAiraTarget } from "./aira-target"
import { useChangedState } from "./use-changed-state"

const sameSlides = sameIds<NodeId>

const sameTarget = (held: AiraTarget | undefined, next: AiraTarget | undefined) =>
  held === next ||
  (held !== undefined &&
    next !== undefined &&
    held.label === next.label &&
    sameIds(held.slides, next.slides) &&
    sameIds(held.layers, next.layers))

export function useAiraTarget({
  client,
  slides,
  slide,
  grid,
  layers,
}: {
  client: LiveView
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
  const [working, setWorking] = useChangedState(false)
  const [on, setOn] = useChangedState<AiraTarget | undefined>(undefined)
  const onWorking = useCallback(
    (now: boolean, asked?: AiraTarget) => {
      setWorking(now)
      setOn(asked)
    },
    [setWorking, setOn],
  )
  const targetSlides = useMemo(
    () =>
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
              : [pickedSlide],
    [layers.length, slide, grid, gridPicks, stripPicks, pickedSlide],
  )
  const targetOf = useCallback(
    (view: Doom) => resolveAiraTarget(view, slides, targetSlides, layers),
    [slides, targetSlides, layers],
  )
  const target = useDoomSlice(client, targetOf, sameTarget)
  const contentOf = useCallback((view: Doom) => hasSlideContent(view, slides), [slides])
  const hasSlides = useDoomSlice(client, contentOf)
  return {
    target,
    hasSlides,
    working,
    on,
    onWorking,
    pickSlide,
    onGridPicks: reportGridPicks,
    onStripPicks: reportStripPicks,
  }
}
