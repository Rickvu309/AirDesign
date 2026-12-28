import type * as film from "@airdesign/film/layers"
import * as doom from "@airdesign/doom"
import type * as render from "@airdesign/render"
import { act } from "react"
import { afterAll, beforeEach, expect, it, vi } from "vitest"
import type { EditorClient } from "../deck-session/index"
import { lengthWrites } from "./film-writes"
import { edited, filmWith, layersWith, shot } from "./testing/film-file"

const network = vi.hoisted(() => ({ lost: false, font: false, waits: [] as (() => void)[], asked: [] as doom.Doom[] }))
vi.mock("@airdesign/film/layers", async (original) => {
  const { layersShot } = await original<typeof film>()
  return {
    get layersShot() {
      if (network.lost) throw new Error("lost")
      return layersShot
    },
  }
})
vi.mock("@airdesign/render", async (original) => {
  const measure = doom.measureWith({})
  return {
    ...(await original<typeof render>()),
    useDoomMeasure: () => measure,
    hasPendingText: () => network.font,
    waitForDoomFonts: (_page: Document, view: doom.Doom) =>
      new Promise<boolean>((done) => {
        network.asked.push(view)
        network.waits.push(() => done(true))
      }),
  }
})

const jsdom = "jsdom"
const { JSDOM } = await import(jsdom)
const window: Window & typeof globalThis = new JSDOM("<!doctype html><body></body>").window
vi.stubGlobal("window", window)
vi.stubGlobal("document", window.document)
vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
const { createRoot } = await import("react-dom/client")
const { useFilmRead } = await import("@/film-watch/use-film-read")

afterAll(() => {
  vi.unstubAllGlobals()
  window.close()
})

beforeEach(() => {
  Object.assign(network, { lost: false, font: false, waits: [], asked: [] })
})

const asMade = (view: doom.Doom) => view
const settled = () => act(() => vi.dynamicImportSettled())

async function reading(first: doom.Doom, seen = asMade) {
  let view = first
  const heard = new Set<() => void>()
  const client = {
    view: () => view,
    subscribe: (hear: () => void) => {
      heard.add(hear)
      return () => heard.delete(hear)
    },
  } as unknown as EditorClient
  let now!: ReturnType<typeof useFilmRead>
  function Reading() {
    now = useFilmRead(client, seen)
    return null
  }
  const root = createRoot(window.document.createElement("div"))
  act(() => root.render(<Reading />))
  const start = now
  await settled()
  return {
    start,
    now: () => now,
    view: () => view,
    beats: () => now.read.cuts.map((cut) => cut.shot.beats),
    lands: async (writes: readonly doom.Write[]) => {
      view = edited(view, writes)
      act(() => {
        for (const hear of heard) hear()
      })
      await settled()
    },
    adds: async (name: string, beats: number) => {
      view = layersWith(view, name, beats)
      act(() => {
        for (const hear of heard) hear()
      })
      await settled()
    },
  }
}

const fontsCome = () =>
  act(async () => {
    for (const done of network.waits.splice(0)) done()
    await Promise.resolve()
  })

it("opens only when every shot can be read and every letter is there", async () => {
  network.font = true
  const film = await reading(layersWith(filmWith(shot), "words", 6))
  expect(film.start.opening).toBe(true)
  expect(film.now().opening).toBe(true)
  await fontsCome()
  expect(film.now().opening).toBe(false)
  expect(film.beats()).toEqual([4, 6])
})

it("says that it failed, also in a film that was open, and reads the shots when asked again", async () => {
  network.lost = true
  const film = await reading(filmWith(shot))
  expect(film.now().failed).toBe(false)
  await film.adds("words", 6)
  expect(film.now()).toMatchObject({ failed: true, opening: false })
  network.lost = false
  act(() => film.now().retry())
  await settled()
  expect(film.now().failed).toBe(false)
  expect(film.beats()).toEqual([4, 6])
})

it("keeps showing a shot as it was while its new typeface loads, and never writes an older timing back", async () => {
  const film = await reading(layersWith(layersWith(filmWith(shot), "one", 6), "two", 2))
  const [, one, two] = doom.slidesOf(film.view()).map(({ id }) => id)
  const was = film.now().read.cuts[2]!.shot
  network.font = true
  const timing = { beats: 2, sound: "boom", join: { how: "push", for: 2 } } as const
  await film.lands([{ node: two!, prop: "timing", value: timing }])
  await film.lands(lengthWrites(film.view(), film.now().read.cuts[2]!, 5))
  await film.lands([{ node: one!, prop: "name", value: "First" }])
  expect(film.now().opening).toBe(false)
  expect(film.now().read.cuts[2]!.shot).toEqual({ ...was, beats: 5 })
  expect(doom.propOf(film.view().nodes.get(two!), "timing")).toEqual({ ...timing, beats: 5 })
  network.font = false
  await film.lands([{ node: two!, prop: "name", value: "Second" }])
  expect(film.now().read.cuts[2]!.shot).toMatchObject({ beats: 5, join: { how: "push" } })
})

it("waits for the typefaces of shots that come while it waits", async () => {
  const film = await reading(layersWith(filmWith(shot), "one", 6))
  network.font = true
  await film.adds("two", 2)
  await film.adds("three", 3)
  expect(network.waits).toHaveLength(2)
  expect(film.beats()).toEqual([4, 6, 2, 3])
})

it("waits for the typefaces of the format on screen, not of the wide film", async () => {
  network.font = true
  const wide = layersWith(filmWith(shot), "one", 6)
  const tall = doom.inShape(wide, "tall")
  await reading(wide, () => tall)
  expect(network.asked).toEqual([tall])
})
