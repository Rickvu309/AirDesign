import { Box3, type BufferAttribute } from "three"
import { describe, expect, it } from "vitest"
import { cells, maskOf } from "./distance.js"
import { apart, around, fourSides, loftsOf, weightsOf } from "./loft.js"
import { outlineIn } from "./outline.js"
import { viewAround } from "./view.js"
import { paintsAround, squareOf } from "./wrap.js"

type Inside = (x: number, y: number) => boolean

const pictureOf = (inside: Inside, bright: (x: number, y: number) => number = () => 255) => {
  const data = new Uint8ClampedArray(cells * cells * 4)
  for (let at = 0; at < cells * cells; at++) {
    const [x, y] = [(at % cells) - cells / 2, Math.floor(at / cells) - cells / 2]
    data.fill(bright(x, y), at * 4, at * 4 + 3)
    data[at * 4 + 3] = inside(x, y) ? 255 : 0
  }
  return { data, width: cells }
}
const outlined = (inside: Inside) => outlineIn(maskOf(pictureOf(inside)))
const block =
  (wide: number, high: number): Inside =>
  (x, y) =>
    Math.abs(x) < wide && Math.abs(y) < high

const front = outlined(block(100, 200))
const side = outlined(block(50, 200))

describe("a body from several photos", () => {
  it("leaves out what sticks out, like a lever or a cord", () => {
    const lever = outlined((x, y) => block(100, 200)(x, y) || (x > 0 && x < 170 && Math.abs(y) < 8))!

    expect(lever.wide).toBeLessThan(204)
    expect(lever.tall).toBe(front!.tall)
  })

  it("gives up on a thing with a hole or on thin legs", () => {
    expect(outlined((x, y) => block(100, 200)(x, y) && Math.hypot(x, y) > 60)).toBeNull()
    expect(outlined((x, y) => block(100, 200)(x, y) && (y < 0 || Math.abs(x) > 80))).toBeNull()
  })

  it("is as wide as the front photo and as deep as the side photo, in every detail", () => {
    const quarters = fourSides([
      { outline: front, turn: 0 },
      { outline: side, turn: 90 },
    ])!

    for (const mesh of loftsOf(quarters, 16)) {
      const box = new Box3().setFromBufferAttribute(mesh.getAttribute("position") as BufferAttribute)
      expect(box.max.x - box.min.x).toBeCloseTo(200 / 256, 1)
      expect(box.max.y - box.min.y).toBeCloseTo(400 / 256, 1)
      expect(box.max.z - box.min.z).toBeCloseTo(100 / 256, 1)
    }
  })

  it.each([
    { photos: "a front and a back alone", turns: [0, 180], made: false },
    { photos: "a front and a side", turns: [0, 270], made: true },
    { photos: "a side that is nearly straight", turns: [0, 75], made: true },
    { photos: "a front and a view from the corner", turns: [0, 45], made: false },
    { photos: "all four sides", turns: [0, 90, 180, -90], made: true },
  ])("reads $photos", ({ turns, made }) => {
    const quarters = fourSides(turns.map((turn) => ({ turn, outline: turn % 180 === 0 ? front : side })))

    expect(quarters !== null).toBe(made)
  })

  it("lets the camera go around only when its photos cover the turn", () => {
    const [box, thin, ring] = [
      block(100, 200),
      block(50, 200),
      (x: number, y: number) => block(100, 200)(x, y) && Math.hypot(x, y) > 60,
    ].map((inside) => maskOf(pictureOf(inside))) as [Uint8Array, Uint8Array, Uint8Array]

    expect(viewAround(box, []).around).toBe(30)
    expect(viewAround(box, [{ cut: thin, turn: 90 }]).around).toBe(180)
    expect(viewAround(ring, [{ cut: thin, turn: 90 }]).around).toBe(30)
    expect(viewAround(ring, [{ cut: ring, turn: 180 }]).around).toBe(180)
  })

  it("refuses a back photo that shows another thing", () => {
    const views = [
      { outline: front, turn: 0 },
      { outline: side, turn: 90 },
      { outline: outlined(block(160, 200)), turn: 180 },
    ]

    expect(fourSides(views)).toBeNull()
  })

  it("paints each face with its own photo and mixes only at the corners", () => {
    expect(weightsOf([0, 1])[0]).toBeGreaterThan(0.99)
    expect(weightsOf([1, 0])[1]).toBeGreaterThan(0.99)
    const [ahead, right] = weightsOf([Math.SQRT1_2, Math.SQRT1_2])
    expect(ahead).toBeCloseTo(right)
    expect(Math.hypot(...around(2, 0.1).place)).toBeCloseTo(1)
    expect(Math.hypot(...around(16, 0.125).place)).toBeGreaterThan(1.3)
  })

  it("tells a printed can from a printed box by the label that runs on around it", () => {
    const label = (angle: number, y: number) => 128 + 120 * Math.sin(angle * 9 + Math.sin(y / 13) * 3)
    const other = (across: number, y: number) => 128 + 120 * Math.sin(across * 5 + y / 7)
    const inside = block(100, 200)
    const off = (x: number) => Math.max(-1, Math.min(1, x / 100))
    const can = [0, Math.PI / 2].map((from) => pictureOf(inside, (x, y) => label(Math.asin(off(x)) + from, y)))
    const carton = [label, other].map((print) => pictureOf(inside, (x, y) => print(off(x), y)))
    const quarters = fourSides([
      { outline: front, turn: 0 },
      { outline: front, turn: 90 },
    ])!

    expect(squareOf(quarters, can, false)).toBe(2)
    expect(squareOf(quarters, carton, false)).toBeGreaterThan(8)
  })

  it.each([
    { base: "square", deep: 100 },
    { base: "narrow", deep: 66 },
  ])("keeps a carton with a $base base a box when every face has the same label band", ({ deep }) => {
    const widths = [100, deep]
    const words = [23, 31]
    const carton = widths.map((wide, face) =>
      pictureOf(block(wide, 200), (x, y) => {
        const banded = Math.abs(y + 40) < 50 && Math.abs(x) < wide * 0.8
        const word = Math.abs(y + 40) < 20 && Math.abs(x) < wide * 0.6 && Math.sin((x / wide) * words[face]!) > 0
        return banded && !word ? 240 : 60
      }),
    )
    const quarters = fourSides(widths.map((wide, at) => ({ outline: outlined(block(wide, 200)), turn: at * 90 })))!

    expect(squareOf(quarters, carton, false)).toBeGreaterThan(8)
  })

  it("takes the photo nearest to each side and leaves out photos of the same angle", () => {
    const deeper = outlined(block(70, 200))
    const quarters = fourSides([
      { outline: front, turn: 0 },
      { outline: deeper, turn: 74 },
      { outline: side, turn: 92 },
    ])!

    expect(quarters[1].outline.wide).toBe(side!.wide)
    expect(apart([5, 12, 90, 98, 106].map((turn) => ({ turn }))).map(({ turn }) => turn)).toEqual([12, 90, 106])
    expect(apart([90, 95, 0, 360, Number.NaN, -90, 270].map((turn) => ({ turn })))).toEqual([
      { turn: 90 },
      { turn: -90 },
    ])
  })

  it.each([
    { photos: "the right", turns: [90] },
    { photos: "the left", turns: [270] },
    { photos: "both sides", turns: [90, 270] },
  ])("leans the way $photos shows", ({ turns }) => {
    const leaning = (way: number) =>
      outlined((x, y) => Math.abs(y) < 200 && x * way > -80 && x * way < (y < 0 ? 0 : 80))
    const views = turns.map((turn) => ({ turn, outline: leaning(turn === 90 ? 1 : -1) }))
    const [mesh] = loftsOf(fourSides([{ outline: front, turn: 0 }, ...views])!, 16)
    const at = mesh!.getAttribute("position") as BufferAttribute
    const depths = Array.from({ length: at.count }, (_, each) => [at.getY(each), at.getZ(each)] as const)
      .filter(([y]) => y > 0.4)
      .map(([, z]) => z)

    expect(Math.max(...depths)).toBeCloseTo(80 / 256, 1)
    expect(Math.min(...depths)).toBeCloseTo(0, 1)
  })

  it("leans the way the front and the back show together", () => {
    const leaning = (way: number) =>
      outlined((x, y) => Math.abs(y) < 200 && x * way > -80 && x * way < (y < 0 ? 0 : 80))
    const views = [
      { outline: leaning(1), turn: 0 },
      { outline: side, turn: 90 },
      { outline: leaning(-1), turn: 180 },
    ]
    const [mesh] = loftsOf(fourSides(views)!, 16)
    const at = mesh!.getAttribute("position") as BufferAttribute
    const wide = Array.from({ length: at.count }, (_, each) => [at.getY(each), at.getX(each)] as const)
      .filter(([y]) => y > 0.4)
      .map(([, x]) => x)

    expect(Math.min(...wide)).toBeCloseTo(-80 / 256, 1)
    expect(Math.max(...wide)).toBeCloseTo(0, 1)
  })

  describe("the paint around it", () => {
    const size = { wide: 64, high: 128 }
    const striped = pictureOf(block(100, 200), (x) =>
      x > 50 ? 250 : x < -50 ? 50 : Math.floor(x / 9) % 2 === 0 ? 0 : 255,
    )
    const plain = pictureOf(block(50, 200), () => 130)
    const quarters = fourSides([
      { outline: front, turn: 0 },
      { outline: side, turn: 90 },
    ])!
    const paints = paintsAround(quarters, [striped, plain], striped, 16, size)
    const at = (turn: number, share: number) =>
      paints[(Math.floor(share * (size.high - 1)) * size.wide + Math.floor(turn * size.wide)) * 4]!

    it("takes the color of the nearest front edge on a side without a photo", () => {
      expect(at(0.25, 0.5)).toBe(130)
      expect(at(0.75, 0.5)).toBe(50)
    })

    it("shows nothing of the front's print on a back without a photo", () => {
      const back = Array.from({ length: 9 }, (_, step) => at(0.44 + step * 0.015, 0.5))

      expect(back).toEqual(back.toSorted((one, other) => other - one))
      expect(back[0]! - back[8]!).toBeGreaterThan(60)
    })

    it("gives the lid and the bottom one color", () => {
      for (const share of [0, 1])
        expect(new Set(Array.from({ length: size.wide }, (_, column) => at(column / size.wide, share))).size).toBe(1)
    })
  })

  it.each([0.05, 0.12, 0.3])("keeps a pale square carton a box when the light falls off by %d", (falls) => {
    const inside = block(150, 200)
    const lit = [23, 37].map((word) =>
      pictureOf(inside, (x, y) => {
        const letters = Math.abs(y + 40) < 16 && Math.abs(x) < 60 && Math.sin((x / 60) * word) > 0
        return letters ? 34 : 200 * (1 - (falls * x) / 150)
      }),
    )
    const base = outlined(inside)
    const quarters = fourSides([
      { outline: base, turn: 0 },
      { outline: base, turn: 90 },
    ])!

    expect(squareOf(quarters, lit, false)).toBeGreaterThan(8)
  })
})
