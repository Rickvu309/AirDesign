import { expect, test } from "./deck-test"
import type { Film } from "../../packages/film/src/index.ts"
import { sampleActor, sampleFilm, sampleShot } from "../../packages/film/src/testing/sample-film.ts"
import { buildFilmPage, dropFilmPage, openFilmPage } from "./film-engine"
import type { filmTries } from "./film-engine-page"

type Tries = { readonly filmTries: typeof filmTries }

const ball = sampleActor({ move: { how: "spin", amount: 1, every: 1 } })
const shot = (id: string, ground: string) => sampleShot({ id, ground, beats: 0.25, floor: true, actors: [ball] })
const film: Film = sampleFilm({
  bpm: 120,
  shots: [shot("first", "rgb(134, 190, 232)"), shot("second", "rgb(17, 119, 51)")],
})
const blue = [134, 190, 232]
const green = [17, 119, 51]
const violet = [90, 60, 200]

const apart = (colour: readonly number[], wanted: readonly number[]) =>
  Math.max(...colour.map((value, at) => Math.abs(value - wanted[at]!)))
const orangeIn = ({ middle }: { readonly middle: readonly number[] }) => middle[0]! - middle[2]!

let built = ""
test.beforeAll(async () => {
  built = await buildFilmPage()
})
test.afterAll(async () => {
  await dropFilmPage(built)
})

test("a film plays, redraws only the shot that changed, and exports what was asked while the person edits on", async ({
  page,
}) => {
  await openFilmPage(page, built)
  const tried = await page.evaluate(async (first) => (window as unknown as Tries).filmTries.flow(first), film)

  expect(tried.failed).toEqual([])
  expect(tried.length).toBe(6)
  expect(tried.shares).toEqual([0, 0.5])
  expect(Math.abs(tried.click - 0.15)).toBeLessThan(0.01)
  const grounds = tried.exported.map(({ ground }, at) => apart(ground, [blue, green, blue, violet][at]!))
  expect(Math.max(...grounds), JSON.stringify(tried.exported)).toBeLessThan(10)
  for (const looks of [...tried.played, ...tried.exported]) expect(orangeIn(looks)).toBeGreaterThan(40)
})

test("a film recovers from a picture that did not load, and nothing waits forever", async ({ page }) => {
  await openFilmPage(page, built)
  const tried = await page.evaluate(async (first) => (window as unknown as Tries).filmTries.trouble(first), film)

  expect(tried.offline).toContain("no picture")
  expect(orangeIn(tried.back)).toBeGreaterThan(40)
  expect(tried.boxes).toBe(1)
  expect(orangeIn(tried.sought)).toBeGreaterThan(40)
  expect(tried.busy).toBe("done")
  expect(tried.second).toContain("already")
  expect(tried.stopped).toContain("changed my mind")
  expect(tried.closed).toEqual(["Error: the film is closed", null, "Error: the film is closed", null])
})

test("a film that is interrupted while it is drawn comes out the same", async ({ page }) => {
  await openFilmPage(page, built)
  const tried = await page.evaluate(async (first) => (window as unknown as Tries).filmTries.interrupted(first), film)

  expect(tried.sizes[0]).toBe(tried.sizes[1])
  expect(tried.apart).toBeLessThanOrEqual(12)
})

test("a shot printed inside another shot is drawn there, also two deep", async ({ page }) => {
  const still = { az: 0, el: 0, far: 3.4, mm: 50, x: 0, y: 0, roll: 0 }
  const showing = (id: string, cast: string, ground: string) =>
    sampleShot({
      id,
      ground,
      beats: 0.25,
      actors: [sampleActor({ cast, form: "print" })],
      camera: { from: still, to: still, ease: "even" },
    })
  const paper = (id: string, from: string) => ({ ...film.material[0]!, id, from: { shot: from, beat: 0 } })
  const nested: Film = {
    ...film,
    shots: [
      showing("outer", "deep", "rgb(17, 119, 51)"),
      showing("middle", "near", "rgb(90, 60, 200)"),
      { ...film.shots[0], ground: "rgb(240, 140, 40)", skipped: true },
    ],
    material: [...film.material, paper("near", "first"), paper("deep", "middle")],
  }
  await openFilmPage(page, built)
  const tried = await page.evaluate(async (first) => (window as unknown as Tries).filmTries.printed(first), nested)

  expect(tried.failed).toEqual([])
  expect(tried.wide!.height).toBeCloseTo(tried.wide!.width, 1)
  expect(tried.tall!.height).toBeCloseTo(tried.tall!.width, 1)
  for (const looks of tried.exported) expect(orangeIn(looks), JSON.stringify(tried)).toBeGreaterThan(40)
  const grounds = tried.exported.map(({ ground }, at) => apart(ground, [green, violet][at]!))
  expect(Math.max(...grounds), JSON.stringify(tried.exported)).toBeLessThan(10)
})

test("a frozen shot stands still", async ({ page }) => {
  await openFilmPage(page, built)
  const tried = await page.evaluate(async (first) => (window as unknown as Tries).filmTries.frozen(first), film)

  expect(tried.moving).toBeGreaterThan(tried.still * 3)
})
