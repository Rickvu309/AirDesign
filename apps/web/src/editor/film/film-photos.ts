import * as doom from "@airdesign/doom"
import { photoBehind, placeBehind } from "@airdesign/taste"
import { shotWrites } from "./film-writes"
import type { PhotoCut, FilmRead } from "@/film-read/read-film"

type Kept = doom.FilmShot
type Version = Omit<Kept, "takes">
export type Material = ReturnType<typeof doom.materialsOf>[number][1]
export type Cast = { readonly id: string; readonly material: Material | undefined }

const seen = 200
const spelledLetters = 14
const screenLetters = 32
const fromCamera = /^(img|dsc|pxl|photo|image|picture|screen|cleanshot|untitled|download)|\d{3}/i

export function nameFor(file: string, screen = false): string | undefined {
  const words = file
    .replace(/\.[^.]+$/, "")
    .replace(/[-_\s]+/g, " ")
    .trim()
  const name = `${words.slice(0, 1).toUpperCase()}${words.slice(1)}`
  const longest = screen ? screenLetters : spelledLetters
  return name === "" || name.length > longest || fromCamera.test(name) ? undefined : name
}

type Taken = { readonly name: string; readonly lastModified: number }
const dated = /(20\d\d)\D?([01]\d)\D?([0-3]\d)\D{1,6}(\d{1,2})\D?([0-5]\d)\D?([0-5]\d)?\s*([AP]M)?/iu

function takenAt(name: string): number | undefined {
  const [, year, month, day, hour, minute, second = "0", half] = dated.exec(name) ?? []
  if (hour === undefined) return undefined
  const hours = half === undefined ? Number(hour) : (Number(hour) % 12) + (half.toUpperCase() === "PM" ? 12 : 0)
  return Date.UTC(Number(year), Number(month) - 1, Number(day), hours, Number(minute), Number(second))
}

export function inOrder<Own extends Taken>(files: readonly Own[]): readonly Own[] {
  const by = (value: (file: Own) => number) => files.toSorted((a, b) => value(a) - value(b))
  if (files.every(({ name }) => takenAt(name) !== undefined)) return by(({ name }) => takenAt(name)!)
  const isCounted = files.every(({ name }) => /^\d{1,3}(?!\d)/u.test(name))
  const isOneSeries = new Set(files.map(({ name }) => name.replace(/\d+/g, "#"))).size === 1
  if (isCounted || isOneSeries) return files.toSorted((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }))
  const times = new Set(files.map(({ lastModified }) => lastModified))
  return times.size === files.length ? by(({ lastModified }) => lastModified) : files
}

export function freeName(name: string, taken: readonly string[]): string {
  let free = name
  for (let count = 2; taken.includes(free); count += 1) free = `${name} ${String(count)}`
  return free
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
const lineLetters = 60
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
    word: {
      ...shot.word,
      text: say(shot.word.text, wordLetters),
      ink: colored(shot.word.ink),
      ...(shot.word.line === undefined ? {} : { line: say(shot.word.line, lineLetters) }),
    },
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

export const photosOf = (wide: FilmRead["wide"]) =>
  doom.materialsOf(wide).filter(([id]) => photoBehind(id).paint === undefined && placeBehind(id) === undefined)

export const castOf = (wide: FilmRead["wide"], { actors: [lead] }: Kept): Cast => ({
  id: lead?.cast ?? "",
  material: materialIn(wide, lead?.cast),
})

export function castWrites(cut: PhotoCut, was: Cast, now: Chosen): readonly doom.Write[] {
  const { slide, name, kept } = cut
  const writes = shotWrites(cut, recast(kept, was, now))
  const named = namedAfter(name, was, now.material)
  return named === name || writes.length === 0 ? writes : [...writes, { node: slide, prop: "name", value: named }]
}
