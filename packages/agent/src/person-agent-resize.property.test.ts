import * as doom from "@airdesign/doom"
import { blocks, fitMeasure, formats, refitBlocks, startRules, style, variablesOf } from "@airdesign/taste"
import fc from "fast-check"
import { expect, it } from "vitest"

import { callTool, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

type Size = { readonly w: number; readonly h: number }
type Verdict = { readonly lands: Size } | { readonly refused: string }

const person: doom.Author = { kind: "person", id: "resize" }

function agent() {
  const host = memoryDecks(() => doom.doomFromTree({ theme: style("house")!.theme, slides: [{ children: [] }] }).doom)
  let calls = 0
  const session: Session = { agent: "resize", mint: () => `fit-${String(++calls)}` }
  return {
    execute: (script: string, deck?: unknown) => {
      session.once = `call-${String(++calls)}`
      return callTool("airdesign_execute", { script, ...(deck === undefined ? {} : { deck }) }, session, host)
    },
    saved: () => [...host.decks.values()][0]!,
  }
}

const sizeOf = (fold: doom.Doom, id: doom.NodeId): Size => {
  const { w, h } = doom.propOf(fold.nodes.get(id), "box")!
  return { w, h }
}

function agentVerdict(fields: Readonly<Record<string, unknown>>, now: Size, asked: Size): Verdict {
  if (fields.ok === true) return { lands: now }
  const note = String(fields.note ?? "")
  const nearest = /nearest size that fits is (\d+(?:\.\d+)?) x (\d+(?:\.\d+)?)/u.exec(note)
  if (nearest !== null) return { lands: { w: Number(nearest[1]), h: Number(nearest[2]) } }
  const least = /Give box\.(w|h) of (\d+(?:\.\d+)?) or more/u.exec(note)
  if (least !== null) return { lands: { ...asked, [least[1]!]: Number(least[2]) } }
  return { refused: note }
}

function personVerdict(fold: doom.Doom, id: doom.NodeId, asked: Size): Verdict {
  const box = doom.propOf(fold.nodes.get(id), "box")!
  const sizing = doom.propOf(fold.nodes.get(id), "sizing")
  const dragged = { w: Math.max(asked.w, sizing?.minW ?? 0), h: Math.max(asked.h, sizing?.minH ?? 0) }
  const landing = doom.land(fold, [{ node: id, prop: "box", value: { ...box, ...dragged } }], {
    author: person,
    once: "person-resize",
    measure: fitMeasure,
    starts: startRules,
    variables: variablesOf,
    refit: refitBlocks,
  })
  return doom.isRefusal(landing) ? { refused: JSON.stringify(landing) } : { lands: sizeOf(landing.after, id) }
}

const sameVerdict = (one: Verdict, two: Verdict) =>
  "lands" in one && "lands" in two
    ? one.lands.w === two.lands.w && one.lands.h === two.lands.h
    : "refused" in one && "refused" in two

const bodyRegion = variablesOf(style("house")!.theme, formats[0]!.size)
const bodyHeight = Number(bodyRegion["layout.region.body.h"])
const bodyWidth = Number(bodyRegion["layout.region.body.w"])

const listed = blocks()
const names = listed.map(({ name }) => name)
const ownData = (block: string) =>
  JSON.stringify(
    Object.fromEntries(
      Object.entries(listed.find(({ name }) => name === block)!.props).map(([key, { default: value }]) => [key, value]),
    ),
  )

it("gives a person's drag and an agent's update the same verdict for one block, content and size, and lets the agent change the data at the size either ends at", async () => {
  console.info(`person-agent-resize covers ${String(names.length)} of ${String(names.length)} blocks`)
  await fc.assert(
    fc.asyncProperty(
      fc.constantFrom(...names),
      fc.constantFrom("w", "h", "both"),
      fc.double({ min: 0.3, max: 1.3, noNaN: true }),
      async (block, sides, share) => {
        const by = agent()
        const { deck } = (await by.execute('createDeck({ style: "house" })')).fields
        const placed = await by.execute(`insert({ kind: "block", block: "${block}", parent: get().slides[0] })`, deck)
        if (placed.fields.ok !== true) return
        const id = placed.fields.result as doom.NodeId
        const before = by.saved()
        const was = sizeOf(before, id)
        const scaled = (side: "w" | "h") =>
          sides === side || sides === "both" ? Math.round(was[side] * share) : was[side]
        const asked = { w: scaled("w"), h: scaled("h") }
        let theirs: Verdict = { lands: asked }
        for (let tries = 0, ask = asked; tries < 4; tries += 1) {
          const told = await by.execute(`update({ target: "${id}", box: ${JSON.stringify(ask)} })`, deck)
          theirs = agentVerdict(told.fields, sizeOf(by.saved(), id), ask)
          if (told.fields.ok === true || !("lands" in theirs)) break
          ask = theirs.lands
        }
        const mine = personVerdict(before, id, asked)
        expect(
          sameVerdict(mine, theirs),
          `${block} at ${String(was.w)} x ${String(was.h)} asked ${String(asked.w)} x ${String(asked.h)}: person ${JSON.stringify(mine)}, agent ${JSON.stringify(theirs)}`,
        ).toBe(true)
        const ended = sizeOf(by.saved(), id)
        const again = await by.execute(`update({ target: "${id}", props: ${ownData(block)} })`, deck)
        expect(
          again.fields.ok === true ? undefined : String(again.fields.note).slice(0, 400),
          `${block} at ${JSON.stringify(ended)} after a resize asked ${String(asked.w)} x ${String(asked.h)}`,
        ).toBeUndefined()
      },
    ),
    { numRuns: 8 },
  )
}, 60_000)

it.each([
  ["h", 1, { h: 1 }],
  ["w", 1, { w: 1 }],
  ["h", 400, { h: 400 }],
] as const)(
  "lets a person and an agent grow a block past the body's %s by %i px alike, and change its data at that size",
  async (_, __, past) => {
    const by = agent()
    const { deck } = (await by.execute('createDeck({ style: "house" })')).fields
    const id = (await by.execute('insert({ kind: "block", block: "area", parent: get().slides[0] })', deck)).fields
      .result as doom.NodeId
    const before = by.saved()
    const was = sizeOf(before, id)
    const asked = { w: "w" in past ? bodyWidth + past.w : was.w, h: "h" in past ? bodyHeight + past.h : was.h }
    const told = await by.execute(`update({ target: "${id}", box: ${JSON.stringify(asked)} })`, deck)
    const theirs = agentVerdict(told.fields, sizeOf(by.saved(), id), asked)
    expect(theirs).toEqual({ lands: asked })
    expect(personVerdict(before, id, asked)).toEqual(theirs)
    const again = await by.execute(`update({ target: "${id}", props: ${ownData("area")} })`, deck)
    expect(again.fields.ok, String(again.fields.note)).toBe(true)
    expect(sizeOf(by.saved(), id)).toEqual(asked)
  },
)
