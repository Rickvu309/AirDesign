import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"

import { callTool, type DeckHost, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

type Answer = Record<string, any>

const start = () => doom.doomFromTree({ theme: testTheme, slides: [{ name: "Title", children: [] }] }).doom

function agent(measured: doom.Text[] = []) {
  const decks = memoryDecks(start)
  const estimate = doom.measureWith({})
  const measure: typeof estimate = (text, ...rest) => {
    measured.push(text)
    return estimate(text, ...rest)
  }
  const host: DeckHost = { ...decks, measure: async () => ({ measure, missing: new Map() }) }
  let calls = 0
  const session: Session = { agent: "aira", mint: () => `minted${String((calls += 1))}` }
  const call = async (name: string, args: unknown) => {
    session.once = `call${String((calls += 1))}`
    const result = await callTool(`airdesign_${name}`, args, session, host)
    return { ...result, fields: result.fields as Answer }
  }
  return { decks, call }
}

const slideTitles = (fold: doom.Doom) =>
  doom.slidesOf(fold).map((slide) => {
    const title = doom.childrenOf(fold, slide.id).find((child) => doom.propOf(child, "role") === "title")
    return title === undefined ? undefined : doom.propOf(title, "text")?.chars
  })

async function created(by: ReturnType<typeof agent>, name: string) {
  const made = await by.call("execute", { script: `createDeck({ name: "${name}" })` })
  return { deck: made.fields.deck as string, first: (made.fields.slides as string[])[0]! }
}

describe("compose after createDeck", () => {
  it("composes every slide of a new deck in one call, as one undo step", async () => {
    const measured: doom.Text[] = []
    const by = agent(measured)
    const { deck, first } = await created(by, "Pocket")
    const answer = await by.call("execute", {
      deck,
      script: `
        compose({ slide: "${first}", kicker: "Steering, 3 Dec", title: "Pocket is ready to launch" })
        compose({ title: "Approve the budget and the rate today", text: "Each decision unblocks the next gate." })
        compose({ title: "Paid social leads the budget", exhibit: { block: "bar", rows: [["Paid social", 420], ["Search", 260]], focus: "Paid social" }, text: "The lines add to £1.90M." })
      `,
    })
    expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
    const fold = by.decks.decks.get(deck as never)!
    expect(slideTitles(fold)).toEqual([
      "Pocket is ready to launch",
      "Approve the budget and the rate today",
      "Paid social leads the budget",
    ])
    const titles = doom
      .slidesOf(fold)
      .flatMap((slide) => doom.childrenOf(fold, slide.id).filter((child) => doom.propOf(child, "role") === "title"))
    for (const title of titles)
      expect(doom.propOf(title, "text")?.paras.every((para) => para.wrap === "whole")).toBe(true)
    const placed = new Set([
      ...titles.map((title) => doom.propOf(title, "text")!.chars),
      "Each decision unblocks the next gate.",
    ])
    const own = measured.filter((text) => placed.has(text.chars))
    expect(own.length).toBeGreaterThan(0)
    for (const text of own)
      expect(
        text.paras.map((para) => para.wrap),
        text.chars,
      ).toEqual(text.paras.map(() => "whole"))
    expect(answer.fields).toHaveProperty("runId")
  })

  it("lands the slides it can and lists each refused compose with the slide to put it after", async () => {
    const by = agent()
    const { deck, first } = await created(by, "Partial")
    const answer = await by.call("execute", {
      deck,
      script: `
        compose({ slide: "${first}", title: "A cover that lands" })
        compose({ title: "A slide whose block does not exist", exhibit: { block: "no-such-block" } })
        compose({ title: "A statement that lands after the refusal" })
      `,
    })
    expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
    const fold = by.decks.decks.get(deck as never)!
    expect(slideTitles(fold)).toEqual(["A cover that lands", "A statement that lands after the refusal"])
    expect(answer.fields.refused).toEqual([
      expect.objectContaining({
        op: 2,
        title: "A slide whose block does not exist",
        after: doom.slidesOf(fold)[0]!.id,
      }),
    ])
    expect(answer.fields.note).toContain("1 compose call was refused and the rest landed")
  })

  it("stops the run when the script ends with stopRun()", async () => {
    const by = agent()
    const { deck, first } = await created(by, "Stopped")
    const answer = await by.call("execute", {
      deck,
      script: `
        compose({ slide: "${first}", title: "One script, then the run stops" })
        stopRun()
      `,
    })
    expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
    expect(answer.fields.note).toContain("The run has stopped.")
    const fold = by.decks.decks.get(deck as never)!
    expect(fold.runs.get(answer.fields.runId)?.phase).toBe("stopped")
  })

  it("rebuilds a slide in place in a later run", async () => {
    const by = agent()
    const { deck, first } = await created(by, "Rebuilt")
    const made = await by.call("execute", {
      deck,
      script: `
        const cover = compose({ slide: "${first}", title: "First cover" })
        stopRun()
        cover
      `,
    })
    const again = await by.call("execute", {
      deck,
      script: `compose({ slide: "${String(made.fields.result)}", title: "Second cover" })\nstopRun()`,
    })
    expect(again.ok, JSON.stringify(again.fields)).toBe(true)
    expect(slideTitles(by.decks.decks.get(deck as never)!)).toEqual(["Second cover"])
  })
})
