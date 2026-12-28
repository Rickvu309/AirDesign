import { numberFormOf, numberValueOf } from "@airdesign/doom"
import { beforeAll, describe, expect, it } from "vitest"
import { geistFace, laidText } from "../../testing/laid-text.js"
import { moverOf } from "../motion.js"
import type { Track } from "../shot.js"
import type { TypePiece, Typeface } from "../type-pieces.js"
import { written } from "./count.js"
import { cutsOf, wordStarts } from "./letters.js"
import { typePieces } from "./pieces.js"
import { pairedWords } from "./same.js"
import { hexOf } from "../hex.js"

let face: Typeface
beforeAll(async () => {
  face = await geistFace()
})

type Layer = ReturnType<typeof laidText>
const drawn = (layer: Layer, tracks: readonly Track[], beat: number) =>
  typePieces(layer, moverOf({ layers: [layer], motion: { [layer.id]: tracks } }), face, beat)
const inked = (pieces: readonly TypePiece[]) => pieces.filter(({ glyphs }) => glyphs.length > 0)
const glyphsOf = (pieces: readonly TypePiece[]) => pieces.flatMap(({ glyphs }) => glyphs)
const designOf = (layer: Layer) =>
  layer.text!.lines.flatMap(({ runs, x, w, ink, align, y, baseline }) =>
    runs.flatMap(({ glyphs }) =>
      glyphs!.map((glyph) => ({
        id: glyph.id,
        x: x + (align === "center" ? (w - ink) / 2 : 0) + glyph.x,
        y: y + baseline!,
      })),
    ),
  )

const twoLines = () => laidText(face, [["Your files, one"], ["search ", { text: "away", color: hexOf([26, 92, 255]) }]])
const rise: Track = {
  by: "word",
  each: 0.2,
  keys: [
    { at: 1, y: 110, mask: 1 },
    { at: 2, y: 0, mask: 0 },
  ],
}

describe("type at rest", () => {
  it("is the design's own glyphs, one piece a run, before and after it moves", () => {
    const layer = twoLines()
    for (const tracks of [[], [rise]]) {
      const pieces = drawn(layer, tracks, 9)
      expect(pieces).toHaveLength(3)
      expect(pieces.every(({ now, clip }) => now === undefined && clip === undefined)).toBe(true)
      expect(glyphsOf(pieces)).toEqual(designOf(layer))
    }
  })
})

describe("type in parts", () => {
  it("raises words one after another out of their own line", () => {
    const pieces = inked(drawn(twoLines(), [rise], 1.5))
    expect(pieces).toHaveLength(5)
    const ys = pieces.map(({ now }) => now!.y)
    expect(ys).toEqual(ys.toSorted((one, other) => one - other))
    const [first, last] = [pieces[0]!, pieces.at(-1)!]
    expect(first.clip!.y + first.clip!.h).toBeLessThan(last.clip!.y + last.clip!.h)
  })

  it("puts two moves together, a line that turns and a word that grows in it", () => {
    const layer = laidText(face, [["No more tabs"]])
    const turn: Track = { by: "line", keys: [{ at: 0, rotate: 90 }] }
    const grow: Track = { by: "word", keys: [{ at: 0, scale: 2 }] }
    const [first] = drawn(layer, [grow, turn], 0)
    const alone = drawn(layer, [turn], 0)[0]!
    expect(first!.now).toMatchObject({ rotate: 90, scaleX: 2, scaleY: 2 })
    const middle = alone.box.x + alone.box.w / 2
    expect(first!.box.x + first!.box.w / 2 + first!.now!.x).toBeCloseTo(middle)
    expect(first!.now!.y).toBeCloseTo(first!.box.x + first!.box.w / 2 - middle)
  })

  it("makes room in the line for a part that grows", () => {
    const layer = laidText(face, [["No more tabs"]])
    const grow: Track = { part: { start: 3, end: 7 }, keys: [{ at: 0, scale: 1.5 }] }
    const [before, grown, after] = drawn(layer, [grow], 0)
    const right = grown!.box.x + grown!.box.w / 2 + (grown!.box.w * 1.5) / 2
    expect(before!.now).toBeUndefined()
    expect(after!.box.x).toBeGreaterThan(right)
    expect(drawn(layer, [], 0)[0]!.box.w + grown!.box.w / 2).toBeCloseTo(after!.box.x + after!.box.w)
  })

  it("splits as people read", () => {
    const words = (text: string) => wordStarts(text).map((start, at, all) => text.slice(start, all[at + 1]).trim())
    expect(words("Don't wait, go!")).toEqual(["Don't", "wait,", "go!"])
    expect(words("今日は速い。").length).toBeGreaterThan(1)
    expect(words("(beta) v2.0")).toEqual(["(beta)", "v2.0"])
    const glyph = (cluster: number) => ({ id: 1, cluster, x: 0, advance: 1, dx: 0, dy: 0 })
    expect(cutsOf("مرحبا", [4, 3, 2, 1, 0].map(glyph)).map(({ text }) => text)).toEqual(["مرحبا"])
    expect(cutsOf("e\u0301a", [0, 1, 2].map(glyph)).map(({ text }) => text)).toEqual(["e\u0301", "a"])
  })
})

