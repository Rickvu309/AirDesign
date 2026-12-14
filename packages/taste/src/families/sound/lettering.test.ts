import { describe, expect, it } from "vitest"
import { BlockPropertyError } from "../../tree/index.js"
import { type SoundSpec, contoursOf, letterSound, soundCaps, soundFaces } from "./index.js"

const still: Omit<SoundSpec, "text" | "face"> = {
  style: "loud",
  fill: "ink",
  direction: "across",
  arc: 0,
  slant: 0,
  grow: 1,
  jitter: 0,
  rim: 0,
  edge: 0,
}

const boundsOf = (d: string) => {
  const xs: number[] = []
  const ys: number[] = []
  for (const contour of contoursOf(d))
    for (const [x, y] of contour.flatMap(({ points }) => points)) {
      xs.push(x)
      ys.push(y)
    }
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }
}
const centreOf = (contour: ReturnType<typeof contoursOf>[number]) => {
  const points = contour.flatMap(({ points }) => points)
  return [
    points.reduce((sum, [x]) => sum + x, 0) / points.length,
    points.reduce((sum, [, y]) => sum + y, 0) / points.length,
  ] as const
}
const look = { room: 0.7, line: 0.05, turn: 12, lift: 0.12, swell: 0.08, outline: 0.07 }
const letters = (sound: ReturnType<typeof letterSound>) => sound.paths.filter(({ fill }) => fill !== undefined)

