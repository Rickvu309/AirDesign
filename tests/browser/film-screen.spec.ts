import type { Page } from "@playwright/test"
import type { Film } from "../../packages/film/src/index.ts"
import { sampleActor } from "../../packages/film/src/testing/sample-film.ts"
import { expect, test } from "./deck-test"
import { buildFilmPage, dropFilmPage, openFilmPage, toyShot } from "./film-engine"
import type { filmTries } from "./film-screen-page"

type Tries = { readonly filmTries: typeof filmTries }

let built = ""
test.beforeAll(async () => {
  built = await buildFilmPage("film-screen-page.ts")
})
test.afterAll(async () => {
  await dropFilmPage(built)
})

async function pressed(page: Page, verb: string, beats: readonly number[], size: { width: number; height: number }) {
  const first = toyShot("screen", 16, 1)
  const [shot] = first.shots
  const told: Film = {
    ...first,
    shots: [
      {
        ...shot,
        actors: [sampleActor({ cast: "before" }), sampleActor({ cast: "after" })],
        set: { name: "screen", props: { press: "0.78 0.74 0.16 0.08", verb } },
      },
    ],
    material: ["before", "after"].map((id) => ({ ...first.material[0]!, id, from: { media: id }, made: {} })),
  }
  const { failed, seen } = await page.evaluate(
    async (each) => (window as unknown as Tries).filmTries.screened(each.told, each.beats, each.size),
    { told, beats, size },
  )
  expect(failed).toEqual([])
  return seen
}

test("a press on one screenshot raises the next one, which lands as the real screen", async ({ page }) => {
  await openFilmPage(page, built)
  const wide = { width: 320, height: 180 }
  const [stood, start, again, landed] = await pressed(page, "stand", [9, 1, 9, 15.5], wide)
  expect(start!.red).toBeLessThan(0.002)
  expect(stood!.red).toBeGreaterThan(0.01)
  expect(stood!.apart).toBeGreaterThan(0.1)
  expect(landed!.apart).toBeLessThan(0.02)
  expect(again).toEqual(stood)
})

for (const verb of ["tear", "pull", "sort", "pour"])
  test(`in a tall film, ${verb} moves the screenshot and lands as the real screen`, async ({ page }) => {
    await openFilmPage(page, built)
    const [moved, landed] = await pressed(page, verb, [8, 15.5], { width: 180, height: 320 })
    expect(moved!.apart).toBeGreaterThan(0.1)
    expect(landed!.apart).toBeLessThan(0.02)
  })
