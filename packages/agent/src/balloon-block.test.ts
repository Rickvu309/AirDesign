import * as doom from "@airdesign/doom"
import { fitMeasure, style } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { callTool, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

function agent() {
  const host = memoryDecks(
    () => doom.doomFromTree({ theme: style("consulting")!.theme, slides: [{ children: [] }] }).doom,
  )
  let calls = 0
  const session: Session = { agent: "letterer", mint: () => `letterer-${String(++calls)}` }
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

const outline = (fold: doom.Doom, id: doom.NodeId) => {
  const slide = doom.slidesOf(fold)[0]!.id
  const find = (nodes: readonly doom.Resolved[]): doom.Resolved | undefined =>
    nodes.map((node) => (node.id === id ? node : find(node.children))).find((node) => node !== undefined)
  return find(doom.resolveSlide(fold, slide, fitMeasure))!.children.find(({ text }) => text !== undefined)!
}

const panel = `const page = get().slides[0]
const panel = insert({ kind: "frame", name: "Panel", parent: page, box: { x: 120, y: 120, w: 900, h: 640 }, clip: true })
const said = insert({ kind: "block", block: "balloon", parent: panel, box: { x: 40, y: 30, w: 380, h: 300 }, text: "Anh đến muộn rồi.", tail: [300, 250] })
insert({ kind: "block", block: "balloon", parent: panel, box: { x: 440, y: 30, w: 440, h: 300 }, text: "Đứng lại!", style: "shout", tail: [20, 250] })
insert({ kind: "block", block: "balloon", parent: panel, box: { x: 40, y: 420, w: 380, h: 180 }, text: "Mỗi năm, vào đêm này…", style: "narration" })
said`

describe("an agent letters a panel with balloons", () => {
  it("still hears about a lettering face it sets on its own text", async () => {
    const by = agent()
    const { deck } = (await by.execute('createDeck({ style: "consulting" })')).fields
    const set = await by.execute(
      'insert({ kind: "text", parent: get().slides[0], text: "Hả?", font: "Barlow Condensed" })',
      deck,
    )
    expect(JSON.stringify(set.fields)).toContain("off-font")
  })

  it("lands in a bench-sized box and refuses only a box too small, naming it and offering a shorter line", async () => {
    const by = agent()
    const { deck } = (await by.execute('createDeck({ style: "consulting" })')).fields
    const at = (box: string, text: string) =>
      by.execute(
        `insert({ kind: "block", block: "balloon", parent: get().slides[0], box: ${box}, text: "${text}", style: "thought", tail: [100, 260] })`,
        deck,
      )
    expect((await at("{ x: 40, y: 40, w: 300, h: 180 }", "Thought")).fields).toMatchObject({ ok: true })
    const small = JSON.stringify(
      (await at("{ x: 40, y: 40, w: 120, h: 60 }", "Mỗi năm vào đêm này, biển lại đưa mẹ về.")).fields,
    )
    expect(small, small).toMatch(
      /balloon(: give a box| is) at least \d{1,7} px (wide|tall)\.( Give box\.[wh] of \d{1,7} or more\.)? Or shorten the line\./,
    )
    expect(small, small).not.toMatch(/items/)
  })

  it("lands a caption or a line in a flat box, and names the height a box too short needs", async () => {
    const by = agent()
    const { deck } = (await by.execute('createDeck({ style: "consulting" })')).fields
    const at = (box: string, text: string, style: string, tail = "[]") =>
      by.execute(
        `insert({ kind: "block", block: "balloon", parent: get().slides[0], box: ${box}, text: "${text}", style: "${style}", tail: ${tail} })`,
        deck,
      )
    const caption = "Tết năm ấy, bánh chưng méo nhất lại ngon nhất."
    expect((await at("{ x: 20, y: 20, w: 733, h: 60 }", caption, "narration")).ok).toBe(true)
    expect((await at("{ x: 20, y: 200, w: 138, h: 119 }", "Let's go home.", "speech", "[-15, 126]")).ok).toBe(true)
    expect((await at("{ x: 20, y: 400, w: 351, h: 68 }", "Finally, lunch!", "speech", "[-156, 44]")).ok).toBe(true)
    const short = await at("{ x: 20, y: 400, w: 351, h: 30 }", "Finally, lunch!", "speech", "[-156, 44]")
    expect(short.fields).toMatchObject({ field: "box.h" })
    expect(String(short.fields.note)).toMatch(
      /balloon is at least 4\d px tall at this width\. Give box\.h of 4\d or more\./,
    )
    const placed = await at("{ x: 20, y: 400, w: 351, h: 89 }", "Finally, lunch!", "speech", "[-156, 44]")
    expect(placed.ok).toBe(true)
    const narrowed = await by.execute(`update({ target: "${String(placed.fields.result)}", box: { w: 90 } })`, deck)
    expect(narrowed.ok).toBe(false)
  })

  it("relettering refits the words in the filled balloon, and undo brings back the first words", async () => {
    const by = agent()
    const { deck } = (await by.execute('createDeck({ style: "consulting" })')).fields
    const lettered = await by.execute(panel, deck)
    expect(lettered.fields, JSON.stringify(lettered.fields)).toMatchObject({ ok: true })
    expect(JSON.stringify(lettered.fields)).not.toContain("off-font")
    const id = lettered.fields.result as doom.NodeId
    expect(words(by.saved(), id)).toEqual(["Anh đến muộn rồi."])
    const before = outline(by.saved(), id).box
    const relettered = await by.execute(
      `update({ target: "${id}", props: { text: "Em đợi lâu chưa? Anh xin lỗi, tàu đến trễ." } })`,
      deck,
    )
    expect(relettered.fields).toMatchObject({ ok: true })
    expect(words(by.saved(), id)).toEqual(["Em đợi lâu chưa? Anh xin lỗi, tàu đến trễ."])
    const lines = doom.descendantsOf(by.saved(), id).flatMap((node) => doom.propOf(node, "text")?.chars ?? [])
    expect(lines.join("").split("\n").length).toBeGreaterThan(1)
    expect(outline(by.saved(), id).box.w).toBeGreaterThan(380 * 0.6)
    expect((await by.undo(deck, relettered.fields.runId)).fields).toMatchObject({ ok: true })
    expect(words(by.saved(), id)).toEqual(["Anh đến muộn rồi."])
    expect(outline(by.saved(), id).box).toEqual(before)
  })
})

describe("an agent that updates a layer inside a balloon", () => {
  it("hears which block holds the layer, so it can update that one", async () => {
    const by = agent()
    const { deck } = (await by.execute('createDeck({ style: "consulting" })')).fields
    const placed = await by.execute(
      `insert({ kind: "block", block: "balloon", parent: get().slides[0], box: { x: 40, y: 40, w: 300, h: 180 }, text: "Thought" })`,
      deck,
    )
    const block = String(placed.fields.result)
    const inside = await by.execute(
      `const kid = get({ target: "${block}" }).nodes.find((each) => each.id !== "${block}").id
update({ target: kid, props: { text: "Later" } })`,
      deck,
    )
    expect(inside.fields).toMatchObject({
      field: "target",
      note: expect.stringContaining(`This layer is inside the balloon ${block}: update that block's props.`),
    })
  })
})
