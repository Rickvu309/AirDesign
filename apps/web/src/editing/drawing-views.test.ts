import type { NodeId } from "@airdesign/doom"
import { expect, it } from "vitest"
import { drawingViews } from "./drawing-views"

const settle = () => new Promise((settled) => setTimeout(settled))

function deckOf(count: number) {
  const slides = Array.from({ length: count }, (_, at) => `s:${String(at + 1)}` as NodeId)
  const on = (slide: NodeId) => [slide.slice(2)]
  const reading = new Map<string, { readonly stop: AbortSignal; readonly done: (bytes?: Uint8Array) => void }>()
  const asked: string[] = []
  const near: string[] = []
  const views = drawingViews(
    (asset, stop) => {
      asked.push(asset)
      return new Promise((done) => {
        reading.set(asset, { stop, done })
        stop.addEventListener("abort", () => done(undefined))
      })
    },
    () => undefined,
    () => undefined,
    (asset) => void near.push(asset),
  )
  for (const slide of slides) views.found(on(slide)[0]!)
  const lead = (from: number, soon = 2, bytesMost = Infinity) =>
    views.lead({ slides: [...slides.slice(from - 1), ...slides.slice(0, from - 1)], on, soon, bytesMost })
  const land = async (asset: string, bytes: number | null = 10) => {
    reading.get(asset)!.done(bytes === null ? undefined : new Uint8Array(bytes))
    await settle()
  }
  return { views, asked, near, reading, lead, land }
}

it("loads the slides after the open one in order and one at a time, once the deck has opened, up to its bytes", async () => {
  const { views, asked, near, lead, land } = deckOf(6)
  views.want("1")
  lead(1, 1, 35)
  await land("1")
  expect(asked).toEqual(["1"])
  views.rest()
  await settle()
  expect(asked).toEqual(["1", "2"])
  await land("2")
  expect(asked).toEqual(["1", "2", "3"])
  await land("3")
  await land("4")
  expect(asked).toEqual(["1", "2", "3", "4"])
  expect(new Set(near)).toEqual(new Set(["1"]))
  lead(5, 2, 35)
  await settle()
  await land("5")
  await land("6")
  expect(asked).toEqual(["1", "2", "3", "4", "5", "6"])
})

it("goes on to the last slide when nothing limits it, then the ones before", async () => {
  const { views, asked, lead, land } = deckOf(5)
  views.rest()
  lead(3)
  for (const asset of ["3", "4", "5", "1", "2"]) {
    await settle()
    await land(asset)
  }
  expect(asked).toEqual(["3", "4", "5", "1", "2"])
})

it("gives the line to the slide a person jumps to, and lets a download that an export needs go on", async () => {
  const { views, asked, reading, lead, land } = deckOf(9)
  for (const asset of ["1", "2", "3"]) views.want(asset)
  const saved = views.all(["4"])
  views.want("9")
  expect(asked).toEqual(["1", "2", "3", "4"])
  lead(9)
  await settle()
  expect(["1", "2", "3", "4"].filter((asset) => reading.get(asset)!.stop.aborted)).toEqual(["1", "2", "3"])
  expect(asked).toEqual(["1", "2", "3", "4", "9"])
  await land("4")
  expect(await saved).toBe(true)
  await land("9")
  expect(asked.at(-1)).toBe("1")
})

it("lets an export go on once a drawing used on two slides has come", async () => {
  const { views, asked, land } = deckOf(2)
  const loaded = views.all(["1", "2", "1"])
  await settle()
  expect(asked).toEqual(["1", "2"])
  await land("1")
  await land("2")
  expect(await Promise.race([loaded, settle().then(() => "waiting")])).toBe(true)
})

it("asks for no further drawings once an export is closed", async () => {
  const { views, asked, reading, land } = deckOf(8)
  const stop = new AbortController()
  const loaded = views.all(["1", "2", "3", "4", "5", "6", "7", "8"], stop.signal)
  stop.abort()
  expect(await loaded).toBe(false)
  for (const asset of ["1", "2", "3", "4"]) {
    expect(reading.get(asset)!.stop.aborted).toBe(false)
    await land(asset)
  }
  expect(asked).toEqual(["1", "2", "3", "4"])
})

it("stops after three drawings that do not come, and starts again when it is told to", async () => {
  const { views, asked, lead, land } = deckOf(6)
  views.rest()
  lead(1)
  for (const asset of ["1", "2", "3"]) {
    await settle()
    await land(asset, null)
  }
  expect(asked).toEqual(["1", "2", "3"])
  for (const asset of ["1", "2", "3"]) views.found(asset)
  views.rest()
  await settle()
  expect(asked).toEqual(["1", "2", "3", "1"])
})

it("loads the other drawings when one that does not come is on every slide", async () => {
  const { views, asked, land } = deckOf(4)
  const slides = ["2", "3", "4"].map((asset) => `s:${asset}` as NodeId)
  views.rest()
  views.lead({ slides, on: (slide) => ["1", slide.slice(2)], soon: 1, bytesMost: Infinity })
  await settle()
  await land("1", null)
  for (const asset of ["2", "3", "4"]) await land(asset)
  expect(asked).toEqual(["1", "2", "3", "4"])
})
