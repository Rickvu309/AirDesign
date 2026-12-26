import { expect, test } from "./deck-test"
import type { Film } from "../../packages/film/src/index.ts"
import { sampleActor, sampleFilm, sampleShot } from "../../packages/film/src/testing/sample-film.ts"
import { buildFilmPage, dropFilmPage, openFilmPage } from "./film-engine"
import type { filmTries } from "./film-engine-page"

type Tries = { readonly filmTries: typeof filmTries }

const ball = sampleActor({ move: { how: "spin", amount: 1, every: 1 } })
const light = { az: -40, el: 45, hard: 0.7, window: 0 }
const shot = (id: string, ground: string) => sampleShot({ id, ground, beats: 0.25, floor: true, actors: [ball], light })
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
  expect(Math.max(...grounds), JSON.stringify(tried.exported)).toBeLessThan(26)
  for (const looks of [...tried.played, ...tried.exported]) expect(orangeIn(looks)).toBeGreaterThan(40)
})

test("a film stands its words behind the product, says where they are, and says when their typeface is missing", async ({
  page,
}) => {
  await openFilmPage(page, built)
  const word = { text: "C_B", place: "behind", size: 0.8, ink: "rgb(20, 20, 20)" } as const
  const worded = { ...film, shots: [{ ...film.shots[0], actors: [sampleActor()], word }] } as const
  const tried = await page.evaluate(async (first) => (window as unknown as Tries).filmTries.worded(first), worded)

  const seen = JSON.stringify(tried)
  const { boxes, letters } = tried.stands
  expect(letters.map(({ text }) => text).join(""), seen).toBe("CB")
  const [left, thing, right] = [letters[0]!, boxes[0]!, letters[1]!]
  expect(left.x + left.width, seen).toBeLessThan(thing!.x + 0.03)
  expect(thing!.x + thing!.width, seen).toBeLessThan(right.x + 0.03)
  for (const { x, y, width, height } of [left, thing!, right]) {
    expect(Math.min(x, y), seen).toBeGreaterThan(-0.05)
    expect(Math.max(x + width, y + height), seen).toBeLessThan(1.05)
  }
  for (const { y, height } of tried.tails.letters) expect(y + height, seen).toBeLessThan(1)
  const [heavy, thin, again] = tried.inks
  expect(thin, seen).toBeLessThan(heavy! * 0.7)
  expect(Math.abs(again! - heavy!), seen).toBeLessThan(heavy! * 0.03)
  expect(tried.lost).toContain("no letters for 語")
  expect(tried.refused).toContain("the words")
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

const long: Film = {
  ...film,
  fps: 30,
  shots: [{ ...film.shots[0], beats: 4, floor: false, actors: [{ ...ball, form: "print" }] }],
}

test("a jump in a kept film shows the frame asked for, the same as going there step by step", async ({ page }) => {
  await openFilmPage(page, built)
  const tried = await page.evaluate(
    async (first) => (window as unknown as Tries).filmTries.jumped(first, [20, 45, 28, 59, 8]),
    long,
  )

  expect(tried.failed).toEqual([])
  expect(tried.pictures).toBeGreaterThan(50)
  expect(tried.same).toEqual([true, true, true, true, true])
})

test("a kept film plays on to its last frame after the page stalls", async ({ page }) => {
  await openFilmPage(page, built)
  const tried = await page.evaluate(async (first) => (window as unknown as Tries).filmTries.stalled(first, 20), long)

  expect(tried).toEqual({ failed: [], last: 59 })
})

test("many fast seeks in a kept film end on the last one", async ({ page }) => {
  await openFilmPage(page, built)
  const tried = await page.evaluate(
    async (first) =>
      (window as unknown as Tries).filmTries.sought(first, [20, 5, 50, 12, 45, 3, 58, 24, 9, 40, 18, 52]),
    long,
  )

  expect(tried.failed).toEqual([])
  expect(tried.after).toEqual([53])
})

test("a shot printed inside another shot is drawn there, also two deep", async ({ page }) => {
  const still = { az: 0, el: 0, far: 4.2, mm: 50, x: 0, y: 0, roll: 0 }
  const showing = (id: string, cast: string, ground: string) =>
    sampleShot({
      id,
      ground,
      beats: 0.25,
      actors: [sampleActor({ cast, form: "print" })],
      camera: { from: still, to: still, ease: "even" },
      light,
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
  expect(Math.max(...grounds), JSON.stringify(tried.exported)).toBeLessThan(36)
})

test("pictures asked for when the graphics card drops out all come once it is back", async ({ page }) => {
  await openFilmPage(page, built)
  const tried = await page.evaluate(async (first) => (window as unknown as Tries).filmTries.dropped(first), film)

  expect(tried.workers).toBe(3)
  expect(tried.failed).toEqual([])
  expect(tried.boxes).toBe(1)
  for (const looks of tried.looks)
    expect(looks === null ? 0 : orangeIn(looks), JSON.stringify(tried)).toBeGreaterThan(40)
})

test("a frozen shot stands still", async ({ page }) => {
  await openFilmPage(page, built)
  const tried = await page.evaluate(async (first) => (window as unknown as Tries).filmTries.frozen(first), film)

  expect(tried.moving).toBeGreaterThan(tried.still * 3)
})

test("a product keeps its photo's colors, and falls into clean slices", async ({ page }) => {
  const seenFrom = (
    id: string,
    form: "solid" | "cuts",
    amount: number,
    [az, el, far]: readonly [number, number, number],
  ) => {
    const still = { az, el, far, mm: 50, x: 0, y: 0, roll: 0 }
    return sampleShot({
      id,
      ground: "rgb(134, 200, 134)",
      beats: 4,
      floor: false,
      actors: [sampleActor({ cast: "card", form, move: { how: "still", amount, every: 1 } })],
      camera: { from: still, to: still, ease: "even" },
    })
  }
  const showed: Film = {
    ...film,
    shots: [
      seenFrom("straight", "solid", 1, [0, 0, 3.4]),
      seenFrom("whole", "solid", 1, [0, 16, 5]),
      seenFrom("sliced", "cuts", 0.2, [0, 16, 5]),
    ],
    material: [{ ...film.material[0]!, id: "card", from: { media: "card" }, made: { cut: "card" }, thick: 0.3 }],
  }
  await openFilmPage(page, built)
  const tried = await page.evaluate(async (first) => (window as unknown as Tries).filmTries.product(first), showed)

  const seen = JSON.stringify(tried)
  expect(tried.failed).toEqual([])
  expect(apart(tried.colours[0]!, [40, 60, 160]), seen).toBeLessThan(8)
  expect(apart(tried.colours[1]!, [230, 190, 60]), seen).toBeLessThan(8)
  expect(Math.abs(tried.highs[1]! - tried.highs[0]!), seen).toBeLessThan(4)
})

test("a product with several photos shows each of its sides", async ({ page }) => {
  const from = (cast: string, az: number) => {
    const still = { az, el: 4, far: 4, mm: 50, x: 0, y: 0, roll: 0 }
    return sampleShot({
      id: `${cast}${az}`,
      ground: "rgb(134, 200, 134)",
      beats: 4,
      floor: false,
      actors: [sampleActor({ cast, move: { how: "still", amount: 1, every: 1 } })],
      camera: { from: still, to: still, ease: "even" },
    })
  }
  const thing = (id: string, sides: NonNullable<Film["material"][number]["sides"]>) => ({
    ...film.material[0]!,
    id,
    from: { media: `${id}-front` },
    made: { cut: `${id}-front` },
    thick: 0.3,
    sides,
  })
  const quarter = (id: string) => ({ cut: id, turn: { right: 90, back: 180, left: 270 }[id.split("-")[1]!] ?? 200 })
  const turned: Film = {
    ...film,
    shots: [from("box", 0), ...[45, 90, 180, 270].map((az) => from("box", az)), from("ring", 90)],
    material: [
      thing("box", ["box-left", "box-back", "box-right"].map(quarter)),
      thing("ring", ["ring-right", "ring-back", "ring-lost"].map(quarter)),
    ],
  }
  await openFilmPage(page, built)
  const tried = await page.evaluate(async (first) => (window as unknown as Tries).filmTries.sided(first), turned)

  const seen = JSON.stringify(tried)
  const [red, white, yellow, brown, blue, pink, green, gray] = [
    [200, 50, 40],
    [240, 240, 240],
    [230, 190, 60],
    [60, 30, 20],
    [40, 60, 160],
    [240, 130, 180],
    [20, 110, 90],
    [120, 120, 120],
  ] as const
  const [front, right, back, left] = [
    [red, white],
    [yellow, brown],
    [blue, pink],
    [green, gray],
  ] as const
  expect([...new Set(tried.failed)]).toEqual(["ring: Error: no picture ring-lost"])
  for (const [at, [near, far]] of [front, [white, yellow], right, back, left, right].entries()) {
    expect(apart(tried.seen[at]![0]!, near), seen).toBeLessThan(42)
    expect(apart(tried.seen[at]![1]!, far), seen).toBeLessThan(42)
  }
})

test("a photo opens into a world, and stands up out of its own print", async ({ page }) => {
  const at = (el: number, far: number) => ({ az: 0, el, far, mm: 50, x: 0, y: 0, roll: 0 })
  const showing = (id: string, how: "still" | "wake", from: ReturnType<typeof at>) =>
    sampleShot({
      id,
      ground: "rgb(17, 119, 51)",
      beats: 0.5,
      floor: true,
      actors: [sampleActor({ cast: "land", form: "world", move: { how, amount: 1, every: 1 } })],
      camera: { from, to: from, ease: "even" },
    })
  const opened: Film = {
    ...film,
    shots: [
      showing("inside", "still", at(0, 2.78)),
      showing("closer", "still", at(0, 1.6)),
      showing("standing", "wake", at(30, 4)),
    ],
    material: [{ ...film.material[0]!, id: "land", made: { depth: "depth" } }],
  }
  await openFilmPage(page, built)
  const tried = await page.evaluate(async (first) => (window as unknown as Tries).filmTries.world(first), opened)

  expect(tried.failed).toEqual([])
  for (const { middle } of tried.looks.slice(0, 2)) expect(apart(middle, [240, 140, 40])).toBeLessThan(14)
  expect(orangeIn(tried.looks[2]!)).toBeGreaterThan(40)
  expect(apart(tried.looks[2]!.ground, green)).toBeLessThan(20)
})

const toyShot = (set: string, beats: number, many: number): Film => ({
  ...film,
  shots: [
    sampleShot({
      beats,
      ground: "rgb(250, 200, 30)",
      floor: true,
      actors: [sampleActor({ cast: "toy" })],
      set: { name: set, props: { many } },
    }),
  ],
  material: [{ ...film.material[0]!, id: "toy", made: { cut: "toy" } }],
})

test("a thing leaps out of its photo, leaves a hole, and fills the frame with itself", async ({ page }) => {
  await openFilmPage(page, built)
  const tried = await page.evaluate(
    async (first) => (window as unknown as Tries).filmTries.staged(first, [0.1, 5.8, 11.8]),
    toyShot("leap", 12, 64),
  )

  expect(tried.failed).toEqual([])
  const [lying, landed, crowded] = tried.seen
  const seen = JSON.stringify(tried.seen)
  expect(lying!.photo, seen).toBeGreaterThan(0.4)
  expect(lying!.thing, seen).toBeGreaterThan(0.1)
  expect(landed!.photo, seen).toBeGreaterThan(0.05)
  expect(landed!.paper, seen).toBeGreaterThan(lying!.paper * 0.2)
  expect(landed!.thing, seen).toBeLessThan(lying!.thing)
  expect(crowded!.thing, seen).toBeGreaterThan(landed!.thing * 2)
  expect(crowded!.photo, seen).toBeLessThan(0.01)
})

test("a thing doubles until it fills the picture, falls as hundreds, and one lands on the lens", async ({ page }) => {
  await openFilmPage(page, built)
  const tried = await page.evaluate(
    async (first) => (window as unknown as Tries).filmTries.staged(first, [0.1, 3.7, 4.2, 6.4, 7.9, 3.7, 6.4]),
    toyShot("avalanche", 8, 600),
  )
  const stopped = toyShot("avalanche", 8, 600)
  const frozen = await page.evaluate(
    async (first) => (window as unknown as Tries).filmTries.staged(first, [3.7, 7.9]),
    { ...stopped, shots: [{ ...stopped.shots[0], freeze: 3 }] } satisfies Film,
  )

  expect([...tried.failed, ...frozen.failed]).toEqual([])
  expect(tried.seen.slice(5)).toEqual([tried.seen[1], tried.seen[3]])
  expect(Math.abs(frozen.seen[0]!.thing - frozen.seen[1]!.thing)).toBeLessThan(0.01)
  expect(frozen.seen[0]!.thing).toBeGreaterThan(0.1)
  const things = tried.seen.map(({ thing }) => thing)
  const [one, thousand, wall, fallen] = things
  const seen = JSON.stringify(things)
  expect(one, seen).toBeGreaterThan(0.05)
  expect(thousand, seen).toBeGreaterThan(one! * 2)
  expect(wall, seen).toBeGreaterThan(0.05)
  expect(fallen, seen).toBeGreaterThan(0.05)
  expect(tried.seen[4]!.bare, seen).toBeLessThan(0.1)
})

test("a tray fills with a thing, blurs, and stands still again, from a cut-out and from a flat label", async ({
  page,
}) => {
  await openFilmPage(page, built)
  const cut = toyShot("tray", 12, 20)
  const label = { ...cut, material: [{ ...cut.material[0]!, made: {} }] } satisfies Film
  const things = await page.evaluate(
    async (first) => (window as unknown as Tries).filmTries.staged(first, [0.5, 5, 9]),
    cut,
  )
  const cans = await page.evaluate(async (first) => (window as unknown as Tries).filmTries.staged(first, [0.5]), label)

  expect([...things.failed, ...cans.failed]).toEqual([])
  const seen = JSON.stringify([things.seen, cans.seen])
  const [alone, ring, last] = things.seen
  expect(alone!.thing, seen).toBeGreaterThan(0.05)
  expect(ring!.thing, seen).toBeGreaterThan(0.02)
  expect(last!.thing, seen).toBeGreaterThan(0.1)
  expect(cans.seen[0]!.photo, seen).toBeGreaterThan(0.02)
})

test("a tray that is stopped keeps its picture, and goes on when it is let go", async ({ page }) => {
  await openFilmPage(page, built)
  const whole = toyShot("tray", 12, 20)
  const film = { ...whole, shots: [{ ...whole.shots[0], freeze: 2, thaw: 5 }] } satisfies Film
  const tried = await page.evaluate(
    async (first) => (window as unknown as Tries).filmTries.staged(first, [2.5, 4.5, 11]),
    film,
  )

  expect(tried.failed).toEqual([])
  const things = tried.seen.map(({ thing }) => thing)
  const seen = JSON.stringify(things)
  expect(Math.abs(things[0]! - things[1]!), seen).toBeLessThan(0.02)
  expect(things[2], seen).toBeGreaterThan(0.1)
})

test("a film that flashes too fast says where, and a calm one says nothing", async ({ page }) => {
  const away = sampleActor({ y: 40 })
  const run = (grounds: readonly string[]): Film => {
    const [first, ...more] = grounds.map((ground, at) => ({
      ...shot(`${at}`, ground),
      floor: false,
      actors: [away] as const,
    }))
    return { ...film, shots: [first!, ...more] }
  }
  const [dark, light] = ["rgb(20, 20, 20)", "rgb(220, 220, 220)"]
  await openFilmPage(page, built)
  const flashes = async (first: Film) =>
    page.evaluate(async (each) => (window as unknown as Tries).filmTries.flashing(each), first)
  const fast = await flashes(run([light, light, dark, light, dark, light, dark, light, dark, light, light]))
  const calm = await flashes(run([light, light, dark, dark, dark, light, light]))

  expect([fast.failed, calm.failed]).toEqual([[], []])
  expect([fast.early, fast.seen, calm.seen, calm.found]).toEqual([0, 1, 1, []])
  expect(fast.found).toEqual([{ from: 6, to: 27, count: 4, red: false, everywhere: true }])
})

test("round photos take turns in one circle, each found in its own photo", async ({ page }) => {
  const run: Film = {
    ...film,
    shots: [
      sampleShot({
        beats: 4,
        actors: [sampleActor({ cast: "cherry" }), sampleActor({ cast: "plum", at: 2 })],
        set: { name: "round", props: { act1: "alone", paper1: "rgb(255, 194, 26)", act2: "world", size: 0.3 } },
      }),
    ],
    material: ["cherry", "plum"].map((id) => ({ ...film.material[0]!, id, from: { media: id } })),
  }
  await openFilmPage(page, built)
  const tried = await page.evaluate(async (first) => (window as unknown as Tries).filmTries.round(first), run)

  const seen = JSON.stringify(tried)
  expect(tried.failed).toEqual([])
  const [first, still, last] = tried.looks
  for (const { middle } of [first!, still!]) expect(middle[0]! - middle[2]!, seen).toBeGreaterThan(100)
  expect(last!.middle[2]! - last!.middle[0]!, seen).toBeGreaterThan(70)
  expect(first!.ground[0]! - first!.ground[2]!, seen).toBeGreaterThan(150)
  expect(Math.abs(last!.ground[0]! - last!.ground[2]!), seen).toBeLessThan(40)
  expect(tried.slots).toEqual([0, 1])
})

test("a video plays on a print and on a solid, frame for frame, and holds its last frame", async ({ page }) => {
  const away = sampleActor({ y: 40 })
  const clip: Film = {
    ...film,
    shots: [
      { ...film.shots[0], floor: false, actors: [away] },
      { ...film.shots[1]!, floor: false, actors: [away] },
    ],
  }
  const still = { az: 0, el: 0, far: 4.2, mm: 50, x: 0, y: 0, roll: 0 }
  const showing = (id: string, cast: string, form: "print" | "solid") =>
    sampleShot({
      id,
      beats: 0.5,
      actors: [sampleActor({ cast, form })],
      camera: { from: still, to: still, ease: "even" },
    })
  const recording = { ...film.material[0]!, from: { media: "recording" } }
  const showed: Film = {
    ...film,
    shots: [showing("print", "all", "print"), showing("solid", "all", "solid"), showing("part", "end", "print")],
    material: [
      { ...recording, id: "all" },
      { ...recording, id: "end", frames: { from: 0, to: 2 } },
    ],
  }
  await openFilmPage(page, built)
  const tried = await page.evaluate(async ([one, two]) => (window as unknown as Tries).filmTries.video(one, two), [
    clip,
    showed,
  ] as const)

  const shotIn = ([red, , last]: readonly number[]) => (last! > red! + 40 && red! > 60 ? "first" : "second")
  expect(tried.failed).toEqual([])
  expect(
    tried.looks.map((seen) => seen.map(shotIn)),
    JSON.stringify(tried),
  ).toEqual([
    ["first", "second", "second", "first"],
    ["first", "second", "second", "first"],
    ["first", "first", "first", "first"],
  ])
  expect(tried.exported.map(shotIn)).toEqual(["first", "second"])
})
