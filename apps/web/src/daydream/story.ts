import { specOf } from "@/daydream/families"
import { dreams, dreamSpec } from "@/daydream/dreams"
import { laysOf } from "@/daydream/figures/registry"
import { heardWords, type HeardWord } from "@/daydream/heard"
import { daydreamCopy } from "@/copy/daydream-copy"
import { lookOrder } from "@/daydream/looks"
import { letters } from "@/daydream/measure"
import {
  end,
  isFigure,
  isHere,
  isTitle,
  madeFigure,
  madeTitle,
  plainBuild,
  rebuilt,
  type Figured,
  type Slide,
} from "@/daydream/slides"
import { seatsFor } from "@/daydream/space/ring"
import type { Entry } from "@/daydream/space/space"

type Mode = "asleep" | "dreaming" | "following"

export type Story = {
  readonly mode: Mode
  readonly slides: readonly Slide[]
  readonly homes: readonly number[]
  readonly text: string
  readonly made: number
}

export const quietStory: Story = { mode: "asleep", slides: [], homes: [], text: "", made: 0 }

type Act =
  | { readonly kind: "dream"; readonly pick: number }
  | { readonly kind: "dream-name"; readonly name: string }
  | { readonly kind: "say"; readonly text: string; readonly finished: boolean }
  | { readonly kind: "homes"; readonly homes: readonly number[] }
  | { readonly kind: "flip"; readonly id: number }
  | { readonly kind: "gone"; readonly id: number }

function dreamt(story: Story, pick: number): Story {
  const dream = dreams[pick % dreams.length]!
  const seats = seatsFor(Math.min(story.homes.length - 1, dream.slides.length), story.homes)
  if (story.homes.length === 0) return story
  const first = dream.name.split(" ")[0]!
  const title = madeTitle(
    story.made,
    { text: first, turn: 0, looks: dream.looks, aside: daydreamCopy.dreaming },
    { from: "prompt", wait: 0, tilt: -10 },
  )
  const slides = seats.map((seat, index): Figured => {
    const slide = dream.slides[index]!
    return {
      kind: "figure",
      id: story.made + 1 + index,
      seat,
      entry: { from: "prompt", wait: 0.05 + index * 0.075, tilt: index % 2 === 0 ? -16 : 16 },
      phase: "here",
      order: 0,
      build: { ...plainBuild, delay: 160 + index * 110, speed: 1.35 },
      spec: dreamSpec(slide),
      look: slide.look,
      firstLook: lookOrder.indexOf(slide.look),
      lay: slide.lay,
      say: 0,
    }
  })
  return {
    ...story,
    mode: "dreaming",
    slides: [...story.slides, title, ...slides],
    made: story.made + 1 + slides.length,
  }
}

function reworded(slide: Figured, { word, family }: HeardWord, text: string): Figured {
  const spec = specOf(word, family, text)
  const was = slide.spec.family
  if (family === "type" && was === "type")
    return { ...slide, spec, build: rebuilt(slide.build, { from: Math.max(1, letters(word).length - 1) }) }
  if (family === "number" && was === "number") return { ...slide, spec, build: rebuilt(slide.build, { speed: 1.4 }) }
  if (family === was) return { ...slide, spec }
  const lays = laysOf(family)
  return {
    ...slide,
    spec,
    lay: lays[slide.lay % lays.length]!,
    build: rebuilt(slide.build, { speed: 1.1, hand: true }),
  }
}

const sameWord = (slide: Figured | undefined, heard: HeardWord | undefined): boolean =>
  slide !== undefined && slide.spec.word === heard?.word

const grownFrom = (slide: Figured, { word, family }: HeardWord): boolean =>
  slide.spec.word.startsWith(word.slice(0, 2)) || slide.spec.family === family

