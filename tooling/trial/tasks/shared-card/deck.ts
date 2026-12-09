import { readFileSync, writeFileSync } from "node:fs"
import path from "node:path"

import { call, type Session } from "../three-slides/deck.ts"

export type Card = { readonly words: readonly string[]; readonly fill: string; readonly block?: string }
export type CardsRead = { readonly decks: number; readonly slides: readonly (readonly Card[])[] }

type Fact = (read: CardsRead) => string | undefined

export const cities = ["London", "Paris", "Berlin", "Madrid", "Rome"] as const

const cardOf = (slide: readonly Card[], city: string) =>
  slide.find((card) => card.words.some((said) => said.replaceAll("**", "").trim() === city))

const everyCard = (read: CardsRead, wanted: (card: Card) => boolean, why: string): string | undefined => {
  const off = cities.filter((city, at) => {
    const card = cardOf(read.slides[at] ?? [], city)
    return card === undefined || !wanted(card)
  })
  return off.length === 0 ? undefined : `${why}: ${off.join(", ")}`
}

export const facts: Readonly<Record<string, Fact>> = {
  "one deck": (read) => (read.decks === 1 ? undefined : `the person has ${String(read.decks)} decks, not 1`),
  "five slides": (read) =>
    read.slides.length === 5 ? undefined : `the deck has ${String(read.slides.length)} slides, not 5`,
  "a card on each slide": (read) => everyCard(read, () => true, "no card titled with the city on the slide of"),
  "the change reached all five": (read) =>
    everyCard(read, (card) => card.fill === "accent1", "the card is not on accent1 for"),
  "one saved design": (read) => {
    const blocks = new Set(cities.map((city, at) => cardOf(read.slides[at] ?? [], city)?.block))
    const [only] = blocks
    return blocks.size === 1 && only?.startsWith("deck/") === true
      ? undefined
      : `the five cards come from ${[...blocks].map((block) => block ?? "no saved block").join(", ")}`
  },
}

export const cardsScript = `get().slides.map((slide) => get({ target: slide }).children.flatMap((id) => {
  const read = get({ target: id })
  if (read.kind !== "frame") return []
  const words = read.nodes.flatMap((node) => (typeof node.text === "string" ? [node.text] : []))
  return [{ words, fill: String(read.nodes[0]?.fill ?? ""), ...(read.origin?.block === undefined ? {} : { block: read.origin.block }) }]
}))`

export const readCards = async (session: Session): Promise<CardsRead> => {
  const state = await call(session, "airdesign_get_app_state", {}, 1)
  const decks = (state["decks"] ?? []) as readonly { readonly deck?: string }[]
  const deck = decks[0]?.deck
  if (deck === undefined) return { decks: 0, slides: [] }
  const read = await call(session, "airdesign_execute", { deck, script: cardsScript }, 2)
  return { decks: decks.length, slides: read["result"] as Card[][] }
}

const cardsFile = (workspace: string) => path.join(workspace, "..", "cards.json")

if (import.meta.main) {
  const [what = ""] = process.argv.slice(2)
  const workspace = process.env["TRIAL_WORKSPACE"] ?? process.cwd()
  if (what === "read") {
    const session = JSON.parse(readFileSync(path.join(workspace, "..", "session.json"), "utf8")) as Session
    writeFileSync(cardsFile(workspace), `${JSON.stringify(await readCards(session), null, 2)}\n`)
  } else {
    const fact = facts[what]
    if (fact === undefined) {
      console.error(
        `usage: node deck.ts read|${Object.keys(facts)
          .map((name) => JSON.stringify(name))
          .join("|")}`,
      )
      process.exitCode = 2
    } else {
      const missing = fact(JSON.parse(readFileSync(cardsFile(workspace), "utf8")) as CardsRead)
      if (missing !== undefined) {
        console.log(missing)
        process.exitCode = 1
      }
    }
  }
}
