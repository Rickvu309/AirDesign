import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"

import { callTool, type DeckHost } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const host: DeckHost = memoryDecks(() => doom.doomFromTree({ theme: testTheme, slides: [] }).doom)
let calls = 0
const next = () => `import-model${String((calls += 1))}`

const session = { agent: "import-model", mint: next }

async function opened(script: string) {
  const created = await callTool("airdesign_execute", { script: 'createDeck({ format: "wide" })' }, session, host)
  const deck = created.fields.deck
  return { deck, answer: await callTool("airdesign_execute", { deck, script }, { ...session, once: next() }, host) }
}

const run = async (script: string) => (await opened(script)).answer

const box = (x: number, base: number) =>
  [
    ...[0, 1].flatMap((z) =>
      [0, 1].flatMap((y) => [0, 1].map((dx) => `v ${String(x + dx * 4)} ${String(y * 4)} ${String(z * 4)}`)),
    ),
    ...[
      [1, 3, 4, 2],
      [5, 6, 8, 7],
      [1, 2, 6, 5],
      [3, 7, 8, 4],
      [1, 5, 7, 3],
      [2, 4, 8, 6],
    ].map((face) => "f " + face.map((v) => String(v + base)).join(" ")),
  ].join("\n")

const obj = ["o Left block", "usemtl blue", box(0, 0), "o Right block", "usemtl red", box(6, 8)].join("\n")
const data = btoa(obj)

describe("importModel in an agent script", { timeout: 60_000 }, () => {
  it("turns a model file into studio parts a figure draws", async () => {
    const answer = await run(`
const model = importModel({ data: ${JSON.stringify(data)} })
const s = insert({ kind: "slide" })
insert({ kind: "block", block: "figure", parent: s, camera: { azimuth: 40, elevation: 25 }, studio: model.studio, parts: model.parts })
model.parts.map((p) => p.name).concat(model.notes)`)
    expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
    expect(answer.fields.result).toEqual([
      "Left block",
      "Right block",
      "Scaled from 10 x 4 x 4 model units by 10 so the longest side is 100.",
    ])
  })

  it("goes away whole when the agent undoes its run", async () => {
    const { deck } = await opened('insert({ kind: "slide" })')
    const script = `const model = importModel({ data: ${JSON.stringify(data)} })
insert({ kind: "block", block: "figure", parent: get().slides[0], studio: model.studio, parts: model.parts })`
    const answer = await callTool("airdesign_execute", { deck, script }, { ...session, once: next() }, host)
    expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
    const figured = async () =>
      (await callTool("airdesign_execute", { deck, script: 'get().layers.includes("block=figure")' }, session, host))
        .fields.result
    expect(await figured()).toBe(true)
    const undone = await callTool(
      "airdesign_undo_run",
      { deck, runId: answer.fields.runId },
      { ...session, once: next() },
      host,
    )
    expect(undone.ok, JSON.stringify(undone.fields)).toBe(true)
    expect(await figured()).toBe(false)
  })

  it("refuses damaged base64 instead of throwing", async () => {
    const answer = await run(`importModel({ data: "AA=" })`)
    expect(answer.ok).toBe(false)
    expect(JSON.stringify(answer.fields)).toContain("field data. Give the model file as base64 text.")
  })

  it("names the fault in a file it cannot read", async () => {
    const answer = await run(`importModel({ data: ${JSON.stringify(btoa("v 0 0 0\nf 1 2 3"))} })`)
    expect(answer.ok).toBe(false)
    expect(JSON.stringify(answer.fields)).toContain(
      "AirDesign could not import it: a face names a vertex that is not there.",
    )
  })
})
