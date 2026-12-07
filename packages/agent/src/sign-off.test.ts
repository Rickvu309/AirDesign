import { catalog, projectTools } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"

import { callTool, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const names = Object.fromEntries(projectTools(catalog).map((tool) => [tool.op, tool.name])) as Record<string, string>
const estimate = doom.measureWith({})

function agent() {
  const host = {
    ...memoryDecks(() => doom.doomFromTree({ theme: testTheme, slides: [{ name: "Cover", children: [] }] }).doom),
    measure: async () => ({ measure: estimate, missing: new Map() }),
  }
  let minted = 0
  let calls = 0
  const session: Session = { agent: "aira", mint: () => `minted${String((minted += 1))}` }
  return (op: string, args: unknown) => {
    session.once = `call${String((calls += 1))}`
    return callTool(names[op] ?? op, args, session, host)
  }
}

const slide = (body: string) => `const s = insert({ kind: "slide" })
insert({ parent: s, kind: "text", textStyle: "title", text: "Enterprise drove most of the growth" })
${body}
s`
const halfEmpty = slide(
  `insert({ parent: s, kind: "text", textStyle: "body", text: "Enterprise grew 22%", box: { x: 120, y: 280, w: 1680, h: 60 } })`,
)
const overlapping = slide(
  `insert({ parent: s, kind: "text", textStyle: "body", text: "Enterprise grew 22% on new logos", box: { x: 120, y: 280, w: 1680, h: 60 } })
insert({ parent: s, kind: "text", textStyle: "body", text: "Mid-market grew 14% on renewals", box: { x: 120, y: 290, w: 1680, h: 60 } })`,
)
async function run(script: string) {
  const call = agent()
  const { deck } = (await call("execute", { script: "createDeck()" })).fields as { deck: string }
  const edit = await call("execute", { deck, script })
  const { runId, result } = edit.fields as { runId: string; result: string }
  return { call, deck, runId, slide: result }
}

const codes = (answer: { fields: Readonly<Record<string, unknown>> }) =>
  ((answer.fields.problems ?? []) as { code: string }[]).map(({ code }) => code)

describe("the sign-off gate: a run stays open while the slides it changed have faults", () => {
  it("refuses to stop a run that left two layers' words overlapping, names it and keeps the run open", async () => {
    const { call, deck, runId } = await run(overlapping)
    const stop = await call("stop_run", { deck, runId })
    expect(stop.ok).toBe(false)
    expect(stop.fields.refusal).toBe("sign-off")
    expect(codes(stop)).toContain("overlap")
    expect(String(stop.fields.note)).toContain("The run is still open")
    const again = await call("execute", { deck, runId, script: "get().slides.length" })
    expect(again.ok).toBe(true)
  })

  it("stops once the agent fixes the slide", async () => {
    const { call, deck, runId, slide: made } = await run(overlapping)
    const lower = (await call("execute", { deck, runId, script: `get({ target: "${made}" }).nodes[2].id` })).fields
      .result as string
    await call("execute", { deck, runId, script: `update({ target: ${JSON.stringify(lower)}, box: { y: 400 } })` })
    const stop = await call("stop_run", { deck, runId })
    expect(stop.fields.note).toBe("The run has stopped.")
  })

  it("does not hold a run open for design advice such as an empty band, which each answer already names", async () => {
    const { call, deck, runId } = await run(halfEmpty)
    const stop = await call("stop_run", { deck, runId })
    expect(stop.fields.note).toBe("The run has stopped.")
  })

  it("shows the faults before it takes an accept, then stops and says what it accepted", async () => {
    const { call, deck, runId } = await run(overlapping)
    const early = await call("stop_run", { deck, runId, accept: "The person asked for the two lines to overlap." })
    expect(early.fields.refusal).toBe("sign-off")
    const stop = await call("stop_run", { deck, runId, accept: "The person asked for the two lines to overlap." })
    expect(stop.ok).toBe(true)
    expect(String(stop.fields.note)).toMatch(
      /^The run has stopped\. \d+ accepted: The person asked for the two lines to overlap\.$/,
    )
  })
})

describe("filling the body at sign-off", () => {
  const shortTable = slide(
    `insert({ parent: s, kind: "block", block: "table", rows: [["Segment", "Revenue, $M"], ["Enterprise", "18.6"], ["Mid-market", "14.9"]] })`,
  )
  const bodyBottom = 960

  it("grows a short block into the empty band under it when the run stops, inside the run", async () => {
    const { call, deck, runId, slide: made } = await run(shortTable)
    const table = `get({ target: get({ target: "${made}" }).nodes[1].id })`
    const before = (await call("execute", { deck, runId, script: `${table}.box` })).fields.result as doom.Box
    const stop = await call("stop_run", { deck, runId })
    expect(stop.ok).toBe(true)
    const after = (await call("execute", { deck, script: `${table}.box` })).fields.result as doom.Box
    expect(before.y + before.h).toBeLessThan(bodyBottom * 0.7)
    expect(after.h).toBeGreaterThan(before.h)
    expect(after.y + after.h).toBeLessThanOrEqual(bodyBottom)
  })

  it("grows the block and moves the takeaway under it down by as much", async () => {
    const {
      call,
      deck,
      runId,
      slide: made,
    } = await run(
      slide(`const table = insert({ parent: s, kind: "block", block: "table", rows: [["Segment", "Revenue, $M"], ["Enterprise", "18.6"], ["Mid-market", "14.9"]] })
insert({ parent: s, kind: "text", textStyle: "body", text: "Enterprise and mid-market drove the growth", box: { x: 120, y: get({ target: table }).box.y + get({ target: table }).box.h + 40, w: 1680, h: 50 } })`),
    )
    const boxes = `get({ target: "${made}" }).nodes.filter((n) => n.parent === "${made}").slice(1, 3).map((n) => get({ target: n.id }).box)`
    const [table, takeaway] = (await call("execute", { deck, runId, script: boxes })).fields.result as doom.Box[]
    await call("stop_run", { deck, runId })
    const [grown, moved] = (await call("execute", { deck, script: boxes })).fields.result as doom.Box[]
    expect(grown!.h).toBeGreaterThan(table!.h)
    expect(moved!.y - takeaway!.y).toBeCloseTo(grown!.h - table!.h, 0)
    expect(moved!.y + moved!.h).toBeLessThanOrEqual(bodyBottom)
  })

  it("leaves a block it cannot grow, such as plain text, where it is", async () => {
    const { call, deck, runId, slide: made } = await run(halfEmpty)
    const text = `get({ target: get({ target: "${made}" }).nodes[1].id }).box`
    const before = (await call("execute", { deck, runId, script: text })).fields.result
    await call("stop_run", { deck, runId })
    expect((await call("execute", { deck, script: text })).fields.result).toEqual(before)
  })
})
