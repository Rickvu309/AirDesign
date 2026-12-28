import { measureWith } from "@airdesign/doom"
import type * as film from "@airdesign/film"
import { act } from "react"
import { afterAll, expect, it, vi } from "vitest"
import { filmOf, readFilm } from "@/film-read/read-film"
import { layersReader } from "@/film-read/read-layers"
import { lengthOf, startOf } from "@/film-watch/film-time"
import { edited, filmWith, layersWith, shot } from "./testing/film-file"

type Hears = NonNullable<Parameters<typeof film.openFilm>[0]["on"]>

const engine = vi.hoisted(() => ({
  on: null as Hears | null,
  calls: [] as (readonly (string | number | undefined)[])[],
}))
vi.mock("@airdesign/film", async (original) => ({
  ...(await original<typeof film>()),
  filmSound: () => null,
  openFilm: ({ on }: { readonly on: Hears }) => {
    engine.on = on
    return Promise.resolve({
      set: (_film: unknown, to?: number) => {
        engine.calls.push(["set", to])
      },
      seek: () => undefined,
      pause: () => undefined,
      play: (...span: readonly [number?, number?]) => {
        engine.calls.push(["play", ...span])
        return Promise.resolve(true)
      },
      close: () => Promise.resolve(),
    })
  },
}))

const jsdom = "jsdom"
const { JSDOM } = await import(jsdom)
const window: Window & typeof globalThis = new JSDOM("<!doctype html><body></body>").window
vi.stubGlobal("window", window)
vi.stubGlobal("document", window.document)
vi.stubGlobal("VideoEncoder", class {})
vi.stubGlobal(
  "OffscreenCanvas",
  class {
    getContext = () => ({ getExtension: () => null })
  },
)
vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
const { createRoot } = await import("react-dom/client")
const { useFilmPlayer } = await import("@/film-watch/use-film-player")
const { layersShot } = await import("@airdesign/film/layers")

afterAll(() => {
  vi.unstubAllGlobals()
  window.close()
})

const files = { media: vi.fn(), face: vi.fn(), icon: vi.fn() }

it("takes its warning back once the shot of layers that couldn't be drawn is changed", async () => {
  const layers = layersReader(layersShot, measureWith({}), new Map())
  const view = layersWith(filmWith(shot), "words", 6)
  let player!: ReturnType<typeof useFilmPlayer>
  function Playing({ of }: { readonly of: typeof view }) {
    player = useFilmPlayer(files, filmOf(readFilm(of, layers)))
    return null
  }
  const root = createRoot(window.document.createElement("div"))
  act(() => root.render(<Playing of={view} />))
  act(() => player.setCanvas(window.document.createElement("canvas")))
  await act(() => vi.dynamicImportSettled())
  act(() => engine.on!({ kind: "failed", reason: "a picture is missing" }))
  expect(player.trouble).toBe("drawing")
  act(() => root.render(<Playing of={edited(view, [{ node: "words:1", prop: "name", value: "Words" }])} />))
  expect(player.trouble).toBe("drawing")
  const box = { x: 1, y: 1, w: 90, h: 90, rotation: 0, flipH: false, flipV: false }
  act(() => root.render(<Playing of={edited(view, [{ node: "words:2", prop: "box", value: box }])} />))
  expect(player.trouble).toBeNull()
})

it("plays from the first changed shot to the last, and stays there when the film around them grows", async () => {
  const layers = layersReader(layersShot, measureWith({}), new Map())
  const read = (beats: number) => filmOf(readFilm(layersWith(filmWith(shot), "words", beats), layers))!
  let player!: ReturnType<typeof useFilmPlayer>
  function Playing({ of }: { readonly of: ReturnType<typeof read> }) {
    player = useFilmPlayer(files, of)
    return null
  }
  const [was, now] = [read(6), read(8)]
  const root = createRoot(window.document.createElement("div"))
  act(() => root.render(<Playing of={was} />))
  act(() => player.setCanvas(window.document.createElement("canvas")))
  await act(() => vi.dynamicImportSettled())
  act(() => player.scrub(lengthOf(was) - 1))
  engine.calls.length = 0
  act(() => {
    player.show(now, 1)
    root.render(<Playing of={now} />)
  })
  expect(engine.calls).toEqual([
    ["set", undefined],
    ["play", startOf(now, 1), lengthOf(now) - 1],
    ["set", undefined],
  ])
  act(() => player.show(now, 0, 1))
  expect(engine.calls.at(-1)).toEqual(["play", 0, lengthOf(now) - 1])
})
