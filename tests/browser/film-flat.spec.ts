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