function heard(story: Story, text: string, finished: boolean): Story {
  const room = Math.max(0, story.homes.length - 1)
  const all = heardWords(text, finished)
  const wanted = room === 0 ? [] : all.slice(-room)
  let mine = story.slides.filter(isFigure)
  const gone: Figured[] = []
  const slid = all.length > room ? mine.findIndex((slide) => sameWord(slide, wanted[0])) : 0
  if (slid > 0) {
    gone.push(...mine.slice(0, slid))
    mine = mine.slice(slid)
  }
  let start = 0
  while (start < Math.min(mine.length, wanted.length) && sameWord(mine[start], wanted[start])) start += 1
  let tail = 0
  while (tail < Math.min(mine.length, wanted.length) - start && sameWord(mine.at(-1 - tail), wanted.at(-1 - tail)))
    tail += 1
  const old = mine.slice(start, mine.length - tail)
  let made = story.made
  const fresh: Figured[] = []
  const changed = wanted.slice(start, wanted.length - tail).map((each, index) => {
    const slide = old[index]
    if (slide !== undefined && grownFrom(slide, each)) return reworded(slide, each, text)
    if (slide !== undefined) gone.push(slide)
    const entry: Entry = { from: "caret", wait: fresh.length * 0.1, tilt: 14 }
    const spec = specOf(each.word, each.family, text)
    const next = madeFigure(made, [...mine, ...fresh], spec, entry, 60 + fresh.length * 130)
    made += 1
    fresh.push(next)
    return next
  })
  gone.push(...old.slice(changed.length))
  const kept = [...mine.slice(0, start), ...changed, ...mine.slice(mine.length - tail)]
  const seats = seatsFor(kept.length, story.homes)
  const seated = kept.map((slide, index) => ({ ...slide, seat: seats[kept.length - 1 - index]! }))
  const others = story.slides.filter((slide) => !isFigure(slide))
  return { ...story, made, slides: [...others, ...gone.map((slide) => end(slide, "folding")), ...seated] }
}

function said(story: Story, text: string, finished: boolean): Story {
  if (text.trim() === "") {
    if (story.mode !== "following") return { ...story, text }
    const slides = story.slides.map((slide) => (isHere(slide) ? end(slide, "folding") : slide))
    return { ...story, text, mode: "asleep", slides }
  }
  const awake: Story =
    story.mode === "following"
      ? story
      : { ...story, slides: story.slides.map((slide, index) => (isHere(slide) ? end(slide, "popping", index) : slide)) }
  if (awake.homes.length === 0) return { ...awake, text, mode: "following" }
  const title = awake.slides.find(isTitle)
  const named: readonly Slide[] =
    title === undefined
      ? [
          ...awake.slides,
          madeTitle(awake.made, { text, turn: 0, looks: [], aside: "" }, { from: "caret", wait: 0, tilt: -8 }),
        ]
      : awake.slides.map((slide) => (slide === title ? { ...title, title: { ...title.title, text } } : slide))
  const made = title === undefined ? awake.made + 1 : awake.made
  return heard({ ...awake, text, mode: "following", slides: named, made }, text, finished)
}

function flipped(slide: Slide): Slide {
  if (slide.kind === "title") return { ...slide, title: { ...slide.title, turn: slide.title.turn + 1 } }
  const lays = laysOf(slide.spec.family)
  const say = slide.say + 1
  return {
    ...slide,
    say,
    look: lookOrder[(slide.firstLook + (say % 3) * 3) % lookOrder.length]!,
    lay: lays[(lays.indexOf(slide.lay) + 1) % lays.length]!,
    build: rebuilt(slide.build, { speed: 1.5, hand: true }),
  }
}

function resettled(story: Story, homes: readonly number[]): Story {
  if (homes.join() === story.homes.join()) return story
  const next = { ...story, homes }
  if (story.mode === "following")
    return said({ ...next, slides: homes.length === 0 ? [] : story.slides }, story.text, true)
  if (story.mode !== "dreaming") return next
  if (homes.length === 0) return { ...next, mode: "asleep", slides: [] }
  const figures = story.slides.filter(isFigure)
  const seats = seatsFor(figures.length, homes)
  const slides = story.slides.flatMap((slide): Slide[] => {
    const seat = isFigure(slide) ? seats[figures.indexOf(slide)] : slide.seat
    return seat === undefined ? [] : [{ ...slide, seat }]
  })
  return { ...next, slides }
}

export function tell(story: Story, act: Act): Story {
  switch (act.kind) {
    case "dream":
      return story.mode === "asleep" && story.text.trim() === "" ? dreamt(story, act.pick) : story
    case "dream-name":
      if (story.mode !== "dreaming") return story
      return {
        ...story,
        slides: story.slides.map((slide) =>
          isTitle(slide) ? { ...slide, title: { ...slide.title, text: act.name } } : slide,
        ),
      }
    case "say":
      return said(story, act.text, act.finished)
    case "homes":
      return resettled(story, act.homes)
    case "flip":
      return {
        ...story,
        slides: story.slides.map((slide) => (slide.id === act.id && isHere(slide) ? flipped(slide) : slide)),
      }
    case "gone":
      return { ...story, slides: story.slides.filter(({ id }) => id !== act.id) }
  }
}
