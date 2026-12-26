import { expect, test } from "./deck-test"
import type { Film } from "../../packages/film/src/index.ts"
import { sampleActor, sampleFilm, sampleShot } from "../../packages/film/src/testing/sample-film.ts"
import { buildFilmPage, dropFilmPage, openFilmPage } from "./film-engine"
import type { filmTries } from "./film-engine-page"

type Tries = { readonly filmTries: typeof filmTries }

let built = ""
test.beforeAll(async () => {
  built = await buildFilmPage()
})
test.afterAll(async () => {
  await dropFilmPage(built)
})

test("a quick export says where the film flashes too fast, how long a better one takes, and refuses nonsense", async ({
  page,
}) => {
  const away = sampleActor({ y: 40 })
  const run = (grounds: readonly string[]): Film => {
    const [first, ...more] = grounds.map((ground, at) =>
      sampleShot({
        id: `${at}`,
        ground,
        beats: 0.25,
        actors: [away],
        light: { az: -40, el: 45, hard: 0.7, window: 0 },
      }),
    )
    return sampleFilm({ bpm: 120, shots: [first!, ...more] })
  }
  const [dark, light] = ["rgb(20, 20, 20)", "rgb(220, 220, 220)"]
  await openFilmPage(page, built)
  const flashes = async (first: Film) =>
    page.evaluate(async (each) => (window as unknown as Tries).filmTries.flashing(each), first)
  const fast = await flashes(run([light, light, dark, light, dark, light, dark, light, dark, light, light]))
  const calm = await flashes(run([light, light, dark, dark, dark, light, light]))

  expect([fast.failed, calm.failed]).toEqual([[], []])
  expect([fast.early, fast.seen, fast.other, calm.seen, calm.found]).toEqual([0, 1, 0, 1, []])
  expect(fast.refused).toEqual(["rejected", "rejected"])
  expect(fast.again).toEqual(["rejected", "rejected", "fulfilled"])
  expect(fast.seconds[0]).toBe(0)
  expect(fast.seconds[1]).toBeGreaterThan(0)
  expect(fast.found).toEqual([{ from: 6, to: 27, count: 4, red: false, everywhere: true }])
  expect([fast.told, calm.told]).toEqual([fast.found, []])
})
