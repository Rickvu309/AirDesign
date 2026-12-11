import * as doom from "@airdesign/doom"
import { startRules, style, variablesOf } from "@airdesign/taste"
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
    narrow: (id: doom.NodeId, w: number) => {
      const [key, fold] = [...host.decks.entries()][0]!
      const box = doom.propOf(fold.nodes.get(id), "box")!
      const old = doom.land(fold, [{ node: id, prop: "box", value: { ...box, w } }], {
        author: { kind: "person", id: "saved" },
        once: "saved-narrow",
        measure: doom.measureWith({}),
        starts: startRules,
        variables: variablesOf,
      })
      if (doom.isRefusal(old)) throw new Error(JSON.stringify(old))
      host.decks.set(key, old.after)
    },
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

it("tells an agent the call that widens a block saved too narrow, so its data change lands in the same script", async () => {
  const by = agent()
  const { deck } = (await by.execute('createDeck({ style: "house" })')).fields
  const parts = JSON.stringify([
    ["Delivery", [80, 140, 210, 290, 370]],
    ["Dine-in", [520, 560, 590, 610, 630]],
    ["Takeaway", [210, 230, 240, 250, 260]],
    ["Wholesale and internationalisation partnerships", [40, 50, 60, 70, 85]],
  ])
  const script = `insert({ kind: "block", block: "stacked-column", parent: get().slides[0], periods: ["2022", "2023", "2024", "2025", "2026E"], parts: ${parts} })`
  const id = (await by.execute(script, deck)).fields.result as doom.NodeId
  by.narrow(id, 678)
  const changed = parts.replace("370", "380")
  const asked = await by.execute(`update({ target: "${id}", props: { parts: ${changed} } })`, deck)
  expect(asked.fields).toMatchObject({ ok: false, field: "box" })
  const call = /update\(\{ target: "[^"]+", box: \{ w: \d+ \} \}\)/u.exec(String(asked.fields.note))
  expect(call, String(asked.fields.note)).not.toBeNull()
  const both = await by.execute(`${call![0]}\nupdate({ target: "${id}", props: { parts: ${changed} } })`, deck)
  expect(both.fields).toMatchObject({ ok: true })
  expect(doom.propOf(by.saved().nodes.get(id), "origin")?.props).toMatchObject({ parts: JSON.parse(changed) })
})

it("moves a block named many times with a size a move never applies, without checking that size", async () => {
  const by = agent()
  const { deck } = (await by.execute('createDeck({ style: "consulting" })')).fields
  const id = (await by.execute('insert({ kind: "block", block: "bump-chart", parent: get().slides[0] })', deck)).fields
    .result as doom.NodeId
  const box = doom.propOf(by.saved().nodes.get(id), "box")!
  const targets = JSON.stringify(Array.from({ length: 100 }, () => id))
  const moved = await by.execute(`move({ targets: ${targets}, box: { x: 40, y: 220, w: 730, h: 90 } })`, deck)
  expect(moved.fields, String(moved.fields.note)).toMatchObject({ ok: true })
  expect(doom.propOf(by.saved().nodes.get(id), "box")).toMatchObject({ x: 40, y: 220, w: box.w, h: box.h })
})
