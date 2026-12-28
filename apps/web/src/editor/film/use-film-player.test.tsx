import { measureWith, slidesOf } from "@airdesign/doom"
import type * as film from "@airdesign/film"
import { act } from "react"
import { afterAll, expect, it, vi } from "vitest"
import { filmOf, readFilm } from "@/film-read/read-film"
import { layersReader } from "@/film-read/read-layers"
import { lengthOf, placeAt, startOf } from "@/film-watch/film-time"
import { edited, filmWith, ink, layersWith, shot } from "./testing/film-file"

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
      seek: (frame: number) => {
        engine.calls.push(["seek", frame])
        on({ kind: "frame", frame })
      },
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

it("plays the shot a person chose, and stays there when the film around them grows", async () => {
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
})

const none = { rotation: 0, flipH: false, flipV: false }
const card = (name: string, w: number) => ({
  node: `${name}:2`,
  prop: "box",
  value: { x: 100, y: 100, w, h: 300, ...none },
})
const fades = (name: string, at: number, how: "to" | "from" = "to") => ({
  node: `${name}:2`,
  prop: "motion",
  value: { moves: [{ id: 1, at, for: 1, [how]: { opacity: 0 } }] },
})
const paint = (name: string) => ({
  node: `${name}:2`,
  prop: "fills",
  value: [{ kind: "solid", color: ink }],
})
const timed = (beats: number) => ({ node: "words:1", prop: "timing", value: { beats, sound: "hit" } })
const plain = edited(layersWith(filmWith(shot), "words", 8), [paint("words")])
const old = edited(plain, [fades("words", 3)])
const wide = edited(old, [card("words", 900)])

async function watched(first: typeof old) {
  const layers = layersReader(layersShot, measureWith({}), new Map())
  const read = (view: typeof old) => filmOf(readFilm(view, layers))!
  let now = read(first)
  let player!: ReturnType<typeof useFilmPlayer>
  function Playing({ of }: { readonly of: typeof now }) {
    player = useFilmPlayer(files, of)
    return null
  }
  const root = createRoot(window.document.createElement("div"))
  const shown = async (view: typeof old, tell: (film: typeof now) => void) => {
    now = read(view)
    await act(async () => {
      tell(now)
      root.render(<Playing of={now} />)
      await vi.dynamicImportSettled()
    })
  }
  await shown(first, () => undefined)
  act(() => player.setCanvas(window.document.createElement("canvas")))
  await act(() => vi.dynamicImportSettled())
  return {
    hands: () => player,
    edits: (view: typeof old) => shown(view, () => undefined),
    lands: (view: typeof old, written: boolean) => shown(view, (film) => player.land(film, 1, written)),
    arrives: (view: typeof old, ...shots: readonly string[]) => shown(view, () => player.arrive(shots)),
    async ends() {
      const to = engine.calls.findLast(([what]) => what === "play")?.[2] ?? lengthOf(now) - 1
      await act(async () => {
        engine.on!({ kind: "frame", frame: Number(to) })
        engine.on!({ kind: "stopped", frame: Number(to) })
        await vi.dynamicImportSettled()
      })
    },
    rests: () => placeAt(now, player.frame.get()),
  }
}

it("goes back to where an agent's change can be seen once its shot has played", async () => {
  const film = await watched(old)
  await film.arrives(wide, "words:1")
  await film.ends()
  expect(film.rests()).toMatchObject({ shot: "words:1" })
  expect(film.rests().beats).toBeLessThan(3)
})

it("never moves the picture for a person's own change, or for a shot they went to", async () => {
  const film = await watched(old)
  await film.edits(wide)
  act(() => film.hands().toggle())
  await film.ends()
  expect(film.rests().beats).toBeGreaterThan(7)
  await film.lands(old, false)
  expect(film.rests()).toEqual({ shot: "words:1", beats: 0 })
  await film.arrives(edited(old, [{ node: "words:1", prop: "name", value: "Words" }]), "words:1")
  await film.ends()
  expect(film.rests().beats).toBeGreaterThan(7)
})

it("shows a change that comes late to a person who has turned motion off", async () => {
  const film = await watched(edited(plain, [fades("words", 4, "from")]))
  await film.lands(edited(plain, [card("words", 900), fades("words", 4, "from")]), true)
  expect(film.rests().beats).toBeGreaterThan(4)
  engine.calls.length = 0
  await film.lands(layersWith(edited(wide, [timed(20), fades("words", 15, "from")]), "more", 2), true)
  expect(film.rests().beats).toBeGreaterThan(15)
  expect(engine.calls.filter(([what, to]) => what === "set" && to !== undefined)).toHaveLength(2)
})

it("waits for the last of several changed shots, and stays with a new one", async () => {
  const both = edited(layersWith(layersWith(old, "between", 4), "after", 8), [paint("after"), fades("after", 3)])
  const film = await watched(both)
  await film.arrives(edited(both, [card("words", 1500), card("after", 420)]), "words:1", "after:1")
  await film.ends()
  expect(film.rests().beats).toBeGreaterThan(7)
  await film.ends()
  expect(film.rests()).toMatchObject({ shot: "words:1" })
  const grown = await watched(old)
  await grown.arrives(layersWith(wide, "new", 6), "words:1", "new:1")
  await grown.ends()
  expect(grown.rests()).toMatchObject({ shot: "new:1" })
})

it("knows a shot as an old one once the whole film has played again", async () => {
  const empty = filmWith(shot)
  const film = await watched(empty)
  act(() => film.hands().airaTurn("working"))
  const late = edited(layersWith(layersWith(empty, "first", 2), "words", 8), [paint("words"), fades("words", 3)])
  const made = edited(late, [{ node: slidesOf(empty)[0]!.id, prop: "parent", value: null }])
  await film.arrives(made, "words:1")
  await film.arrives(made, "first:1")
  await film.ends()
  act(() => film.hands().airaTurn("done"))
  await film.ends()
  expect(engine.calls.at(-1)).toEqual(["play", 0, engine.calls.at(-1)![2]])
  await film.ends()
  await film.arrives(edited(made, [card("words", 900)]), "words:1")
  await film.ends()
  expect(film.rests().beats).toBeLessThan(3)
})
