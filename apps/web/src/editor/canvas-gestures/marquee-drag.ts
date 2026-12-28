import * as doom from "@airdesign/doom"
import { marqueeSelection, type Rect, type Selection } from "../deck-session/index"
import type { CanvasGesture } from "./canvas-gesture"

export function updateMarquee(
  gesture: Extract<CanvasGesture, { kind: "marquee" }>,
  rect: Rect,
  deep: boolean,
  onSelection: (next: Selection) => void,
): void {
  const inside =
    gesture.before.inside !== null && gesture.geometry.byId.has(gesture.before.inside) ? gesture.before.inside : null
  const hits = marqueeSelection(gesture.geometry, rect, {
    deep,
    locked: (id) => doom.lockedIn(gesture.view, id),
    inside,
  })
  const ids = [...new Set([...gesture.base, ...hits])]
  const shown = ids.join(" ")
  if (shown === gesture.shown) return
  gesture.shown = shown
  onSelection({ ids, inside: ids.length === 0 ? null : inside })
}
