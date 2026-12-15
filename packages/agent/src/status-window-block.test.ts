import * as doom from "@airdesign/doom"
import { style } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { callTool, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"
import { offPalette } from "./testing/off-palette-art.js"

function agent() {
  const host = memoryDecks(
    () => doom.doomFromTree({ theme: style("consulting")!.theme, slides: [{ children: [] }] }).doom,
  )
  let calls = 0
  const session: Session = { agent: "system", mint: () => `system-${String(++calls)}` }
  const call = (tool: string, args: Record<string, unknown>) => {
    session.once = `call-${String(++calls)}`
    return callTool(tool, args, session, host)
  }
  return {
    execute: (script: string, deck?: unknown) =>
      call("airdesign_execute", { script, ...(deck === undefined ? {} : { deck }) }),
    undo: (deck: unknown, runId: unknown) => call("airdesign_undo_run", { deck, runId }),
    saved: () => [...host.decks.values()][0]!,
  }
}

const words = (fold: doom.Doom, id: doom.NodeId) =>
  doom.descendantsOf(fold, id).flatMap((node) => {
    const text = doom.propOf(node, "text")
    return text === undefined || text.chars === "" ? [] : [text.chars.replaceAll("\n", " ")]
  })

const placing = `insert({ kind: "block", block: "status-window", parent: get().slides[0], box: { x: 600, y: 80, w: 360 }, title: "Cảnh báo", text: "Phát hiện **Cổng hạng A** ở phía bắc." })`

describe("an agent floats a status window over art", () => {
  it("hears no palette finding about the window's own colours", async () => {
    const by = agent()
    const { deck } = (await by.execute('createDeck({ style: "consulting" })')).fields
    const placed = await by.execute(placing, deck)
    expect(placed.fields, JSON.stringify(placed.fields)).toMatchObject({ ok: true })
    expect(JSON.stringify(placed.fields)).not.toContain("off-palette")
  })

  it("still hears about a raw colour it sets on its own layer", async () => {
    const by = agent()
    const { deck } = (await by.execute('createDeck({ style: "consulting" })')).fields
    const set = await by.execute(
      `insert({ kind: "shape", shape: "rect", parent: get().slides[0], box: { x: 0, y: 0, w: 100, h: 100 }, fill: "${offPalette}" })`,
      deck,
    )
    expect(JSON.stringify(set.fields)).toContain("off-palette")
  })

  it("rewrites the window when its text changes, and undo brings back the first words", async () => {
    const by = agent()
    const { deck } = (await by.execute('createDeck({ style: "consulting" })')).fields
    const placed = await by.execute(placing, deck)
    const id = placed.fields.result as doom.NodeId
    const first = words(by.saved(), id)
    expect(first.join(" ")).toContain("Cổng hạng A")
    const changed = await by.execute(
      `update({ target: "${id}", props: { style: "title", title: "Danh hiệu: Người Giữ Lửa", text: "Chịu lửa tốt hơn **30%**." } })`,
      deck,
    )
    expect(changed.fields, JSON.stringify(changed.fields)).toMatchObject({ ok: true })
    expect(words(by.saved(), id).join(" ")).toContain("[Danh hiệu: Người Giữ Lửa]")
    expect((await by.undo(deck, changed.fields.runId)).fields).toMatchObject({ ok: true })
    expect(words(by.saved(), id)).toEqual(first)
  })

  it.for([278, 320, 371])("lands the quest notice an agent sent at %i px", async (w) => {
    const by = agent()
    const { deck } = (await by.execute('createDeck({ style: "consulting" })')).fields
    const placed = await by.execute(
      `insert({ kind: "block", block: "status-window", parent: get().slides[0], box: { x: 130, y: 60, w: ${String(w)}, h: 92 }, style: "notice", title: "NHIỆM VỤ KHẨN CẤP", text: "Rời khỏi khu rừng **trước bình minh**." })`,
      deck,
    )
    expect(placed.fields, JSON.stringify(placed.fields)).toMatchObject({ ok: true })
  })

  it("grows a box too narrow for one long word in the title, and says so", async () => {
    const by = agent()
    const { deck } = (await by.execute('createDeck({ style: "consulting" })')).fields
    const placed = await by.execute(
      `insert({ kind: "block", block: "status-window", parent: get().slides[0], box: { x: 130, y: 60, w: 240 }, title: "SIÊUCẤPVÔĐỊCHTHẦNTHÁNHBẤTBẠI", text: "Đã mở khoá." })`,
      deck,
    )
    expect(placed.fields, JSON.stringify(placed.fields)).toMatchObject({ ok: true })
    expect(JSON.stringify(placed.fields)).toMatch(/status-window \S+ grew to box/)
  })
})
