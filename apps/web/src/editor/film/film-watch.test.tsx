import * as doom from "@airdesign/doom"
import type * as film from "@airdesign/film"
import type * as layers from "@airdesign/film/layers"
import { act, useState } from "react"
import { afterAll, afterEach, beforeEach, expect, it, vi } from "vitest"
import type { WatchPlayer } from "@/film-watch/use-film-player"
import { edited, filmWith, shot } from "./testing/film-file"

type Hears = NonNullable<Parameters<typeof film.openFilm>[0]["on"]>

const engine = vi.hoisted(() => ({
  hear: null as Hears | null,
  calm: undefined as { readonly shot: string; readonly beat: number } | undefined,
  frame: 0,
  playing: false,
}))
vi.mock("@airdesign/film/layers", async (original) => ({
  ...(await original<typeof layers>()),
  momentIn: () => engine.calm,
}))
vi.mock("@airdesign/film", async (original) => ({
  ...(await original<typeof film>()),
  filmSound: () => null,
  openFilm: ({ on }: { readonly on: Hears }) => {
    engine.hear = on
    const show = (frame: number) => {
      engine.frame = frame
      on({ kind: "frame", frame })
    }
    return Promise.resolve({
      set: (_: unknown, to?: number) => {
        engine.frame = to ?? engine.frame
      },
      seek: show,
      loud: () => undefined,
      play: (from = engine.frame) => {
        engine.playing = true
        engine.frame = from
        return Promise.resolve(true)
      },
      pause: () => {
        engine.playing = false
      },
      close: () => Promise.resolve(),
    })
  },
}))

const jsdom = "jsdom"
const { JSDOM } = await import(jsdom)
const window: Window & typeof globalThis = new JSDOM("<!doctype html><body></body>", { url: "http://film.test/" })
  .window
for (const name of ["document", "HTMLElement", "Element", "Node"] as const) vi.stubGlobal(name, window[name])
vi.stubGlobal("window", window)
Object.assign(window.HTMLCanvasElement.prototype, { getContext: () => null })
Object.assign(window.HTMLElement.prototype, {
  setPointerCapture: () => undefined,
  getBoundingClientRect: () => ({ left: 0, width: 100 }),
})
vi.stubGlobal("VideoEncoder", class {})
vi.stubGlobal(
  "OffscreenCanvas",
  class {
    getContext = () => ({ getExtension: () => null, drawImage: () => undefined })
  },
)
vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
const { createRoot } = await import("react-dom/client")
const { WatchedFilm } = await import("@/film-watch/watched-film")

const whole = filmWith(shot, shot, shot)
const [first, second, third] = doom.slidesOf(whole).map(({ id }) => id) as [doom.NodeId, doom.NodeId, doom.NodeId]
let unmount = () => undefined as void

beforeEach(() => Object.assign(engine, { calm: undefined, frame: 0, playing: false }))
afterEach(() => unmount())
afterAll(() => {
  vi.unstubAllGlobals()
  window.close()
})

async function watching(start: string | null) {
  let view = whole
  let pick = (_: string | null): void => undefined
  let player: WatchPlayer | null = null
  const heard = new Set<() => void>()
  const picked: string[] = []
  const client = {
    view: () => view,
    subscribe: (hear: () => void) => {
      heard.add(hear)
      return () => heard.delete(hear)
    },
  }
  function Page() {
    const [chosen, setChosen] = useState(start)
    pick = setChosen
    const onShot = (next: doom.NodeId) => {
      picked.push(next)
      setChosen(next)
    }
    const own = { client, shot: chosen, onShot, onPlayer: (next: WatchPlayer | null) => (player = next) }
    return <WatchedFilm {...own} from={{ deck: "d" }} width={358} ratio={16 / 9} />
  }
  const host = window.document.createElement("div")
  window.document.body.append(host)
  const root = createRoot(host)
  unmount = () => {
    act(() => root.unmount())
    host.remove()
  }
  await act(async () => root.render(<Page />))
  for (let turn = 0; turn < 5; turn += 1) await act(() => vi.dynamicImportSettled())
  return {
    picked,
    press: () => act(async () => host.querySelector("button")!.click()),
    arrive: (slide: string) => act(async () => player!.hands.arrive([slide])),
    drag: (from: number, to: number) =>
      act(async () => {
        const line = host.querySelector("[data-film-seek]")!
        for (const [kind, clientX] of [
          ["pointerdown", from],
          ["pointermove", to],
          ["pointerup", to],
        ] as const)
          line.dispatchEvent(
            Object.assign(new window.MouseEvent(kind, { bubbles: true, button: 0, clientX }), { pointerId: 1 }),
          )
      }),
    last: () => Number(host.querySelector("[data-film-seek]")!.getAttribute("aria-valuemax")),
    reach: (frame: number) =>
      act(async () => {
        engine.frame = frame
        engine.hear!({ kind: "frame", frame })
      }),
    edit: (next: doom.Doom) =>
      act(async () => {
        view = next
        for (const hear of heard) hear()
      }),
    choose: (slide: string) => act(async () => pick(slide)),
  }
}

it.each([null, first])(
  "plays from the first shot when the still came from another, with %s in the address",
  async (start) => {
    engine.calm = { shot: second, beat: 1 }
    const page = await watching(start)
    await page.press()
    expect(engine).toMatchObject({ playing: true, frame: 0 })
    await page.reach(1)
    expect(page.picked).toEqual(start === null ? [first] : [])
  },
)

it("plays on in the same shot when an earlier one gets longer, and goes to a shot picked elsewhere", async () => {
  const page = await watching(null)
  await page.press()
  await page.reach(70)
  expect(page.picked).toEqual([first, second])
  await page.edit(
    edited(whole, [{ node: "f:0", prop: "origin", value: { block: doom.shotBlock, props: { ...shot, beats: 8 } } }]),
  )
  expect(engine.playing).toBe(true)
  expect(page.picked).toEqual([first, second])
  await page.choose(third)
  expect(engine.playing).toBe(false)
  expect(page.picked).toEqual([first, second])
})

it("stays at the end when the line is pulled there while the film plays, and plays on from anywhere else", async () => {
  const page = await watching(null)
  await page.press()
  await page.drag(50, 50)
  expect(engine.playing).toBe(true)
  await page.drag(50, 100)
  expect(engine.playing).toBe(false)
  expect(engine.frame).toBe(page.last())
})

it("rests where the line is left when a video was playing by itself", async () => {
  const page = await watching(null)
  await page.arrive(second)
  expect(engine.playing).toBe(true)
  await page.drag(50, 40)
  expect(engine.playing).toBe(false)
})
