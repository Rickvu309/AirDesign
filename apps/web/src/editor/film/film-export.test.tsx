import type { OpenFilm } from "@airdesign/film"
import { act } from "react"
import { afterAll, beforeEach, expect, it, vi } from "vitest"
import type { ExportTime, Making, ReadFilms } from "./film-export"
import type { AnyFilm } from "@/film-read/read-film"

const saved = vi.hoisted(() => [] as { readonly name: string; readonly blob: Blob }[])
vi.mock("@/lib/save-file", () => ({ saveFile: (file: (typeof saved)[number]) => void saved.push(file) }))

const jsdom = "jsdom"
const { JSDOM } = await import(jsdom)
const window: Window & typeof globalThis = new JSDOM("<!doctype html><body></body>").window
vi.stubGlobal("window", window)
vi.stubGlobal("document", window.document)
vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
const { createRoot } = await import("react-dom/client")
const { secondsLeft, useExportTime, useFilmExport } = await import("./film-export")

type Wish = NonNullable<Parameters<OpenFilm["export"]>[0]>
type Ask = { readonly wish: Wish; readonly done: (blob: Blob) => void; readonly fail: (error: Error) => void }

function opened() {
  const asks: Ask[] = []
  const player = {
    export: (wish: Wish = {}) =>
      new Promise<Blob>((done, fail) => {
        asks.push({ wish, done, fail })
        wish.signal?.addEventListener("abort", () => fail(new Error("stopped")))
      }),
  }
  const clock = { at: 0, now: () => clock.at }
  let now: ReturnType<typeof useFilmExport> | undefined
  function Probe() {
    now = useFilmExport(player, undefined, clock)
    return null
  }
  const root = createRoot(window.document.createElement("div"))
  act(() => root.render(<Probe />))
  const making = (): Making => now!.making
  return { asks, clock, making, film: () => now!, close: () => act(() => root.unmount()) }
}

const video = (name: string) => async () => [{ name: `${name}.mp4`, shape: "wide" as const }]
const three = async () =>
  (["wide", "tall", "square"] as const).map((shape) => ({
    name: `Kite ${shape}.mp4`,
    shape,
    film: { shape } as unknown as AnyFilm,
  }))
const blobs = [new Blob(["1"]), new Blob(["2"]), new Blob(["3"])] as const

beforeEach(() => {
  saved.length = 0
})
afterAll(() => {
  vi.unstubAllGlobals()
  window.close()
})

it("makes the size asked for, tells how long is left, and saves the file under the film's name", async () => {
  const { asks, clock, making, film, close } = opened()
  await act(async () => void film().make({ size: 2160, quality: "best" }, video("Kite")))
  await act(async () => void film().make({ size: 720, quality: "best" }, video("Twice")))
  expect(asks.map(({ wish }) => wish.short)).toEqual([2160])
  act(() => asks[0]!.wish.onProgress?.(0.5))
  expect(making()).toEqual({ kind: "making", share: 0.5, left: null, row: null })
  clock.at = 30_000
  act(() => asks[0]!.wish.onProgress?.(0.75))
  expect(making()).toEqual({ kind: "making", share: 0.75, left: 30, row: null })
  const blob = new Blob(["film"])
  await act(async () => asks[0]!.done(blob))
  expect(saved).toEqual([{ name: "Kite.mp4", blob }])
  const made = making()
  if (made.kind === "made") made.saves[0]!.save()
  expect(saved).toHaveLength(2)
  close()
})

it("says that the pictures came out black, and saves nothing", async () => {
  const { asks, making, film, close } = opened()
  await act(async () => void film().make({ size: 1080, quality: "best" }, video("Kite")))
  await act(async () => asks[0]!.fail(Object.assign(new Error("black"), { name: "BlackVideo" })))
  expect(making()).toMatchObject({ kind: "failed", isBlack: true })
  expect(saved).toEqual([])
  close()
})

