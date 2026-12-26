import type { Film, Material, OpenFilm, Shot } from "@airdesign/film"
import { act } from "react"
import { afterAll, expect, it, vi } from "vitest"
import { filmOf, readFilm } from "./read-film"
import { filmWith, shot as kept } from "./testing/film-file"

const jsdom = "jsdom"
const { JSDOM } = await import(jsdom)
const window: Window & typeof globalThis = new JSDOM("<!doctype html><body></body>").window
vi.stubGlobal("window", Object.assign(window, { devicePixelRatio: 1 }))
vi.stubGlobal("document", window.document)
vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
const { createRoot } = await import("react-dom/client")
const { ShotPictures } = await import("./shot-pictures")
const { askStill } = await import("./still-line")

afterAll(() => {
  vi.unstubAllGlobals()
  window.close()
})

const read = filmOf(readFilm(filmWith(kept, kept)))!
const [kite] = read.material as [Material]
const photo = (id: string): Material => ({ ...kite, id })
const casting = (shot: Shot, cast: string): Shot => ({ ...shot, actors: [{ ...shot.actors[0], cast }] })
const lead = casting(read.shots[0], "wall")
const inner = casting({ ...read.shots[1]!, skipped: true }, "kite")
const wall: Material = { ...kite, id: "wall", from: { shot: inner.id, beat: 1 } }
const film: Film = { ...read, shots: [lead, inner], material: [kite, wall] }

type Shown = { readonly film: Film; readonly width: number; readonly redraws: number }
const first: Shown = { film, width: 300, redraws: 0 }

async function shownTwice(change: Partial<Shown>): Promise<number> {
  let asked = 0
  const draw = async () => {
    asked += 1
    return null
  }
  const player = { draw } as unknown as OpenFilm
  const root = createRoot(window.document.createElement("div"))
  const drawnFor = async ({ film, ...rest }: Shown) => {
    asked = 0
    act(() => root.render(<ShotPictures {...{ player, film, height: 80, ...rest }} shot={film.shots[0]} />))
    await askStill(player, [film.shots[0], 0, { width: 1, height: 1 }]).image
    return asked - 1
  }
  expect(await drawnFor(first)).toBe(3)
  const drawn = await drawnFor({ ...first, ...change })
  act(() => root.unmount())
  return drawn
}

const swapped = (from: Material, to: Material): Film => ({
  ...film,
  material: film.material.map((each) => (each === from ? to : each)),
})
const score = { key: 3, music: "midnight", sounds: {} }

it.each<[string, Film]>([
  ["a photo no shot uses lands", { ...film, material: [photo("beach"), ...film.material] }],
  ["the film's list is read again", { ...film, material: structuredClone(film.material) }],
  ["the music changes", { ...film, material: [...film.material], score }],
  ["another shot is added", { ...film, shots: [lead, inner, { ...lead, id: "other" }] }],
])("keeps a shot's pictures when %s", async (_, next) => {
  expect(await shownTwice({ film: next })).toBe(0)
})

it.each<[string, Partial<Shown>]>([
  ["the shot", { film: { ...film, shots: [{ ...lead, ground: "white" }, inner] } }],
  ["the tempo", { film: { ...film, bpm: 90 } }],
  ["the frame rate", { film: { ...film, fps: 24 } }],
  ["the shape", { film: { ...film, shape: "1:1" } }],
  ["the room the shot has", { width: 200 }],
  ["a shot shown inside this one", { film: { ...film, shots: [lead, { ...inner, ground: "white" }] } }],
  ["the moment shown of that shot", { film: swapped(wall, { ...wall, from: { shot: inner.id, beat: 2 } }) }],
  ["the photo in the shot inside", { film: swapped(kite, { ...kite, from: { media: "other" } }) }],
  ["its cut-out", { film: swapped(kite, { ...kite, made: { cut: "other" } }) }],
  ["its emptied photo", { film: swapped(kite, { ...kite, made: { ...kite.made, empty: "other" } }) }],
  ["its depth", { film: swapped(kite, { ...kite, made: { ...kite.made, depth: "other" } }) }],
  ["the part of its video", { film: swapped(kite, { ...kite, frames: { from: 1, to: 9 } }) }],
  ["its face", { film: swapped(kite, { ...kite, face: "other" }) }],
  ["its photos from other sides", { film: swapped(kite, { ...kite, sides: [{ cut: "other", turn: 90 }] }) }],
  ["its thickness", { film: swapped(kite, { ...kite, thick: 0.1 }) }],
  ["its core", { film: swapped(kite, { ...kite, core: "white" }) }],
  ["its colors", { film: swapped(kite, { ...kite, colors: ["white"] }) }],
  ["its photo leaving the film", { film: { ...film, material: [wall] } }],
  ["a drawing that failed before", { redraws: 1 }],
])("draws a shot's pictures again after a change to %s", async (_, change) => {
  expect(await shownTwice(change)).toBeGreaterThan(0)
})

it("shows a film whose shots show each other", async () => {
  const circle: Film = { ...film, shots: [lead, casting(inner, "wall")] }
  expect(await shownTwice({ film: { ...circle, material: [photo("beach"), kite, wall] } })).toBe(3)
})
