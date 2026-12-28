import * as doom from "@airdesign/doom"
import { layersShot } from "@airdesign/film/layers"
import { act } from "react"
import { afterAll, expect, it, vi } from "vitest"
import { filmOf, readFilm } from "@/film-read/read-film"
import { layersReader } from "@/film-read/read-layers"
import type { EditorClient } from "../deck-session/index"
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

async function open(made: doom.Doom) {
  let view = made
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
    now = useLengths(client, read.cuts, filmOf(read), false)
    return null
  }
  const root = createRoot(window.document.createElement("div"))
  const change = (work: () => void) => {
    act(work)
    act(() => root.render(<Reading read={readFilm(view, layers)} />))
  }
  change(() => undefined)
  await act(() => vi.dynamicImportSettled())
  const slideAt = (at: number) => doom.slidesOf(view)[at]!.id
  return {
    now: () => now,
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
