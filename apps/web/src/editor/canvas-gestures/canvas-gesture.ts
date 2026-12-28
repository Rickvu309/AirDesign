import * as doom from "@airdesign/doom"
import type { Lift } from "./canvas-carry"
import type { CropGrip } from "./crop-drag"
import type { CropTarget } from "./crop-handles"
import type { EndGrip } from "./line-end-drag"
import type { Selection } from "../deck-session/index"
import { geometryOf, type Placed, type Point, type SlideGeometry } from "@/editing/slide-geometry"
import type { Frame, Least } from "./transform-drag"
import type { TransformGrip } from "./transform-math"
import { shiftedEnd } from "./move-writes"
import type { Turning } from "./turn-drag"

export type CanvasGesture =
  | Turning
  | { readonly kind: "pan"; readonly x: number; readonly y: number; readonly offset: Point }
  | {
      readonly kind: "move"
      readonly origin: Point
      readonly ids: readonly doom.NodeId[]
      view: doom.Doom
      under?: doom.Doom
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

export type GestureBase = { readonly view: doom.Doom; readonly geometry: SlideGeometry; readonly under?: doom.Doom }

const author: doom.Author = { kind: "person", id: "held" }

function lineOf(node: doom.Node) {
  const geometry = doom.propOf(node, "geometry")
  return geometry?.kind === "line" ? geometry : undefined
}

function heldLine(id: doom.NodeId, was: doom.Node, is: doom.Node): readonly doom.Write[] {
  const [from, line] = [lineOf(was), lineOf(is)]
  if (from === undefined || line === undefined) return []
  const pairs = [[from.start, line.start] as const, [from.end, line.end] as const]
  const by = pairs.flatMap(([a, b]) => ("node" in a || "node" in b ? [] : [{ x: a.x - b.x, y: a.y - b.y }]))[0]
  if (by === undefined || (by.x === 0 && by.y === 0)) return []
  const value = { ...line, start: shiftedEnd(line.start, by), end: shiftedEnd(line.end, by) }
  return [{ node: id, prop: "geometry", value }]
}

function heldBox(id: doom.NodeId, was: doom.Node, is: doom.Node): readonly doom.Write[] {
  const [from, box] = [doom.propOf(was, "box"), doom.propOf(is, "box")]
  if (from === undefined || box === undefined || (from.x === box.x && from.y === box.y)) return []
  return [{ node: id, prop: "box", value: { ...box, x: from.x, y: from.y } }]
}

function heldIn(now: doom.Doom, pressed: doom.Doom, ids: readonly doom.NodeId[]): doom.Doom {
  const writes = ids.flatMap((id): readonly doom.Write[] => {
    const [was, is] = [pressed.nodes.get(id), now.nodes.get(id)]
    if (!doom.isLive(was) || !doom.isLive(is) || doom.parentOf(was)?.id !== doom.parentOf(is)?.id) return []
    return lineOf(is) === undefined ? heldBox(id, was, is) : heldLine(id, was, is)
  })
  return writes.length === 0 ? now : doom.viewOf(now, [{ once: "held", author, writes }])
}

export function rebased<Base extends GestureBase>(
  base: Base,
  now: doom.Doom,
  slide: doom.NodeId,
  measure: doom.Measure,
  held: readonly doom.NodeId[] = [],
): Base | Required<GestureBase> {
  if ((base.under ?? base.view) === now) return base
  const view = heldIn(now, base.view, held)
  const geometry = geometryOf(doom.resolveSlide(view, slide, measure))
  return { view, under: now, geometry: base.geometry.again?.(geometry) ?? geometry }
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
  const next: GestureBase = rebased(gesture, now, slide, measure, gesture.kind === "move" ? gesture.ids : [])
  if (next === gesture) return
  gesture.view = next.view
  gesture.geometry = next.geometry
  if (gesture.kind !== "move") return
  gesture.under = now
  gesture.lifted = null
  gesture.copies = recopied(gesture.copies, next.view, gesture.ids, mint)
}