describe("letterSound", () => {
  it("letters every Vietnamese capital in the hand-lettered marker face itself", () => {
    const marked = "ÀÁẢÃẠĂẰẮẲẴẶÂẦẤẨẪẬĐÈÉẺẼẸÊỀẾỂỄỆÌÍỈĨỊÒÓỎÕỌÔỒỐỔỖỘƠỜỚỞỠỢÙÚỦŨỤƯỪỨỬỮỰỲÝỶỸỴ"
    for (const letter of marked) {
      const [hand] = letters(letterSound({ ...still, text: letter, face: "Sedgwick Ave Display" }, look))
      const [heavy] = letters(letterSound({ ...still, text: letter, face: "Dela Gothic One" }, look))
      expect(hand!.d, letter).not.toBe(heavy!.d)
      const base = letter === "Đ" ? "D" : letter.normalize("NFD")[0]!
      const [plain] = letters(letterSound({ ...still, text: base, face: "Sedgwick Ave Display" }, look))
      expect(hand!.d, letter).not.toBe(plain!.d)
    }
  })

  it("bakes no zero-area contour that a rim would stroke into a speck", () => {
    for (const face of soundFaces)
      for (const letter of "CRUỤƯ") {
        const [drawn] = letters(letterSound({ ...still, text: letter, face }, look))
        for (const contour of contoursOf(drawn!.d)) {
          const points = contour.flatMap(({ points }) => points)
          const area = points.reduce((sum, [x, y], at) => {
            const [nx, ny] = points[(at + 1) % points.length]!
            return sum + x * ny - nx * y
          }, 0)
          expect(Math.abs(area), `${face} ${letter}`).toBeGreaterThan(1)
        }
      }
  })

  it("draws a known glyph from the face's real outline", () => {
    const [i] = letters(letterSound({ ...still, text: "I", face: "Anton" }, look))
    expect(contoursOf(i!.d)).toHaveLength(1)
    expect(contoursOf(i!.d)[0]!.filter(({ points }) => points.length > 0)).toHaveLength(5)
    const { x0, x1, y0, y1 } = boundsOf(i!.d)
    expect(x1 - x0).toBeCloseTo(193, 0)
    expect(y1 - y0).toBeCloseTo(1000, 0)
  })

  it("keeps Vietnamese marks on their letter through slant, arc, growth and jitter", () => {
    const plain = letters(letterSound({ ...still, text: "RẦM", face: "Bangers" }, look))
    const wild = letters(
      letterSound({ ...still, text: "RẦM", face: "Bangers", arc: 30, slant: 15, grow: 2, jitter: 1 }, look),
    )
    expect(plain).toHaveLength(3)
    expect(wild).toHaveLength(3)
    const [a, b] = [contoursOf(plain[1]!.d), contoursOf(wild[1]!.d)]
    expect(a.length).toBeGreaterThan(
      contoursOf(letters(letterSound({ ...still, text: "A", face: "Bangers" }, look))[0]!.d).length,
    )
    const points = (contours: typeof a) => contours.flatMap((contour) => contour.flatMap(({ points }) => points))
    const [from, to] = [points(a), points(b)]
    const [p, q, r] = [0, Math.floor(from.length / 3), Math.floor((2 * from.length) / 3)].map(
      (at) => [from[at]!, to[at]!] as const,
    )
    const det = (p![0][0] - r![0][0]) * (q![0][1] - r![0][1]) - (q![0][0] - r![0][0]) * (p![0][1] - r![0][1])
    const map = ([x, y]: readonly [number, number]) => {
      const u = ((x - r![0][0]) * (q![0][1] - r![0][1]) - (q![0][0] - r![0][0]) * (y - r![0][1])) / det
      const v = ((p![0][0] - r![0][0]) * (y - r![0][1]) - (x - r![0][0]) * (p![0][1] - r![0][1])) / det
      const w = 1 - u - v
      return [u * p![1][0] + v * q![1][0] + w * r![1][0], u * p![1][1] + v * q![1][1] + w * r![1][1]] as const
    }
    const marks = a.slice(1).map(centreOf)
    const moved = b.slice(1).map(centreOf)
    expect(marks.length).toBeGreaterThan(0)
    for (const [at, mark] of marks.entries()) {
      const [x, y] = map(mark)
      expect(Math.hypot(x - moved[at]![0], y - moved[at]![1])).toBeLessThan(1)
    }
  })

  it("reads decomposed Vietnamese and lowercase as the same capitals", () => {
    const composed = letterSound({ ...still, text: "RẦM!", face: "Dela Gothic One" }, look)
    const decomposed = letterSound({ ...still, text: "rầm!", face: "Dela Gothic One" }, look)
    expect(decomposed.paths.map(({ d }) => d)).toEqual(composed.paths.map(({ d }) => d))
  })

  it("draws kana from Dela Gothic One under any face", () => {
    const sound = letterSound({ ...still, text: "ドドド", face: "Bangers" }, look)
    expect(letters(sound)).toHaveLength(3)
    expect(letters(sound).map(({ name }) => name)).toEqual(["ド", "ド 2", "ド 3"])
  })

  it("wraps each letter in a paper rim and an ink edge behind it", () => {
    const sound = letterSound({ ...still, text: "B", face: "Anton", rim: 0.1, edge: 0.03 }, look)
    expect(sound.paths.map(({ name, fill, stroke }) => [name, fill, stroke])).toEqual([
      ["B edge", undefined, "ink"],
      ["B rim", undefined, "paper"],
      ["B", "ink", undefined],
    ])
    expect(sound.paths[0]!.width).toBeCloseTo(260, 5)
    expect(sound.paths[1]!.width).toBeCloseTo(200, 5)
  })

  it("refuses letters no face draws and names them", () => {
    expect(() => letterSound({ ...still, text: "BOOM€汉", face: "Bangers" }, look)).toThrow(BlockPropertyError)
    expect(() => letterSound({ ...still, text: "BOOM€汉", face: "Bangers" }, look)).toThrow(/€ 汉/)
    expect(() => letterSound({ ...still, text: "   ", face: "Bangers" }, look)).toThrow(/text/)
    expect(() => letterSound({ ...still, text: "A".repeat(soundCaps.letters + 1), face: "Bangers" }, look)).toThrow(
      new RegExp(String(soundCaps.letters)),
    )
  })
})
