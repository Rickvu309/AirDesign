import fc from "fast-check"
import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { geometryOf } from "@/editing/slide-geometry"
import { grow, landed, paint, spot } from "./testing/doom-fixtures"
import { transformedBy, type TransformInput } from "./canvas-gestures/index"
import type { TransformGrip } from "./canvas-gestures/index"

const grips: readonly TransformGrip[] = [
  "top-left",
  "top-right",
  "bottom-left",
  "bottom-right",
  "top",
  "bottom",
  "left",
  "right",
  "rotate-top-left",
  "rotate-top-right",
  "rotate-bottom-left",
  "rotate-bottom-right",
]

const layer = fc.record({
  x: fc.integer({ min: 0, max: 1400 }),
  y: fc.integer({ min: 0, max: 800 }),
  w: fc.integer({ min: 20, max: 500 }),
  h: fc.integer({ min: 20, max: 300 }),
  rotation: fc.constantFrom(0, 15, 90, 200),
  flipH: fc.boolean(),
  flipV: fc.boolean(),
  radius: fc.constantFrom(0, 8, 24),
  words: fc.boolean(),
})

type Layer = typeof layer extends fc.Arbitrary<infer T> ? T : never

function opened(layers: readonly Layer[], grouped: boolean) {
  const shapes = layers.map((each, index) => ({
    type: "shape" as const,
    name: `l${String(index)}`,
    props: {
      box: { ...spot(each.x, each.y, each.w, each.h, each.rotation), flipH: each.flipH, flipV: each.flipV },
      fills: paint,
      radius: each.radius,
      strokes: paint,
      ...(each.words ? { text: doom.textFromMarkdown("Words", "body") } : {}),
    },
  }))
  if (!grouped) return grow(shapes)
  return grow([
    {
      type: "frame" as const,
      name: "group",
      props: { box: spot(100, 100, 1200, 700), sizing: { w: "fixed", h: "fixed" } },
      children: shapes.map((shape) => ({
        ...shape,
        props: { ...shape.props, box: { ...shape.props.box, x: shape.props.box.x % 1000, y: shape.props.box.y % 500 } },
      })),
    },
  ])
}

const untargeted = (node: doom.Node | undefined) => {
  if (node === undefined) return undefined
  const box = doom.propOf(node, "box")
  const text = doom.propOf(node, "text")
  const rest = Object.fromEntries(
    Object.entries(node).filter(([key]) => !["box", "sizing", "text", "rev"].includes(key)),
  )
  return {
    rest,
    flips: box === undefined ? null : [box.flipH, box.flipV],
    words: text === undefined ? null : { ...text, resize: null },
  }
}

function family(view: doom.Doom, id: doom.NodeId): readonly doom.NodeId[] {
  return [id, ...(view.children.get(id) ?? []).flatMap((child) => family(view, child))]
}

it("a resize or rotate writes only box, sizing and text resize on the layers it moves, and keeps every other prop", () => {
  fc.assert(
    fc.property(
      fc.array(layer, { minLength: 1, maxLength: 3 }),
      fc.boolean(),
      fc.constantFrom(...grips),
      fc.record({ x: fc.integer({ min: -400, max: 400 }), y: fc.integer({ min: -400, max: 400 }) }),
      fc.record({ keepRatio: fc.boolean(), fromCenter: fc.boolean(), snap: fc.boolean() }),
      fc.nat(7),
      (layers, grouped, grip, by, flags, pick) => {
        const built = opened(layers, grouped)
        const all = layers.map((_, index) => built.ids[`l${String(index)}`]!)
        const ids =
          grouped && pick % 2 === 0
            ? [built.ids.group!]
            : all.filter((_, index) => (pick >> index) % 2 === 0 || index === 0)
        const origin = { x: 600, y: 400 }
        const input: TransformInput = {
          view: built.view,
          geometry: built.geometry,
          ids,
          grip,
          origin,
          at: { x: origin.x + by.x, y: origin.y + by.y },
          snapAngle: false,
          scale: 1,
          size: { w: 1920, h: 1080 },
          ...flags,
        }
        const moved = transformedBy(input)
        const reach = new Set(ids.flatMap((id) => family(built.view, id)))
        for (const write of moved.writes) {
          expect(reach.has(write.node), JSON.stringify(write)).toBe(true)
          expect(["box", "sizing", "text"]).toContain(write.prop)
        }
        const after = landed(built.view, moved.writes)
        for (const id of [...built.view.nodes.keys()])
          expect(untargeted(after.nodes.get(id)), id).toEqual(untargeted(built.view.nodes.get(id)))
        if (grip.startsWith("rotate-") && ids.length === 1 && !grouped) {
          const was = built.geometry.byId.get(ids[0]!)!.node.box
          const now = geometryOf(doom.resolveSlide(after, built.slides[0]!, built.measure)).byId.get(ids[0]!)!.node.box
          expect([now.w, now.h]).toEqual([was.w, was.h])
        }
      },
    ),
    { numRuns: 300 },
  )
})

const resizeGrips = grips.filter((grip) => !grip.startsWith("rotate-"))

it("keeps a cropped picture's aspect on any resize but one that breaks the aspect", () => {
  const asset = "a".repeat(64)
  fc.assert(
    fc.property(
      layer,
      fc.record({
        x: fc.constantFrom(0, 0.1, 0.25),
        y: fc.constantFrom(0, 0.2),
        w: fc.constantFrom(0.5, 0.6, 0.75),
        h: fc.constantFrom(0.5, 0.75),
      }),
      fc.constantFrom(...resizeGrips),
      fc.record({ x: fc.integer({ min: -150, max: 400 }), y: fc.integer({ min: -150, max: 400 }) }),
      fc.record({ keepRatio: fc.boolean(), fromCenter: fc.boolean(), snap: fc.boolean(), breakAspect: fc.boolean() }),
      (each, crop, grip, by, flags) => {
        const box = { ...spot(each.x, each.y, each.w, each.h, each.rotation), flipH: each.flipH, flipV: each.flipV }
        const built = grow([
          { type: "shape", name: "photo", props: { box, fills: [{ kind: "image", asset, fit: "crop", crop }] } },
        ])
        const id = built.ids.photo!
        const origin = { x: 600, y: 400 }
        const moved = transformedBy({
          view: built.view,
          geometry: built.geometry,
          ids: [id],
          grip,
          origin,
          at: { x: origin.x + by.x, y: origin.y + by.y },
          snapAngle: false,
          scale: 1,
          size: { w: 1920, h: 1080 },
          ...flags,
        })
        if (flags.breakAspect) return
        const after = doom.propOf(landed(built.view, moved.writes).nodes.get(id)!, "box")!
        expect(Math.abs(after.w * box.h - after.h * box.w), JSON.stringify(after)).toBeLessThanOrEqual(
          Math.max(box.w, box.h),
        )
      },
    ),
    { numRuns: 300 },
  )
})
