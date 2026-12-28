import { describe, expect, it } from "vitest"
import * as doom from "@airdesign/doom"
import { grow, landed, paint, spot } from "./testing/doom-fixtures"
import { transformedBy, type TransformInput } from "./canvas-gestures/index"

const size = { w: 1920, h: 1080 }

function input(
  built: ReturnType<typeof grow>,
  ids: readonly string[],
  grip: TransformInput["grip"],
  origin: { x: number; y: number },
  at: { x: number; y: number },
  extra: Partial<TransformInput> = {},
): TransformInput {
  return {
    view: built.view,
    geometry: built.geometry,
    ids: ids as TransformInput["ids"],
    grip,
    origin,
    at,
    keepRatio: false,
    fromCenter: false,
    snapAngle: false,
    snap: false,
    scale: 1,
    size,
    ...extra,
  }
}

const boxOf = (writes: ReturnType<typeof transformedBy>["writes"], node: string) =>
  writes.find((write) => write.node === node && write.prop === "box")?.value

describe("aspect-locked and photo snap guide snapping", () => {
  const asset = "a".repeat(64)
  const crop = { x: 0.1, y: 0, w: 0.6, h: 0.75 }
  const scene = grow([
    {
      type: "shape",
      name: "photo",
      props: {
        box: spot(100, 100, 200, 100),
        fills: [{ kind: "image", asset, fit: "crop", crop }],
      },
    },
    { type: "shape", name: "box", props: { box: spot(100, 100, 200, 100), fills: paint } },
    { type: "shape", name: "rightWall", props: { box: spot(500, 100, 100, 100), fills: paint } },
    { type: "shape", name: "bottomWall", props: { box: spot(800, 300, 100, 100), fills: paint } },
    { type: "shape", name: "leftWall", props: { box: spot(20, 100, 40, 100), fills: paint } },
    { type: "shape", name: "topWall", props: { box: spot(800, 20, 100, 40), fills: paint } },
  ])
  const { ids } = scene

  it("snaps a cropped photo on default aspect-locked edge drag and emits a guide", () => {
    const moved = transformedBy(
      input(scene, [ids.photo!], "right", { x: 300, y: 150 }, { x: 497, y: 150 }, { snap: true }),
    )
    const box = boxOf(moved.writes, ids.photo!) as doom.Box
    expect(box.x + box.w).toBe(500)
    expect(box.w / box.h).toBeCloseTo(2, 5)
    expect(moved.guides.some((guide) => guide.kind === "snap" && guide.axis === "x" && guide.at === 500)).toBe(true)
  })

  it("snaps a cropped photo on its cross-axis when dragging a side handle", () => {
    const moved = transformedBy(
      input(scene, [ids.photo!], "right", { x: 300, y: 150 }, { x: 696, y: 150 }, { snap: true }),
    )
    const box = boxOf(moved.writes, ids.photo!) as doom.Box
    expect(box.y + box.h).toBe(300)
    expect(box.w / box.h).toBeCloseTo(2, 5)
    expect(moved.guides.some((guide) => guide.kind === "snap" && guide.axis === "y" && guide.at === 300)).toBe(true)
  })

  it("snaps bottom-right Shift-resize to sibling X edge while keeping exact ratio", () => {
    const moved = transformedBy(
      input(scene, [ids.box!], "bottom-right", { x: 300, y: 200 }, { x: 497, y: 290 }, { keepRatio: true, snap: true }),
    )
    const box = boxOf(moved.writes, ids.box!) as doom.Box
    expect(box).toEqual(spot(100, 100, 400, 200))
    expect(moved.guides.some((guide) => guide.kind === "snap" && guide.axis === "x" && guide.at === 500)).toBe(true)
  })

  it("snaps bottom-right Shift-resize to sibling Y edge even when X was dominant", () => {
    const moved = transformedBy(
      input(scene, [ids.box!], "bottom-right", { x: 300, y: 200 }, { x: 494, y: 210 }, { keepRatio: true, snap: true }),
    )
    const box = boxOf(moved.writes, ids.box!) as doom.Box
    expect(box.y + box.h).toBe(300)
    expect(box.w / box.h).toBeCloseTo(2, 5)
    expect(moved.guides.some((guide) => guide.kind === "snap" && guide.axis === "y" && guide.at === 300)).toBe(true)
  })

  it("snaps top-left Shift-resize to sibling left edge and keeps bottom-right anchored", () => {
    const moved = transformedBy(
      input(scene, [ids.box!], "top-left", { x: 100, y: 100 }, { x: 63, y: 90 }, { keepRatio: true, snap: true }),
    )
    const box = boxOf(moved.writes, ids.box!) as doom.Box
    expect(box.x).toBe(60)
    expect(box.x + box.w).toBe(300)
    expect(box.y + box.h).toBe(200)
    expect(box.w / box.h).toBeCloseTo(2, 5)
    expect(moved.guides.some((guide) => guide.kind === "snap" && guide.axis === "x" && guide.at === 60)).toBe(true)
  })

  it("snaps top-right Shift-resize to sibling top edge and keeps bottom-left anchored", () => {
    const moved = transformedBy(
      input(scene, [ids.box!], "top-right", { x: 300, y: 100 }, { x: 376, y: 62 }, { keepRatio: true, snap: true }),
    )
    const box = boxOf(moved.writes, ids.box!) as doom.Box
    expect(box.y).toBe(60)
    expect(box.x).toBe(100)
    expect(box.y + box.h).toBe(200)
    expect(box.w / box.h).toBeCloseTo(2, 5)
    expect(moved.guides.some((guide) => guide.kind === "snap" && guide.axis === "y" && guide.at === 60)).toBe(true)
  })

  it("snaps bottom-left Shift-resize to sibling left edge and keeps top-right anchored", () => {
    const moved = transformedBy(
      input(scene, [ids.box!], "bottom-left", { x: 100, y: 200 }, { x: 63, y: 210 }, { keepRatio: true, snap: true }),
    )
    const box = boxOf(moved.writes, ids.box!) as doom.Box
    expect(box.x).toBe(60)
    expect(box.x + box.w).toBe(300)
    expect(box.y).toBe(100)
    expect(box.w / box.h).toBeCloseTo(2, 5)
    expect(moved.guides.some((guide) => guide.kind === "snap" && guide.axis === "x" && guide.at === 60)).toBe(true)
  })

  it("snaps center-anchored Alt+Shift resize while keeping center and aspect ratio", () => {
    const moved = transformedBy(
      input(
        scene,
        [ids.box!],
        "bottom-right",
        { x: 300, y: 200 },
        { x: 498, y: 295 },
        { keepRatio: true, fromCenter: true, snap: true },
      ),
    )
    const box = boxOf(moved.writes, ids.box!) as doom.Box
    expect(box.x + box.w).toBe(500)
    expect(box.x + box.w / 2).toBe(200)
    expect(box.y + box.h / 2).toBe(150)
    expect(box.w / box.h).toBeCloseTo(2, 5)
    expect(moved.guides.some((guide) => guide.kind === "snap" && guide.axis === "x" && guide.at === 500)).toBe(true)
  })

  it("does not snap Shift-resize when snap is false", () => {
    const moved = transformedBy(
      input(
        scene,
        [ids.box!],
        "bottom-right",
        { x: 300, y: 200 },
        { x: 497, y: 290 },
        { keepRatio: true, snap: false },
      ),
    )
    const box = boxOf(moved.writes, ids.box!) as doom.Box
    expect(box.x + box.w).toBe(497)
    expect(moved.guides).toEqual([])
  })

  it("emits no phantom guide when maxW blocks an aspect-locked snap", () => {
    const limited = grow([
      {
        type: "frame",
        name: "capped",
        props: { box: spot(100, 100, 200, 100), fills: paint, sizing: { w: "fixed", h: "fixed", maxW: 397 } },
      },
      { type: "shape", name: "wall", props: { box: spot(500, 100, 100, 100), fills: paint } },
    ])
    const moved = transformedBy(
      input(
        limited,
        [limited.ids.capped!],
        "bottom-right",
        { x: 300, y: 200 },
        { x: 497, y: 290 },
        { keepRatio: true, snap: true },
      ),
    )
    const box = boxOf(moved.writes, limited.ids.capped!) as doom.Box
    expect(box.w).toBeLessThanOrEqual(397)
    expect(moved.guides.some((guide) => guide.kind === "snap" && guide.axis === "x" && guide.at === 500)).toBe(false)
  })
})

