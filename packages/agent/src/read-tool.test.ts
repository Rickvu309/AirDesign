import { catalog, projectTools } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { callTool, type Session } from "./index.js"
import { readOf, scriptOf } from "./testing/change-script.js"
import { memoryDecks } from "./testing/memory-decks.js"
import { testTheme } from "@airdesign/doom/testing"

const names = Object.fromEntries(projectTools(catalog).map((tool) => [tool.op, tool.name])) as Record<string, string>

const titled = () =>
  doom.doomFromTree({
    theme: testTheme,
    slides: [
      {
        name: "Title",
        children: [
          { type: "shape", name: "Title", props: { role: "title", text: doom.textFromMarkdown("Untitled", "title") } },
        ],
      },
    ],
  }).doom

function agent() {
  const decks = memoryDecks(titled)
  let minted = 0
  let calls = 0
  const session: Session = { agent: "aira", mint: () => `minted${String((minted += 1))}` }
  return (op: string, args: unknown) => {
    session.once = `call${String((calls += 1))}`
    return callTool(names[op] ?? op, args, session, decks)
  }
}

describe("get with find, and one change over every slide's title", () => {
  it("restyles every slide's title in one change and finds each by the words of its line", async () => {
    const call = agent()
    const made = (await call("execute", { script: "createDeck()" })).fields as {
      deck: string
      rev: number
      slides: string[]
    }
    const { deck, rev, slides } = made
    const added = await call("execute", { deck, script: scriptOf([{ op: "copy", targets: [slides[0]] }]) })
    expect(added.ok).toBe(true)
    const runId = (added.fields as { runId: string }).runId
    const styled = await call("execute", {
      deck,
      runId,
      script: scriptOf([{ op: "update", target: "*.title", textStyle: "heading" }]),
    })
    expect(styled.ok).toBe(true)
    const found = await readOf(call, deck, { find: "style=heading" })
    expect(found.fields).toMatchObject({ found: 2, rev: rev + 2 })
    const lines = String(found.fields.layers).split("\n")
    expect(lines).toHaveLength(2)
    for (const line of lines) expect(line).toMatch(/^\S+ \S+ text:title .*style=heading/)
    expect((await readOf(call, deck, { find: "nothing like this" })).fields).toMatchObject({
      found: 0,
      layers: "",
    })
  })
})

describe("the deck's theme in get", () => {
  it("names each text style's size, so an agent picks a size on the deck's own scale", async () => {
    const call = agent()
    const { deck } = (await call("execute", { script: "createDeck()" })).fields as { deck: string }
    const read = await readOf(call, deck)
    expect(read.fields).toMatchObject({
      theme: {
        sizes: { display: 88, bigNumber: 80, title: 56, heading: 40, body: 32, body2: 28, caption: 24, label: 24 },
      },
    })
  })
})

describe("the deck's size in get and variables", () => {
  it("reads the size an agent set, not the nearest preset", async () => {
    const call = agent()
    const { deck } = (await call("execute", { script: "createDeck()" })).fields as { deck: string }
    const set = await call("execute", { deck, script: 'variables({ size: { w: 1080, h: 1920 } })["layout.slide.w"]' })
    expect(set.fields).toMatchObject({ result: 1080 })
    expect((await readOf(call, deck)).fields).toMatchObject({ size: { w: 1080, h: 1920 } })
    const after = await call("execute", { deck, script: 'variables({})["layout.slide.h"]' })
    expect(after.fields).toMatchObject({ result: 1920 })
  })
})

it("reads a deck without listing templates and refuses template lookup", async () => {
  const call = agent()
  const { deck } = (await call("execute", { script: "createDeck()" })).fields as { deck: string }
  const read = await readOf(call, deck)
  expect(read.ok).toBe(true)
  expect(read.fields).not.toHaveProperty("components")
  for (const request of [{ grammar: 1 }, { component: "column" }]) {
    const script = `get(${JSON.stringify(request)})`
    expect((await call("execute", { deck, script })).fields).toMatchObject({ ok: false, refusal: "field" })
  }
})

it("refuses to author or place a template without changing the deck", async () => {
  const call = agent()
  const { deck, rev, slides } = (await call("execute", { script: "createDeck()" })).fields as {
    deck: string
    rev: number
    slides: string[]
  }
  const target = JSON.stringify(slides[0])
  for (const verb of ["component", "detach"]) {
    const result = await call("execute", { deck, script: `${verb}({ target: ${target} })` })
    expect(result.fields).toMatchObject({ ok: false, refusal: "script", line: 1 })
  }
  const placed = await call("execute", {
    deck,
    script: scriptOf([{ op: "insert", kind: "component", parent: slides[0] }]),
  })
  expect(placed.fields).toMatchObject({ ok: false, refusal: "field", op: 1, field: "kind" })
  for (const field of ["component", "spec", "data", "variant", "tokens", "focus"]) {
    const result = await call("execute", { deck, script: `update({ target: ${target}, ${field}: {} })` })
    expect(result.fields).toMatchObject({ ok: false, refusal: "field", op: 1, field })
  }
  expect((await readOf(call, deck)).fields).toMatchObject({ rev })
})
