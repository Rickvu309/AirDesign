import { readForAgent } from "./agent-read.js"
import * as doom from "@airdesign/doom"
import { placedPictures, quote, startRules, styleOf } from "@airdesign/taste"

import { answered, refused, type Answer } from "./answer.js"
import { deckDefinitions } from "./deck-redraw.js"
import { foundLines, mostAsked, resultChars } from "./budget.js"
import type { Opened } from "./deck-host.js"
import { type Laid, listed, readProblemsNote } from "./problems-answer.js"
import { productNotes } from "./instructions.js"

export function themeValues({ colors, fonts, textStyles }: doom.Theme) {
  const sizes = Object.fromEntries(Object.entries(textStyles).map(([name, style]) => [name, style.size]))
  return { colors, fonts, sizes }
}

const fileWords: Readonly<Record<doom.Product, string>> = { deck: "Deck", page: "Page", motion: "Film" }

const slideNamed = " (nameFollows: named by slide 1's title)"
const followNotes: Readonly<Record<doom.Product, string>> = {
  deck: slideNamed,
  page: slideNamed,
  motion: " (no name of its own yet: variables({ name }) gives one)",
}

const lead = (opened: Opened, count: number) =>
  `${fileWords[doom.deckProduct(opened.fold)]} ${opened.deck} ${quote(doom.deckName(opened.fold))}${doom.deckNameFollows(opened.fold, startRules) ? followNotes[doom.deckProduct(opened.fold)] : ""} at rev ${String(opened.rev)}, ${String(count)} slides. Change it with airdesign_execute.`

function foundAnswer(opened: Opened, find: string, limit = foundLines): Answer {
  const slides = doom.slidesOf(opened.fold).map((slide) => slide.id)
  const wanted = find.toLowerCase()
  const lines = slides.flatMap((slide) =>
    readForAgent(opened.fold, [slide])
      .split("\n")
      .slice(1)
      .filter((line) => line.toLowerCase().includes(wanted))
      .map((line) => `${slide} ${line.trim()}`),
  )
  const shown = lines.slice(0, limit)
  const more = lines.length > shown.length ? ` The first ${String(shown.length)} are listed: narrow the words.` : ""
  const note = `${String(lines.length)} layers in deck ${opened.deck} at rev ${String(opened.rev)} hold ${quote(find)}; each line starts with its slide id.${more}`
  return answered(note, {
    ok: true,
    deck: opened.deck,
    rev: opened.rev,
    name: doom.deckName(opened.fold),
    slides,
    found: lines.length,
    layers: shown.join("\n"),
  })
}

type Query = {
  readonly cursor?: string | undefined
  readonly find?: string | undefined
  readonly limit?: number | undefined
}

const sizeOf = (value: unknown) => JSON.stringify(value).length

function pageOf(
  opened: Opened,
  slides: readonly doom.NodeId[],
  boxes: Laid["boxes"],
  { most = slides.length, room }: { readonly most: number | undefined; readonly room: number },
): { readonly next: doom.NodeId | undefined; readonly layers: string } {
  const shown: string[] = []
  let size = 0
  for (const slide of slides.slice(0, most)) {
    const lines = readForAgent(opened.fold, [slide], boxes)
    size += sizeOf(lines)
    if (shown.length > 0 && size + sizeOf({ next: slides[shown.length + 1] }) > room) break
    shown.push(lines)
  }
  return { next: slides[shown.length], layers: shown.join("\n") }
}

export function readAnswer(opened: Opened, query: Query, laid?: Laid): Answer {
  if (query.find !== undefined) return foundAnswer(opened, query.find, query.limit)
  const slides = doom.slidesOf(opened.fold).map((slide) => slide.id)
  const { cursor } = query
  const from = cursor === undefined ? 0 : slides.findIndex((id) => id === cursor)
  if (cursor !== undefined && from < 0) return refused("dead", { node: cursor })
  const found = laid === undefined || laid.problems.length === 0 ? {} : { problems: listed(laid.problems) }
  const { theme, language, size } = doom.deckOf(opened.fold)
  const definitions = deckDefinitions(opened.fold)
  const named = styleOf(theme)
  const pictures = placedPictures(opened.fold).map(({ asset, name }) =>
    name === "" ? { image: asset } : { image: asset, name },
  )
  const product = doom.deckProduct(opened.fold)
  const note = [
    lead(opened, slides.length),
    ...productNotes[product],
    ...(laid === undefined ? [] : readProblemsNote(laid)),
  ].join(" ")
  const start = {
    ok: true,
    deck: opened.deck,
    rev: opened.rev,
    name: doom.deckName(opened.fold),
    product,
    size: { w: size.w, h: size.h },
    slides,
  }
  const rest = {
    style: named?.style.id ?? null,
    ...(named?.variant === undefined ? {} : { variant: named.variant }),
    theme: themeValues(theme),
    ...(language === undefined ? {} : { language }),
    ...(definitions === undefined ? {} : { definitions }),
    pictures,
    ...found,
  }
  const besides = sizeOf({ kind: "deck", problems: [], note, ...start, ...rest, layers: "" })
  const room = (query.limit === undefined ? resultChars : mostAsked.resultChars) - besides
  const { next, layers } = pageOf(opened, slides.slice(from), laid?.boxes, { most: query.limit, room })
  return answered(note, { ...start, ...(next === undefined ? {} : { next }), ...rest, layers })
}
