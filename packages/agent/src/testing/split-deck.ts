import type { DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"

import { callTool, type DeckHost, type Session } from "../index.js"
import { brandImages } from "./brand-logos.js"
import { memoryDecks, started } from "./memory-decks.js"
import { photoStandIn } from "./photo-stand-in.js"

export type SplitAnswer = Awaited<ReturnType<ReturnType<typeof photoStandIn>["split"]>>

export async function splitDeck(start: () => doom.Doom = started, size?: doom.Natural) {
  const decks = memoryDecks(start)
  const photo = photoStandIn()
  const later: SplitAnswer[] = []
  const split: typeof photo.split = async (...asked) => {
    const usual = await photo.split(...asked)
    return later.shift() ?? usual
  }
  const host: DeckHost = {
    ...decks,
    images: async (...asked) => {
      const found = await brandImages(...asked)
      return new Map([...found].map(([name, each]) => [name, each.ok ? { ...each, ...size } : each]))
    },
    measure: async () => ({ measure: doom.measureWith({}), missing: new Map() }),
    photo: { ...photo, split },
  }
  let calls = 0
  const session: Session = { agent: "split", mint: () => `minted${String(calls)}` }
  const call = async (name: string, args: unknown) => {
    session.once = `call${String((calls += 1))}`
    return (await callTool(`airdesign_${name}`, args, session, host)).fields as Record<string, any>
  }
  const deck = (await call("execute", { script: "createDeck()" })).deck as DeckId
  const run = (script: string) =>
    call("execute", { deck, script: `const all = get(); const slide = all.slides?.[0] ?? all.shots[0].id\n${script}` })
  const insert = async () => {
    const box = "{ x: 600, y: 300, w: 600, h: 400 }"
    const under = `insert({ parent: slide, kind: "shape", name: "Behind", box: ${box} })`
    const over = `insert({ parent: slide, kind: "shape", name: "Over", box: { x: 610, y: 310, w: 20, h: 20 } })`
    const made = await run(
      `${under}; const shot = insert({ parent: slide, kind: "picture", name: "Orders", fill: { image: "brand:stripe.com", fit: "fill" }, box: ${box} }); ${over}; shot`,
    )
    if (made.ok !== true) throw new Error(JSON.stringify(made))
    return made.result as string
  }
  const fold = () => decks.decks.get(deck)!
  const nodes = () => doom.descendantsOf(fold(), doom.slidesOf(fold())[0]!.id)
  const named = (name: string) => {
    const node = nodes().find((each) => doom.propOf(each, "name") === name)
    if (node === undefined) throw new Error(`no layer named ${name}`)
    return node
  }
  const names = (of: doom.NodeId) => doom.childrenOf(fold(), of).map((node) => doom.propOf(node, "name"))
  return { call, deck, run, insert, fold, named, names, photo, later }
}
