import { expect, it } from "vitest"
import { type Brush, type Layer, type Region, type Sheet, sheets } from "./brush.js"
import { by } from "./geometry.js"
import { movedBy, smearer, type Way } from "./smear.js"

type Copies = Sheet & { places: number[] }

function sheetOf(width: number, height: number): Copies {
  const places: number[] = []
  let across = 0
  const brush = {
    save: () => undefined,
    restore: () => undefined,
    fillRect: () => undefined,
    clearRect: () => (places.length = 0),
    setTransform: (...[, , , , x]: number[]) => (across = x ?? 0),
    drawImage: (from: Copies, ...[, , , , x]: number[]) =>
      places.push(...from.places.map((each) => each + across + (x ?? 0))),
  }
  return { width, height, places, getContext: () => brush as unknown as Brush } as unknown as Copies
}

const region: Region = { x: 0, y: 0, w: 400, h: 200 }

const moment = { open: 0, close: 1, most: 64 }
const sliding =
  (far: number): Way =>
  (beat) =>
    by(beat * far, 0)

function copiesOf(way: Way) {
  const sheet = sheetOf(400, 200)
  const onto: Layer = { sheet, brush: sheet.getContext("2d")!, region }
  const smear = smearer(sheets({ sheet: sheetOf, path: () => ({}) as Path2D }))
  let drawn = 0
  const steps = smear(onto, region, movedBy(way, moment)!, (into, before) => {
    drawn++
    ;(into.sheet as Copies).places.push(before[4] - into.region.x)
  })
  const lefts = sheet.places.toSorted((one, other) => one - other)
  return { steps, drawn, lefts }
}

it("spreads one drawing evenly over the way it moved, and centres it", () => {
  const { steps, drawn, lefts } = copiesOf(sliding(64))
  expect([steps, drawn, lefts.length]).toEqual([64, 1, 64])
  const apart = lefts.slice(1).map((each, at) => each - lefts[at]!)
  expect(Math.max(...apart) - Math.min(...apart)).toBeLessThan(1e-9)
  expect(lefts[0]! + lefts.at(-1)!).toBeCloseTo(0, 9)
})

it("draws slow movement again at every step, so it stays sharp", () => {
  expect(copiesOf(sliding(3))).toMatchObject({ steps: 4, drawn: 4 })
})

it("draws a hard cut as the two places it was in, and never the way between", () => {
  const { drawn, lefts } = copiesOf((beat) => by(beat < 0.5 ? 0 : 200, 0))
  expect(drawn).toBeLessThan(9)
  expect(new Set(lefts).size).toBe(2)
})

it("leaves no gaps where the movement starts, stops or turns", () => {
  const started = (beat: number) => Math.max(0, beat - 0.3) ** 2 * 400
  for (const way of [started, (beat: number) => -started(1 - beat), (beat: number) => Math.sin(beat * 4) * 90]) {
    const { drawn, lefts } = copiesOf((beat) => by(way(beat), 0))
    const gaps = lefts.slice(1).map((each, at) => each - lefts[at]!)
    expect(Math.max(...gaps)).toBeLessThan(2)
    expect(drawn).toBeLessThan(40)
  }
})

it("draws a layer that is squeezed at every step, and leaves one without a size alone", () => {
  expect(copiesOf((beat) => [1 + beat / 10, 0, 0, 1, 0, 0])).toMatchObject({ drawn: 32 })
  expect(movedBy((beat) => [beat, 0, 0, beat, 0, 0], moment)).toBeNull()
})