describe("typing", () => {
  it("shows whole letters one after another, with a caret after the last when it is asked for", () => {
    const layer = laidText(face, [["Việt Nam, "], ["go."]])
    const typing: Track = {
      caret: true,
      keys: [
        { at: 0, typed: 0 },
        { at: 4, typed: 1, ease: "even" },
      ],
    }
    expect(glyphsOf(drawn(layer, [typing], 0))).toEqual([])
    const counts = Array.from({ length: 41 }, (_, at) => glyphsOf(drawn(layer, [typing], at / 10)).length)
    expect(counts).toEqual(counts.toSorted((one, other) => one - other))
    expect(counts.at(-1)).toBe(designOf(layer).length)
    const half = drawn(layer, [typing], 2)
    expect(half.at(-1)).toMatchObject({ glyphs: [], color: hexOf([17, 17, 17]) })
    expect(half.at(-1)!.bars![0]!.x).toBeGreaterThan(glyphsOf(half).at(-1)!.x)
    expect(drawn(layer, [{ keys: typing.keys }], 2).every(({ bars }) => bars === undefined)).toBe(true)
  })

  it("keeps the caret on while letters come, then lets it blink, and fades it with its text", () => {
    const layer = laidText(face, [["go now"]])
    const typing: Track = {
      caret: true,
      keys: [
        { at: 1, typed: 0 },
        { at: 3, typed: 0.5, ease: "even" },
        { at: 6, typed: 0.5 },
        { at: 8, typed: 1, ease: "even" },
      ],
    }
    const caretAt = (beat: number, more: readonly Track[] = []) =>
      drawn(layer, [typing, ...more], beat).find(({ glyphs, bars }) => glyphs.length === 0 && bars !== undefined)
    const shown = (beats: readonly number[]) => beats.map((beat) => caretAt(beat) !== undefined)
    expect(shown([0.5, 1, 1.7, 2.3, 2.9])).toEqual([false, true, true, true, true])
    expect(shown([3.5, 4.5, 5.5, 6.5, 7.5])).toEqual([true, false, true, true, true])
    expect(shown([8.5, 9.5, 10.5, 11.5])).toEqual([true, false, true, false])
    const leaves: Track = {
      by: "word",
      keys: [
        { at: 10, opacity: 1 },
        { at: 11, opacity: 0, ease: "even" },
      ],
    }
    expect(caretAt(10.5, [leaves])!.now!.opacity).toBeCloseTo(0.5)
  })
})

