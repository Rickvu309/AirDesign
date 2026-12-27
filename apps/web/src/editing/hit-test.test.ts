import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { createCanvas, Path2D as NapiPath2D } from "@napi-rs/canvas"
import { describe, expect, it } from "vitest"
import { hitChain } from "./hit-test"
import { geometryOf } from "./slide-geometry"

;(globalThis as unknown as Record<string, unknown>).Path2D = NapiPath2D
if (typeof HTMLCanvasElement !== "undefined") {
  HTMLCanvasElement.prototype.getContext = (() => createCanvas(1, 1).getContext("2d")) as never
}

const spot = (x: number, y: number, w: number, h: number, rotation = 0) => ({
  x,
  y,
  w,
  h,
  rotation,
  flipH: false,
  flipV: false,
})

const fill = [{ kind: "solid", color: { var: "accent1" } }] as const
const stroke = [{ kind: "solid", color: { var: "text" } }] as const

function build(children: readonly doom.TreeNode[]) {
  const grown = doom.doomFromTree({ theme: testTheme, slides: [{ children }] })
  const resolved = doom.resolveSlide(grown.doom, grown.slides[0]!, doom.measureWith({}))
  return { ...grown, geometry: geometryOf(resolved) }
}

describe("hitChain broad-phase AABB culling", () => {
  it("skips non-overlapping nodes before calling skip(), while hitting overlapping shapes", () => {
    const built = build([
      { type: "shape", name: "left", props: { box: spot(40, 40, 100, 100), fills: fill } as never },
      { type: "shape", name: "right", props: { box: spot(400, 400, 100, 100), fills: fill } as never },
    ])
    const checked: doom.NodeId[] = []
    const skip = (id: doom.NodeId) => {
      checked.push(id)
      return false
    }
    expect(hitChain(built.geometry.roots, { x: 900, y: 900 }, 4.5, skip)).toBeNull()
    expect(checked).toEqual([])
    const hit = hitChain(built.geometry.roots, { x: 90, y: 90 }, 4.5, skip)
    expect(hit?.map((each) => each.id)).toEqual([built.ids.left])
    expect(checked).toEqual([built.ids.left])
  })

  it("preserves exact hit-test semantics for rotated shapes, horizontal lines, presets with overhanging tails, and stroked paths", () => {
    const built = build([
      { type: "shape", name: "tilted", props: { box: spot(100, 100, 120, 40, 45), fills: fill } as never },
      {
        type: "shape",
        name: "line",
        props: {
          box: spot(0, 0, 1920, 1080),
          geometry: {
            kind: "line",
            start: { x: 500, y: 200 },
            end: { x: 700, y: 200 },
            route: "straight",
            arrows: ["none", "none"],
          },
          strokes: stroke,
        } as never,
      },
      {
        type: "shape",
        name: "callout",
        props: {
          box: spot(800, 100, 120, 80),
          geometry: { kind: "preset", name: "wedgeRectCallout", adjust: [] },
          fills: fill,
        } as never,
      },
      {
        type: "shape",
        name: "path",
        props: {
          box: spot(100, 400, 100, 100),
          geometry: { kind: "path", d: "M 0 0 L 1 0 L 1 1 L 0 1 Z" },
          strokes: stroke,
        } as never,
      },
    ])
    const tiltedHit = hitChain(built.geometry.roots, { x: 160, y: 120 }, 4.5)
    expect(tiltedHit?.at(-1)?.id).toBe(built.ids.tilted)
    expect(hitChain(built.geometry.roots, { x: 105, y: 105 }, 4.5)).toBeNull()

    const lineHit = hitChain(built.geometry.roots, { x: 600, y: 203 }, 4.5)
    expect(lineHit?.at(-1)?.id).toBe(built.ids.line)
    expect(hitChain(built.geometry.roots, { x: 600, y: 220 }, 4.5)).toBeNull()

    const tailHit = hitChain(built.geometry.roots, { x: 836, y: 185 }, 4.5)
    expect(tailHit?.at(-1)?.id).toBe(built.ids.callout)

    if (typeof document !== "undefined") {
      const pathStrokeHit = hitChain(built.geometry.roots, { x: 98, y: 450 }, 4.5)
      expect(pathStrokeHit?.at(-1)?.id).toBe(built.ids.path)
    }
  })

  it("handles clipped and unclipped groups with children outside parent bounds", () => {
    const built = build([
      {
        type: "frame",
        name: "clipped",
        props: { box: spot(50, 50, 100, 100), clip: true } as never,
        children: [
          { type: "shape", name: "clippedChild", props: { box: spot(120, 20, 80, 60), fills: fill } as never },
        ],
      },
      {
        type: "frame",
        name: "unclipped",
        props: { box: spot(400, 50, 100, 100), clip: false } as never,
        children: [
          { type: "shape", name: "unclippedChild", props: { box: spot(120, 20, 80, 60), fills: fill } as never },
        ],
      },
    ])
    const checkedClipped: doom.NodeId[] = []
    expect(
      hitChain(built.geometry.roots, { x: 200, y: 100 }, 4.5, (id) => {
        checkedClipped.push(id)
        return false
      }),
    ).toBeNull()
    expect(checkedClipped).toEqual([])

    const unclippedHit = hitChain(built.geometry.roots, { x: 560, y: 100 }, 4.5)
    expect(unclippedHit?.map((each) => each.id)).toEqual([built.ids.unclipped, built.ids.unclippedChild])

    const checkedMiss: doom.NodeId[] = []
    expect(
      hitChain(built.geometry.roots, { x: 1200, y: 900 }, 4.5, (id) => {
        checkedMiss.push(id)
        return false
      }),
    ).toBeNull()
    expect(checkedMiss).toEqual([])
  })
})
