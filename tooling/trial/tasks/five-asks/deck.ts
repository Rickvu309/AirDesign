import { readFileSync, writeFileSync } from "node:fs"
import path from "node:path"

import { call, type Session } from "../three-slides/deck.ts"

export type BlocksRead = { readonly decks: number; readonly slides: readonly (readonly string[])[] }

type Fact = (read: BlocksRead) => string | undefined

export const asks = [
  ["slide 1 regions", ["bar", "ranked-list"]],
  ["slide 2 pricing", ["tiers"]],
  ["slide 3 spend and sign-ups", ["scatter", "bubble"]],
  ["slide 4 cloud bill", ["pie", "treemap", "composition-bar"]],
  ["slide 5 handoffs", ["swimlane-flow"]],
] as const

const placed =
  (at: number, blocks: readonly string[]): Fact =>
  (read) => {
    const held = read.slides[at] ?? []
    return held.some((block) => blocks.includes(block))
      ? undefined
      : `slide ${String(at + 1)} holds ${held.length === 0 ? "no block" : held.join(", ")}, not ${blocks.join(" or ")}`
  }

export const facts: Readonly<Record<string, Fact>> = {
  "one deck": (read) => (read.decks === 1 ? undefined : `the person has ${String(read.decks)} decks, not 1`),
  "five slides": (read) =>
    read.slides.length === 5 ? undefined : `the deck has ${String(read.slides.length)} slides, not 5`,
  ...Object.fromEntries(asks.map(([name, block], at) => [name, placed(at, block)])),
}

const blocksScript =
  "get().slides.map((slide) => get({ target: slide }).children.flatMap((id) => { const block = get({ target: id }).origin?.block; return block === undefined ? [] : [block] }))"

export const readBlocks = async (session: Session): Promise<BlocksRead> => {
  const state = await call(session, "airdesign_get_app_state", {}, 1)
  const decks = (state["decks"] ?? []) as readonly { readonly deck?: string }[]
  const deck = decks[0]?.deck
  if (deck === undefined) return { decks: 0, slides: [] }
  const read = await call(session, "airdesign_execute", { deck, script: blocksScript }, 2)
  return { decks: decks.length, slides: read["result"] as string[][] }
}

const blocksFile = (workspace: string) => path.join(workspace, "..", "blocks.json")

if (import.meta.main) {
  const [what = ""] = process.argv.slice(2)
  const workspace = process.env["TRIAL_WORKSPACE"] ?? process.cwd()
  if (what === "read") {
    const session = JSON.parse(readFileSync(path.join(workspace, "..", "session.json"), "utf8")) as Session
    writeFileSync(blocksFile(workspace), `${JSON.stringify(await readBlocks(session), null, 2)}\n`)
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
      const missing = fact(JSON.parse(readFileSync(blocksFile(workspace), "utf8")) as BlocksRead)
      if (missing !== undefined) {
        console.log(missing)
        process.exitCode = 1
      }
    }
  }
}
