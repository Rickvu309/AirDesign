import * as doom from "@airdesign/doom"
import { sameIds, useDoomSlice, type LiveView } from "@/lib/doom-slice"

const slideIdsOf = (view: doom.Doom) => doom.slidesOf(view).map((each) => each.id)

export function useSlideIds(client: LiveView): readonly doom.NodeId[] {
  return useDoomSlice(client, slideIdsOf, sameIds)
}
