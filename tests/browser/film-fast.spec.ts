import type { rowTries } from "../film-pages/fast-rows"
import { expect, test } from "./deck-test"
import { buildFilmPage, dropFilmPage, openFilmPage } from "./film-engine"

type Tries = { readonly filmTries: typeof rowTries }

let built = ""
test.beforeAll(async () => {
  built = await buildFilmPage("../film-pages/fast-rows.ts")
})
test.afterAll(async () => {
  await dropFilmPage(built)
})

test("letters that fly in one by one leave a smooth trail, not a row of copies", async ({ page }) => {
  await openFilmPage(page, built)
  for (const mask of [0, 1] as const) {
    const { turns, darkest } = await page.evaluate(
      async (masked) => (window as unknown as Tries).filmTries.rippled(masked),
      mask,
    )
    expect(darkest).toBeLessThan(225)
    expect(turns, `turns with mask ${String(mask)}`).toBeLessThan(16)
  }
})

test("a bar that shrinks inside a see-through group fades evenly where it was", async ({ page }) => {
  await openFilmPage(page, built)
  const row = await page.evaluate(async () => (window as unknown as Tries).filmTries.shrunk())
  const [covered, half, empty] = [500, 767, 1000].map((x) => row[x]!)
  const said = JSON.stringify({ covered, half, empty })
  expect(Math.abs(covered! - 127), said).toBeLessThan(4)
  expect(Math.abs(half! - 191), said).toBeLessThan(8)
  expect(empty, said).toBe(255)
})