describe("counting", () => {
  it("keeps the form of the number in the design", () => {
    for (const [text, value, shown] of [
      ["$1,204", 87, "87"],
      ["1.204.500 đ", 56789, "56.789"],
      ["98%", 4.4, "4"],
      ["$4.2M", 0.31, "0.3"],
      ["1 204,50 kr", 1000.5, "1 000,50"],
      ["1,204.50", 999, "999.00"],
      ["12", -3.2, "−3"],
      ["1", 1904, "1,904"],
      ["Q3 2026", 0, "0"],
      ["May 12, 2026", 31, "31"],
      ["0.125", 0.5, "0.500"],
      ["-5", -12, "-12"],
      ["10-5", 3, "3"],
      ["2 of 10", 1, "1"],
      ["2026", 1990, "1990"],
      ["1.204.500,75 đ", 3000, "3.000,00"],
      ["1 đ", 18500000, "18.500.000"],
      ["2,5 km", 1200.4, "1.200,4"],
      ["1904", 12000, "12000"],
      ["6:28", 65, "1:05"],
      ["06:28 left", 5, "00:05"],
      ["1:06:28", 3725, "1:02:05"],
    ] as const) {
      const form = numberFormOf(text)!
      expect(written(value, form)).toBe(shown)
      expect(text).toContain(written(numberValueOf(form), form))
    }
  })

  it("keeps every digit in its place while it runs, and ends in the design", () => {
    const layer = laidText(face, [["$1,204"]], { align: "center" })
    const at = (count: number) => glyphsOf(drawn(layer, [{ keys: [{ at: 0, count }] }], 0))
    const xs = at(1111).map(({ x }) => Math.round(x))
    expect(at(1198).map(({ x }) => Math.round(x))).toEqual(xs)
    expect(at(1204)).toEqual(designOf(layer))
    expect(at(9)).toHaveLength(2)
  })
})

describe("other words in the same place", () => {
  const swap = (at: number) =>
    drawn(
      laidText(face, [["Plan your ", { text: "launch", color: hexOf([26, 92, 255]) }, " faster"]]),
      [
        {
          keys: [
            { at: 0, text: "Plan your week faster" },
            { at: 1, text: "Plan your launch faster", ease: "even" },
          ],
        },
      ],
      at,
    )

  it("rolls only the letters that change, in the colour of the word they stand for", () => {
    const [start, middle, end] = [swap(0), swap(0.5), swap(1)]
    expect(glyphsOf(end)).toEqual(glyphsOf(drawn(laidText(face, [["Plan your ", "launch", " faster"]]), [], 0)))
    const rolling = middle.filter(({ clip }) => clip !== undefined)
    expect(rolling.length).toBeGreaterThan(0)
    expect(rolling.every(({ color }) => color === hexOf([26, 92, 255]))).toBe(true)
    expect(start[1]!.color).toBe(hexOf([26, 92, 255]))
    const last = (pieces: readonly TypePiece[]) => Math.max(...glyphsOf(pieces).map(({ x }) => x))
    expect(last(middle)).toBeGreaterThan(last(start))
    expect(last(middle)).toBeLessThan(last(end))
  })

  const lined = (from: string, to: string, at: number, layer = laidText(face, [["The washer"]])) =>
    drawn(
      layer,
      [
        {
          keys: [
            { at: 0, text: from },
            { at: 1, text: to, ease: "even" },
          ],
        },
      ],
      at,
    )
  const rowsOf = (pieces: readonly TypePiece[]) => [...new Set(glyphsOf(pieces).map(({ y }) => Math.round(y)))]

  it("starts a new line where the new words have one, and draws no sign for it", () => {
    const end = lined("The washer", "Yours\nat 19:00", 1)
    const laid = drawn(laidText(face, [["Yours"], ["at 19:00"]]), [], 0)
    const placed = (pieces: readonly TypePiece[]) =>
      glyphsOf(pieces).map(({ id, x, y }) => [id, Math.round(x), Math.round(y)])
    expect(placed(end)).toEqual(placed(laid))
    expect(placed(lined("Yours\nat 19:00", "The washer", 0))).toEqual(placed(laid))
    const midway = lined("Yours\nat 19:00", "Yours\nat 20:00", 0.5)
    expect(rowsOf(midway.filter(({ clip }) => clip === undefined))).toEqual(rowsOf(laid))
  })

  it("keeps the words in the middle of their box when a line comes or goes", () => {
    const [first, second] = laidText(face, [["The washer,"], ["tonight"]]).text!.lines
    const middle = (lines: readonly (typeof first)[], y: number) => ({
      ...laidText(face, [["The washer,"], ["tonight"]]),
      box: { x: 0, y: 0, w: 1200, h: 440 } as Layer["box"],
      text: { lines: lines.map((line, at) => ({ ...line!, y: y + at * 110 })) },
    })
    const one = rowsOf(drawn(middle([first], 165), [], 0))
    const two = rowsOf(drawn(middle([first, second], 110), [], 0))
    expect(rowsOf(lined("The washer,", "Yours\nat 19:00", 1, middle([first], 165)))).toEqual(two)
    expect(rowsOf(lined("The washer,", "a\n\nb", 1, middle([first], 165)))).toEqual([one[0]! - 110, one[0]! + 110])
  })

  it("takes an underline and a line's own move along while a line comes", () => {
    const laid = laidText(face, [["The washer"]], { underline: true })
    const layer = {
      ...laid,
      box: { x: 0, y: 0, w: 1200, h: 440 } as Layer["box"],
      text: { lines: laid.text!.lines.map((line) => ({ ...line, y: 165 })) },
    }
    const changing = (at: number) => lined("The washer", "The washer\nis yours", at, layer)
    const under = ({ bars, glyphs }: TypePiece) => Math.round(bars![0]!.y - glyphs[0]!.y)
    const [before, ...during] = [0, 0.02, 0.5, 0.98, 1].map((at) => under(changing(at)[0]!))
    expect(during).toEqual([before, before, before, before])
    const rising: Track = {
      by: "line",
      each: 0.5,
      keys: [
        { at: 0, y: 120 },
        { at: 1, y: 0, ease: "even" },
      ],
    }
    const places = (from: string, to: string, at: number) => {
      const keys = [
        { at: 0, text: from },
        { at: 1, text: to, ease: "even" as const },
      ]
      const shown = drawn(layer, [{ keys }, rising], at).filter(({ now }) => now === undefined || now.opacity > 0.9)
      return new Set(shown.map(({ now, glyphs }) => Math.round(((now?.y ?? 0) + glyphs[0]!.y) / 10)))
    }
    for (const [from, to] of [
      ["The washer", "Yours\nat 19:00"],
      ["Monday\nTuesday", "Tuesday\nWednesday"],
    ] as const)
      expect(places(from, to, 0.9999)).toEqual(places(from, to, 1))
    const first = (text: string) => glyphsOf(lined("The washer", text, 1, layer))[0]!.x
    expect(first("\n19:00")).toBe(first("19:00"))
  })

  it("pairs the words that stay and the words that take each other's place", () => {
    const { same, changed } = pairedWords(["Plan", "your", "week"], ["Plan", "all", "of", "your", "year"])
    expect(same).toEqual([
      [0, 0],
      [1, 3],
    ])
    expect(changed).toEqual([[2, 4]])
  })
})

