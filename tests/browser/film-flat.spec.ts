import { expect, test } from "./deck-test"
import { buildFilmPage, dropFilmPage, openFilmPage } from "./film-engine"
import type { flatTries } from "./film-flat-page"

type Tries = { readonly filmTries: typeof flatTries }

const [orange, white, ground] = [
  [255, 90, 31],
  [255, 255, 255],
  [220, 210, 190],
]
const spots = { button: [172, 222], card: [320, 200], corner: [600, 20] } as const

const far = (one: readonly number[], other: readonly number[]) =>
  Math.max(...one.map((value, part) => Math.abs(value - other[part]!)))

let built = ""
test.beforeAll(async () => {
  built = await buildFilmPage("film-flat-page.ts")
})
test.afterAll(async () => {
  await dropFilmPage(built)
})

test("the button of one shot becomes the card of the next without a jump", async ({ page }) => {
  await openFilmPage(page, built)
  const { seen, jump, failed } = await page.evaluate(
    async (at) => (window as unknown as Tries).filmTries.carried(at),
    spots,
  )

  const said = JSON.stringify({ seen, jump })
  expect(failed).toEqual([])
  expect(far(seen.pressed!.button!, orange), said).toBeLessThan(3)
  expect(far(seen.settled!.card!, white), said).toBeLessThan(3)
  expect(far(seen.settled!.button!, ground), said).toBeLessThan(3)
  expect(far(seen.settled!.corner!, ground), said).toBeLessThan(3)
  expect(jump, said).toBeLessThan(0.01)
})

test("a flat film exports with its own length and colours", async ({ page }) => {
  await openFilmPage(page, built)
  const { long, colours, failed } = await page.evaluate(
    async (at) => (window as unknown as Tries).filmTries.exported(at, 2.9),
    [spots.card, spots.corner],
  )

  expect(failed).toEqual([])
  expect(long).toBeCloseTo(3, 1)
  expect(far(colours[0]!, white), JSON.stringify(colours)).toBeLessThan(8)
  expect(far(colours[1]!, ground), JSON.stringify(colours)).toBeLessThan(8)
})

test("words, labels, faded and distant layers carry on without a jump, over a new ground", async ({ page }) => {
  await openFilmPage(page, built)
  const { jump, failed } = await page.evaluate(async () => (window as unknown as Tries).filmTries.manyAtOnce())

  expect(failed).toEqual([])
  expect(jump).toBeLessThan(0.002)
})

test("the shadow of a lifted picture follows what is in it, not its box", async ({ page }) => {
  await openFilmPage(page, built)
  const { colours, failed } = await page.evaluate(async (at) => (window as unknown as Tries).filmTries.lifted(at), [
    [320, 219],
    [259, 217],
    [600, 20],
  ] as const)
  const [below, corner, empty] = colours.map(([red]) => red!)

  expect(failed).toEqual([])
  expect(empty! - below!, JSON.stringify(colours)).toBeGreaterThan(20)
  expect(empty! - corner!, JSON.stringify(colours)).toBeLessThan((empty! - below!) / 3)
})

test("half see-through layers stay half see-through while one of them moves", async ({ page }) => {
  await openFilmPage(page, built)
  const { colours, failed } = await page.evaluate(async (at) => (window as unknown as Tries).filmTries.half(at), [
    [130, 160],
    [290, 160],
    [400, 160],
  ] as const)

  expect(failed).toEqual([])
  for (const [moves, rests] of colours) expect(far(moves!, rests!), JSON.stringify(colours)).toBeLessThan(4)
})

test("a join lies half over the end of one shot and half over the start of the next", async ({ page }) => {
  await openFilmPage(page, built)
  const { still, joins, failed } = await page.evaluate(async () => (window as unknown as Tries).filmTries.joined())

  const said = JSON.stringify({ still, joins })
  expect(failed).toEqual([])
  for (const each of still) expect(each, said).toBe(0)
  for (const each of joins) expect(each, said).toBeGreaterThan(0.1)
})

test("a row leaves its list whole, and what points at it goes along on top", async ({ page }) => {
  await openFilmPage(page, built)
  const { colours, failed } = await page.evaluate(async (at) => (window as unknown as Tries).filmTries.taken(at), [
    [425, 100],
    [380, 100],
    [125, 100],
    [510, 310],
  ] as const)

  expect(failed).toEqual([])
  const wanted = [[28, 27, 25], [40, 90, 200], white, ground]
  wanted.forEach((colour, at) => expect(far(colours[at]!, colour), JSON.stringify(colours)).toBeLessThan(4))
})

