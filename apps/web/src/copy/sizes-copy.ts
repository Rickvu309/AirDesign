const count = new Intl.NumberFormat("en")
const plural = new Intl.PluralRules("en")
const sizes = (number: number) => `${count.format(number)} ${plural.select(number) === "one" ? "size" : "sizes"}`

const placeNames = {
  story: "Story, Reel, TikTok",
  feed: "Facebook, Instagram, X",
  square: "Square",
  wide: "Wide",
  zalo: "Zalo ad",
  box: "Box",
  tall: "Tall",
  narrow: "Narrow",
  strip: "Strip",
  phone: "Phone strip",
} as const

export const sizesCopy = {
  button: "Every size",
  starter: "Make it in every size",
  pickBody: "Pick where it will run. Aira arranges it again for each shape, so nothing gets stretched.",
  groups: {
    social: "Stories and feeds",
    google: "Google and LinkedIn",
    zalo: "Zalo",
    banners: "Google banners",
    other: "Other sizes",
  },
  place: placeNames,
  otherPlace: "Another size",
  first: "First ad",
  selectAll: "Select all",
  clear: "Clear",
  pickFirst: "Pick a size first",
  busy: "Aira is still working on your last request.",
  close: "Close",
  stop: "Stop",
  readingFirst: "Aira is looking at the first ad.",
  makingBody: "You can keep working. Each one opens when it's ready.",
  question: "Aira has a question",
  answer: "Answer Aira",
  readyBody: "Open one to check it or change it. The first ad stays as it was.",
  stoppedBody: "Aira stopped before every size was made.",
  youStopped: "You stopped Aira before every size was made.",
  why: "See why",
  allFiles: "See them in All files",
  more: "Pick other sizes",
  allSizes: "All sizes",
  edit: "Edit this size",
  editFirst: "Edit the first ad",
  cover: "Show what the app covers",
  covered: "The app covers this part",
  failed: "The sizes couldn't be loaded.",
  retry: "Try again",
  states: { waiting: "Waiting", making: "Making it now", unfinished: "Not finished", missing: "Not made yet" },
  sameWords: "All the words are there",
  newWords: "Words changed to fit",
} as const

export const sizesOf = (number: number, edited?: string) =>
  edited === undefined ? sizes(number) : `${sizes(number)}, ${edited.charAt(0).toLowerCase()}${edited.slice(1)}`
export const setOf = (name: string, number: number) => `${name}, ${sizes(number)}`
export const makeSizes = (number: number) => `Make ${sizes(number)}`
export const makingSizes = (number: number) => `Making ${sizes(number)}`
export const readySizes = (number: number) => `${sizes(number)} ready`
export const readyOf = (ready: number, all: number) => `${count.format(ready)} of ${sizes(all)} ready`
export const makeOthers = (number: number) =>
  number === 1 ? "Make the last one" : `Make the other ${count.format(number)}`
export const pixelsOf = ({ w, h }: { readonly w: number; readonly h: number }) => `${String(w)} × ${String(h)}`
export const leftOut = (words: string, more: number) =>
  more === 0 ? `Without “${words}”` : `Without “${words}” and ${count.format(more)} more`

type Wanted = {
  readonly id: keyof typeof placeNames
  readonly size: { readonly w: number; readonly h: number }
}

export function sizesRequest(wanted: readonly Wanted[], unfinished: readonly string[]): string {
  const list = wanted.map(({ id, size }) => `${placeNames[id]} ${String(size.w)}x${String(size.h)}`).join("; ")
  const finish = unfinished.map((name) => `Finish “${name}” first.`)
  const make =
    wanted.length === 0
      ? []
      : [`Make this ad in ${sizes(wanted.length)}, each one as its own copy of this file: ${list}.`]
  return [...finish, ...make, "Follow the every-size guide, and leave this file as it is."].join(" ")
}
