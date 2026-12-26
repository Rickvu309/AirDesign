import type { OpenFilm } from "@airdesign/film"
import { act } from "react"
import { afterAll, beforeEach, expect, it, vi } from "vitest"
import type { ExportTime, Making } from "./film-export"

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
    now = useFilmExport(player, clock)
    return null
  }
  const root = createRoot(window.document.createElement("div"))
  act(() => root.render(<Probe />))
  const making = (): Making => now!.making
  return { asks, clock, making, film: () => now!, close: () => act(() => root.unmount()) }
}

beforeEach(() => {
  saved.length = 0
})
afterAll(() => {
  vi.unstubAllGlobals()
  window.close()
})

it("makes the size asked for, tells how long is left, and saves the file under the film's name", async () => {
  const { asks, clock, making, film, close } = opened()
  act(() => void film().make({ size: 2160, quality: "best" }, "Kite.mp4"))
  act(() => void film().make({ size: 720, quality: "best" }, "Twice.mp4"))
  expect(asks.map(({ wish }) => wish.short)).toEqual([2160])
  act(() => asks[0]!.wish.onProgress?.(0.5))
  expect(making()).toEqual({ kind: "making", share: 0.5, left: null })
  clock.at = 30_000
  act(() => asks[0]!.wish.onProgress?.(0.75))
  expect(making()).toEqual({ kind: "making", share: 0.75, left: 30 })
  const blob = new Blob(["film"])
  await act(async () => asks[0]!.done(blob))
  expect(saved).toEqual([{ name: "Kite.mp4", blob }])
  const made = making()
  if (made.kind === "made") made.save()
  expect(saved).toHaveLength(2)
  close()
})

it("draws the quick video with few samples, and tells where that video flashes", async () => {
  const flash = { from: 30, to: 60, count: 3, red: false, everywhere: true }
  const { asks, making, film, close } = opened()
  act(() => void film().make({ size: 720, quality: "quick" }, "Kite.mp4"))
  expect(asks[0]!.wish).toMatchObject({ short: 720, passes: 8 })
  asks[0]!.wish.onFlashes?.([flash])
  await act(async () => asks[0]!.done(new Blob([])))
  expect(making()).toMatchObject({ kind: "made", flashes: [flash] })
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
  act(() => void film().make({ size: 1080, quality: "best" }, "Kite.mp4"))
  await act(async () => film().stop())
  expect(asks[0]!.wish.signal?.aborted).toBe(true)
  expect(making()).toEqual({ kind: "idle" })
  act(() => void film().make({ size: 1080, quality: "best" }, "Kite.mp4"))
  act(() => asks[0]!.wish.onProgress?.(0.9))
  expect(making()).toEqual({ kind: "making", share: 0, left: null })
  close()
  expect(asks[1]!.wish.signal?.aborted).toBe(true)
  expect(saved).toEqual([])
})

it("saves nothing when the video is ready just after it was stopped", async () => {
  const { asks, making, film, close } = opened()
  act(() => void film().make({ size: 1080, quality: "best" }, "Kite.mp4"))
  await act(async () => {
    asks[0]!.done(new Blob([]))
    film().stop()
  })
  expect(making()).toEqual({ kind: "idle" })
  expect(saved).toEqual([])
  close()
})

it("says when the video couldn't be made, and tries again", async () => {
  const { asks, making, film, close } = opened()
  act(() => void film().make({ size: 1080, quality: "best" }, "Kite.mp4"))
  await act(async () => asks[0]!.fail(new Error("a picture did not load")))
  expect(making()).toEqual({ kind: "failed" })
  act(() => void film().make({ size: 720, quality: "best" }, "Kite.mp4"))
  await act(async () => asks[1]!.done(new Blob([])))
  expect(making().kind).toBe("made")
  close()
})

it("says nothing about the time until enough is drawn to know", () => {
  expect(secondsLeft(0, 0.01, 60)).toBeNull()
  expect(secondsLeft(0.9, 0.91, 60)).toBeNull()
  expect(secondsLeft(0, 0.25, 60)).toBe(180)
})
