import { readFileSync, writeFileSync } from "node:fs"
import path from "node:path"

import { call, type Session } from "../three-slides/deck.ts"

export type Finding = { readonly code: string; readonly note: string }

export type DeckRead = {
  readonly decks: number
  readonly slides: number
  readonly unmeasured: number
  readonly problems: readonly Finding[]
}

type Fact = (read: DeckRead) => string | undefined

export const facts: Readonly<Record<string, Fact>> = {
  "one deck": (read) => (read.decks === 1 ? undefined : `the person has ${read.decks} decks, not 1`),
  "three slides": (read) => (read.slides === 3 ? undefined : `the deck has ${read.slides} slides, not 3`),
  "a clean deck": (read) =>
    read.unmeasured > 0
      ? `${read.unmeasured} slides went unmeasured, so the deck is not known to be clean`
      : read.problems.length === 0
        ? undefined
        : `the deck has ${read.problems.length} problems: ${JSON.stringify(read.problems.map(({ code, note }) => `${code}: ${note}`)).slice(0, 400)}`,
}

const script =
  "get().slides.map((slide) => { const read = get({ target: slide }); return { problems: read.problems, measured: read.measured !== false } })"

export const readDeck = async (session: Session): Promise<DeckRead> => {
  const state = await call(session, "airdesign_get_app_state", {}, 1)
  const decks = (state["decks"] ?? []) as readonly { readonly deck?: string }[]
  const deck = decks[0]?.deck
  if (deck === undefined) return { decks: 0, slides: 0, unmeasured: 0, problems: [] }
  const slides = (await call(session, "airdesign_execute", { deck, script }, 2))["result"] as readonly {
    readonly problems: readonly Finding[]
    readonly measured: boolean
  }[]
  return {
    decks: decks.length,
    slides: slides.length,
    unmeasured: slides.filter(({ measured }) => !measured).length,
    problems: slides.flatMap(({ problems }) => problems),
  }
}

const deckFile = (workspace: string) => path.join(workspace, "..", "deck.json")

if (import.meta.main) {
  const [what = ""] = process.argv.slice(2)
  const workspace = process.env["TRIAL_WORKSPACE"] ?? process.cwd()
  if (what === "read") {
    const session = JSON.parse(readFileSync(path.join(workspace, "..", "session.json"), "utf8")) as Session
    writeFileSync(deckFile(workspace), `${JSON.stringify(await readDeck(session), null, 2)}\n`)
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
      const missing = fact(JSON.parse(readFileSync(deckFile(workspace), "utf8")) as DeckRead)
      if (missing !== undefined) {
        console.log(missing)
        process.exitCode = 1
      }
    }
  }
}
