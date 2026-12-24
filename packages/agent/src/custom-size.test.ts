import * as doom from "@airdesign/doom"
import { productFormats } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { agent } from "./testing/kit-copy.js"

const sizes = [
  { name: "portrait", size: { w: 1080, h: 1920 } },
  { name: "square", size: { w: 1080, h: 1080 } },
]

const script = (size: { readonly w: number; readonly h: number }) => `
const v = variables({ size: ${JSON.stringify(size)} })
const s = get().slides[0]
const title = insert({ parent: s, kind: "text", textStyle: "title", text: "Churn fell" })
const block = insert({ parent: s, kind: "block", block: "table", box: { x: v["layout.margin.side"], y: v["layout.region.body.y"] } });
({ title, block, x: v["layout.margin.side"], w: v["layout.region.body.w"], top: v["layout.region.title.y"], y: v["layout.region.body.y"], h: v["layout.region.body.h"] })`

describe("an agent on a deck it sized itself", () => {
  it.each(sizes)("places a title and a block by region inside a $name slide", async ({ size }) => {
    const { call, made, fold } = agent()
    const { deck } = await made()
    const { ok, fields } = await call("execute", { deck, script: script(size) })
    expect(ok, JSON.stringify(fields)).toBe(true)
    const told = fields.result
    const boxOf = (id: string) => doom.propOf(fold(deck).nodes.get(doom.nodeId(id)), "box")!
    expect(told.x + told.w).toBe(size.w - told.x)
    expect(boxOf(told.title)).toMatchObject({ x: told.x, w: told.w })
    const block = boxOf(told.block)
    expect(block).toMatchObject({ x: told.x, y: told.y })
    expect(block.x + block.w).toBeLessThanOrEqual(told.x + told.w)
    expect(block.y + block.h).toBeLessThanOrEqual(told.y + told.h)
  })
})

describe("an agent on a page file", () => {
  it.each(productFormats.page)("places a block by region inside the $name page", async ({ size }) => {
    const { call, made, fold } = agent(size)
    const { deck } = await made()
    const asked = `const v = variables({});
insert({ parent: get().slides[0], kind: "block", block: "table", box: { x: v["layout.margin.side"], y: v["layout.region.body.y"], w: v["layout.region.body.w"] } })`
    const { ok, fields } = await call("execute", { deck, script: asked })
    expect(ok, JSON.stringify(fields)).toBe(true)
    const box = doom.propOf(fold(deck).nodes.get(doom.nodeId(fields.result)), "box")!
    expect(box.x).toBeGreaterThan(0)
    expect(box.y).toBeGreaterThan(0)
    expect(box.x + box.w).toBe(size.w - box.x)
    expect(box.y + box.h).toBeLessThan(size.h)
  })

  it("adds a blank page", async () => {
    const { call, made, fold } = agent(productFormats.page[0]!.size)
    const { deck } = await made()
    const { ok, fields } = await call("execute", { deck, script: 'insert({ kind: "slide" })' })
    expect(ok, JSON.stringify(fields)).toBe(true)
    expect(doom.childrenOf(fold(deck), doom.nodeId(fields.result))).toEqual([])
  })
})
