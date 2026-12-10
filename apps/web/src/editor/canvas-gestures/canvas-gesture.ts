import * as doom from "@airdesign/doom"
import type { Lift } from "./canvas-carry"
import type { CropGrip } from "./crop-drag"
import type { CropTarget } from "./crop-handles"
import type { EndGrip } from "./line-end-drag"
import type { Selection } from "../deck-session/index"
import { geometryOf, type Placed, type Point, type SlideGeometry } from "@/editing/slide-geometry"
import type { Frame, Least } from "./transform-drag"
import type { TransformGrip } from "./transform-math"
import type { Turning } from "./turn-drag"

export type CanvasGesture =
  | Turning
  | { readonly kind: "pan"; readonly x: number; readonly y: number; readonly offset: Point }
  | {
      readonly kind: "move"
      readonly origin: Point
      readonly ids: readonly doom.NodeId[]
      view: doom.Doom
      geometry: SlideGeometry
      readonly alone: Selection | null
      readonly selected: Selection
      copies: doom.Copies | null
      copying: boolean
      moved: boolean
      lifted: { readonly copies: doom.Copies | null; readonly lift: Lift | null } | null
      over: doom.NodeId | null | undefined
    }
  | {
      readonly kind: "transform"
      readonly grip: TransformGrip
      readonly origin: Point
      readonly ids: readonly doom.NodeId[]
      view: doom.Doom
      geometry: SlideGeometry
      moved: boolean
      least?: Least
      frame?: Frame
    }
  | {
      readonly kind: "end"
      readonly grip: EndGrip
      readonly origin: Point
      readonly line: doom.NodeId
      view: doom.Doom
      geometry: SlideGeometry
      moved: boolean
    }
  | {
      readonly kind: "crop"
      readonly grip: CropGrip
      readonly origin: Point
      readonly target: CropTarget
      view: doom.Doom
      geometry: SlideGeometry
      moved: boolean
    }
  | {
      readonly kind: "draw"
      readonly origin: Point
      readonly chain: readonly Placed[] | null
      moved: boolean
    }
  | {
      readonly kind: "marquee"
      readonly origin: Point
      readonly base: readonly doom.NodeId[]
      readonly before: Selection
      readonly blank: boolean
      readonly geometry: SlideGeometry
      readonly view: doom.Doom
      shown: string | null
      moved: boolean
    }

export type Moving = Extract<CanvasGesture, { kind: "move" }>

export type GestureBase = { readonly view: doom.Doom; readonly geometry: SlideGeometry }

export function rebased(base: GestureBase, now: doom.Doom, slide: doom.NodeId, measure: doom.Measure): GestureBase {
  return base.view === now ? base : { view: now, geometry: geometryOf(doom.resolveSlide(now, slide, measure)) }
}

export function recopied(
  copies: doom.Copies | null,
  now: doom.Doom,
  ids: readonly doom.NodeId[],
  mint: () => doom.NodeId,
): doom.Copies | null {
  return copies === null ? null : doom.duplicateWrites(now, ids, (source) => copies.made.get(source) ?? mint())
}

export function rebase(
  gesture: Extract<CanvasGesture, { kind: "move" | "transform" | "end" | "crop" }>,
  now: doom.Doom,
  slide: doom.NodeId,
  measure: doom.Measure,
  mint: () => doom.NodeId,
): void {
  const next = rebased(gesture, now, slide, measure)
  if (next.view === gesture.view) return
  gesture.view = next.view
  gesture.geometry = next.geometry
  if (gesture.kind !== "move") return
  gesture.lifted = null
  gesture.copies = recopied(gesture.copies, next.view, gesture.ids, mint)
}
