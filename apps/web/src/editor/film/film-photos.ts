import * as doom from "@airdesign/doom"
import { filmCopy } from "@/copy/film-copy"
import { hexOf, hsvOf } from "@/design/color-choices"
import { shotWrites } from "./film-writes"
import type { FilmCut, FilmRead } from "./read-film"

type Kept = doom.FilmShot
type Version = Omit<Kept, "takes">
export type Material = ReturnType<typeof doom.materialsOf>[number][1]
export type Cast = { readonly id: string; readonly material: Material | undefined }

const seen = 200
const apart = 80
const strongest = 5

function strongestOf(pixels: ArrayLike<number>): readonly string[] {
  const bins = new Map<number, [number, number, number, number]>()
  for (let at = 0; at < pixels.length; at += 4) {
    if (pixels[at + 3]! < seen) continue
    const rgb = [pixels[at]!, pixels[at + 1]!, pixels[at + 2]!] as const
    const most = Math.max(...rgb)
    const vivid = most === 0 ? 0 : (most - Math.min(...rgb)) / most
    const weight = 0.15 + vivid * vivid * 1.4
    const key = ((rgb[0] >> 5) << 10) | ((rgb[1] >> 5) << 5) | (rgb[2] >> 5)
    const bin = bins.get(key) ?? [0, 0, 0, 0]
    bins.set(key, [bin[0] + weight, bin[1] + rgb[0] * weight, bin[2] + rgb[1] * weight, bin[3] + rgb[2] * weight])
  }
  const found: (readonly number[])[] = []
  for (const [weight, ...sums] of [...bins.values()].sort(([one], [other]) => other - one)) {
    const color = sums.map((sum) => sum / weight)
    if (found.every((other) => Math.hypot(...color.map((part, at) => part - other[at]!)) > apart)) found.push(color)
    if (found.length === strongest) break
  }
  return found.map((color) => color.map((part) => Math.round(part).toString(16).padStart(2, "0")).join(""))
}

const grey = 0.12
const greyHues = [14, 205] as const
const otherSide = 150
const between = (one: number, other: number) => Math.abs(((((one - other) % 360) + 540) % 360) - 180)

export function colorsOf(pixels: ArrayLike<number>): readonly doom.Hex[] {
  const loud = strongestOf(pixels)
    .map(hsvOf)
    .map((color) => ({ ...color, chroma: color.saturation * color.value }))
    .sort((one, other) => other.chroma - one.chroma)
  const lead = loud.find(({ chroma }) => chroma >= grey)
  const second = loud.find(({ chroma, hue }) => chroma >= grey && between(hue, lead?.hue ?? hue) > 34)
  const main = lead?.hue ?? greyHues[0]
  const other = lead === undefined ? greyHues[1] : (second?.hue ?? main + otherSide)
  const ink = (hue: number, saturation: number, value: number): doom.Hex =>
    `#${hexOf({ hue, saturation, value }).toLowerCase()}`
  return [
    ink(main, 0.88, 0.96),
    ink(other, 0.25, 0.89),
    ink(other, 0.75, 0.21),
    ink(main + 32, 0.77, 0.94),
    ink(main, 0.03, 0.95),
  ]
}

const spelledLetters = 14
const fromCamera = /^(img|dsc|pxl|photo|image|picture|screen|untitled|download)|\d{3}/i

export function nameFor(file: string): string {
  const words = file
    .replace(/\.[^.]+$/, "")
    .replace(/[-_\s]+/g, " ")
    .trim()
  const name = `${words.slice(0, 1).toUpperCase()}${words.slice(1)}`
  return name === "" || name.length > spelledLetters || fromCamera.test(name) ? filmCopy.photos.yours : name
}

export const materialId = (photo: string): string => `photo-${photo.slice(0, 16)}`

const seeThrough = 0.02

export function isLifted(pixels: ArrayLike<number>): boolean {
  let clear = 0
  for (let at = 3; at < pixels.length; at += 4) if (pixels[at]! < seen) clear++
  return clear > (pixels.length / 4) * seeThrough
}

const depth = { cut: 0.32, whole: 0.05 } as const

export const withCut = (material: Material, cut: string, colors: readonly doom.Hex[]): Material => ({
  ...material,
  made: { ...material.made, cut },
  thick: depth.cut,
  colors,
})

export const wholePhoto = (name: string, asset: string, colors: readonly doom.Hex[], lifted: boolean): Material => ({
  name,
  from: { media: asset },
  thick: lifted ? depth.cut : depth.whole,
  colors,
})

export const isWhole = ({ from, made, thick }: Material): boolean =>
  "media" in from && made?.cut === undefined && thick === depth.whole

const wordLetters = 40
const perLetter = 75

const partOfWord = /[\p{L}\p{N}]/u

function renamed(text: string, was: string, now: string): string {
  const loud = was.toUpperCase()
  const shouted = was !== loud || text === text.toUpperCase()
  let made = ""
  let at = 0
  while (at < text.length) {
    const found = [was, loud].find((each) => each !== "" && text.startsWith(each, at))
    const next = at + (found?.length ?? 1)
    const inside =
      partOfWord.test([...text.slice(0, at)].at(-1) ?? "") || partOfWord.test([...text.slice(next)][0] ?? "")
    if (found === undefined || inside) made += text.slice(at, next)
    else made += found === loud && shouted ? now.toUpperCase() : now
    at = next
  }
  return made
}

const namedAfter = (text: string, was: Cast, { name }: Material): string =>
  was.material === undefined ? text : renamed(text, was.material.name, name)

type Chosen = Cast & { readonly material: Material }

function recastOne<Shot extends Version>(shot: Shot, was: Cast, now: Chosen): Shot {
  const colored = (color: doom.Hex): doom.Hex => now.material.colors[was.material?.colors.indexOf(color) ?? -1] ?? color
  const say = (text: string, most: number) => [...namedAfter(text, was, now.material)].slice(0, most).join("")
  const actors = shot.actors.map((actor) => {
    if (actor.cast !== was.id) return actor
    const word = say(actor.clone.word, spelledLetters)
    const n = actor.clone.how === "word" ? Math.max(actor.clone.n, [...word].length * perLetter) : actor.clone.n
    return { ...actor, cast: now.id, clone: { ...actor.clone, word, n } }
  })
  return {
    ...shot,
    actors,
    ground: colored(shot.ground),
    word: { ...shot.word, text: say(shot.word.text, wordLetters), ink: colored(shot.word.ink) },
  }
}

export function recast(kept: Kept, was: Cast, now: Chosen): Kept {
  if (was.material === now.material) return kept
  const { takes } = kept
  const shot = recastOne(kept, was, now)
  return takes === undefined ? shot : { ...shot, takes: takes.map((take) => recastOne(take, was, now)) }
}

export const materialIn = (wide: FilmRead["wide"], id: string | undefined): Material | undefined =>
  doom.materialsOf(wide).find(([each]) => each === id)?.[1]

export const castOf = (wide: FilmRead["wide"], { actors: [lead] }: Kept): Cast => ({
  id: lead?.cast ?? "",
  material: materialIn(wide, lead?.cast),
})

export function castWrites(cut: FilmCut, was: Cast, now: Chosen): readonly doom.Write[] {
  const { slide, name, kept } = cut
  const writes = shotWrites(cut, recast(kept, was, now))
  const named = namedAfter(name, was, now.material)
  return named === name || writes.length === 0 ? writes : [...writes, { node: slide, prop: "name", value: named }]
}
