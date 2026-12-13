import { pathSegments } from "@airdesign/doom"
import { expect, it } from "vitest"
import { shapes } from "./techniques.js"

it("offers a range of ink and paper techniques", () => {
  expect(Object.keys(shapes).length).toBeGreaterThanOrEqual(25)
  expect(Object.keys(shapes)).toEqual(
    expect.arrayContaining([
      "feathering",
      "splatter",
      "dry-brush-sweep",
      "white-out",
      "cross-contour",
      "stipple-gradient",
      "scratch-highlight",
      "rim-light",
      "smudge-shadow",
    ]),
  )
})

it.each(Object.entries(shapes))("draws repeatable, editable %s strokes throughout its range", (name, def) => {
  expect(def.category).toBe("ink")
  expect(def.about.length).toBeLessThanOrEqual(80)
  const versions = ["min", "default", "max"].map((key) => {
    const values = Object.fromEntries(
      Object.entries(def.params).map(([k, p]) => [
        k,
        p.kind === "number" && key !== "default" ? (key === "min" ? p.min : p.max) : p.default,
      ]),
    )
    const strokes = def.draw(values)
    expect(strokes.length).toBeGreaterThan(0)
    expect(def.draw(values)).toEqual(strokes)
    for (const { d, fill } of strokes) {
      expect(pathSegments(d, true).at(-1)?.kind).toBe("close")
      expect(d).not.toMatch(/\.\d{3}/)
      if (["white-out", "scratch-highlight", "rim-light"].includes(name)) expect(fill).toBe("paper")
    }
    return strokes.map((s) => s.d).join("")
  })
  expect(new Set(versions).size).toBe(3)
})
