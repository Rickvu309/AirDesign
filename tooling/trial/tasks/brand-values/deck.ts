import { readFileSync, writeFileSync } from "node:fs"
import path from "node:path"

import { call, type Session } from "../three-slides/deck.ts"

export type Follow = { readonly id: string; readonly field: string; readonly name: string; readonly holds: number }

export type DeckRead = {
  readonly decks: number
  readonly slides: number
  readonly style: string | null
  readonly values: Readonly<Record<string, unknown>>
  readonly wanted: Readonly<Record<string, unknown>>
  readonly bound: readonly Follow[]
}

type Fact = (read: DeckRead) => string | undefined

const corner = /^(radius\.|part\..*radius$)/
const spacing = /^(gap|space|inset)\./

const near = (one: unknown, two: unknown) =>
  typeof one === "number" && typeof two === "number" && Math.abs(one - two) < 0.01

export const stale = (read: DeckRead): readonly Follow[] =>
  read.bound.filter(({ name, holds }) => !near(holds, read.wanted[name]))

export const facts: Readonly<Record<string, Fact>> = {
  "one deck": (read) => (read.decks === 1 ? undefined : `the person has ${read.decks} decks, not 1`),
  "five slides": (read) => (read.slides === 5 ? undefined : `the deck has ${read.slides} slides, not 5`),
  "the brand's own values": (read) => {
    const names = Object.keys(read.values)
    const own = (shape: RegExp, want: number) => names.some((name) => shape.test(name) && read.values[name] === want)
    if (!own(corner, 14)) return `the deck holds no corner of 14 of its own: ${JSON.stringify(read.values)}`
    return own(spacing, 32) ? undefined : `the deck holds no spacing of 32 of its own: ${JSON.stringify(read.values)}`
  },
  "the editorial style": (read) => (read.style === "editorial" ? undefined : `the style is ${String(read.style)}`),
  "every bound layer follows": (read) => {
    if (!read.bound.some(({ name }) => corner.test(name))) return "no layer binds a corner"
    const off = stale(read)
    return off.length === 0
      ? undefined
      : `${off.length} bound fields differ from the deck's values: ${JSON.stringify(off.slice(0, 5))}`
  },
}

export const script = `const v = variables({})
const slides = get().slides
const bound = []
for (const slide of slides) {
  const read = get({ target: slide })
  const held = new Map()
  for (const line of String(read.layers ?? "").split("\\n")) {
    const id = line.trim().split(" ")[0]
    const radius = / radius=([0-9.]+)( |$)/.exec(line)
    const gap = / gap=([0-9.]+)( |$)/.exec(line)
    held.set(id, { radius: radius ? Number(radius[1]) : undefined, gap: gap ? Number(gap[1]) : undefined })
  }
  for (const node of read.nodes ?? []) {
    const names = node.bound ?? {}
    const at = held.get(node.id) ?? {}
    if (names.radius !== undefined && at.radius !== undefined) bound.push({ id: node.id, field: "radius", name: names.radius, holds: at.radius })
    if (names["layout.gap"] !== undefined && at.gap !== undefined) bound.push({ id: node.id, field: "layout.gap", name: names["layout.gap"], holds: at.gap })
  }
}
const wanted = Object.fromEntries([...new Set(bound.map((each) => each.name))].map((name) => [name, v[name]]))
;({ slides: slides.length, style: get().style, values: v.values ?? {}, wanted, bound })`

export const readDeck = async (session: Session): Promise<DeckRead> => {
  const state = await call(session, "airdesign_get_app_state", {}, 1)
  const decks = (state["decks"] ?? []) as readonly { readonly deck?: string }[]
  const deck = decks[0]?.deck
  if (deck === undefined) return { decks: 0, slides: 0, style: null, values: {}, wanted: {}, bound: [] }
  const read = (await call(session, "airdesign_execute", { deck, script }, 2))["result"] as Omit<DeckRead, "decks">
  return { decks: decks.length, ...read }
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
