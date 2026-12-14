import { describe, expect, it } from "vitest"
import type { ShapeDef } from "./families/shapes/index.js"
import { joinedShapes, shape, shapes } from "./shapes.js"

const wedge: ShapeDef = {
  about: "A test wedge",
  category: "test",
  box: [10, 5],
  params: { long: { kind: "number", min: 1, max: 20, default: 10 } },
  draw: ({ long }) => [{ name: "wedge", d: "M0 0L" + String(long) + " 0L" + String(long) + " 5Z", fill: "ink" }],
}
const own = { wedge }

const placedD = (asked: object) => {
  const drawn = shape({ kind: "wedge", ...asked }, own)
  if ("note" in drawn) throw new Error(drawn.note)
  return drawn.strokes[0]!.d
}

describe("placing a shape", () => {
  it("scales the larger side of the box to size and moves the anchor to at", () => {
    expect(placedD({ at: [100, 50], size: 20 })).toBe("M100 50L120 50L120 60Z")
  })

  it("turns clockwise about the anchor, mirrors before turning, and rounds to two decimals", () => {
    expect(placedD({ at: [0, 0], size: 10, turn: 90 })).toBe("M0 0L0 10L-5 10Z")
    expect(placedD({ at: [0, 0], size: 10, flip: true })).toBe("M0 0L-10 0L-10 5Z")
    expect(placedD({ at: [0, 0], size: 10, flip: true, turn: 90 })).toBe("M0 0L0 -10L-5 -10Z")
    expect(placedD({ at: [0, 0], size: 10, turn: 30 })).toBe("M0 0L8.66 5L6.16 9.33Z")
  })

  it("reads flip given as a mirror scale or a word, and refuses a flip it cannot draw", () => {
    const mirrored = placedD({ at: [0, 0], size: 10, flip: true })
    const plain = placedD({ at: [0, 0], size: 10, flip: false })
    for (const flip of [-1, "horizontal"]) expect(placedD({ at: [0, 0], size: 10, flip })).toBe(mirrored)
    for (const flip of [1, "none"]) expect(placedD({ at: [0, 0], size: 10, flip })).toBe(plain)
    expect(shape({ kind: "wedge", at: [0, 0], size: 9, flip: "vertical" }, own)).toMatchObject({ field: "flip" })
  })

  it("fills defaults and passes chosen values to the drawing", () => {
    expect(placedD({ at: [0, 0], size: 10, long: 4 })).toBe("M0 0L4 0L4 5Z")
  })

  it("names the closest kinds and parameters when one is misspelt", () => {
    expect(shape({ kind: "swaet", at: [0, 0], size: 9 })).toMatchObject({
      field: "kind",
      note: expect.stringContaining("sweat"),
    })
    expect(shape({ kind: "wedge", at: [0, 0], size: 9, lnog: 2 }, own)).toEqual({
      field: "lnog",
      note: "wedge has no lnog. Set long.",
    })
    expect(shape({ kind: "wedge", at: [0, 0], size: 9, long: 30 }, own)).toEqual({
      field: "long",
      note: "long takes a number from 1 to 20.",
    })
  })
})

describe("the shape registry", () => {
  const all = shapes("", undefined, Infinity)

  it("refuses a kind that two categories both define", () => {
    expect(() => joinedShapes(own, { wedge: { ...wedge, category: "other" } })).toThrow("wedge is a shape in both")
  })

  it.each(all.map((found) => [found.kind, found] as const))(
    "%s reads well and draws within its ranges",
    (kind, found) => {
      expect(kind).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/)
      expect(found.about.length).toBeLessThanOrEqual(80)
      expect(found.about).not.toMatch(/[—·]/)
      for (const param of Object.values(found.params)) {
        if (param.kind === "number") expect(param.default).toBeGreaterThanOrEqual(param.min)
        if (param.kind === "number") expect(param.default).toBeLessThanOrEqual(param.max)
        if (param.kind === "choice") expect(param.values).toContain(param.default)
      }
      const cases: Readonly<Record<string, unknown>>[] = [
        {},
        ...Object.entries(found.params).flatMap(([name, param]): Readonly<Record<string, unknown>>[] =>
          param.kind === "number"
            ? [{ [name]: param.min }, { [name]: param.max }]
            : param.kind === "choice"
              ? param.values.map((value) => ({ [name]: value }))
              : [{ [name]: !param.default }],
        ),
      ]
      for (const values of cases) {
        const asked = { kind, at: [3, 4], size: 50, turn: 17, ...values }
        const drawn = shape(asked)
        expect(drawn).toHaveProperty("strokes")
        if ("note" in drawn) continue
        expect(drawn.strokes.length).toBeGreaterThan(0)
        expect(shape(asked)).toEqual(drawn)
        for (const stroke of drawn.strokes) expect(stroke.d).toMatch(/^M[-\d. MLCZ]+$/)
      }
    },
  )

  it("finds by kind first, then by words in about and category", () => {
    expect(shapes("sweat").map(({ kind }) => kind)).toEqual(["sweat"])
    expect(
      shapes("sleep")
        .map(({ kind }) => kind)
        .slice(0, 2),
    ).toEqual(["cat-sleep", "zzz"])
    expect(shapes("", "marks")).toHaveLength(12)
    expect(shapes("", "marks", 3)).toHaveLength(3)
    expect(shapes("no such thing")).toEqual([])
  })

  it("finds the props a character holds by plain words", () => {
    expect(shapes("", "props", 99).length).toBeGreaterThanOrEqual(25)
    expect(shapes("sword").map(({ kind }) => kind)).toEqual(expect.arrayContaining(["katana", "western-sword"]))
    expect(shapes("umbrella")[0]?.category).toBe("props")
    expect(shapes("banh chung")[0]?.kind).toBe("banh-chung")
  })

  it("finds machines first by their plain names", () => {
    const first = (query: string) => shapes(query)[0]?.kind
    expect(first("chain")).toBe("bicycle-chain")
    expect(first("bicycle chain")).toBe("bicycle-chain")
    expect(first("gear")).toBe("gear")
    expect(first("mech")).toBe("mech-standing")
    expect(first("robot")).toBe("robot-arm")
    expect(first("bike")).toBe("bicycle")
    expect(first("truck")).toBe("delivery-truck")
    expect(first("bus")).toBe("city-bus")
    expect(first("plane")).toBe("jet-fighter")
    expect(shapes("robot").map(({ kind }) => kind)).toEqual(expect.arrayContaining(["small-robot", "mech-standing"]))
  })
})
