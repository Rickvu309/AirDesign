import type { DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { expect } from "vitest"
import { callTool, type Session } from "../index.js"
import { memoryDecks, started } from "./memory-decks.js"

export async function canvas(extra = {}) {
  const host = {
    ...memoryDecks(started),
    ...extra,
    measure: async () => ({ measure: doom.measureWith({}), missing: new Map() }),
  }
  let id = 0
  const mint = () => "art" + String(++id)
  const session: Session = { agent: "aira", mint }
  const call = (tool: string, args: object) => callTool("airdesign_" + tool, args, { ...session, once: mint() }, host)
  const made = await call("execute", { script: "createDeck()" })
  const deck = made.fields.deck as DeckId
  const run = (script: string) => call("execute", { deck, script: "const parent = get().slides[0]\n" + script })
  const continued = (runId: unknown, script: string) => call("execute", { deck, runId, script })
  const view = () => host.decks.get(deck)!
  const person = (writes: readonly doom.Write[]) => {
    const after = doom.applyEdit(view(), {
      once: mint(),
      author: { kind: "person", id: "ana" },
      writes,
      rev: doom.rev(view().rev + 1),
    })
    if (doom.isRefusal(after)) throw new Error(JSON.stringify(after))
    host.decks.set(deck, after)
  }
  const node = (key: string) => view().nodes.get(key as doom.NodeId)!
  const draw = async (paths: unknown[], options = {}) => {
    const a = await run("draw({parent, ..." + JSON.stringify({ paths, ...options }) + "})")
    expect(a.ok, JSON.stringify(a.fields)).toBe(true)
    const result = a.fields.result as { id: string; paths: string[] }
    expect(node(result.id).type).toBe("frame")
    return result.paths.map(node)
  }
  return { draw, run, continued, person, node, view, undo: (runId: unknown) => call("undo_run", { deck, runId }) }
}
