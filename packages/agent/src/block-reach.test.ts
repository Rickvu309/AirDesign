import * as doom from "@airdesign/doom"
import { starts } from "@airdesign/doom/testing"
import { formats, style } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { callTool, type Session } from "./index.js"
import { agent as sized } from "./testing/block-size.js"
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
  it("takes the free height down to the end of the body", async () => {
    const { b, end } =
      await boxes(`const b = insert({ kind: "block", block: "takeaways", parent: s, box: { x: left, y: top, w: width } })
;({ b: get({ target: b }).box, end: { y: end } })`)
    expect(b.y + b.h).toBe(end.y)
  })

  it("stops above a layer below it, leaving the group gap", async () => {
    const { b, note } =
      await boxes(`const n = insert({ parent: s, kind: "text", text: "We ask for a decision today.", box: { x: left, y: 800, w: width, h: 60 } })
const b = insert({ kind: "block", block: "options-table", parent: s, box: { x: left, y: top, w: width } })
;({ b: get({ target: b }).box, note: get({ target: n }).box })`)
    expect(b.y + b.h).toBeLessThanOrEqual(note.y - 24)
    expect(b.y + b.h).toBeGreaterThan(note.y - 40)
  })

  it("takes the room a filled block above gives back, so two stacked blocks both fit", async () => {
    const { a, b } =
      await boxes(`const a = insert({ kind: "block", block: "pros-and-cons", parent: s, box: { x: left, y: top, w: width } })
const b = insert({ kind: "block", block: "callout-box", parent: s, box: { x: left, y: 700, w: width } })
;({ a: get({ target: a }).box, b: get({ target: b }).box })`)
    expect(a.y + a.h).toBeLessThanOrEqual(b.y)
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

  it("reaches past a layer beside it but never over the source line", async () => {
    const { b, note, end } =
      await boxes(`const n = insert({ parent: s, kind: "text", text: "Margin note", box: { x: left + width - 200, y: 800, w: 200, h: 60 } })
const b = insert({ kind: "block", block: "takeaways", parent: s, box: { x: left, y: top, w: width - 260 } })
;({ b: get({ target: b }).box, note: get({ target: n }).box, end: { y: end } })`)
    expect(b.y + b.h).toBe(end.y)
    expect(b.x + b.w).toBeLessThan(note.x)
  })

  it.each(["the-ask", "bar", "options-table"])(
    "placed right under the title, above the body, takes at most the body's height: %s",
    async (name) => {
      const { b, end } =
        await boxes(`const b = insert({ kind: "block", block: "${name}", parent: s, box: { x: left, y: 180, w: width } })
;({ b: get({ target: b }).box, end: { y: end, h: v["layout.region.body.h"] } })`)
      expect(b.h).toBeLessThanOrEqual((end as unknown as { h: number }).h)
      expect(b.y + b.h).toBeLessThanOrEqual(end.y)
    },
  )
})

it("takes back the room a second block borrowed in one undo of that run", async () => {
  const by = sized(formats[0]!.size)
  const { deck, slides } = await by.made()
  const first = await by.execute(
    `const v = variables({})
const a = insert({ kind: "block", block: "pros-and-cons", parent: "${slides[0]!}", box: { x: v["layout.margin.side"], y: v["layout.region.body.y"], w: v["layout.region.body.w"] } })
;({ a, box: get({ target: a }).box })`,
    deck,
  )
  const { a, box: filled } = first.fields.result as { a: string; box: { h: number } }
  const second = await by.execute(
    `const v = variables({})
insert({ kind: "block", block: "callout-box", parent: "${slides[0]!}", box: { x: v["layout.margin.side"], y: 700, w: v["layout.region.body.w"] } })
;({ box: get({ target: "${a}" }).box })`,
    deck,
  )
  expect((second.fields.result as { box: { h: number } }).box.h).toBeLessThan(filled.h)
  expect((await by.undoRun(deck, String(second.fields.runId))).ok).toBe(true)
  const back = await by.execute(
    `;({ box: get({ target: "${a}" }).box, count: get({ target: "${slides[0]!}" }).children.length })`,
    deck,
  )
  expect(back.fields.result).toEqual({ box: filled, count: 1 })
})

it.each(["", ', box: { x: v["layout.margin.side"], y: v["layout.region.body.y"], w: v["layout.region.body.w"] }'])(
  "gives back its spare to a text added below it later, in one undo of that run%s",
  async (box) => {
    const by = sized(formats[0]!.size)
    const { deck, slides } = await by.made()
    const first = await by.execute(
      `const v = variables({})
const a = insert({ kind: "block", block: "options-table", parent: "${slides[0]!}"${box} })
;({ a, box: get({ target: a }).box })`,
      deck,
    )
    const { a, box: filled } = first.fields.result as { a: string; box: { y: number; h: number } }
    const second = await by.execute(
      `const v = variables({})
const t = insert({ parent: "${slides[0]!}", kind: "text", text: "We ask for a decision today.", box: { x: v["layout.margin.side"], y: ${String(filled.y + filled.h - 80)}, w: v["layout.region.body.w"], h: 60 } })
;({ box: get({ target: "${a}" }).box, t: get({ target: t }).box, gap: v["gap.group"] })`,
      deck,
    )
    const {
      box: given,
      t,
      gap,
    } = second.fields.result as { box: { y: number; h: number }; t: { y: number }; gap: number }
    expect(given.y + given.h).toBe(t.y - gap)
    expect((await by.undoRun(deck, String(second.fields.runId))).ok).toBe(true)
    const back = await by.execute(
      `;({ box: get({ target: "${a}" }).box, count: get({ target: "${slides[0]!}" }).children.length })`,
      deck,
    )
    expect(back.fields.result).toEqual({ box: filled, count: 1 })
  },
)

it("keeps a height a person set by hand when an agent places a layer inside it", async () => {
  const by = sized(formats[0]!.size)
  const { deck, slides } = await by.made()
  const first = await by.execute(
    `const v = variables({})
const a = insert({ kind: "block", block: "options-table", parent: "${slides[0]!}", box: { x: v["layout.margin.side"], y: v["layout.region.body.y"], w: v["layout.region.body.w"] } })
;({ a, box: get({ target: a }).box })`,
    deck,
  )
  const { a, box } = first.fields.result as { a: doom.NodeId; box: { x: number; y: number; w: number; h: number } }
  const fold = by.decks.get(deck as never)!
  const held = doom.propOf(fold.nodes.get(a), "box")!
  const landing = doom.land(fold, [{ node: a, prop: "box", value: { ...held, h: 600 } }], {
    author: { kind: "person", id: "person" },
    once: "corner-drag",
    measure: doom.measureWith({}),
    starts,
  })
  if (doom.isRefusal(landing)) throw new Error(JSON.stringify(landing))
  by.decks.set(deck as never, landing.after)
  const second = await by.execute(
    `const t = insert({ parent: "${slides[0]!}", kind: "text", text: "A note", box: { x: ${String(box.x)}, y: ${String(box.y + 520)}, w: 600, h: 60 } })
const b = insert({ kind: "block", block: "callout-box", parent: "${slides[0]!}", box: { x: ${String(box.x + 800)}, y: ${String(box.y + 500)}, w: 700 } })
;({ box: get({ target: "${a}" }).box })`,
    deck,
  )
  expect(second.ok, JSON.stringify(second.fields)).toBe(true)
  expect((second.fields.result as { box: { h: number } }).box.h).toBe(600)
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