it("draws the quick video with few samples, and tells where that video flashes", async () => {
  const flash = { from: 30, to: 60, count: 3, red: false, everywhere: true }
  const { asks, making, film, close } = opened()
  await act(async () => void film().make({ size: 720, quality: "quick" }, video("Kite")))
  expect(asks[0]!.wish).toMatchObject({ short: 720, passes: 8 })
  asks[0]!.wish.onFlashes?.([flash])
  await act(async () => asks[0]!.done(new Blob([])))
  expect(making()).toMatchObject({ kind: "made", flashes: [{ shape: "wide", from: 30, to: 60 }] })
  close()
})

it("tells the time for the choice on screen as soon as it's known, and says so when none can come", async () => {
  const answers = new Map<string, { tell: (seconds: number | null) => void; refuse: (reason: Error) => void }>()
  const estimate = (wish?: { readonly short?: number; readonly passes?: number }) =>
    new Promise<number | null>((tell, refuse) => answers.set(String(wish?.passes), { tell, refuse }))
  const player = { estimate }
  let shown: ExportTime = null
  function Probe({ quality, drawn }: { readonly quality: "quick" | "best"; readonly drawn: number }) {
    shown = useExportTime(player, { size: 1080, quality }, drawn)
    return null
  }
  const root = createRoot(window.document.createElement("div"))
  const show = (quality: "quick" | "best", drawn: number) =>
    act(() => root.render(<Probe quality={quality} drawn={drawn} />))
  const answer = (passes: string, seconds: number | null) => act(async () => answers.get(passes)!.tell(seconds))
  show("best", 0)
  await answer("undefined", null)
  expect(shown).toBe("soon")
  show("best", 0.01)
  await answer("undefined", 900)
  expect(shown).toBe(900)
  show("quick", 0.01)
  expect(shown).toBeNull()
  await answer("8", 120)
  expect(shown).toBe(120)
  show("quick", 0.97)
  await answer("8", 30)
  show("quick", 1)
  await answer("8", 0)
  expect(shown).toBe(0)
  show("best", 1)
  await answer("undefined", null)
  expect(shown).toBe("unknown")
  show("quick", 0.5)
  await act(async () => answers.get("8")!.refuse(new Error("no such size")))
  expect(shown).toBe("unknown")
  act(() => root.unmount())
})

it("stops when asked and when the film is left, saves nothing, and can start again", async () => {
  const { asks, making, film, close } = opened()
  await act(async () => void film().make({ size: 1080, quality: "best" }, video("Kite")))
  await act(async () => film().stop())
  expect(asks[0]!.wish.signal?.aborted).toBe(true)
  expect(making()).toEqual({ kind: "idle" })
  await act(async () => void film().make({ size: 1080, quality: "best" }, video("Kite")))
  act(() => asks[0]!.wish.onProgress?.(0.9))
  expect(making()).toEqual({ kind: "making", share: 0, left: null, row: null })
  close()
  expect(asks[1]!.wish.signal?.aborted).toBe(true)
  expect(saved).toEqual([])
})

it("saves nothing when the video is ready just after it was stopped", async () => {
  const { asks, making, film, close } = opened()
  await act(async () => void film().make({ size: 1080, quality: "best" }, video("Kite")))
  await act(async () => {
    asks[0]!.done(new Blob([]))
    film().stop()
  })
  expect(making()).toEqual({ kind: "idle" })
  expect(saved).toEqual([])
  close()
})

it("tells a run that was stopped while it read its films that it is over", async () => {
  const { film, close } = opened()
  const runs: (() => boolean)[] = []
  const reads = (live: () => boolean) => {
    runs.push(live)
    return new Promise<never>(() => {})
  }
  await act(async () => void film().make({ size: 720, quality: "quick" }, reads))
  await act(async () => film().stop())
  await act(async () => void film().make({ size: 1080, quality: "quick" }, reads))
  expect(runs.map((live) => live())).toEqual([false, true])
  close()
})

