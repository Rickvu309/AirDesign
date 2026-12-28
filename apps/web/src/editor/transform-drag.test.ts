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

describe("resizing", () => {
  const built = grow([
    { type: "shape", name: "a", props: { box: spot(100, 100, 200, 100), fills: paint } },
    { type: "shape", name: "far", props: { box: spot(700, 100, 200, 100), fills: paint } },
  ])
  const { ids } = built

  it("moves the dragged corner and keeps the opposite one where it was", () => {
    const moved = transformedBy(input(built, [ids.a!], "bottom-right", { x: 300, y: 200 }, { x: 340, y: 230 }))
    expect(boxOf(moved.writes, ids.a!)).toEqual(spot(100, 100, 240, 130))
    expect(moved.label).toBe("240 × 130")
  })

  it("moves one edge only", () => {
    const moved = transformedBy(input(built, [ids.a!], "left", { x: 100, y: 150 }, { x: 60, y: 190 }))
    expect(boxOf(moved.writes, ids.a!)).toEqual(spot(60, 100, 240, 100))
  })

  it("grows both sides from the centre with Alt", () => {
    const moved = transformedBy(
      input(built, [ids.a!], "right", { x: 300, y: 150 }, { x: 320, y: 150 }, { fromCenter: true }),
    )
    expect(boxOf(moved.writes, ids.a!)).toEqual(spot(80, 100, 240, 100))
  })

  it("keeps the proportions of a corner drag with Shift", () => {
    const moved = transformedBy(
      input(built, [ids.a!], "bottom-right", { x: 300, y: 200 }, { x: 400, y: 210 }, { keepRatio: true }),
    )
    const box = boxOf(moved.writes, ids.a!) as { w: number; h: number }
    expect(box.w / box.h).toBeCloseTo(2, 1)
  })

  it("snaps the moving edge to a neighbour's edge and reports a guide", () => {
    const moved = transformedBy(input(built, [ids.a!], "right", { x: 300, y: 150 }, { x: 697, y: 150 }, { snap: true }))
    expect(boxOf(moved.writes, ids.a!)).toMatchObject({ w: 600 })
    expect(moved.guides.length).toBeGreaterThan(0)
  })

  it("does not snap with Control held", () => {
    const moved = transformedBy(
      input(built, [ids.a!], "right", { x: 300, y: 150 }, { x: 697, y: 150 }, { snap: false }),
    )
    expect(boxOf(moved.writes, ids.a!)).toMatchObject({ w: 597 })
    expect(moved.guides).toEqual([])
  })

  it("scales a selection of two layers as one frame", () => {
    const moved = transformedBy(input(built, [ids.a!, ids.far!], "right", { x: 900, y: 150 }, { x: 1700, y: 150 }))
    expect(boxOf(moved.writes, ids.a!)).toEqual(spot(100, 100, 400, 100))
    expect(boxOf(moved.writes, ids.far!)).toEqual(spot(1300, 100, 400, 100))
  })

  it("resizes along the layer's own axes when it is turned", () => {
    const turned = grow([{ type: "shape", name: "bar", props: { box: spot(500, 500, 200, 100, 90), fills: paint } }])
    const moved = transformedBy(input(turned, [turned.ids.bar!], "right", { x: 600, y: 650 }, { x: 600, y: 690 }))
    const box = boxOf(moved.writes, turned.ids.bar!) as { w: number; h: number; rotation: number }
    expect(box.w).toBe(240)
    expect(box.h).toBe(100)
    expect(box.rotation).toBe(90)
  })

  it("stops a resize at the layer's min size and keeps the far sides in place", () => {
    const held = grow([
      {
        type: "frame",
        name: "block",
        props: {
          box: spot(100, 100, 400, 200),
          fills: paint,
          sizing: { w: "fixed", h: "fixed", minW: 300, minH: 150 },
        },
      },
    ])
    const moved = transformedBy(input(held, [held.ids.block!], "top-left", { x: 100, y: 100 }, { x: 450, y: 280 }))
    expect(boxOf(moved.writes, held.ids.block!)).toEqual(spot(200, 150, 300, 150))
    expect(moved.label).toBe("300 × 150")
  })

  it("stops a resize at the layer's max size and keeps the far sides in place", () => {
    const held = grow([
      {
        type: "frame",
        name: "block",
        props: {
          box: spot(100, 100, 400, 200),
          fills: paint,
          sizing: { w: "fixed", h: "fixed", maxW: 500, maxH: 260 },
        },
      },
    ])
    const moved = transformedBy(input(held, [held.ids.block!], "top-left", { x: 100, y: 100 }, { x: -300, y: -300 }))
    expect(boxOf(moved.writes, held.ids.block!)).toEqual(spot(0, 40, 500, 260))
  })

  it("keeps the proportions of a Shift resize that reaches the layer's max", () => {
    const held = grow([
      {
        type: "frame",
        name: "block",
        props: { box: spot(100, 100, 400, 200), fills: paint, sizing: { w: "fixed", h: "fixed", maxH: 250 } },
      },
    ])
    const moved = transformedBy(
      input(held, [held.ids.block!], "bottom-right", { x: 500, y: 300 }, { x: 900, y: 500 }, { keepRatio: true }),
    )
    expect(boxOf(moved.writes, held.ids.block!)).toEqual(spot(100, 100, 500, 250))
  })

  describe("a selection with limits", () => {
    const pair = grow([
      {
        type: "frame",
        name: "block",
        props: { box: spot(100, 100, 400, 200), fills: paint, sizing: { w: "fixed", h: "fixed", minW: 300 } },
      },
      {
        type: "frame",
        name: "panel",
        props: { box: spot(700, 100, 400, 200), fills: paint, sizing: { w: "fixed", h: "fixed", maxW: 500 } },
      },
    ])
    const { block, panel } = pair.ids

    it("holds a layer at its min, keeps its far side, and still shrinks the others", () => {
      const moved = transformedBy(input(pair, [block!, panel!], "left", { x: 100, y: 200 }, { x: 600, y: 200 }))
      expect(boxOf(moved.writes, block!)).toEqual(spot(500, 100, 300, 200))
      expect(boxOf(moved.writes, panel!)).toEqual(spot(900, 100, 200, 200))
    })

    it("holds a layer at its max, keeps its near side, and still grows the others", () => {
      const moved = transformedBy(input(pair, [block!, panel!], "right", { x: 1100, y: 200 }, { x: 2100, y: 200 }))
      expect(boxOf(moved.writes, block!)).toEqual(spot(100, 100, 800, 200))
      expect(boxOf(moved.writes, panel!)).toEqual(spot(1300, 100, 500, 200))
    })

    it("keeps a held layer's proportions on a Shift resize", () => {
      const moved = transformedBy(
        input(pair, [block!, panel!], "bottom-right", { x: 1100, y: 300 }, { x: 600, y: 200 }, { keepRatio: true }),
      )
      expect(boxOf(moved.writes, block!)).toEqual(spot(100, 100, 300, 150))
      expect(boxOf(moved.writes, panel!)).toEqual(spot(400, 100, 200, 100))
    })

    it("holds both from the centre with Alt", () => {
      const moved = transformedBy(
        input(pair, [block!, panel!], "right", { x: 1100, y: 200 }, { x: 850, y: 200 }, { fromCenter: true }),
      )
      expect(boxOf(moved.writes, block!)).toEqual(spot(300, 100, 300, 200))
      expect(boxOf(moved.writes, panel!)).toEqual(spot(650, 100, 200, 200))
    })
  })

  it("holds a layer inside a group at its min while the group scales", () => {
    const group = grow([
      {
        type: "frame",
        name: "group",
        props: { box: spot(100, 100, 1000, 200), sizing: { w: "hug", h: "hug" } },
        children: [
          {
            type: "frame",
            name: "block",
            props: { box: spot(0, 0, 400, 200), fills: paint, sizing: { w: "fixed", h: "fixed", minW: 300 } },
          },
          { type: "shape", name: "dot", props: { box: spot(600, 0, 400, 200), fills: paint } },
        ],
      },
    ])
    const moved = transformedBy(input(group, [group.ids.group!], "left", { x: 100, y: 200 }, { x: 600, y: 200 }))
    expect(boxOf(moved.writes, group.ids.block!)).toMatchObject({ x: -100, w: 300 })
    expect(boxOf(moved.writes, group.ids.dot!)).toMatchObject({ x: 300, w: 200 })
  })

  it("makes a hug size fixed on the axis it changed and keeps its min and max", () => {
    const hug = grow([
      {
        type: "frame",
        name: "card",
        props: { box: spot(100, 100, 200, 100), fills: paint, sizing: { w: "hug", h: "fixed", minH: 72 } },
      },
    ])
    const moved = transformedBy(input(hug, [hug.ids.card!], "bottom-right", { x: 300, y: 200 }, { x: 340, y: 200 }))
    expect(moved.writes.find((write) => write.prop === "sizing")?.value).toEqual({ w: "fixed", h: "fixed", minH: 72 })
  })

  it("turns auto-width text into auto height on a side drag and fixed on a corner drag", () => {
    const text = grow([
      {
        type: "shape",
        name: "words",
        props: {
          box: spot(100, 100, 200, 40),
          text: { chars: "Hello", spans: [], paras: [{}], style: "body", resize: "widthAndHeight", alignV: "top" },
        },
      },
    ])
    const side = transformedBy(input(text, [text.ids.words!], "right", { x: 300, y: 120 }, { x: 420, y: 120 }))
    expect(side.writes.find((write) => write.prop === "text")?.value).toMatchObject({ resize: "height" })
    const corner = transformedBy(input(text, [text.ids.words!], "bottom-right", { x: 300, y: 140 }, { x: 420, y: 200 }))
    expect(corner.writes.find((write) => write.prop === "text")?.value).toMatchObject({ resize: "fixed" })
  })

  it("scales what is inside a group and leaves the group hugging", () => {
    const group = grow([
      {
        type: "frame",
        name: "group",
        props: { box: spot(100, 100, 300, 100), sizing: { w: "hug", h: "hug" } },
        children: [
          { type: "shape", name: "left", props: { box: spot(0, 0, 100, 100), fills: paint } },
          { type: "shape", name: "right", props: { box: spot(200, 0, 100, 100), fills: paint } },
        ],
      },
    ])
    const moved = transformedBy(input(group, [group.ids.group!], "right", { x: 400, y: 150 }, { x: 700, y: 150 }))
    expect(boxOf(moved.writes, group.ids.group!)).toMatchObject({ w: 600 })
    expect(boxOf(moved.writes, group.ids.left!)).toMatchObject({ x: 0, w: 200 })
    expect(boxOf(moved.writes, group.ids.right!)).toMatchObject({ x: 400, w: 200 })
    expect(moved.writes.some((write) => write.prop === "sizing")).toBe(false)
  })

  it("resizes a group across the visual width of its quarter-turned child", () => {
    const group = grow([
      {
        type: "frame",
        name: "group",
        props: { box: spot(100, 100, 160, 40), sizing: { w: "hug", h: "hug" } },
        children: [{ type: "shape", name: "inside", props: { box: spot(0, 0, 160, 40, 90), fills: paint } }],
      },
    ])
    const id = group.ids.group!
    const moved = transformedBy(input(group, [id], "right", { x: 200, y: 120 }, { x: 240, y: 120 }))
    const after = landed(group.view, moved.writes)
    const fitted = doom.solveLayout(after, group.slides[0]!, group.measure).get(id)!
    expect(fitted.x).toBeCloseTo(160)
    expect(fitted.y).toBeCloseTo(40)
    expect(fitted.w).toBeCloseTo(80)
    expect(fitted.h).toBeCloseTo(160)
  })

  it("keeps a cropped picture's aspect on an ordinary resize, and Control is the resize that stretches it", () => {
    const asset = "a".repeat(64)
    const crop = { x: 0.1, y: 0, w: 0.6, h: 0.75 }
    const picture = grow([
      {
        type: "shape",
        name: "photo",
        props: {
          box: spot(100, 100, 200, 100),
          fills: [{ kind: "image", asset, fit: "crop", crop }],
        },
      },
    ])
    const id = picture.ids.photo!
    const kept = transformedBy(input(picture, [id], "right", { x: 300, y: 150 }, { x: 380, y: 190 }))
    expect(boxOf(kept.writes, id)).toEqual(spot(100, 80, 280, 140))
    expect(kept.writes.map((write) => write.prop)).toEqual(["box"])
    const fills = (writes: typeof kept.writes) => doom.propOf(landed(picture.view, writes).nodes.get(id)!, "fills")
    const paint = [{ kind: "image", asset, fit: "crop", crop }]
    expect(fills(kept.writes)).toEqual(paint)

    const stretched = transformedBy(
      input(picture, [id], "right", { x: 300, y: 150 }, { x: 380, y: 190 }, { breakAspect: true }),
    )
    expect(boxOf(stretched.writes, id)).toEqual(spot(100, 100, 280, 100))
    expect(fills(stretched.writes)).toEqual(paint)
  })

  it("keeps the shape of any picture in a video, unless Control stretches it", () => {
    const fills = [{ kind: "image", asset: "a".repeat(64), fit: "fit" }] as const
    const deck = grow([{ type: "shape", name: "photo", props: { box: spot(100, 100, 200, 100), fills } }])
    const id = deck.ids.photo!
    const file = doom.deckNode(deck.view)!
    const nodes = new Map(deck.view.nodes).set(file.id, { ...file, product: "motion" })
    const video = { ...deck, view: { ...deck.view, nodes } }
    const pulled = (extra: Partial<TransformInput>) =>
      boxOf(
        transformedBy(input(video, [id], "bottom-right", { x: 300, y: 200 }, { x: 400, y: 200 }, extra)).writes,
        id,
      ) as { w: number; h: number }
    const kept = pulled({})
    expect(kept.w).toBeGreaterThan(200)
    expect(kept.w / kept.h).toBeCloseTo(2, 1)
    expect(pulled({ breakAspect: true })).toEqual(spot(100, 100, 300, 100))
  })

  it("still resizes one edge of a picture that is not cropped", () => {
    const picture = grow([
      {
        type: "shape",
        name: "photo",
        props: {
          box: spot(100, 100, 200, 100),
          fills: [{ kind: "image", asset: "a".repeat(64), fit: "fill" }],
        },
      },
    ])
    const moved = transformedBy(input(picture, [picture.ids.photo!], "right", { x: 300, y: 150 }, { x: 380, y: 190 }))
    expect(boxOf(moved.writes, picture.ids.photo!)).toEqual(spot(100, 100, 280, 100))
  })

  it("lands as an edit the doom accepts", () => {
    const moved = transformedBy(input(built, [ids.a!], "bottom-right", { x: 300, y: 200 }, { x: 340, y: 230 }))
    expect(landed(built.view, moved.writes).nodes.get(ids.a!)).toMatchObject({ box: spot(100, 100, 240, 130) })
  })

  it("reuses cached snap targets across resize frames on the same SlideGeometry and updates on new geometry", () => {
    const near = grow([
      { type: "shape", name: "target", props: { box: spot(100, 100, 100, 100), fills: paint } as never },
      { type: "shape", name: "neighbor", props: { box: spot(300, 100, 100, 100), fills: paint } as never },
    ])
    const first = transformedBy(
      input(near, [near.ids.target!], "right", { x: 200, y: 150 }, { x: 298, y: 150 }, { snap: true }),
    )
    const second = transformedBy(
      input(near, [near.ids.target!], "right", { x: 200, y: 150 }, { x: 298, y: 150 }, { snap: true }),
    )
    expect(first.writes).toEqual(second.writes)
    expect(first.guides).toEqual(second.guides)
    expect(first.guides.length).toBeGreaterThan(0)
    expect(boxOf(first.writes, near.ids.target!)).toEqual(spot(100, 100, 200, 100))

    const far = grow([
      { type: "shape", name: "target", props: { box: spot(100, 100, 100, 100), fills: paint } as never },
      { type: "shape", name: "neighbor", props: { box: spot(500, 100, 100, 100), fills: paint } as never },
    ])
    const updated = transformedBy(
      input(far, [far.ids.target!], "right", { x: 200, y: 150 }, { x: 298, y: 150 }, { snap: true }),
    )
    expect(updated.guides).toEqual([])
    expect(boxOf(updated.writes, far.ids.target!)).toEqual(spot(100, 100, 198, 100))
  })
})
