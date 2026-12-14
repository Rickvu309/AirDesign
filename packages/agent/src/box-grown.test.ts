import * as doom from "@airdesign/doom"
import { style } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { callTool, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

function agent() {
  const host = memoryDecks(
    () => doom.doomFromTree({ theme: style("consulting")!.theme, slides: [{ children: [] }] }).doom,
  )
  let calls = 0
  const session: Session = { agent: "mangaka", mint: () => `mangaka-${String(++calls)}` }
  const call = (tool: string, args: Record<string, unknown>) => {
    session.once = `call-${String(++calls)}`
    return callTool(tool, args, session, host)
  }
  return {
    execute: (script: string, deck?: unknown) =>
      call("airdesign_execute", { script, ...(deck === undefined ? {} : { deck }) }),
    saved: () => [...host.decks.values()][0]!,
  }
}

const panel = `const page = get().slides[0]
const panel = insert({ kind: "frame", name: "Panel", parent: page, box: { x: 60, y: 60, w: 600, h: 400 }, clip: true })`

const boxOf = (fold: doom.Doom, id: unknown) => doom.propOf(fold.nodes.get(id as doom.NodeId), "box")!

describe("a balloon or character box below its minimum", () => {
  it("lands a balloon too short for its words at the least height, grown from its centre, and names the box", async () => {
    const by = agent()
    const { deck } = (await by.execute('createDeck({ style: "consulting" })')).fields
    const answer = await by.execute(
      `${panel}
insert({ kind: "block", block: "balloon", parent: panel, box: { x: 200, y: 150, w: 351, h: 30 }, text: "Finally, lunch!", style: "speech", tail: [] })`,
      deck,
    )
    expect(answer.fields.ok, JSON.stringify(answer.fields)).toBe(true)
    const box = boxOf(by.saved(), answer.fields.result)
    expect(box.w).toBe(351)
    expect(box.h).toBeGreaterThan(30)
    expect(Math.abs(box.y + box.h / 2 - 165)).toBeLessThanOrEqual(1)
    const swapped = (answer.fields.swapped as readonly string[]).join(" ")
    expect(swapped).toContain(`balloon ${String(answer.fields.result)}`)
    expect(swapped).toContain(`{ x: 200, y: ${String(box.y)}, w: 351, h: ${String(box.h)} }`)
    expect(String(answer.fields.note)).toContain(swapped)
  })

  it("grows a character from the edge that keeps it inside its panel", async () => {
    const by = agent()
    const { deck } = (await by.execute('createDeck({ style: "consulting" })')).fields
    const answer = await by.execute(
      `${panel}
insert({ kind: "block", block: "character", parent: panel, box: { x: 0, y: 360, w: 20, h: 40 } })`,
      deck,
    )
    expect(answer.fields.ok, JSON.stringify(answer.fields)).toBe(true)
    const box = boxOf(by.saved(), answer.fields.result)
    expect(box.w).toBeGreaterThan(20)
    expect(box.h).toBeGreaterThan(40)
    expect(box.x).toBe(0)
    expect(box.y + box.h).toBe(400)
    expect((answer.fields.swapped as readonly string[]).join(" ")).toMatch(/^character \S+ grew to box/u)
  })

  it("grows a balloon resized below its minimum instead of refusing the update", async () => {
    const by = agent()
    const { deck } = (await by.execute('createDeck({ style: "consulting" })')).fields
    const placed = await by.execute(
      `${panel}
insert({ kind: "block", block: "balloon", parent: panel, box: { x: 100, y: 100, w: 351, h: 120 }, text: "Finally, lunch!", style: "speech", tail: [] })`,
      deck,
    )
    const id = String(placed.fields.result)
    const narrowed = await by.execute(`update({ target: "${id}", box: { w: 40 } })`, deck)
    expect(narrowed.fields.ok, JSON.stringify(narrowed.fields)).toBe(true)
    const box = boxOf(by.saved(), id)
    expect(box.w).toBeGreaterThan(40)
    expect((narrowed.fields.swapped as readonly string[]).join(" ")).toContain(`balloon ${id} grew to box`)
  })

  it("still refuses a balloon with no words, which draws at no size", async () => {
    const by = agent()
    const { deck } = (await by.execute('createDeck({ style: "consulting" })')).fields
    const answer = await by.execute(
      `${panel}
insert({ kind: "block", block: "balloon", parent: panel, box: { x: 200, y: 150, w: 20, h: 10 }, text: " " })`,
      deck,
    )
    expect(answer.ok).toBe(false)
    expect(answer.fields).toMatchObject({ field: "text" })
  })
})