it("says when the video couldn't be made, and tries again", async () => {
  const { asks, making, film, close } = opened()
  await act(async () => void film().make({ size: 1080, quality: "best" }, video("Kite")))
  await act(async () => asks[0]!.fail(new Error("a picture did not load")))
  expect(making()).toEqual({ kind: "failed", row: null, saves: [], flashes: [] })
  await act(async () => void film().make({ size: 720, quality: "best" }, video("Kite")))
  await act(async () => asks[1]!.done(new Blob([])))
  expect(making().kind).toBe("made")
  close()
})

it("says nothing about the time until enough is drawn to know", () => {
  expect(secondsLeft(0, 0.01, 60)).toBeNull()
  expect(secondsLeft(0.9, 0.91, 60)).toBeNull()
  expect(secondsLeft(0, 0.25, 60)).toBe(180)
})

it("makes one video after another, saves each as it is ready, and counts them as one work", async () => {
  const { asks, making, film, close } = opened()
  await act(async () => void film().make({ size: 1080, quality: "best" }, three))
  expect(asks).toHaveLength(1)
  act(() => asks[0]!.wish.onProgress?.(0.75))
  expect(making()).toMatchObject({ row: { shape: "wide", at: 1, count: 3 }, share: 0.25 })
  await act(async () => asks[0]!.done(blobs[0]))
  expect(saved.map(({ name }) => name)).toEqual(["Kite wide.mp4"])
  act(() => asks[1]!.wish.onProgress?.(0.5))
  expect(making()).toMatchObject({ row: { shape: "tall", at: 2, count: 3 }, share: 0.5 })
  await act(async () => asks[1]!.done(blobs[1]))
  await act(async () => asks[2]!.done(blobs[2]))
  expect(asks.map(({ wish }) => wish.film)).toEqual([{ shape: "wide" }, { shape: "tall" }, { shape: "square" }])
  expect(new Set(asks.map(({ wish }) => wish.signal)).size).toBe(1)
  expect(saved.map(({ blob }) => blob)).toEqual([...blobs])
  const made = making()
  if (made.kind === "made") made.saves[1]!.save()
  expect(saved.at(-1)).toEqual({ name: "Kite tall.mp4", blob: blobs[1] })
  close()
})

it("keeps what is saved and where it flashes when a row is stopped or a later video can't be made", async () => {
  const { asks, making, film, close } = opened()
  const flashing = (from: number, to: number) => ({ from, to, count: 3, red: false, everywhere: true })
  const row = async (at: number) => {
    await act(async () => void film().make({ size: 1080, quality: "best" }, three))
    asks[at]!.wish.onFlashes?.([flashing(40, 90), flashing(300, 330), flashing(30, 60)])
    await act(async () => asks[at]!.done(blobs[0]))
    asks[at + 1]!.wish.onFlashes?.([flashing(90, 120)])
  }
  const kept = {
    saves: [{ shape: "wide" }],
    flashes: [
      { shape: "wide", from: 30, to: 90 },
      { shape: "wide", from: 300, to: 330 },
    ],
  }
  await row(0)
  await act(async () => film().stop())
  expect(making()).toMatchObject({ kind: "stopped", ...kept })
  await row(2)
  await act(async () => asks[3]!.fail(new Error("a picture did not load")))
  expect(making()).toMatchObject({ kind: "failed", row: { shape: "tall", at: 2, count: 3 }, ...kept })
  expect([asks.length, saved.length]).toEqual([4, 2])
  close()
})

it("adds up the time of every video, and doesn't know it while one is unknown", async () => {
  const times: (number | null)[] = [60, 90]
  const player = { estimate: async (look?: { readonly film?: unknown }) => times[look?.film as number]! }
  const both: ReadFilms = async () => [0, 1] as unknown as readonly AnyFilm[]
  let shown: ExportTime = null
  function Probe({ drawn }: { readonly drawn: number }) {
    shown = useExportTime(player, { size: 1080, quality: "best" }, drawn, both)
    return null
  }
  const root = createRoot(window.document.createElement("div"))
  await act(async () => root.render(<Probe drawn={0} />))
  expect(shown).toBe(150)
  times[1] = null
  await act(async () => root.render(<Probe drawn={0.5} />))
  expect(shown).toBe("soon")
  act(() => root.unmount())
})
