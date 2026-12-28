import * as doom from "@airdesign/doom"
import { photoColors } from "@airdesign/taste"
import { expect, test, vi } from "vitest"
import { hsvOf } from "@/design/color-choices"
import type { photoAsk } from "../photo-edit/index"
import {
  castOf,
  castWrites,
  isLifted,
  isWhole,
  materialId,
  freeName,
  inOrder,
  nameFor,
  photosOf,
  recast,
  wholePhoto,
  withCut,
} from "./film-photos"
import { cutOf } from "./photo-cut"
import { readFilm } from "@/film-read/read-film"
import { actor, deckOf, edited, filmWith, ink, picture, shot, photoCuts } from "./testing/film-file"

const paint = (...colors: readonly (readonly [number, number, number])[]) =>
  colors.flatMap((color) => Array.from({ length: 50 }, () => [...color, 255]).flat())
const hueIn = (color: doom.Hex | undefined) => Math.round(hsvOf(color!.slice(1)).hue)

test("a film's colors come from the photo, and a photo without color still gets five", () => {
  const colors = photoColors([...paint([220, 40, 30], [30, 60, 200], [240, 240, 240]), 0, 255, 0, 0])
  expect(colors).toHaveLength(5)
  expect(hueIn(colors[0])).toBeLessThan(8)
  expect(Math.abs(hueIn(colors[2]) - 229)).toBeLessThan(4)
  for (const pixels of [[], paint([128, 128, 128], [20, 20, 20])])
    expect(new Set(photoColors(pixels)).size, JSON.stringify(pixels.slice(0, 4))).toBe(5)
})

test("a photo is named after its file, unless a camera named it", () => {
  expect(nameFor("red-kettle.JPG")).toBe("Red kettle")
  for (const file of ["IMG_2041.jpeg", "", ".png", "a very long name for a photo.png", "shoe 20251226.png"])
    expect(nameFor(file), file).toBeUndefined()
})

test("a screenshot keeps a longer name of its own, and a second one with that name is counted", () => {
  expect(nameFor("kite-orders-dashboard.png", true)).toBe("Kite orders dashboard")
  for (const file of ["Screenshot 2026-12-28 at 10.02.14.png", "CleanShot.png", "image (3).png"])
    expect(nameFor(file, true), file).toBeUndefined()
  expect(freeName("Orders", ["Kite"])).toBe("Orders")
  expect(freeName("Orders", ["Orders", "Orders 2"])).toBe("Orders 3")
})

const kettle = withCut(wholePhoto("Kettle", picture("c"), photoColors(paint([220, 40, 30])), false), picture("d"), [
  ...photoColors(paint([220, 40, 30])),
])

test("another photo takes the thing's place with its name, its colors and all its copies, and the file takes it", () => {
  const word = { ...shot.word, text: "KITE FLIES", place: "behind", line: "The Kite sells" }
  const spelled = { ...actor, clone: { n: 300, how: "word", gap: 1, word: "KITE", dress: 0 } }
  const other = { ...actor, cast: "box" }
  const { actors: _, ...rest } = { ...shot, word }
  const take = { ...rest, actors: [actor] }
  const view = filmWith({ ...take, actors: [actor, other, spelled], takes: [take] })
  const [{ wide }, cuts] = [readFilm(view), photoCuts(view)]
  const [cut] = cuts
  const id = materialId(picture("c"))
  const made = recast(cut!.kept, castOf(wide, cut!.kept), { id, material: kettle })

  expect(made.actors.map(({ cast }) => cast)).toEqual([id, "box", id])
  expect(made.actors[2]!.clone).toMatchObject({ word: "KETTLE", n: 450 })
  expect(made.word).toMatchObject({ text: "KETTLE FLIES", line: "The Kettle sells", ink: kettle.colors[0] })
  expect(made.ground).toBe(kettle.colors[0])
  expect(made.takes![0]!.actors[0]!.cast).toBe(id)

  const named = { ...cut!, name: "Kite, up close" }
  const swap = castWrites(named, castOf(wide, cut!.kept), { id, material: kettle })
  const writes = [{ node: deckOf(view), prop: `film.material.${id}`, value: kettle }, ...swap]
  const changed = edited(view, writes)
  const [landed, { wide: after }] = [photoCuts(changed), readFilm(changed)]
  expect(landed[0]).toMatchObject({ kept: made, name: "Kettle, up close" })
  expect(castOf(after, landed[0]!.kept).material).toEqual(kettle)
})

test("a name changes only as a whole word, and stays short enough to be spelled", () => {
  const word = { ...shot.word, text: "KITE KITESURFING", place: "behind" }
  const spelled = { ...actor, clone: { n: 300, how: "word", gap: 1, word: "OUR KITE", dress: 0 } }
  const view = filmWith({ ...shot, word, actors: [spelled] })
  const [{ wide }, cuts] = [readFilm(view), photoCuts(view)]
  const id = materialId(picture("c"))
  const material = { ...kettle, name: "Copper kettle" }
  const swap = castWrites(cuts[0]!, castOf(wide, cuts[0]!.kept), { id, material })
  const landed = photoCuts(
    edited(view, [{ node: deckOf(view), prop: `film.material.${id}`, value: material }, ...swap]),
  )
  expect(landed[0]!.kept.word.text).toBe("COPPER KETTLE KITESURFING")
  expect(landed[0]!.kept.actors[0]!.clone.word).toBe("OUR COPPER KET")
})

