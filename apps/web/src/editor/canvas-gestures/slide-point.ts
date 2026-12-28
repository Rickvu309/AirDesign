import * as doom from "@airdesign/doom"
import type { RefObject } from "react"
import { hitChain } from "@/editing/hit-test"
import type { Placed, Point, SlideGeometry } from "@/editing/slide-geometry"

type SlideSurface = {
  readonly slideBox: RefObject<HTMLDivElement | null>
  readonly scale: number
  readonly size: { readonly w: number; readonly h: number }
  readonly pointAt?: (client: Point) => Point
}

type ClientSpot = { readonly clientX: number; readonly clientY: number }

export function screenScaleOf(surface: SlideSurface): number {
  if (surface.pointAt === undefined) return surface.scale
  const box = surface.slideBox.current?.getBoundingClientRect()
  if (box === undefined || surface.size.w <= 0 || box.width <= 0) return surface.scale
  return box.width / surface.size.w
}

export function slidePointOf(surface: SlideSurface, event: ClientSpot): Point {
  if (surface.pointAt !== undefined) return surface.pointAt({ x: event.clientX, y: event.clientY })
  const box = surface.slideBox.current?.getBoundingClientRect()
  return box === undefined
    ? { x: 0, y: 0 }
    : { x: (event.clientX - box.left) / surface.scale, y: (event.clientY - box.top) / surface.scale }
}

export function slideChainAt(
  surface: SlideSurface,
  event: ClientSpot,
  geometry: SlideGeometry,
  view: doom.Doom,
): readonly Placed[] | null {
  const box = surface.slideBox.current?.getBoundingClientRect()
  const scale =
    surface.pointAt === undefined || box === undefined || surface.size.w <= 0 || box.width <= 0
      ? surface.scale
      : box.width / surface.size.w
  const at =
    surface.pointAt !== undefined
      ? surface.pointAt({ x: event.clientX, y: event.clientY })
      : box === undefined
        ? { x: 0, y: 0 }
        : { x: (event.clientX - box.left) / scale, y: (event.clientY - box.top) / scale }
  return hitChain(geometry.roots, at, 4.5 / scale, (id) => doom.lockedIn(view, id))
}
