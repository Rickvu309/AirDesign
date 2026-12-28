import type { blackTries } from "../film-pages/black-pictures"
import { expect, test } from "./deck-test"
import { buildFilmPage, dropFilmPage, openFilmPage } from "./film-engine"

type Tries = { readonly filmTries: typeof blackTries }

let built = ""
test.beforeAll(async () => {
  built = await buildFilmPage("../film-pages/black-pictures.ts")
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
  expect(await page.evaluate(() => (window as unknown as Tries).filmTries.blacks())).toEqual([true, false])
})

test("a video whose pictures came out black is refused, a dark one that was drawn dark is not", async ({ page }) => {
  await openFilmPage(page, built)
  const refused = async (...shades: Parameters<typeof blackTries.refused>[0]) =>
    page.evaluate(async (asked) => (window as unknown as Tries).filmTries.refused(asked), shades)
  expect(await refused("bright", "black")).toBe("BlackVideo")
  for (const look of ["bright", "black", "nearlyBlack", "caret"] as const)
    expect(await refused(look, look), look).toBeNull()
})