test("a name in capitals is swapped once, and stays in capitals only where the words are", () => {
  const swapped = (text: string, was: string, now: string) => {
    const { kept } = photoCuts(filmWith({ ...shot, word: { ...shot.word, text } }))[0]!
    const next = recast(
      kept,
      { id: "old", material: { ...kettle, name: was } },
      { id: "new", material: { ...kettle, name: now } },
    )
    return next.word.text
  }
  expect(swapped("TV FLIES", "TV", "TV stand")).toBe("TV STAND FLIES")
  expect(swapped("TV FLIES", "TV", "Radio")).toBe("RADIO FLIES")
  expect(swapped("The TV flies", "TV", "Radio")).toBe("The Radio flies")
  expect(swapped("Kettle, KETTLE and kettles", "Kettle", "Radio")).toBe("Radio, RADIO and kettles")
})

test("only a photo that is see-through around its thing counts as cut out", () => {
  const side = (clear: number) => Array.from({ length: 100 }, (_, at) => [9, 9, 9, at < clear ? 0 : 255]).flat()
  expect([0, 1, 30].map((clear) => isLifted(side(clear)))).toEqual([false, false, true])
  expect(isWhole(wholePhoto("Kettle", picture("c"), kettle.colors, false))).toBe(true)
  expect(isWhole(wholePhoto("Kettle", picture("c"), kettle.colors, true))).toBe(false)
  expect(isWhole(kettle)).toBe(false)
})

test("a photo goes into a shot whose thing is gone, and the same photo changes nothing", () => {
  const view = filmWith({ ...shot, actors: [{ ...actor, cast: "lost" }] })
  const [{ wide }, cuts] = [readFilm(view), photoCuts(view)]
  const { kept } = cuts[0]!
  const made = recast(kept, castOf(wide, kept), { id: "photo-2", material: kettle })
  expect(made).toMatchObject({ ground: ink, actors: [{ cast: "photo-2" }] })
  const held = castOf({ ...wide, "material.photo-2": kettle }, made)
  expect(recast(made, held, { id: "photo-2", material: kettle })).toBe(made)
})

test("a cut-out is asked for again while the server wakes, and gives up in the end", async () => {
  type Answer = Awaited<ReturnType<ReturnType<typeof photoAsk>["bake"]>>
  const refused = (refusal: "waiting" | "subject" | "busy"): Answer => ({ ok: false, refusal })
  const cut = (answers: readonly Answer[], signal = new AbortController().signal) => {
    let now = 0
    const bake = vi.fn(async () => answers[Math.min(answers.length, bake.mock.calls.length) - 1]!)
    const wait = async (ms: number) => {
      now += ms
    }
    return cutOf({ bake }, picture("a"), signal, { now: () => now }, wait).then((made) => [
      made,
      bake.mock.calls.length,
    ])
  }
  const done = { ok: true, asset: picture("b"), recipe: {} } as Answer
  expect(await cut([refused("waiting"), refused("waiting"), done])).toEqual([{ asset: picture("b") }, 3])
  expect(await cut([refused("subject")])).toEqual(["whole", 1])
  expect(await cut([refused("busy")])).toEqual(["failed", 1])
  expect(await cut([refused("waiting")])).toEqual(["failed", 101])
  expect(await cut([done], AbortSignal.abort())).toEqual(["failed", 0])
})

test("the tray shows a photo once, however often it is painted or read as a place", () => {
  const view = filmWith(shot)
  const read = { ...kettle, made: { depth: picture("d") } }
  const material = { "kite-pff0000": kettle, "kite-r0123abcd": read }
  const writes = Object.entries(material).map(([id, value]) => ({
    node: deckOf(view),
    prop: `film.material.${id}`,
    value,
  }))
  expect(photosOf(readFilm(edited(view, writes)).wide).map(([id]) => id)).toEqual(["kite"])
})

test("screenshots dropped together line up as they were taken", () => {
  const file = (name: string, lastModified: number) => ({ name, lastModified })
  const order = (...files: ReturnType<typeof file>[]) => inOrder(files).map(({ name }) => name)
  expect(order(file("IMG_10.png", 1), file("IMG_9.png", 2), file("IMG_11.png", 3))).toEqual([
    "IMG_9.png",
    "IMG_10.png",
    "IMG_11.png",
  ])
  const [late, early] = ["Screenshot 2026-12-28 at 1.02.11 PM.png", "Screenshot 2026-12-28 at 12.58.40 PM.png"]
  expect(order(file(late, 20), file(early, 10))).toEqual([early, late])
  expect(order(file("2 pay.png", 1), file("10 done.png", 2), file("1 cart.png", 3))).toEqual([
    "1 cart.png",
    "2 pay.png",
    "10 done.png",
  ])
  const evening = ["Screenshot 2026-12-28 at 9.05.00 PM.png", "Screenshot 2026-12-28 at 11.40.00 AM.png"] as const
  expect(order(file(evening[0], 1), file(evening[1], 2))).toEqual([evening[1], evening[0]])
  expect(order(file("b.png", 5), file("a.png", 5))).toEqual(["b.png", "a.png"])
})
