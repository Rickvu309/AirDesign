import * as doom from "@airdesign/doom"
import type { CropGrip } from "./crop-drag"
import type { EndGrip } from "./line-end-drag"
import type { TransformGrip } from "./transform-math"

export function inEditor(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest("[data-text-editor]") !== null
}

export function holdsPicture(view: doom.Doom, id: doom.NodeId): boolean {
  const node = view.nodes.get(id)
  return (
    doom.propOf(node, "geometry")?.kind !== "icon" &&
    (doom.propOf(node, "fills") ?? []).some((paint) => paint.kind === "image" && paint.visible !== false)
  )
}

export function gripOf(target: EventTarget | null): TransformGrip | EndGrip | CropGrip | null {
  const found = target instanceof Element ? target.closest("[data-grip]")?.getAttribute("data-grip") : null
  return found === null || found === undefined ? null : (found as TransformGrip | EndGrip | CropGrip)
}
