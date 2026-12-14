import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { guide } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { scriptLimits } from "./budget.js"
import { callTool, type DeckHost } from "./index.js"
import { mainExample } from "./testing/main-example.js"
import { memoryDecks } from "./testing/memory-decks.js"

const host: DeckHost = memoryDecks(() => doom.doomFromTree({ theme: testTheme, slides: [] }).doom)
let calls = 0
const next = () => `silhouette${String((calls += 1))}`

const pages = ["branching", "cutaway", "exploded", "landform", "layers", "process"].map((name) => `archetype-${name}`)

type Shape = { kind: string; profile?: unknown[]; outline?: unknown[] }

describe("the silhouette step on every archetype page", () => {
  it.for(pages)("%s opens with a traced outline that draws clean", { timeout: scriptLimits.ms }, async (page) => {
    const markdown = guide(page)!.markdown
    const step = markdown.indexOf("## Silhouette first")
    expect(step).toBeGreaterThan(0)
    const script = /## Silhouette first[\s\S]*?\n```\n([\s\S]*?)\n```/.exec(markdown)![1]!
    expect(markdown.indexOf(mainExample(page))).toBeGreaterThan(markdown.indexOf(script))
    const session = { agent: "silhouette", mint: next }
    const created = await callTool("airdesign_execute", { script: "createDeck()" }, session, host)
    const send = (code: string) =>
      callTool("airdesign_execute", { deck: created.fields.deck, script: code }, { ...session, once: next() }, host)
    const made = await send(script)
    expect(made.ok, JSON.stringify(made.fields).slice(0, 900)).toBe(true)
    expect(made.fields.problems).toEqual([])
    const read = await send(
      `get({target:${JSON.stringify(made.fields.result)}}).origin.props.parts.map((part) => part.shape)`,
    )
    const shapes = read.fields.result as Shape[]
    expect(shapes.length).toBeGreaterThanOrEqual(2)
    expect(shapes.length).toBeLessThanOrEqual(3)
    const traced = shapes.filter(({ kind }) => kind === "lathe" || kind === "extrude")
    expect(traced.length).toBeGreaterThan(0)
    for (const { profile, outline } of traced) {
      const points = (profile ?? outline)!.length
      expect(points).toBeGreaterThanOrEqual(5)
      expect(points).toBeLessThanOrEqual(10)
    }
    expect(traced.some(({ profile, outline }) => (profile ?? outline)!.length >= 6)).toBe(true)
  })
})
