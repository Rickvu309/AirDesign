import type { liveTries } from "../film-pages/live-edges"
import { expect, test } from "./deck-test"
import { buildFilmPage, dropFilmPage, openFilmPage } from "./film-engine"

type Tries = { readonly filmTries: typeof liveTries }

let built = ""
test.beforeAll(async () => {
  built = await buildFilmPage("../film-pages/live-edges.ts")
})
test.afterAll(async () => {
  await dropFilmPage(built)
})

test("a picture drawn live while playing takes the quick edge, every other picture the smooth one", async ({
  page,
}) => {
  await openFilmPage(page, built)
  const soft = async (most: number) =>
    page.evaluate(async (steps) => (window as unknown as Tries).filmTries.softPixels(steps), most)
  expect(await soft(8)).toBe(0)
  for (const most of [1, 32, 64]) expect(await soft(most), String(most)).toBeGreaterThan(10)
})

test("a white card never lets the ground through while its screenshot slides away or stands on its head", async ({
  page,
}) => {
  await openFilmPage(page, built)
  for (const how of ["slides", "turned"] as const)
    expect(
      await page.evaluate(async (asked) => (window as unknown as Tries).filmTries.groundThroughCard(asked), how),
      how,
    ).toBe(0)
})
