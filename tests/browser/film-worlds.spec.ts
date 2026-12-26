import { expect, test } from "./deck-test"
import type { Film } from "../../packages/film/src/index.ts"
import { buildFilmPage, dropFilmPage, openFilmPage, toyShot } from "./film-engine"
import type { filmTries } from "./film-engine-page"

type Tries = { readonly filmTries: typeof filmTries }

let built = ""
test.beforeAll(async () => {
  built = await buildFilmPage()
})
test.afterAll(async () => {
  await dropFilmPage(built)
})

test("cloth hides a product in front of its word, is pulled off, hangs while time stops, and falls", async ({
  page,
}) => {
  const plain = toyShot("poster", 16, 1)
  const word = { text: "BỀN", place: "front", size: 1, ink: "rgb(255, 255, 255)" } as const
  const set = { name: "poster", props: { throws: "fabric", colors: "rgb(16, 192, 224)", name: "Toy" } }
  await openFilmPage(page, built)
  const tried = await page.evaluate(
    async (first) => (window as unknown as Tries).filmTries.staged(first, [1.5, 5.5, 9.5, 15.5]),
    { ...plain, shots: [{ ...plain.shots[0], word, set }] } satisfies Film,
  )

  expect(tried.failed).toEqual([])
  const [hidden, stopped, still, landed] = tried.seen
  const seen = JSON.stringify(tried.seen)
  expect(hidden!.paper, seen).toBeGreaterThan(0.015)
  expect(hidden!.thing, seen).toBeLessThan(0.03)
  expect(stopped!.thing, seen).toBeGreaterThan(0.05)
  expect(stopped!.photo, seen).toBeGreaterThan(0.04)
  expect(still!.photo, seen).toBeGreaterThan(0.04)
  expect(landed!.photo, seen).toBeLessThan(0.01)
  expect(landed!.paper, seen).toBeGreaterThan(0.015)
  expect(landed!.thing, seen).toBeGreaterThan(0.05)
})

test("a photo thrown whole is shown, and cutting it out later changes what is thrown", async ({ page }) => {
  const plain = toyShot("poster", 16, 40)
  const [toy] = plain.material
  const [shot] = plain.shots
  const whole = { ...toy!, id: "petal", from: { media: "scene" }, made: {} }
  const thrown = {
    ...plain,
    shots: [
      {
        ...shot,
        actors: [shot.actors[0], { ...shot.actors[0], cast: "petal" }],
        set: { name: "poster", props: { piece: 0.4 } },
      },
    ],
    material: [toy!, whole],
  } satisfies Film
  const cut = { ...thrown, material: [toy!, { ...whole, made: { cut: "toy" } }] } satisfies Film
  await openFilmPage(page, built)
  const tried = await page.evaluate(
    async ([first, next]) => (window as unknown as Tries).filmTries.staged(first, [6], next),
    [thrown, cut] as const,
  )

  expect(tried.failed).toEqual([])
  const [before, after] = tried.seen
  const seen = JSON.stringify(tried.seen)
  expect(after!.thing - before!.thing, seen).toBeGreaterThan(0.02)
})
