import { beforeAll, expect, it } from "vitest"
import { emojiFace, laidText } from "../testing/laid-text.js"
import { moverOf } from "./motion.js"
import { typePieces } from "./type/pieces.js"
import type { Typeface } from "./type-pieces.js"

let type: Typeface
beforeAll(async () => {
  type = await emojiFace()
})

const check = "\u{2705}"
const glasses = "\u{1F453}"
const [plain, colored] = ["Geist", "Emoji"].map((family) => ({
  family,
  weight: 400,
  style: "normal" as const,
  variations: "",
})) as [Parameters<Typeface["paint"]>[0], Parameters<Typeface["paint"]>[0]]
const paintOf = (sign: string) => type.paint(colored, type.shaped(colored, 100, sign).glyphs[0]!.id)!

it("reads how a coloured sign is painted, and leaves plain letters to their outline", () => {
  expect(type.paint(plain, type.shaped(plain, 100, "A").glyphs[0]!.id)).toBeUndefined()
  const { em, box, steps } = paintOf(check)
  expect(box.w / em).toBeGreaterThan(1)
  expect(box.y).toBeLessThan(0)
  const fills = steps.flatMap((step) => (step.do === "fill" ? [step.fill] : []))
  expect(fills.length).toBeGreaterThan(1)
  const deep = steps.reduce((held, step) => {
    const now = held + (step.do === "turn" || step.do === "cut" ? 1 : step.do === "back" ? -1 : 0)
    expect(now).toBeGreaterThanOrEqual(0)
    return now
  }, 0)
  expect(deep).toBe(0)
  expect(paintOf(glasses).steps).toContainEqual({ do: "lay", mode: "source-in" })
})

it("writes later words with the typeface of the design that holds their signs", () => {
  const layer = laidText(type, [["Done ", { text: check, family: "Emoji" }]])
  const motion = {
    title: [
      {
        keys: [
          { at: 0, text: `Done ${check}` },
          { at: 1, text: `${glasses} Seen` },
        ],
      },
    ],
  }
  const pieces = typePieces(layer, moverOf({ layers: [layer], motion }), type, 4)
  const drawn = pieces.flatMap(({ face, glyphs }) => glyphs.map((glyph) => ({ ...glyph, family: face.family })))
  const [sign, ...letters] = drawn.filter(({ id }) => id !== type.shaped(plain, 100, " ").glyphs[0]!.id)
  expect([sign, ...letters].map((one) => one!.family)).toEqual(["Emoji", ...Array.from("Seen", () => "Geist")])
  expect(drawn.every(({ id }) => id > 0)).toBe(true)
  const long = type.shaped(colored, 100, glasses).wide
  expect(letters[0]!.x - sign!.x - long).toBeGreaterThan(10)
  expect(letters[0]!.x - sign!.x - long).toBeLessThan(50)
})
