import { expect, test } from "vitest"
import { outlineOf } from "./outline.js"
import { type Box, piecesIn, type Picture } from "./pieces.js"
import { itemsIn } from "./items.js"
import { standsIn } from "./plan.js"
import { raised } from "./raised.js"

type Mark = Box & { readonly ink: readonly [number, number, number] }
const white = [255, 255, 255] as const
const ink = [20, 20, 20] as const

function screen(marks: readonly Mark[], width = 480, height = 300): Picture {
  const data = new Uint8ClampedArray(width * height * 4).fill(255)
  for (const mark of marks)
    for (let y = mark.y; y < mark.y + mark.height; y++)
      for (let x = mark.x; x < mark.x + mark.width; x++) data.set(mark.ink, (y * width + x) * 4)
  return { data, width, height }
}

const box = (x: number, y: number, width: number, height: number, colour: Mark["ink"] = ink): Mark => ({
  x,
  y,
  width,
  height,
  ink: colour,
})

const boxed = ({ x, y, width, height }: Box) => [x, y, width, height]

test("a screenshot comes apart into its cards, and a card into its words", () => {
  const card = box(60, 40, 200, 120, [240, 240, 240])
  const words = [box(80, 60, 8, 12), box(92, 60, 8, 12), box(300, 200, 8, 12)]
  const { pieces, ground } = piecesIn(screen([card, ...words]))

  expect(ground).toBe(0xffffff)
  expect(pieces.map(boxed)).toEqual(
    [card, words[2]!, words[0]!, words[1]!].map(boxed).toSorted((a, b) => a[0]! - b[0]!),
  )
  const [found] = pieces
  expect([found!.own, found!.deep]).toEqual([0xf0f0f0, 0])
  expect(pieces.filter(({ under }) => under === 0).map(({ deep }) => deep)).toEqual([1, 1])
})

test("a button drawn as a thin line is one solid, with what is written on it", () => {
  const rim = box(100, 100, 60, 40, [200, 200, 200])
  const inner = box(102, 102, 56, 36, white)
  const sign = box(124, 112, 10, 14)
  const { pieces } = piecesIn(screen([rim, inner, sign]))

  expect(pieces.map(boxed)).toEqual([boxed(rim), boxed(sign)])
  expect(pieces[0]!.cells.length).toBe(60 * 40)
  expect(pieces[1]!.under).toBe(0)
})

test("an outline keeps the hole in a letter, and its solid is closed", () => {
  const picture = screen([box(50, 50, 40, 60), box(62, 62, 16, 36, white)])
  const { pieces } = piecesIn(picture)
  const [shape, ...more] = outlineOf(pieces[0]!, picture.data, picture.width)

  expect([more.length, shape!.around.length, shape!.holes.map((hole) => hole.length)]).toEqual([0, 8, [8]])
  const solid = raised([{ shapes: [shape!], high: 10, round: 1, index: 0 }], 12)
  const { array } = solid.getAttribute("position")
  let six = 0
  for (let at = 0; at < array.length; at += 9) {
    const [a, b, c, d, e, f, g, h, i] = Array.from(array.slice(at, at + 9)) as [
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
    ]
    six += a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g)
  }
  const full = (40 * 60 - 16 * 36) * 10
  expect(six / 6).toBeGreaterThan(full * 0.96)
  expect(six / 6).toBeLessThan(full)
})

test("the bars of a chart stand up from one line, and cards stand up from their lower edge", () => {
  const all = { x: 0, y: 0, width: 480, height: 300 }
  const bars = [200, 150, 90].map((long, at) => box(40, 40 + at * 40, long, 16, [230, 90, 20]))
  const cards = [0, 1, 2].map((at) => box(40, 20 + at * 90, 300, 70, [225, 235, 245]))
  const chart = [...standsIn(piecesIn(screen(bars)).pieces, all, 0.4).values()]
  const list = [...standsIn(piecesIn(screen(cards)).pieces, all, 0.4).values()]

  expect(chart.map(({ pivot, along, lean, order }) => [pivot[0], along, lean, order])).toEqual([
    [40, 0, 90, 0],
    [40, 0, 90, 1],
    [40, 0, 90, 2],
  ])
  expect(list.map(({ pivot, along }) => [pivot[1], along])).toEqual([
    [90, 1],
    [180, 1],
    [270, 1],
  ])
})

test("the small round button a person names is a plate of its own, with its sign on it", () => {
  const picture = screen([box(400, 250, 9, 9, [30, 90, 220]), box(403, 253, 3, 3, white)])
  const named = { x: 396, y: 246, width: 16, height: 16 }

  expect(piecesIn(picture).pieces.map(({ own }) => own)).toEqual([null])
  expect(piecesIn(picture, named).pieces.map(({ own }) => own)).toEqual([0x1e5adc, null])
})

