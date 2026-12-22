import * as doom from "@airdesign/doom"
import { style } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { callTool, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

function agent() {
  const host = memoryDecks(() => doom.doomFromTree({ theme: style("house")!.theme, slides: [{ children: [] }] }).doom)
  let calls = 0
  const session: Session = { agent: "reach", mint: () => `reach-${String(++calls)}` }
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

const slide = `const v = variables({})
const s = insert({ kind: "slide" })
const left = v["layout.margin.side"]
const width = v["layout.region.body.w"]
const top = v["layout.region.body.y"]
const end = top + v["layout.region.body.h"]
insert({ parent: s, kind: "text", textStyle: "title", text: "Four findings back the launch", box: { x: left, y: v["layout.region.title.y"], w: width, h: 80 } })
insert({ parent: s, kind: "text", textStyle: "caption", text: "Source: market study, 2026", box: { x: left, y: v["layout.region.source.y"], w: width, h: 32 } })
`

async function boxes(script: string) {
  const by = agent()
  const { deck } = (await by.execute('createDeck({ style: "house" })')).fields
  const answer = await by.execute(`${slide}${script}`, deck)
  expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
  type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
  return answer.fields.result as { readonly a: Box; readonly b: Box; readonly end: Box; readonly note: Box }
}

describe("a block given x, y and w but no height", () => {
  it.each(["takeaways", "options-table", "pros-and-cons"])(
    "lands at that spot at the height it draws, not stretched down the free body: %s",
    async (name) => {
      const { a, b, end } =
        await boxes(`const a = insert({ kind: "block", block: "${name}", parent: s, box: { x: left, y: top, w: width } })
;({ a: get({ target: a }).box, b: { x: left, y: top, w: width }, end: { y: end } })`)
      expect({ x: a.x, y: a.y, w: a.w }).toEqual(b)
      expect(a.y + a.h).toBeLessThan(end.y)
    },
  )

  it("keeps the height it draws when a layer sits far below it", async () => {
    const alone =
      await boxes(`const b = insert({ kind: "block", block: "takeaways", parent: s, box: { x: left, y: top, w: width } })
;({ b: get({ target: b }).box })`)
    const above =
      await boxes(`insert({ parent: s, kind: "text", text: "We ask for a decision today.", box: { x: left, y: 900, w: width, h: 60 } })
const b = insert({ kind: "block", block: "takeaways", parent: s, box: { x: left, y: top, w: width } })
;({ b: get({ target: b }).box })`)
    expect(above.b).toEqual(alone.b)
  })

  it("keeps its own height where the free height is too small for it, as with no height", async () => {
    const by = agent()
    const { deck } = (await by.execute('createDeck({ style: "house" })')).fields
    const answer = await by.execute(
      `${slide}const b = insert({ kind: "block", block: "options-table", parent: s, box: { x: left, y: 900, w: width } })
;({ b, s })`,
      deck,
    )
    const { b, s } = answer.fields.result as { b: doom.NodeId; s: doom.NodeId }
    const fold = by.saved()
    const drawn = doom.resolveSlide(fold, s, doom.measureWith({})).find((layer) => layer.id === b)!
    expect(drawn.box.h).toBeGreaterThan(200)
    expect(doom.propOf(fold.nodes.get(b), "sizing")?.h).toBe("hug")
  })
})

describe("a layer placed below a block that fills its box", () => {
  it.each([
    ["a block", `insert({ kind: "block", block: "callout-box", parent: s, box: { x: left, y: 700, w: width } })`],
    [
      "a text",
      `insert({ parent: s, kind: "text", text: "We ask for a decision today.", box: { x: left, y: 700, w: width, h: 60 } })`,
    ],
  ])("leaves the block's box as it was: %s", async (_kind, below) => {
    const { a, b } =
      await boxes(`const a = insert({ kind: "block", block: "pros-and-cons", parent: s, box: { x: left, y: top, w: width, h: end - top } })
const was = get({ target: a }).box
${below}
;({ a: get({ target: a }).box, b: was })`)
    expect(a).toEqual(b)
  })

  it("is refused with no box when the slide has no free area, and the block keeps its box", async () => {
    const by = agent()
    const { deck } = (await by.execute('createDeck({ style: "house" })')).fields
    const first = await by.execute(
      `${slide}const a = insert({ kind: "block", block: "options-table", parent: s })
;({ s, a, box: get({ target: a }).box })`,
      deck,
    )
    const { s, a, box } = first.fields.result as { s: string; a: string; box: unknown }
    const second = await by.execute(`insert({ kind: "block", block: "callout-box", parent: "${s}" })`, deck)
    expect(second.ok).toBe(false)
    expect(String(second.fields.note)).toMatch(/give a box/)
    const after = await by.execute(`get({ target: "${a}" }).box`, deck)
    expect(after.fields.result).toEqual(box)
  })
})

describe("a block given a height", () => {
  it("keeps that height through a data change and a new width", async () => {
    const { b } =
      await boxes(`const b = insert({ kind: "block", block: "the-ask", parent: s, box: { x: left, y: top, w: width, h: 420 } })
update({ target: b, props: { ask: "to approve a six-month pilot in two regions" } })
update({ target: b, box: { w: width - 200 } })
;({ b: get({ target: b }).box })`)
    expect(b.h).toBe(420)
  })
})
