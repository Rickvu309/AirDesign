import { expect, test } from "./deck-test"
import { buildFilmPage, dropFilmPage, openFilmPage } from "./film-engine"
import type { joinTries } from "./film-join-page"

type Tries = { readonly filmTries: typeof joinTries }

const [red, green, blue] = ["rgb(200, 50, 40)", "rgb(40, 140, 60)", "rgb(40, 60, 180)"] as const
const wanted = [
  [200, 50, 40],
  [40, 140, 60],
  [40, 60, 180],
].flatMap((colour) => [colour, colour])

let built = ""
test.beforeAll(async () => {
  built = await buildFilmPage("film-join-page.ts")
})
test.afterAll(async () => {
  await dropFilmPage(built)
})

const looks = [
  { colour: red, old: true },
  { colour: green, old: false },
  { colour: blue, old: true },
]

test("a film whose parts were compressed in two ways, before and after a browser update, exports whole", async ({
  page,
}) => {
  await openFilmPage(page, built)
  const film = await page.evaluate(async (each) => (window as unknown as Tries).filmTries.joined(each), looks)

  expect(film.kinds).toBe(2)
  expect(film.long).toBeCloseTo(5, 1)
  const apart = film.seen.map(({ colour }, at) =>
    Math.max(...colour.map((value, part) => Math.abs(value - wanted[at]![part]!))),
  )
  const seen = JSON.stringify(film.seen)
  expect(Math.max(...apart), seen).toBeLessThan(12)
  for (const [at, { bar }] of film.seen.entries())
    expect(Math.abs(bar - (at % 2 === 0 ? 28 : 152)), seen).toBeLessThan(4)
})

test("an export that is stopped while its last part is compressed again ends without a film", async ({ page }) => {
  await openFilmPage(page, built)
  const ended = await page.evaluate(
    async (each) => (window as unknown as Tries).filmTries.stopped(each),
    looks.slice(0, 2),
  )
  expect(ended).toBe("stopped")
})
