import * as doom from "@airdesign/doom"
import { useMemo } from "react"

export function useSlideIds(view: doom.Doom): readonly doom.NodeId[] {
  const listed = useMemo(() => doom.slidesOf(view).map((each) => each.id), [view])
  const order = listed.join(" ")
  return useMemo(() => listed, [order])
}
