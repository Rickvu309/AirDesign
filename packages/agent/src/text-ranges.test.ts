import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"

import { callTool, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const slides = [{ name: "Growth", children: [] }]

function agent() {
  const decks = memoryDecks(() => doom.doomFromTree({ theme: testTheme, slides }).doom)
  let minted = 0
  let calls = 0
  const session: Session = { agent: "aira", mint: () => `minted${String((minted += 1))}` }
  return async (script: string, deck?: string) => {
    session.once = `call${String((calls += 1))}`
    const answer = await callTool(
      "airdesign_execute",
      { ...(deck === undefined ? {} : { deck }), script },
      session,
      decks,
    )
    return answer.fields
  }
}

async function titled(look: Readonly<Record<string, unknown>>) {
  const run = agent()
  const { deck } = (await run("createDeck()")) as { deck: string }
  const made = await run(
    `insert({ parent: get().slides[0], kind: "text", textStyle: "title", ...${JSON.stringify(look)} })`,
    deck,
  )
  const target = String(made.result)
  const layer = async () => {
    const { result } = await run(`get({ target: "${target}" }).layers`, deck)
    return String(result)
      .split("\n")
      .find((line) => line.includes(target))!
  }
  const update = (change: Readonly<Record<string, unknown>>) =>
    run(`update({ target: "${target}", ...${JSON.stringify(change)} })`, deck)
  return { made, layer, update }
}

const rangesIn = (line: string): unknown => {
  const [, found] = /ranges=(\[.*?\]) text=/u.exec(line) ?? []
  return found === undefined ? undefined : JSON.parse(found)
}

describe("the look of part of a text", () => {
  it("colours one word of a title and reads it back in the form update takes", async () => {
    const title = await titled({ text: "Churn fell in every region" })
    expect(await title.update({ ranges: [{ find: "every", color: "accent1" }] })).toMatchObject({ ok: true })
    expect(rangesIn(await title.layer())).toEqual([{ find: "every", color: "accent1" }])
  })

  it("holds a large number beside small words in one text, given when the text is made", async () => {
    const ranges = [
      { find: "42%", color: "accent1", size: 160, font: "Inter", weight: "Black" },
      { find: " of revenue", size: 32 },
    ]
    const fact = await titled({ text: "42% of revenue", ranges })
    expect(fact.made).toMatchObject({ ok: true })
    expect(rangesIn(await fact.layer())).toEqual(ranges)
  })

  it("aligns one paragraph and reads which", async () => {
    const lines = await titled({ text: "First\nSecond\nThird" })
    await lines.update({ ranges: [{ find: "Second", align: "center" }] })
    expect(rangesIn(await lines.layer())).toEqual([{ find: "Second", align: "center" }])
  })

  it("tells which of several equal words a look is on", async () => {
    const title = await titled({ text: "more for more" })
    await title.update({ ranges: [{ find: "more", nth: 2, color: "accent2" }] })
    expect(rangesIn(await title.layer())).toEqual([{ find: "more", nth: 2, color: "accent2" }])
  })

  it("reads a word a person set back to regular weight in a bold title", async () => {
    const title = await titled({ text: "Bold not", weight: "Bold" })
    await title.update({ ranges: [{ find: "not", weight: "Regular" }] })
    expect(rangesIn(await title.layer())).toEqual([{ find: "not", weight: "Regular" }])
  })

  it("names the family of every word when one family holds two weights", async () => {
    const title = await titled({ text: "Fell hard", font: "Fraunces" })
    await title.update({ ranges: [{ find: "hard", weight: "Black" }] })
    expect(rangesIn(await title.layer())).toEqual([
      { find: "Fell ", font: "Fraunces" },
      { find: "hard", font: "Fraunces", weight: "Black" },
    ])
  })

  it("prints nothing when every word looks alike", async () => {
    const title = await titled({ text: "Churn **fell**", color: "accent1", size: 60 })
    expect(await title.layer()).not.toContain("ranges=")
  })

  it("refuses words the text holds more than once, and says how many", async () => {
    const title = await titled({ text: "more for more" })
    const refused = await title.update({ ranges: [{ find: "more", color: "accent2" }] })
    expect(refused).toMatchObject({ ok: false, field: "ranges.0.find", fault: "form" })
    expect(refused.note).toContain("This text holds these words 2 times. Add nth, 1 to 2, or find more of the words.")
    expect(await title.layer()).not.toContain("ranges=")
  })

  it("refuses words the text does not hold, and an nth past the last", async () => {
    const title = await titled({ text: "Churn **fell**" })
    const marked = await title.update({ ranges: [{ find: "**fell**", color: "accent2" }] })
    expect(marked).toMatchObject({ ok: false, field: "ranges.0.find" })
    expect(marked.note).toContain("Words this text holds, without markdown marks.")
    const past = await title.update({ ranges: [{ find: "fell", nth: 2, color: "accent2" }] })
    expect(past).toMatchObject({ ok: false, field: "ranges.0.nth" })
    expect(past.note).toContain("This text holds these words once. Leave nth out.")
  })

  it("refuses a font outside the catalog", async () => {
    const title = await titled({ text: "Churn fell" })
    const font = await title.update({ ranges: [{ find: "fell", font: "Nowhere Sans" }] })
    expect(font).toMatchObject({ ok: false, field: "ranges.0.font" })
  })
})