describe("marks and weight", () => {
  it("draws a marker behind a part, line after line", () => {
    const layer = laidText(face, [["Ship it before"], ["lunch, not later"]])
    const bars = (mark: number) =>
      drawn(layer, [{ part: { start: 8, end: 20 }, keys: [{ at: 0, mark, markFill: hexOf([255, 238, 0]) }] }], 0)[0]!
    expect(bars(0.3)).toMatchObject({ color: hexOf([255, 238, 0]), glyphs: [], bars: [{}] })
    expect(bars(1).bars).toHaveLength(2)
    const full = bars(1).bars!
    expect(bars(0.3).bars![0]!.w).toBeCloseTo(0.3 * (full[0]!.w + full[1]!.w))
  })

  it("grows bold letter by letter and stays in the middle", () => {
    const layer = laidText(face, [["Louder"]], { align: "center", weight: 300 })
    const bold: Track = {
      by: "letter",
      each: 1,
      keys: [
        { at: 0, weight: 300 },
        { at: 1, weight: 900 },
      ],
    }
    const pieces = drawn(layer, [bold], 3)
    expect(new Set(pieces.map((piece) => piece.face.weight))).toEqual(new Set([900, 300]))
    const middle = (all: readonly TypePiece[]) => (all[0]!.box.x + all.at(-1)!.box.x + all.at(-1)!.box.w) / 2
    expect(middle(pieces)).toBeCloseTo(600, 1)
    expect(pieces.at(-1)!.box.x + pieces.at(-1)!.box.w).toBeGreaterThan(
      drawn(layer, [], 0)[0]!.box.x + drawn(layer, [], 0)[0]!.box.w,
    )
  })
})
