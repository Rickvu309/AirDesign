import * as doom from "@airdesign/doom"
import { layersShot } from "@airdesign/film/layers"
import { act } from "react"
import { afterAll, expect, it, vi } from "vitest"
import { filmOf, readFilm } from "@/film-read/read-film"
import { layersReader } from "@/film-read/read-layers"
import type { EditorClient } from "../deck-session/index"
import { orderWrites } from "./shot-order"
import { actor, edited, filmWith, layersWith, shot } from "./testing/film-file"
import { useLengths } from "./use-lengths"

const jsdom = "jsdom"
const { JSDOM } = await import(jsdom)
const window: Window & typeof globalThis = new JSDOM("<!doctype html><body></body>").window
vi.stubGlobal("window", window)
vi.stubGlobal("document", window.document)
vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
const { createRoot } = await import("react-dom/client")

afterAll(() => {
  vi.unstubAllGlobals()
  window.close()
})

const asMade = (view: doom.Doom) => view
const upright = (view: doom.Doom) => doom.inShape(view, "tall")

async function open(made: doom.Doom) {
  let view = made
  let seen = asMade
  const client = {
    view: () => view,
    push(writes: readonly doom.Write[]) {
      view = edited(view, writes)
      return { ok: true }
    },
  } as unknown as EditorClient
  const layers = layersReader(layersShot, doom.measureWith({}), new Map())
  let now!: ReturnType<typeof useLengths>
  function Reading({ read }: { readonly read: ReturnType<typeof readFilm> }) {
    now = useLengths(client, { cuts: read.cuts, film: filmOf(read), seen, viewOnly: false })
    return null
  }
  const root = createRoot(window.document.createElement("div"))
  const change = (work: () => void) => {
    act(work)
    act(() => root.render(<Reading read={readFilm(seen(view), layers)} />))
  }
  change(() => undefined)
  await act(() => vi.dynamicImportSettled())
  const slideAt = (at: number) => doom.slidesOf(view)[at]!.id
  return {
    now: () => now,
    view: () => view,
    goesBackTo: (was: doom.Doom) =>
      change(() => {
        view = was
      }),
    looksUpright: () =>
      change(() => {
        seen = upright
      }),
    lastInAll: (lengths: readonly number[]) =>
      change(() => now.onLength(new Map(lengths.map((beats, at) => [slideAt(at), beats])))),
    slideAt,
    lasts: (at: number, beats: number) => change(() => now.onLength(new Map([[slideAt(at), beats]]))),
    lands: (...writes: readonly object[]) =>
      change(() => {
        view = edited(view, writes)
      }),
    kept: () =>
      [...view.nodes].flatMap(([id, node]) => {
        const [timing, motion, origin] = (["timing", "motion", "origin"] as const).map((prop) =>
          doom.propOf(node, prop),
        )
        return timing === undefined && motion === undefined && origin === undefined
          ? []
          : [{ id, timing, motion, origin }]
      }),
  }
}

const file = () =>
  layersWith(layersWith(filmWith({ ...shot, beats: 8, actors: [{ ...actor, at: 6 }] }), "first", 8), "last", 4)

it("brings a shot back as it was when its end is pulled in and out again", async () => {
  const film = await open(file())
  const was = film.kept()
  const rooms = film.now().rooms
  for (const at of [0, 1]) {
    film.lasts(at, rooms[at]!.least)
    expect(film.kept()).not.toEqual(was)
    expect(film.now().rooms[at]).toMatchObject({ beats: rooms[at]!.least, least: rooms[at]!.least })
    film.lasts(at, 8)
    expect(film.kept()).toEqual(was)
    expect(film.now().rooms).toEqual(rooms)
  }
})

it("starts from what a shot is now once somebody has changed it", async () => {
  const film = await open(file())
  film.lasts(1, film.now().rooms[1]!.least)
  const motion = { moves: [{ id: 1, at: 0.5, for: 1, to: { x: 700 } }] }
  film.lands({ node: "first:2", prop: "motion", value: motion })
  film.lasts(1, 8)
  expect(film.kept().find(({ id }) => id === "first:2")!.motion).toEqual(motion)
})

it("shows a shot that is pulled out just as it will be stored", async () => {
  const film = await open(file())
  for (const at of [0, 1]) {
    film.lasts(at, film.now().rooms[at]!.least)
    const lengths = new Map([[film.slideAt(at), 7]])
    act(() => film.now().onDraft({ lengths, span: 20 }))
    const drafted = film.now().shown!.shots[at]
    act(() => film.now().onDraft(null))
    film.lasts(at, 7)
    expect(drafted).toEqual(film.now().shown!.shots[at])
  }
})

it("still knows a shot after one of two changes is undone, after it moved, and after its name changed", async () => {
  const film = await open(file())
  const was = film.kept()
  for (const at of [0, 1]) {
    const { least } = film.now().rooms[at]!
    film.lasts(at, least + 0.5)
    const half = film.view()
    film.lasts(at, least)
    film.goesBackTo(half)
    film.lasts(at, 8)
    expect(film.kept()).toEqual(was)
  }
  film.lasts(1, film.now().rooms[1]!.least)
  film.lands({ node: "first:1", prop: "name", value: "Garden" })
  const cuts = [0, 1, 2].map((at) => ({ slide: film.slideAt(at) }))
  film.lands(...orderWrites(film.view(), cuts, 1, 0))
  film.lasts(0, 8)
  expect(film.kept()).toEqual(was)
})

it("brings every shot back when the whole video is made shorter and then as long as it was", async () => {
  const film = await open(file())
  const was = film.kept()
  film.lastInAll(film.now().rooms.map(({ least }) => least))
  expect(film.now().rooms.map(({ beats }) => beats)).not.toEqual([8, 8, 4])
  film.lastInAll(film.now().rooms.map(({ made }) => made))
  expect(film.kept()).toEqual(was)
})

it("reads a shortened shot anew for the format that is shown and for its place in the video", async () => {
  const film = await open(layersWith(layersWith(filmWith(shot), "first", 8), "last", 8))
  const { least } = film.now().rooms[1]!
  film.lasts(1, 6)
  film.looksUpright()
  const lengths = new Map([[film.slideAt(1), 5]])
  act(() => film.now().onDraft({ lengths, span: 20 }))
  expect(film.now().shown!.shots[1]).toMatchObject({ beats: 5, size: { w: 1080, h: 1920 } })
  act(() => film.now().onDraft(null))
  film.lands({ node: "last:1", prop: "skipped", value: true })
  expect(film.now().rooms[1]!.least).toBeGreaterThan(least)
})

it("lets a very long shot come back to its own length", async () => {
  const film = await open(layersWith(layersWith(filmWith(shot), "first", 100), "last", 4))
  film.lasts(1, 70)
  film.lasts(1, 100)
  expect(film.now().rooms[1]!.beats).toBe(100)
})
