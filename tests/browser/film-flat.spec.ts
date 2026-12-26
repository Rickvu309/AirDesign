import { expect, test } from "./deck-test"
import { buildFilmPage, dropFilmPage, openFilmPage } from "./film-engine"
import type { flatTries } from "./film-flat-page"

type Tries = { readonly filmTries: typeof flatTries }

const [orange, white, ground] = [
  [255, 90, 31],
  [255, 255, 255],
  [220, 210, 190],
]
const spots = { button: [172, 222], card: [320, 200], corner: [600, 20] } as const

const far = (one: readonly number[], other: readonly number[]) =>
  Math.max(...one.map((value, part) => Math.abs(value - other[part]!)))

let built = ""
test.beforeAll(async () => {
  built = await buildFilmPage("film-flat-page.ts")
})
test.afterAll(async () => {
  await dropFilmPage(built)
})

test("the button of one shot becomes the card of the next without a jump", async ({ page }) => {
  await openFilmPage(page, built)
  const { seen, jump, failed } = await page.evaluate(
    async (at) => (window as unknown as Tries).filmTries.carried(at),
    spots,
  )

  const said = JSON.stringify({ seen, jump })
  expect(failed).toEqual([])
  expect(far(seen.pressed!.button!, orange), said).toBeLessThan(3)
  expect(far(seen.settled!.card!, white), said).toBeLessThan(3)
  expect(far(seen.settled!.button!, ground), said).toBeLessThan(3)
  expect(far(seen.settled!.corner!, ground), said).toBeLessThan(3)
  expect(jump, said).toBeLessThan(0.01)
})

test("a flat film exports with its own length and colours", async ({ page }) => {
  await openFilmPage(page, built)
  const { long, colours, failed } = await page.evaluate(
    async (at) => (window as unknown as Tries).filmTries.exported(at, 2.9),
    [spots.card, spots.corner],
  )

  expect(failed).toEqual([])
  expect(long).toBeCloseTo(3, 1)
  expect(far(colours[0]!, white), JSON.stringify(colours)).toBeLessThan(8)
  expect(far(colours[1]!, ground), JSON.stringify(colours)).toBeLessThan(8)
})

test("words, labels, faded and distant layers carry on without a jump, over a new ground", async ({ page }) => {
  await openFilmPage(page, built)
  const { jump, failed } = await page.evaluate(async () => (window as unknown as Tries).filmTries.manyAtOnce())

  expect(failed).toEqual([])
  expect(jump).toBeLessThan(0.002)
})

test("the shadow of a lifted picture follows what is in it, not its box", async ({ page }) => {
  await openFilmPage(page, built)
  const { colours, failed } = await page.evaluate(async (at) => (window as unknown as Tries).filmTries.lifted(at), [
    [320, 219],
    [259, 217],
    [600, 20],
  ] as const)
  const [below, corner, empty] = colours.map(([red]) => red!)

  expect(failed).toEqual([])
  expect(empty! - below!, JSON.stringify(colours)).toBeGreaterThan(20)
  expect(empty! - corner!, JSON.stringify(colours)).toBeLessThan((empty! - below!) / 3)
})

test("half see-through layers stay half see-through while one of them moves", async ({ page }) => {
  await openFilmPage(page, built)
  const { colours, failed } = await page.evaluate(async (at) => (window as unknown as Tries).filmTries.half(at), [
    [130, 160],
    [290, 160],
    [400, 160],
  ] as const)

  expect(failed).toEqual([])
  for (const [moves, rests] of colours) expect(far(moves!, rests!), JSON.stringify(colours)).toBeLessThan(4)
})

test("a join lies half over the end of one shot and half over the start of the next", async ({ page }) => {
  await openFilmPage(page, built)
  const { still, joins, failed } = await page.evaluate(async () => (window as unknown as Tries).filmTries.joined())

  const said = JSON.stringify({ still, joins })
  expect(failed).toEqual([])
  for (const each of still) expect(each, said).toBe(0)
  for (const each of joins) expect(each, said).toBeGreaterThan(0.1)
})

test("a row leaves its list whole, and what points at it goes along on top", async ({ page }) => {
  await openFilmPage(page, built)
  const { colours, failed } = await page.evaluate(async (at) => (window as unknown as Tries).filmTries.taken(at), [
    [425, 100],
    [380, 100],
    [125, 100],
    [510, 310],
  ] as const)

  expect(failed).toEqual([])
  const wanted = [[28, 27, 25], [40, 90, 200], white, ground]
  wanted.forEach((colour, at) => expect(far(colours[at]!, colour), JSON.stringify(colours)).toBeLessThan(4))
})
