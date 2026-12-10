import * as doom from "@airdesign/doom"
import { style } from "@airdesign/taste"
import { expect, it } from "vitest"

import { callTool, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

function agent() {
  const host = memoryDecks(
    () => doom.doomFromTree({ theme: style("consulting")!.theme, slides: [{ children: [] }] }).doom,
  )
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

it("refuses a block size its content does not fit in, naming the nearest size that fits, and lands that size", async () => {
  const by = agent()
  const { deck } = (await by.execute('createDeck({ style: "consulting" })')).fields
  const id = (await by.execute('insert({ kind: "block", block: "bump-chart", parent: get().slides[0] })', deck)).fields
    .result as doom.NodeId
  const box = doom.propOf(by.saved().nodes.get(id), "box")!
  const [w, h] = [Math.round(box.w * 0.6), Math.round(box.h * 0.6)]
  const asked = await by.execute(`update({ target: "${id}", box: { w: ${String(w)}, h: ${String(h)} } })`, deck)
  expect(asked.fields).toMatchObject({ ok: false, refusal: "field", field: "box" })
  const nearest = /nearest size that fits is (\d+) x (\d+)/u.exec(String(asked.fields.note))
  expect(nearest, String(asked.fields.note)).not.toBeNull()
  const [fitW, fitH] = [Number(nearest![1]), Number(nearest![2])]
  expect(fitH).toBeGreaterThan(h)
  expect(doom.propOf(by.saved().nodes.get(id), "box")).toEqual(box)
  const fits = await by.execute(`update({ target: "${id}", box: { w: ${String(fitW)}, h: ${String(fitH)} } })`, deck)
  expect(fits.fields).toMatchObject({ ok: true })
  expect(doom.propOf(by.saved().nodes.get(id), "box")).toMatchObject({ w: fitW, h: fitH })
  expect(doom.propOf(by.saved().nodes.get(id), "origin")).toBeDefined()
})
