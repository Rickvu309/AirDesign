import { expect, test } from "./deck-test"
import { buildFilmPage, dropFilmPage, openFilmPage } from "./film-engine"
import type { lineTries } from "./film-lines-page"

type Tries = { readonly filmTries: typeof lineTries }
type Mover = Parameters<typeof lineTries.seen>[0]

let built = ""
test.beforeAll(async () => {
  built = await buildFilmPage("film-lines-page.ts")
})
test.afterAll(async () => {
  await dropFilmPage(built)
})

test("thin lines keep their strength while a video drifts, and are sharp once it rests", async ({ page }) => {
  await openFilmPage(page, built)
  const seen = async (mover: Mover, from: number, count: number) =>
    page.evaluate(async (asked) => (window as unknown as Tries).filmTries.seen(asked.mover, asked.frames), {
      mover,
      frames: Array.from({ length: count }, (_, at) => from + at),
    })

  const [resting] = await seen("nothing", 30, 1)
  for (const [name, line] of Object.entries(resting!.lines)) expect(line, name).toEqual({ strongest: 255, ink: 255 })

  for (const [mover, from, count] of [
    ["camera", 20, 30],
    ["itself", 20, 30],
    ["join", 60, 20],
  ] as const) {
    const pictures = await seen(mover, from, count)
    for (const name of Object.keys(resting!.lines)) {
      const strengths = pictures.map(({ lines }) => lines[name]!.strongest)
      const said = `${mover} ${name} ${String(strengths)}`
      expect(Math.max(...strengths) - Math.min(...strengths), said).toBeLessThan(45)
      for (const { lines } of pictures) expect(Math.abs(lines[name]!.ink - 255), said).toBeLessThan(45)
    }
    for (const { dots } of pictures) expect(dots, mover).toBeGreaterThan(resting!.dots * 0.4)
  }
})

test("the edge of a cut picture or card glides instead of jumping from pixel to pixel", async ({ page }) => {
  await openFilmPage(page, built)
  const places = await page.evaluate(
    async (frames) => (window as unknown as Tries).filmTries.edges(frames),
    Array.from({ length: 24 }, (_, at) => 20 + at * 2),
  )
  for (const [name, seen] of Object.entries(places)) {
    const steps = seen.slice(1).map((place, at) => Math.abs(place - seen[at]!))
    expect(Math.max(...steps), `${name} ${String(seen.map((place) => place.toFixed(2)))}`).toBeLessThan(0.3)
    expect(Math.abs(seen.at(-1)! - seen[0]!), name).toBeGreaterThan(1.5)
  }
})

test("a picture in a circle is as sharp as the same picture in a square", async ({ page }) => {
  await openFilmPage(page, built)
  const { shades, apart } = await page.evaluate(async () => (window as unknown as Tries).filmTries.inCircle())
  expect(shades).toBeGreaterThan(5)
  expect(apart).toBeLessThanOrEqual(1)
})

test("a dark screenshot that fills its white card has no light hair around it", async ({ page }) => {
  await openFilmPage(page, built)
  const brightest = async (hole: boolean) =>
    page.evaluate(async (open) => (window as unknown as Tries).filmTries.brightestInCard(open), hole)
  expect(await brightest(false)).toBe(0)
  expect(await brightest(true)).toBe(255)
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
