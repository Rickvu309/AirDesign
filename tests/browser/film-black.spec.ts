import { expect, test } from "./deck-test"
import type { blackTries } from "./film-black-page"
import { buildFilmPage, dropFilmPage, openFilmPage } from "./film-engine"

type Tries = { readonly filmTries: typeof blackTries }

let built = ""
test.beforeAll(async () => {
  built = await buildFilmPage("film-black-page.ts")
})
test.afterAll(async () => {
  await dropFilmPage(built)
})

test("a picture turned into video without the graphics card has the same colours as with it", async ({ page }) => {
  await openFilmPage(page, built)
  const { colours, glances, size } = await page.evaluate(async () => (window as unknown as Tries).filmTries.twoWays())
  expect(size).toBe(true)
  expect(colours).toBeLessThanOrEqual(1)
  expect(glances).toBeLessThanOrEqual(1)
  expect(await page.evaluate(() => (window as unknown as Tries).filmTries.blacks())).toEqual([
    [true, true],
    [false, false],
  ])
})

test("a video whose pictures came out black is refused, a dark one that was drawn dark is not", async ({ page }) => {
  await openFilmPage(page, built)
  const refused = async (seen: number, filed: number) =>
    page.evaluate(async (shades) => (window as unknown as Tries).filmTries.refused(shades), [seen, filed] as const)
  expect(await refused(1, 0)).toBe("BlackVideo")
  expect(await refused(1, 1)).toBeNull()
  expect(await refused(0, 0)).toBeNull()
})