test("a ground drifts on under a cut, turns from a layer outwards, and answers a press", async ({ page }) => {
  await openFilmPage(page, built)
  const { failed, ...seen } = await page.evaluate(
    async ([near, distant]) => (window as unknown as Tries).filmTries.grounds(near, distant),
    [
      [130, 163],
      [600, 20],
    ] as const,
  )

  const [said, blue] = [JSON.stringify(seen), [26, 92, 255]]
  expect(failed).toEqual([])
  expect(seen.drifts, said).toBeGreaterThan(4)
  expect(seen.cut, said).toBeLessThan(4)
  expect(far(seen.turning[0]!, blue), said).toBeLessThan(3)
  expect(far(seen.turning[1]!, blue), said).toBeGreaterThan(60)
  for (const colour of seen.turned) expect(far(colour, blue), said).toBeLessThan(8)
  expect(seen.waves[0], said).toBe(0)
  expect(seen.waves[1], said).toBeGreaterThan(100)
  expect(seen.waves[2], said).toBeLessThan(10)
})

test("a moving ground goes with its shot through a join, a carry and a camera move", async ({ page }) => {
  await openFilmPage(page, built)
  const { failed, ...seen } = await page.evaluate(
    async (spots) => (window as unknown as Tries).filmTries.groundsJoined(spots),
    { accent: [270, 330], pushed: [610, 180], beside: [340, 180] } as const,
  )

  const [said, blue, cream] = [JSON.stringify(seen), [26, 92, 255], [244, 241, 234]]
  expect(failed).toEqual([])
  expect(far(seen.halfway.accent!, cream), said).toBeGreaterThan(30)
  expect(far(seen.halfway.pushed!, blue), said).toBeLessThan(4)
  expect(far(seen.halfway.beside!, cream), said).toBeLessThan(4)
  expect(seen.carried, said).toBeLessThan(4)
  expect(seen.beside, said).toBeGreaterThan(30)
  expect(seen.further, said).toBeLessThan(8)
  expect(far(seen.late[0]!, cream), said).toBeLessThan(4)
  expect(far(seen.late[1]!, blue), said).toBeLessThan(4)
})

test("a recording in a layer starts where it is told, stops, runs on faster and holds its end", async ({ page }) => {
  await openFilmPage(page, built)
  const frames = [6, 40, 20, 52, 70]
  const { seen, kept, failed } = await page.evaluate(
    async (at) => (window as unknown as Tries).filmTries.recorded(at),
    frames,
  )

  expect(failed).toEqual([])
  const wanted = [0.235, 0.6, 0.527, 0.787, 1]
  wanted.forEach((share, at) => {
    expect(Math.abs(seen[at]! - share), JSON.stringify(seen)).toBeLessThan(0.04)
    expect(Math.abs(kept[at]! - share), JSON.stringify(kept)).toBeLessThan(0.04)
  })
})

test("an exported film stands still where its layers do, and goes on after", async ({ page }) => {
  await openFilmPage(page, built)
  const { kept, failed } = await page.evaluate(
    async (at) => (window as unknown as Tries).filmTries.paused(at),
    [6, 13, 24, 34, 39, 47],
  )

  expect(failed).toEqual([])
  const wanted = [0.042, 0.5, 0.5, 0.5, 0.792, 1]
  wanted.forEach((share, at) => expect(Math.abs(kept[at]! - share), JSON.stringify(kept)).toBeLessThan(0.02))
})

test("a layer is found where it is drawn, and a changed shot is tried without saving it", async ({ page }) => {
  await openFilmPage(page, built)
  const { names, down, seen, failed } = await page.evaluate(async () =>
    (window as unknown as Tries).filmTries.touched(),
  )

  expect(failed).toEqual([])
  expect(names.slice(0, 1)).toEqual(["send"])
  expect(down).toBeGreaterThan(0.1)
  expect(seen).toEqual(seen.map(() => true))
})

test("a paused picture is one sharp instant, while the film keeps its smear", async ({ page }) => {
  await openFilmPage(page, built)
  const { seen, smeared, failed } = await page.evaluate(
    async (plain) => (window as unknown as Tries).filmTries.sharp(18, 70, plain),
    [ground, white, [40, 90, 200]],
  )

  expect(failed).toEqual([])
  expect(smeared).toBeGreaterThan(7)
  expect(Math.max(...seen), JSON.stringify(seen)).toBeLessThan(5)
})