describe("multi-select transform with lines", () => {
  const lineProps = (start: doom.End, end: doom.End, locked?: boolean): Record<string, unknown> => ({
    strokes: paint,
    stroke: { weight: 2, align: "center", dash: "solid" },
    ...(locked ? { locked: true } : {}),
    geometry: { kind: "line", start, end, route: "straight", arrows: ["none", "arrow"] },
  })

  const diagram = grow([
    { type: "shape", name: "a", props: { box: spot(100, 100, 200, 100), fills: paint } },
    { type: "shape", name: "b", props: { box: spot(400, 100, 200, 100), fills: paint } },
    { type: "shape", name: "divider", props: lineProps({ x: 100, y: 260 }, { x: 600, y: 260 }) },
    { type: "shape", name: "diagonal", props: lineProps({ x: 100, y: 300 }, { x: 500, y: 100 }) },
    {
      type: "shape",
      name: "connector",
      props: (ids: Record<string, string>) =>
        lineProps({ node: ids.a as doom.NodeId, site: "r" }, { node: ids.b as doom.NodeId, site: "l" }),
    },
    {
      type: "shape",
      name: "lockedLine",
      props: lineProps({ x: 100, y: 260 }, { x: 600, y: 260 }, true),
    },
  ])
  const { ids } = diagram

  const geometryOfWrite = (writes: ReturnType<typeof transformedBy>["writes"], node: string) =>
    writes.find((write) => write.node === node && write.prop === "geometry")?.value as
      | Extract<doom.Geometry, { kind: "line" }>
      | undefined

  it("scales boxes and a free divider line proportionally in a multi-select resize", () => {
    const moved = transformedBy(
      input(diagram, [ids.a!, ids.b!, ids.divider!], "right", { x: 600, y: 180 }, { x: 1100, y: 180 }),
    )
    expect(boxOf(moved.writes, ids.a!)).toEqual(spot(100, 100, 400, 100))
    expect(boxOf(moved.writes, ids.b!)).toEqual(spot(700, 100, 400, 100))
    expect(geometryOfWrite(moved.writes, ids.divider!)).toMatchObject({
      start: { x: 100, y: 260 },
      end: { x: 1100, y: 260 },
    })
    expect(landed(diagram.view, moved.writes).nodes.get(ids.divider!)).toBeDefined()
  })

  it("preserves diagonal line orientation when scaling a multi-selection", () => {
    const moved = transformedBy(
      input(diagram, [ids.a!, ids.diagonal!], "bottom-right", { x: 500, y: 300 }, { x: 900, y: 500 }),
    )
    expect(geometryOfWrite(moved.writes, ids.diagonal!)).toMatchObject({
      start: { x: 100, y: 500 },
      end: { x: 900, y: 100 },
    })
  })

  it("rotates boxes and free line endpoints together around the shared center", () => {
    const moved = transformedBy(
      input(
        diagram,
        [ids.a!, ids.b!, ids.divider!],
        "rotate-top-right",
        { x: 350, y: 100 },
        { x: 430, y: 180 },
        { snapAngle: true },
      ),
    )
    const line = geometryOfWrite(moved.writes, ids.divider!)
    expect(line).toBeDefined()
    expect(line!.start).toEqual({ x: 270, y: -70 })
    expect(line!.end).toEqual({ x: 270, y: 430 })
    expect(boxOf(moved.writes, ids.a!)).toMatchObject({ rotation: 90 })
    expect(boxOf(moved.writes, ids.b!)).toMatchObject({ rotation: 90 })
  })

  it("keeps attached connector ends attached during multi-select resize and rotate", () => {
    const scaled = transformedBy(
      input(diagram, [ids.a!, ids.b!, ids.connector!], "right", { x: 600, y: 150 }, { x: 1100, y: 150 }),
    )
    expect(geometryOfWrite(scaled.writes, ids.connector!)).toBeUndefined()
    const turned = transformedBy(
      input(
        diagram,
        [ids.a!, ids.b!, ids.connector!],
        "rotate-top-right",
        { x: 350, y: 100 },
        { x: 400, y: 150 },
        { snapAngle: true },
      ),
    )
    expect(geometryOfWrite(turned.writes, ids.connector!)).toBeUndefined()
  })

  it("leaves a locked line untouched and still ignores a lone line", () => {
    const scaled = transformedBy(
      input(diagram, [ids.a!, ids.lockedLine!], "right", { x: 600, y: 180 }, { x: 900, y: 180 }),
    )
    expect(geometryOfWrite(scaled.writes, ids.lockedLine!)).toBeUndefined()
    const single = transformedBy(input(diagram, [ids.divider!], "right", { x: 600, y: 260 }, { x: 800, y: 260 }))
    expect(single.writes).toEqual([])
  })

  it("snaps a Shift-resized multi-selection with a divider line and emits a guide", () => {
    const withWall = grow([
      { type: "shape", name: "a", props: { box: spot(100, 100, 200, 100), fills: paint } },
      { type: "shape", name: "divider", props: lineProps({ x: 100, y: 200 }, { x: 300, y: 200 }) },
      { type: "shape", name: "wall", props: { box: spot(500, 100, 100, 200), fills: paint } },
    ])
    const moved = transformedBy(
      input(
        withWall,
        [withWall.ids.a!, withWall.ids.divider!],
        "bottom-right",
        { x: 300, y: 200 },
        { x: 497, y: 290 },
        { keepRatio: true, snap: true },
      ),
    )
    expect(boxOf(moved.writes, withWall.ids.a!)).toEqual(spot(100, 100, 400, 200))
    expect(geometryOfWrite(moved.writes, withWall.ids.divider!)).toMatchObject({
      start: { x: 100, y: 300 },
      end: { x: 500, y: 300 },
    })
    expect(moved.guides.some((guide) => guide.kind === "snap" && guide.axis === "x" && guide.at === 500)).toBe(true)
  })

  it("keeps the attached end fixed while scaling the free end of a partially attached connector", () => {
    const partial = grow([
      { type: "shape", name: "a", props: { box: spot(100, 100, 200, 100), fills: paint } },
      {
        type: "shape",
        name: "half",
        props: (made: Record<string, string>) =>
          lineProps({ node: made.a as doom.NodeId, site: "r" }, { x: 500, y: 150 }),
      },
    ])
    const moved = transformedBy(
      input(partial, [partial.ids.a!, partial.ids.half!], "right", { x: 500, y: 150 }, { x: 900, y: 150 }),
    )
    expect(geometryOfWrite(moved.writes, partial.ids.half!)).toMatchObject({
      start: { node: partial.ids.a, site: "r" },
      end: { x: 900, y: 150 },
    })
  })

  it("scales a box and line together in parent space when stepped inside a group", () => {
    const grouped = grow([
      {
        type: "frame",
        name: "group",
        props: { box: spot(200, 100, 500, 300) },
        children: [
          { type: "shape", name: "box", props: { box: spot(0, 0, 200, 100), fills: paint } },
          { type: "shape", name: "line", props: lineProps({ x: 0, y: 150 }, { x: 200, y: 150 }) },
        ],
      },
    ])
    const moved = transformedBy(
      input(grouped, [grouped.ids.box!, grouped.ids.line!], "right", { x: 400, y: 175 }, { x: 600, y: 175 }),
    )
    expect(boxOf(moved.writes, grouped.ids.box!)).toEqual(spot(0, 0, 400, 100))
    expect(geometryOfWrite(moved.writes, grouped.ids.line!)).toMatchObject({
      start: { x: 0, y: 150 },
      end: { x: 400, y: 150 },
    })
  })
})
