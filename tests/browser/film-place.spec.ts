import { expect, test } from "./deck-test"
import { sampleActor, sampleFilm, sampleShot } from "../../packages/film/src/testing/sample-film.ts"
import { buildFilmPage, dropFilmPage, openFilmPage } from "./film-engine"
import type { placeTries } from "./film-place-page"

type Tries = { readonly filmTries: typeof placeTries }

const toy = { id: "toy", from: { media: "toy" }, made: { cut: "toy" }, thick: 0.6, colors: [] }
const street = { id: "street", from: { media: "street" }, made: { depth: "depth" }, thick: 1, colors: [] }
const props = {
  lens: 0.8,
  depths: "0.5 100",
  spot: "0 -1.5 -6",
  tall: 2,
  sun: "90 45",
  sunlight: 0.7,
  skylight: 0.3,
  view1: "0 0 0 0 0 0 -6 28.8",
}
const inStreet = (more: object, stops: object = {}) =>
  sampleFilm({
    bpm: 120,
    shots: [
      sampleShot({
        beats: 4,
        ...stops,
        actors: [sampleActor({ cast: "toy" }), sampleActor({ cast: "street", form: "photo" })],
        set: { name: "place", props: { ...props, ...more } },
      }),
    ],
    material: [toy, street],
  })

const apart = (colour: readonly number[], wanted: readonly number[]) =>
  Math.max(...colour.map((value, at) => Math.abs(value - wanted[at]!)))

let built = ""
test.beforeAll(async () => {
  built = await buildFilmPage("film-place-page.ts")
})
test.afterAll(async () => {
  await dropFilmPage(built)
})

test("a product stands on the ground of a photo, throws its shadow there, and the camera flies in to it", async ({
  page,
}) => {
  await openFilmPage(page, built)
  const tried = await page.evaluate(
    async (film) => (window as unknown as Tries).filmTries.placed(film, [0, 47]),
    inStreet({ view2: "1 0 -0.6 -2.5 0 -0.6 -6 28.8" }),
  )

  expect(tried.failed).toEqual([])
  const [far, near] = tried.seen
  const seen = JSON.stringify(tried.seen)
  expect(apart(far!.sky, [120, 170, 220]), seen).toBeLessThan(12)
  expect(apart(far!.sunny, [150, 145, 130]), seen).toBeLessThan(12)
  expect(apart(far!.beyond, [150, 145, 130]), seen).toBeLessThan(12)
  expect(far!.shade[0], seen).toBeLessThan(far!.sunny[0]! * 0.75)
  expect(Math.abs(far!.foot - 123), seen).toBeLessThan(8)
  expect(near!.foot - near!.top, seen).toBeGreaterThan((far!.foot - far!.top) * 1.3)
})

test("a product that is stopped in its fall hangs in the air, and lands once it is let go", async ({ page }) => {
  await openFilmPage(page, built)
  const tried = await page.evaluate(
    async (film) => (window as unknown as Tries).filmTries.placed(film, [22, 34, 47]),
    inStreet({ lands: 2, hand: 0 }, { freeze: 1.8, thaw: 3 }),
  )

  expect(tried.failed).toEqual([])
  const [stopped, still, landed] = tried.seen
  const seen = JSON.stringify(tried.seen)
  expect(stopped!.top, seen).toBeLessThan(landed!.top - 20)
  expect(Math.abs(still!.foot - stopped!.foot), seen).toBeLessThan(2)
  expect(Math.abs(landed!.top - 55), seen).toBeLessThan(8)
})
