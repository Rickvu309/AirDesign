import * as doom from "@airdesign/doom"
import { isPhotoCut, type PhotoCut, readFilm } from "@/film-read/read-film"
import { sampleDeck } from "@/samples/sample-slides"

export const ink = `#${"0".repeat(6)}`
export const picture = (letter: string) => letter.repeat(64)
const camera = { az: 0, el: 4, far: 4, mm: 50, x: 0, y: 0, roll: 0 }
export const actor = {
  cast: "kite",
  form: "solid",
  clone: { n: 1, how: "one", gap: 1, word: "", dress: 0 },
  move: { how: "float", amount: 1, every: 2 },
  size: 1,
  turn: 0,
  tilt: 0,
  x: 0,
  y: 0,
  at: 0,
}
export const shot = {
  beats: 4,
  actors: [actor],
  camera: { from: camera, to: camera, ease: "glide" },
  ground: ink,
  floor: true,
  word: { text: "", place: "none", size: 0.9, ink },
  light: { az: -38, el: 48, hard: 0.7 },
  sound: "hit",
}
export const kite = {
  name: "Kite",
  from: { media: picture("a") },
  made: { cut: picture("b") },
  thick: 0.3,
  colors: [ink],
}
const person = { kind: "person", id: "one" } as const

export function edited(view: doom.Doom, writes: readonly object[]): doom.Doom {
  const landed = doom.applyEdit(view, {
    once: `edit-${String(view.rev)}`,
    author: person,
    writes: writes as readonly doom.Write[],
    rev: doom.rev(view.rev + 1),
  })
  if (doom.isRefusal(landed)) throw new Error(JSON.stringify(landed))
  return landed
}

export function filmWith(...shots: readonly object[]): doom.Doom {
  const { doom: view } = doom.doomFromTree({
    name: "Kite",
    theme: doom.deckOf(sampleDeck.doom).theme,
    size: { w: 1920, h: 1080, product: "motion" },
    slides: shots.map(() => ({ children: [] })),
  })
  const frames = doom.slidesOf(view).flatMap((slide, index) => [
    { node: slide.id, prop: "name", value: `Shot ${String(index)}` },
    { node: `f:${String(index)}`, prop: "type", value: "frame" },
    { node: `f:${String(index)}`, prop: "parent", value: { id: slide.id, at: doom.orderKeyBetween(null, null) } },
    {
      node: `f:${String(index)}`,
      prop: "box",
      value: { x: 0, y: 0, w: 1920, h: 1080, rotation: 0, flipH: false, flipV: false },
    },
    { node: `f:${String(index)}`, prop: "origin", value: { block: doom.shotBlock, props: shots[index] } },
  ])
  return edited(view, [...frames, { node: deckOf(view), prop: "film.material.kite", value: kite }])
}

export const deckOf = (view: doom.Doom) => doom.deckNode(view)!.id

export const photoCuts = (view: doom.Doom): readonly PhotoCut[] => readFilm(view).cuts.filter(isPhotoCut)

const none = { rotation: 0, flipH: false, flipV: false }
export function layersWith(view: doom.Doom, name: string, beats: number): doom.Doom {
  const slides = doom.slidesOf(view)
  const place = doom.parentOf(slides.at(-1)!)!
  const [id, card] = [`${name}:1`, `${name}:2`]
  return edited(view, [
    { node: id, prop: "type", value: "slide" },
    { node: id, prop: "parent", value: { id: place.id, at: doom.orderKeyBetween(place.at, null) } },
    { node: id, prop: "name", value: name },
    { node: id, prop: "timing", value: { beats, sound: "hit", join: { how: "fade", for: 1 } } },
    { node: card, prop: "type", value: "shape" },
    { node: card, prop: "parent", value: { id, at: doom.orderKeyBetween(null, null) } },
    { node: card, prop: "geometry", value: { kind: "rect" } },
    { node: card, prop: "box", value: { x: 100, y: 100, w: 400, h: 300, ...none } },
    { node: card, prop: "motion", value: { moves: [{ id: 1, at: 1, for: 1, to: { x: 200 } }] } },
  ])
}