test("columns stand up from their feet, list rows and many cards as pages", () => {
  const all = { x: 0, y: 0, width: 480, height: 300 }
  const columns = [200, 140, 60, 24].map((high, at) => box(20 + at * 110, 260 - high, 70, high, [200, 50, 40]))
  const rows = Array.from({ length: 6 }, (_, at) => box(20, 20 + at * 40, 440, 30, [225, 225, 225]))
  const signs = rows.flatMap(({ y }) => [40, 60, 80].map((x) => box(x, y + 10, 6, 10)))
  const cards = Array.from({ length: 28 }, (_, at) =>
    box(20 + (at % 7) * 64, 20 + Math.floor(at / 7) * 64, 50, 50, [225, 225, 225]),
  )
  const stood = (marks: readonly Mark[]) => [...standsIn(piecesIn(screen(marks)).pieces, all, 0.4).values()]

  expect(stood(columns).map(({ along, lean, long }) => [along, lean, long])).toEqual(
    [200, 140, 60, 24].map((high) => [1, 90, high]),
  )
  expect(stood([...rows, ...signs]).map(({ lean }) => lean)).toEqual(rows.map(() => 64))
  expect(stood(cards)).toHaveLength(28)
})

test("a crowded screen keeps its largest pieces and paints the smallest on the page", () => {
  const dots = Array.from({ length: 3000 }, (_, at) => box((at % 75) * 6, Math.floor(at / 75) * 6, 3, 3))
  const { pieces, faces } = piecesIn(screen([...dots, box(20, 260, 60, 20)]))

  expect(pieces).toHaveLength(2600)
  expect(pieces.some(({ width }) => width === 60)).toBe(true)
  expect(dots.filter(({ x, y }) => faces[(y + 1) * 480 + x + 1] === 0)).toHaveLength(401)
})

test("white cards on a pale page are cards, and a photo is one piece", () => {
  const cards = [0, 1, 2].map((at) => box(30 + at * 150, 40, 120, 100, white))
  const pale = screen([{ ...box(0, 0, 480, 300, [245, 245, 247]) }, ...cards])
  expect(piecesIn(pale).pieces.map(({ own }) => own)).toEqual([0xffffff, 0xffffff, 0xffffff])

  const photo = screen([box(100, 80, 160, 120)])
  for (let y = 80; y < 200; y++)
    for (let x = 100; x < 260; x++) photo.data[(y * 480 + x) * 4] = 40 + ((x * 37 + y * 91) % 97)
  expect(piecesIn(photo).pieces.map(({ width, own, whole }) => [width, own, whole])).toEqual([[160, null, true]])
})

test("a card inside its own soft shadow keeps its words, and cards win over the bars inside them", () => {
  const shade = (by: number): Mark => ({ ...box(60 - by, 40 - by, 240 + 2 * by, 120 + 2 * by), ink: [240, 240, 240] })
  const words = [box(80, 60, 8, 12), box(92, 60, 8, 12)]
  const lifted = piecesIn(screen([shade(4), box(60, 40, 240, 120, [254, 254, 254]), ...words])).pieces
  expect(lifted.map(({ own }) => own)).toEqual([0xfefefe, null, null])

  const cards = [0, 1, 2].map((at) => box(20, 10 + at * 96, 300, 80, [225, 235, 245]))
  const bars = [120, 90, 60].map((long, at) => box(30, 70 + at * 96, long, 8, [230, 90, 20]))
  const { pieces } = piecesIn(screen([...cards, ...bars]))
  const stood = standsIn(pieces, { x: 0, y: 0, width: 480, height: 300 }, 0.4)
  expect([...stood.keys()].map((index) => pieces[index]!.height)).toEqual([80, 80, 80])
})

test("words travel with the coloured tag they are written on", () => {
  const tags = [40, 140, 240].map((y) => box(40, y, 90, 24, [200, 220, 250]))
  const words = tags.flatMap(({ x, y }) => [box(x + 10, y + 7, 6, 10), box(x + 20, y + 7, 6, 10)])
  const { pieces } = piecesIn(screen([...tags, ...words]))
  const { all, of } = itemsIn(pieces, { x: 0, y: 0, width: 480, height: 300 }, new Map(), 1)
  expect(all.map(({ box: { width, height } }) => [width, height])).toEqual(tags.map(() => [90, 24]))
  expect(of).not.toContain(null)
})
