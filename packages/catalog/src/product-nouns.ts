import type { Product } from "@airdesign/doom"

type Noun = { readonly one: string; readonly other: string }
type Nouns = { readonly file: Noun; readonly unit: Noun }

export const productNouns = {
  deck: { file: { one: "deck", other: "decks" }, unit: { one: "slide", other: "slides" } },
  page: { file: { one: "page", other: "pages" }, unit: { one: "page", other: "pages" } },
  motion: { file: { one: "film", other: "films" }, unit: { one: "shot", other: "shots" } },
} as const satisfies Readonly<Record<Product, Nouns>>

export const spokenNouns = {
  ...productNouns,
  motion: { file: { one: "video", other: "videos" }, unit: productNouns.motion.unit },
} as const satisfies Readonly<Record<Product, Nouns>>

const opening = (word: string) => word.charAt(0).toUpperCase() + word.slice(1)

export const wordsInside = ({ file, unit }: Nouns) => ({
  file: file.one,
  File: opening(file.one),
  unit: unit.one,
  units: unit.other,
  Unit: opening(unit.one),
  Units: opening(unit.other),
  unitsOf: (count: number) => `${String(count)} ${count === 1 ? unit.one : unit.other}`,
})

export const fileWords: Readonly<Record<Product, Readonly<ReturnType<typeof wordsInside>>>> = {
  deck: wordsInside(productNouns.deck),
  page: wordsInside({ file: { one: "file", other: "files" }, unit: productNouns.page.unit }),
  motion: wordsInside(productNouns.motion),
}
